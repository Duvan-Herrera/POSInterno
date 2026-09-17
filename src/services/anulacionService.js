const { db, transaccion } = require('../db');
const { devolverInsumosPorPlato } = require('./inventarioService');

// Verifica el PIN contra el que está configurado en el .env del servidor.
// No usa un sistema de usuarios completo (el sistema hoy es de acceso único),
// así que esto es una traba simple pero real: sin el PIN correcto, no hay anulación.
function verificarPin(pin) {
  const pinCorrecto = process.env.ADMIN_PIN;
  if (!pinCorrecto) {
    throw new Error('El servidor no tiene un ADMIN_PIN configurado en el .env');
  }
  if (String(pin) !== String(pinCorrecto)) {
    throw new Error('PIN de administrador incorrecto');
  }
}

/**
 * Anula por completo una factura ya cobrada, dejando el registro guardado
 * para auditoría (borrado lógico) en vez de borrarlo de la base de datos.
 *
 * @param {string} numeroFactura
 * @param {object} datos
 * @param {string} datos.pin              PIN del administrador que autoriza
 * @param {string} datos.solicitadoPor    Nombre de quien pide la anulación (mesero/cajero)
 * @param {string} datos.autorizadoPor    Nombre del administrador que autoriza
 * @param {string} datos.motivo           Motivo obligatorio de la anulación
 * @param {boolean} datos.yaSePreparo     true si la cocina ya preparó los platos
 */
function anularFacturaCompleta(numeroFactura, datos) {
  const { pin, solicitadoPor, autorizadoPor, motivo, yaSePreparo } = datos;

  const motivoFinal = motivo && motivo.trim() ? motivo.trim() : 'Sin motivo especificado';
  const solicitadoFinal = solicitadoPor && solicitadoPor.trim() ? solicitadoPor.trim() : 'No especificado';
  const autorizadoFinal = autorizadoPor && autorizadoPor.trim() ? autorizadoPor.trim() : 'Administrador (PIN)';

  // Se valida el PIN ANTES de abrir la transacción: si está mal, no se toca nada.
  verificarPin(pin);

  return transaccion(() => {
    const pago = db
      .prepare('SELECT * FROM pagos WHERE numero_factura = ?')
      .get(numeroFactura);
    if (!pago) throw new Error('Factura no encontrada');
    if (pago.estado === 'anulada') throw new Error('Esta factura ya está anulada');

    const items = db
      .prepare(
        `SELECT ic.* FROM pagos_items pi
         JOIN items_cuenta ic ON ic.id = pi.item_id
         WHERE pi.pago_id = ?`
      )
      .all(pago.id);

    // 1) Registrar la anulación en el historial de auditoría primero,
    //    para poder enlazar las mermas a este registro.
    const anulacionId = db
      .prepare(
        `INSERT INTO historial_anulaciones
           (pago_id, numero_factura, monto_original, solicitado_por, autorizado_por, motivo, ya_se_preparo)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        pago.id,
        numeroFactura,
        pago.monto_total,
        solicitadoFinal,
        autorizadoFinal,
        motivoFinal,
        yaSePreparo ? 1 : 0
      ).lastInsertRowid;

    // 2) Manejo de inventario según si la cocina ya había preparado los platos
    const obtenerReceta = db.prepare('SELECT * FROM receta_insumo WHERE plato_id = ?');
    const registrarMerma = db.prepare(
      'INSERT INTO mermas (insumo_id, cantidad, motivo, anulacion_id) VALUES (?, ?, ?, ?)'
    );

    for (const item of items) {
      if (yaSePreparo) {
        // Ya se cocinó: el insumo ya estaba descontado del stock cuando se
        // tomó el pedido, así que no se toca el stock — se registra como pérdida.
        const receta = obtenerReceta.all(item.plato_id);
        for (const linea of receta) {
          registrarMerma.run(
            linea.insumo_id,
            linea.cantidad_consumida * item.cantidad,
            `Anulación factura ${numeroFactura}`,
            anulacionId
          );
        }
      } else {
        // No se preparó: el insumo nunca se usó de verdad, regresa al stock
        // y se resta del contador de vendidas.
        devolverInsumosPorPlato(item.plato_id, item.cantidad);
      }
    }

    // 3) Los items quedan marcados como anulados (no vuelven a "pendiente":
    //    esto no es una corrección de cobro, es que la venta nunca se concreta).
    const marcarAnulado = db.prepare(
      "UPDATE items_cuenta SET estado = 'anulado' WHERE id = ?"
    );
    for (const item of items) marcarAnulado.run(item.id);

    // 4) La factura queda con estado 'anulada' y montos en 0, para que
    //    reportes de ventas, caja y propinas del día la ignoren automáticamente.
    db.prepare("UPDATE pagos SET estado = 'anulada', monto_total = 0 WHERE id = ?").run(
      pago.id
    );
    db.prepare('UPDATE pagos_metodos SET monto = 0 WHERE pago_id = ?').run(pago.id);

    return { anulacionId, itemsAfectados: items.length };
  });
}

/**
 * Libera una mesa por la fuerza cuando queda "atascada" por un error del sistema
 * (ej. quedó marcada como ocupada sin ninguna cuenta real activa). Requiere PIN.
 * No borra ni cierra ninguna cuenta con items reales: solo desliga la mesa de
 * cualquier grupo y la deja libre, dejando todo registrado en auditoría.
 */
function liberarMesaForzado(puntoId, datos) {
  const { pin, autorizadoPor, motivo } = datos;

  if (!motivo || !motivo.trim()) {
    throw new Error('El motivo es obligatorio');
  }
  if (!autorizadoPor || !autorizadoPor.trim()) {
    throw new Error('Se necesita el nombre de quien autoriza');
  }

  verificarPin(pin);

  return transaccion(() => {
    const punto = db.prepare('SELECT * FROM puntos_servicio WHERE id = ?').get(puntoId);
    if (!punto) throw new Error('Mesa o puesto no encontrado');

    // Busca si hay una cuenta abierta realmente ligada a esta mesa
    const cuenta = db
      .prepare(
        `SELECT c.* FROM cuentas c
         JOIN grupo_puntos gp ON gp.grupo_id = c.grupo_id
         WHERE gp.punto_id = ? AND c.estado = 'abierta'`
      )
      .get(puntoId);

    // Desliga la mesa de cualquier grupo (no borra la cuenta ni sus items,
    // solo deja de estar físicamente asignada a esta mesa)
    db.prepare('DELETE FROM grupo_puntos WHERE punto_id = ?').run(puntoId);

    db.prepare("UPDATE puntos_servicio SET estado = 'libre' WHERE id = ?").run(puntoId);

    db.prepare(
      `INSERT INTO historial_liberaciones_mesa
         (punto_id, etiqueta, estado_anterior, cuenta_afectada_id, autorizado_por, motivo)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      puntoId,
      punto.etiqueta,
      punto.estado,
      cuenta ? cuenta.id : null,
      autorizadoPor,
      motivo.trim()
    );

    return { cuentaAfectadaId: cuenta ? cuenta.id : null };
  });
}

module.exports = { anularFacturaCompleta, verificarPin, liberarMesaForzado };
