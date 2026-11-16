const { restaurante } = require('../configRestaurante');
const { devolverBar } = require('./stockBar');
const { transaccion } = require('../db');
const { devolverInsumosPorPlato } = require('./inventarioService');

/**
 * Anula por completo una factura ya cobrada, dejando el registro guardado
 * para auditoría (borrado lógico) en vez de borrarlo de la base de datos.
 */
async function anularFacturaCompleta(numeroFactura, datos) {
  const { usuario, motivo, yaSePreparo } = datos;

  const motivoFinal = typeof motivo === 'string' ? motivo.trim() : '';
  if (!usuario?.id || !['mesero', 'administrador', 'dueno'].includes(usuario.rol)) {
    throw new Error('Usuario no autorizado');
  }
  if (motivoFinal.length < 5 || motivoFinal.length > 500) {
    throw new Error('Escribe un motivo de anulación de 5 a 500 caracteres');
  }
  const actor = `${usuario.nombre} (ID ${usuario.id}, ${usuario.rol})`;

  return transaccion(async (tx) => {
    const pago = await tx.get('SELECT * FROM pagos WHERE numero_factura = $1 FOR UPDATE', [numeroFactura]);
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
        [pago.id, numeroFactura, pago.monto_total, actor, actor, motivoFinal, yaSePreparo ? 1 : 0]
      )
    ).lastInsertRowid;

    // 2) Manejo de inventario según si la cocina ya había preparado los platos
    for (const item of restaurante.inventario ? items : []) {
      if (item.insumo_bar_id) {
        if (yaSePreparo) {
          await tx.run('INSERT INTO mermas (insumo_id,cantidad,motivo,anulacion_id) VALUES ($1,$2,$3,$4)',
            [item.insumo_bar_id,item.consumo_bar,`Anulación factura ${numeroFactura}`,anulacionId]);
        } else await devolverBar(tx,item);
        continue;
      }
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

module.exports = { anularFacturaCompleta };
