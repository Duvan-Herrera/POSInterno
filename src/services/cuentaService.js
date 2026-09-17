const { db, transaccion } = require('../db');
const { descontarInsumosPorPlato, devolverInsumosPorPlato } = require('./inventarioService');

// Número de factura consecutivo simple: 0001, 0002, 0003...
function siguienteNumeroFactura() {
  const ultimo = db
    .prepare(
      "SELECT MAX(CAST(numero_factura AS INTEGER)) AS n FROM pagos WHERE numero_factura GLOB '[0-9]*'"
    )
    .get().n;
  return String((ultimo || 0) + 1).padStart(4, '0');
}

// Abre una cuenta para uno o varios puntos de servicio (mesas unidas o no)
function abrirCuenta(puntoIds) {
  return transaccion(() => {
    const grupoId = db
      .prepare('INSERT INTO grupos_mesa DEFAULT VALUES')
      .run().lastInsertRowid;

    const insertarRelacion = db.prepare(
      'INSERT INTO grupo_puntos (grupo_id, punto_id) VALUES (?, ?)'
    );
    const marcarOcupado = db.prepare(
      "UPDATE puntos_servicio SET estado = 'ocupada' WHERE id = ?"
    );
    for (const puntoId of puntoIds) {
      insertarRelacion.run(grupoId, puntoId);
      marcarOcupado.run(puntoId);
    }

    const cuentaId = db
      .prepare('INSERT INTO cuentas (grupo_id) VALUES (?)')
      .run(grupoId).lastInsertRowid;

    return { id: cuentaId, grupo_id: grupoId };
  });
}

// Crea una subcuenta con nombre dentro de la mesa (ej. "Juan")
function crearSubcuenta(cuentaId, nombre) {
  return db
    .prepare('INSERT INTO subcuentas (cuenta_id, nombre) VALUES (?, ?)')
    .run(cuentaId, nombre).lastInsertRowid;
}

function obtenerCuenta(cuentaId) {
  const cuenta = db.prepare('SELECT * FROM cuentas WHERE id = ?').get(cuentaId);
  if (!cuenta) return null;

  const puntos = db
    .prepare(
      `SELECT ps.* FROM puntos_servicio ps
       JOIN grupo_puntos gp ON gp.punto_id = ps.id
       WHERE gp.grupo_id = ?`
    )
    .all(cuenta.grupo_id);

  const subcuentas = db
    .prepare('SELECT * FROM subcuentas WHERE cuenta_id = ? ORDER BY id')
    .all(cuentaId);

  const items = db
    .prepare(
      `SELECT ic.*, p.nombre AS plato_nombre, s.nombre AS subcuenta_nombre
       FROM items_cuenta ic
       JOIN platos p ON p.id = ic.plato_id
       LEFT JOIN subcuentas s ON s.id = ic.subcuenta_id
       WHERE ic.cuenta_id = ?
       ORDER BY ic.id`
    )
    .all(cuentaId);

  const pagos = db
    .prepare('SELECT * FROM pagos WHERE cuenta_id = ? ORDER BY id')
    .all(cuentaId);

  const saldoPendiente = items
    .filter((i) => i.estado === 'pendiente')
    .reduce((suma, i) => suma + i.precio_unitario * i.cantidad, 0);

  return { ...cuenta, puntos, subcuentas, items, pagos, saldoPendiente };
}

