const { transaccion } = require('../db');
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
 */
async function anularFacturaCompleta(numeroFactura, datos) {
  const { pin, solicitadoPor, autorizadoPor, motivo, yaSePreparo } = datos;

  const motivoFinal = motivo && motivo.trim() ? motivo.trim() : 'Sin motivo especificado';
  const solicitadoFinal = solicitadoPor && solicitadoPor.trim() ? solicitadoPor.trim() : 'No especificado';
  const autorizadoFinal = autorizadoPor && autorizadoPor.trim() ? autorizadoPor.trim() : 'Administrador (PIN)';

  // Se valida el PIN ANTES de abrir la transacción: si está mal, no se toca nada.
  verificarPin(pin);

  return transaccion(async (tx) => {
    const pago = await tx.get('SELECT * FROM pagos WHERE numero_factura = $1', [numeroFactura]);
    if (!pago) throw new Error('Factura no encontrada');
    if (pago.estado === 'anulada') throw new Error('Esta factura ya está anulada');

    const items = await tx.all(
      `SELECT ic.* FROM pagos_items pi
       JOIN items_cuenta ic ON ic.id = pi.item_id
       WHERE pi.pago_id = $1`,
      [pago.id]
    );

    // 1) Registrar la anulación en el historial de auditoría primero,
    //    para poder enlazar las mermas a este registro.
    const anulacionId = (
      await tx.run(
        `INSERT INTO historial_anulaciones
           (pago_id, numero_factura, monto_original, solicitado_por, autorizado_por, motivo, ya_se_preparo)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [pago.id, numeroFactura, pago.monto_total, solicitadoFinal, autorizadoFinal, motivoFinal, yaSePreparo ? 1 : 0]
      )
    ).lastInsertRowid;

    // 2) Manejo de inventario según si la cocina ya había preparado los platos
    for (const item of items) {
      if (yaSePreparo) {
        // Ya se cocinó: el insumo ya estaba descontado del stock cuando se
        // tomó el pedido, así que no se toca el stock — se registra como pérdida.
        const receta = await tx.all('SELECT * FROM receta_insumo WHERE plato_id = $1', [item.plato_id]);
        for (const linea of receta) {
          await tx.run(
            'INSERT INTO mermas (insumo_id, cantidad, motivo, anulacion_id) VALUES ($1,$2,$3,$4)',
            [linea.insumo_id, linea.cantidad_consumida * item.cantidad, `Anulación factura ${numeroFactura}`, anulacionId]
          );
        }
      } else {
        // No se preparó: el insumo nunca se usó de verdad, regresa al stock
        // y se resta del contador de vendidas.
        await devolverInsumosPorPlato(item.plato_id, item.cantidad, tx);
      }
    }

    // 3) Los items quedan marcados como anulados (no vuelven a "pendiente":
    //    esto no es una corrección de cobro, es que la venta nunca se concreta).
    for (const item of items) {
      await tx.run("UPDATE items_cuenta SET estado = 'anulado' WHERE id = $1", [item.id]);
    }

    // 4) La factura queda con estado 'anulada' y montos en 0, para que
    //    reportes de ventas, caja y propinas del día la ignoren automáticamente.
    await tx.run("UPDATE pagos SET estado = 'anulada', monto_total = 0 WHERE id = $1", [pago.id]);
    await tx.run('UPDATE pagos_metodos SET monto = 0 WHERE pago_id = $1', [pago.id]);

    return { anulacionId, itemsAfectados: items.length };
  });
}

/**
 * Libera una mesa por la fuerza cuando queda "atascada" por un error del sistema.
 * Requiere PIN. No borra ni cierra ninguna cuenta con items reales: solo desliga
 * la mesa de cualquier grupo y la deja libre, dejando todo registrado en auditoría.
 */
async function liberarMesaForzado(puntoId, datos) {
  const { pin, autorizadoPor, motivo } = datos;

  const autorizadoFinal = autorizadoPor && autorizadoPor.trim() ? autorizadoPor.trim() : 'Administrador (PIN)';
  const motivoFinal = motivo && motivo.trim() ? motivo.trim() : 'Mesa liberada por PIN de administrador';

  verificarPin(pin);

  return transaccion(async (tx) => {
    const punto = await tx.get('SELECT * FROM puntos_servicio WHERE id = $1', [puntoId]);
    if (!punto) throw new Error('Mesa o puesto no encontrado');

    // Busca si hay una cuenta abierta realmente ligada a esta mesa
    const cuenta = await tx.get(
      `SELECT c.* FROM cuentas c
       JOIN grupo_puntos gp ON gp.grupo_id = c.grupo_id
       WHERE gp.punto_id = $1 AND c.estado = 'abierta'`,
      [puntoId]
    );

    // Desliga la mesa de cualquier grupo (no borra la cuenta ni sus items,
    // solo deja de estar físicamente asignada a esta mesa)
    await tx.run('DELETE FROM grupo_puntos WHERE punto_id = $1', [puntoId]);

    await tx.run("UPDATE puntos_servicio SET estado = 'libre' WHERE id = $1", [puntoId]);

    await tx.run(
      `INSERT INTO historial_liberaciones_mesa
         (punto_id, etiqueta, estado_anterior, cuenta_afectada_id, autorizado_por, motivo)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [puntoId, punto.etiqueta, punto.estado, cuenta ? cuenta.id : null, autorizadoFinal, motivoFinal]
    );

    return { cuentaAfectadaId: cuenta ? cuenta.id : null };
  });
}

module.exports = { anularFacturaCompleta, verificarPin, liberarMesaForzado };