// Agrega un plato a la cuenta (o a la subcuenta de una persona), usando el precio
// del tamaño elegido (precioPlatoId), y descuenta el inventario según la receta
function agregarItem(cuentaId, precioPlatoId, cantidad, notas, subcuentaId) {
  const precioPlato = db
    .prepare(
      `SELECT pp.*, p.nombre AS plato_nombre
       FROM precios_plato pp JOIN platos p ON p.id = pp.plato_id
       WHERE pp.id = ?`
    )
    .get(precioPlatoId);
  if (!precioPlato) throw new Error('Precio de plato no encontrado');

  const itemId = db
    .prepare(
      `INSERT INTO items_cuenta (cuenta_id, subcuenta_id, plato_id, tamano, cantidad, precio_unitario, notas)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      cuentaId,
      subcuentaId || null,
      precioPlato.plato_id,
      precioPlato.tamano === 'único' ? null : precioPlato.tamano,
      cantidad,
      precioPlato.precio,
      notas || null
    ).lastInsertRowid;

  descontarInsumosPorPlato(precioPlato.plato_id, cantidad);

  return itemId;
}

// Registra un pago parcial o total: solo cubre los items indicados.
// metodos es un arreglo [{ metodo_pago, monto }, ...] que debe sumar el total de los items.
function pagarItems(cuentaId, itemIds, metodos) {
  return transaccion(() => {
    const placeholders = itemIds.map(() => '?').join(',');
    const items = db
      .prepare(
        `SELECT * FROM items_cuenta WHERE cuenta_id = ? AND id IN (${placeholders}) AND estado = 'pendiente'`
      )
      .all(cuentaId, ...itemIds);

    if (items.length === 0) throw new Error('No hay items pendientes para pagar');

    const montoTotal = items.reduce(
      (suma, i) => suma + i.precio_unitario * i.cantidad,
      0
    );

    const sumaMetodos = metodos.reduce((suma, m) => suma + m.monto, 0);
    // Tolerancia mínima solo por imprecisión de punto flotante, no por colones de menos
    if (Math.abs(sumaMetodos - montoTotal) > 0.5) {
      throw new Error(
        `Los montos ingresados (${sumaMetodos}) no coinciden con el total a pagar (${montoTotal})`
      );
    }

    const numeroFactura = siguienteNumeroFactura();
    const metodoResumen = metodos.length > 1 ? 'mixto' : metodos[0].metodo_pago;

    const pagoId = db
      .prepare(
        'INSERT INTO pagos (cuenta_id, monto_total, metodo_pago, numero_factura) VALUES (?, ?, ?, ?)'
      )
      .run(cuentaId, montoTotal, metodoResumen, numeroFactura).lastInsertRowid;

    const insertarMetodo = db.prepare(
      'INSERT INTO pagos_metodos (pago_id, metodo_pago, monto) VALUES (?, ?, ?)'
    );
    for (const m of metodos) insertarMetodo.run(pagoId, m.metodo_pago, m.monto);

    const insertarPagoItem = db.prepare(
      'INSERT INTO pagos_items (pago_id, item_id) VALUES (?, ?)'
    );
    const marcarPagado = db.prepare(
      "UPDATE items_cuenta SET estado = 'pagado' WHERE id = ?"
    );
    for (const item of items) {
      insertarPagoItem.run(pagoId, item.id);
      marcarPagado.run(item.id);
    }

    // Si ya no quedan items pendientes, se cierra la cuenta y se liberan las mesas
    const pendientes = db
      .prepare(
        "SELECT COUNT(*) AS n FROM items_cuenta WHERE cuenta_id = ? AND estado = 'pendiente'"
      )
      .get(cuentaId).n;

    if (pendientes === 0) {
      db.prepare(
        "UPDATE cuentas SET estado = 'cerrada', fecha_cierre = datetime('now') WHERE id = ?"
      ).run(cuentaId);

      const cuenta = db.prepare('SELECT * FROM cuentas WHERE id = ?').get(cuentaId);
      const puntos = db
        .prepare('SELECT punto_id FROM grupo_puntos WHERE grupo_id = ?')
        .all(cuenta.grupo_id);
      const liberar = db.prepare(
        "UPDATE puntos_servicio SET estado = 'libre' WHERE id = ?"
      );
      for (const p of puntos) liberar.run(p.punto_id);
      db.prepare('UPDATE grupos_mesa SET activo = 0 WHERE id = ?').run(
        cuenta.grupo_id
      );
    }

    return { pagoId, numeroFactura, montoTotal, cuentaCerrada: pendientes === 0 };
  });
}

function ajustarPrecioItem(itemId, precioNuevo, motivo) {
  const item = db.prepare('SELECT * FROM items_cuenta WHERE id = ?').get(itemId);
  if (!item) throw new Error('Item no encontrado');

  transaccion(() => {
    db.prepare(
      'INSERT INTO ajustes_precio (item_id, precio_anterior, precio_nuevo, motivo) VALUES (?, ?, ?, ?)'
    ).run(itemId, item.precio_unitario, precioNuevo, motivo);

    db.prepare('UPDATE items_cuenta SET precio_unitario = ? WHERE id = ?').run(
      precioNuevo,
      itemId
    );
  });
}

// Elimina una factura por error: los items vuelven a "pendiente" y, si la cuenta
// se había cerrado por ese pago, se reabre y las mesas vuelven a "ocupada".
function eliminarPago(numeroFactura) {
  return transaccion(() => {
    const pago = db
      .prepare('SELECT * FROM pagos WHERE numero_factura = ?')
      .get(numeroFactura);
    if (!pago) throw new Error('Factura no encontrada');
    if (pago.estado === 'anulada') {
      throw new Error(
        'Esta factura ya fue anulada formalmente y no se puede modificar así. Revisa el historial de anulaciones.'
      );
    }

    const itemIds = db
      .prepare('SELECT item_id FROM pagos_items WHERE pago_id = ?')
      .all(pago.id)
      .map((r) => r.item_id);

    const marcarPendiente = db.prepare(
      "UPDATE items_cuenta SET estado = 'pendiente' WHERE id = ?"
    );
    for (const itemId of itemIds) marcarPendiente.run(itemId);

    db.prepare('DELETE FROM pagos_items WHERE pago_id = ?').run(pago.id);
    db.prepare('DELETE FROM pagos_metodos WHERE pago_id = ?').run(pago.id);
    db.prepare('DELETE FROM pagos WHERE id = ?').run(pago.id);

    const cuenta = db.prepare('SELECT * FROM cuentas WHERE id = ?').get(pago.cuenta_id);
    if (cuenta && cuenta.estado === 'cerrada') {
      db.prepare(
        "UPDATE cuentas SET estado = 'abierta', fecha_cierre = NULL WHERE id = ?"
      ).run(cuenta.id);

      db.prepare('UPDATE grupos_mesa SET activo = 1 WHERE id = ?').run(cuenta.grupo_id);

      const puntos = db
        .prepare('SELECT punto_id FROM grupo_puntos WHERE grupo_id = ?')
        .all(cuenta.grupo_id);
      const reocupar = db.prepare(
        "UPDATE puntos_servicio SET estado = 'ocupada' WHERE id = ?"
      );
      for (const p of puntos) reocupar.run(p.punto_id);
    }

    return { cuentaId: pago.cuenta_id, itemsRevertidos: itemIds.length };
  });
}

// Quita un plato que todavía no se ha cobrado (el cliente cambió de opinión, por ejemplo).
// Solo funciona con items pendientes; devuelve el insumo al inventario porque nunca se cobró.
function quitarItem(itemId) {
  return transaccion(() => {
    const item = db.prepare('SELECT * FROM items_cuenta WHERE id = ?').get(itemId);
    if (!item) throw new Error('Item no encontrado');
    if (item.estado !== 'pendiente') {
      throw new Error('Solo se pueden quitar items que todavía no se han cobrado');
    }

    devolverInsumosPorPlato(item.plato_id, item.cantidad);

    db.prepare('DELETE FROM items_cuenta WHERE id = ?').run(itemId);
  });
}

module.exports = {
  abrirCuenta,
  obtenerCuenta,
  crearSubcuenta,
  agregarItem,
  pagarItems,
  ajustarPrecioItem,
  eliminarPago,
  quitarItem,
};
