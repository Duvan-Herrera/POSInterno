const { db, transaccion } = require('../db');
const { descontarInsumosPorPlato, devolverInsumosPorPlato } = require('./inventarioService');

// Número de factura consecutivo simple: 0001, 0002, 0003...
async function siguienteNumeroFactura(tx) {
  const fila = await tx.get(
    "SELECT MAX(CAST(numero_factura AS INTEGER)) AS n FROM pagos WHERE numero_factura ~ '^[0-9]+$'"
  );
  return String((fila.n || 0) + 1).padStart(4, '0');
}

// Abre una cuenta para uno o varios puntos de servicio (mesas unidas o no)
async function abrirCuenta(puntoIds) {
  return transaccion(async (tx) => {
    const grupoId = (await tx.run('INSERT INTO grupos_mesa DEFAULT VALUES RETURNING id'))
      .lastInsertRowid;

    for (const puntoId of puntoIds) {
      await tx.run('INSERT INTO grupo_puntos (grupo_id, punto_id) VALUES ($1,$2)', [grupoId, puntoId]);
      await tx.run("UPDATE puntos_servicio SET estado = 'ocupada' WHERE id = $1", [puntoId]);
    }

    const cuentaId = (
      await tx.run('INSERT INTO cuentas (grupo_id) VALUES ($1) RETURNING id', [grupoId])
    ).lastInsertRowid;

    return { id: cuentaId, grupo_id: grupoId };
  });
}

// Crea una subcuenta con nombre dentro de la mesa (ej. "Juan")
async function crearSubcuenta(cuentaId, nombre) {
  return (
    await db.run('INSERT INTO subcuentas (cuenta_id, nombre) VALUES ($1,$2) RETURNING id', [
      cuentaId,
      nombre,
    ])
  ).lastInsertRowid;
}

async function obtenerCuenta(cuentaId) {
  const cuenta = await db.get('SELECT * FROM cuentas WHERE id = $1', [cuentaId]);
  if (!cuenta) return null;

  const puntos = await db.all(
    `SELECT ps.* FROM puntos_servicio ps
     JOIN grupo_puntos gp ON gp.punto_id = ps.id
     WHERE gp.grupo_id = $1`,
    [cuenta.grupo_id]
  );

  const subcuentas = await db.all('SELECT * FROM subcuentas WHERE cuenta_id = $1 ORDER BY id', [
    cuentaId,
  ]);

  const items = await db.all(
    `SELECT ic.*, p.nombre AS plato_nombre, s.nombre AS subcuenta_nombre
     FROM items_cuenta ic
     JOIN platos p ON p.id = ic.plato_id
     LEFT JOIN subcuentas s ON s.id = ic.subcuenta_id
     WHERE ic.cuenta_id = $1
     ORDER BY ic.id`,
    [cuentaId]
  );

  const pagos = await db.all('SELECT * FROM pagos WHERE cuenta_id = $1 ORDER BY id', [cuentaId]);

  const saldoPendiente = items
    .filter((i) => i.estado === 'pendiente')
    .reduce((suma, i) => suma + i.precio_unitario * i.cantidad, 0);

  return { ...cuenta, puntos, subcuentas, items, pagos, saldoPendiente };
}

// Agrega un plato a la cuenta (o a la subcuenta de una persona), usando el precio
// del tamaño elegido (precioPlatoId), y descuenta el inventario según la receta
async function agregarItem(cuentaId, precioPlatoId, cantidad, notas, subcuentaId) {
  const precioPlato = await db.get(
    `SELECT pp.*, p.nombre AS plato_nombre
     FROM precios_plato pp JOIN platos p ON p.id = pp.plato_id
     WHERE pp.id = $1`,
    [precioPlatoId]
  );
  if (!precioPlato) throw new Error('Precio de plato no encontrado');

  const itemId = (
    await db.run(
      `INSERT INTO items_cuenta (cuenta_id, subcuenta_id, plato_id, tamano, cantidad, precio_unitario, notas)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [
        cuentaId,
        subcuentaId || null,
        precioPlato.plato_id,
        precioPlato.tamano === 'único' ? null : precioPlato.tamano,
        cantidad,
        precioPlato.precio,
        notas || null,
      ]
    )
  ).lastInsertRowid;

  await descontarInsumosPorPlato(precioPlato.plato_id, cantidad);

  return itemId;
}

// Registra un pago parcial o total: solo cubre los items indicados.
// metodos es un arreglo [{ metodo_pago, monto }, ...] que debe sumar el total de los items.
async function pagarItems(cuentaId, itemIds, metodos) {
  return transaccion(async (tx) => {
    const placeholders = itemIds.map((_, i) => `$${i + 2}`).join(',');
    const items = await tx.all(
      `SELECT * FROM items_cuenta WHERE cuenta_id = $1 AND id IN (${placeholders}) AND estado = 'pendiente'`,
      [cuentaId, ...itemIds]
    );

    if (items.length === 0) throw new Error('No hay items pendientes para pagar');

    const montoTotal = items.reduce((suma, i) => suma + i.precio_unitario * i.cantidad, 0);

    const sumaMetodos = metodos.reduce((suma, m) => suma + m.monto, 0);
    // Tolerancia mínima solo por imprecisión de punto flotante, no por colones de menos
    if (Math.abs(sumaMetodos - montoTotal) > 0.5) {
      throw new Error(
        `Los montos ingresados (${sumaMetodos}) no coinciden con el total a pagar (${montoTotal})`
      );
    }

    const numeroFactura = await siguienteNumeroFactura(tx);
    const metodoResumen = metodos.length > 1 ? 'mixto' : metodos[0].metodo_pago;

    const pagoId = (
      await tx.run(
        'INSERT INTO pagos (cuenta_id, monto_total, metodo_pago, numero_factura) VALUES ($1,$2,$3,$4) RETURNING id',
        [cuentaId, montoTotal, metodoResumen, numeroFactura]
      )
    ).lastInsertRowid;

    for (const m of metodos) {
      await tx.run('INSERT INTO pagos_metodos (pago_id, metodo_pago, monto) VALUES ($1,$2,$3)', [
        pagoId,
        m.metodo_pago,
        m.monto,
      ]);
    }

    for (const item of items) {
      await tx.run('INSERT INTO pagos_items (pago_id, item_id) VALUES ($1,$2)', [pagoId, item.id]);
      await tx.run("UPDATE items_cuenta SET estado = 'pagado' WHERE id = $1", [item.id]);
    }

    // Si ya no quedan items pendientes, se cierra la cuenta y se liberan las mesas
    const pendientesFila = await tx.get(
      "SELECT COUNT(*) AS n FROM items_cuenta WHERE cuenta_id = $1 AND estado = 'pendiente'",
      [cuentaId]
    );
    const pendientes = Number(pendientesFila.n);

    if (pendientes === 0) {
      await tx.run(
        "UPDATE cuentas SET estado = 'cerrada', fecha_cierre = TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS') WHERE id = $1",
        [cuentaId]
      );

      const cuenta = await tx.get('SELECT * FROM cuentas WHERE id = $1', [cuentaId]);
      const puntos = await tx.all('SELECT punto_id FROM grupo_puntos WHERE grupo_id = $1', [
        cuenta.grupo_id,
      ]);
      for (const p of puntos) {
        await tx.run("UPDATE puntos_servicio SET estado = 'libre' WHERE id = $1", [p.punto_id]);
      }
      await tx.run('UPDATE grupos_mesa SET activo = 0 WHERE id = $1', [cuenta.grupo_id]);
    }

    return { pagoId, numeroFactura, montoTotal, cuentaCerrada: pendientes === 0 };
  });
}

async function ajustarPrecioItem(itemId, precioNuevo, motivo) {
  const item = await db.get('SELECT * FROM items_cuenta WHERE id = $1', [itemId]);
  if (!item) throw new Error('Item no encontrado');

  await transaccion(async (tx) => {
    await tx.run(
      'INSERT INTO ajustes_precio (item_id, precio_anterior, precio_nuevo, motivo) VALUES ($1,$2,$3,$4)',
      [itemId, item.precio_unitario, precioNuevo, motivo]
    );

    await tx.run('UPDATE items_cuenta SET precio_unitario = $1 WHERE id = $2', [precioNuevo, itemId]);
  });
}

// Elimina una factura por error: los items vuelven a "pendiente" y, si la cuenta
// se había cerrado por ese pago, se reabre y las mesas vuelven a "ocupada".
async function eliminarPago(numeroFactura) {
  return transaccion(async (tx) => {
    const pago = await tx.get('SELECT * FROM pagos WHERE numero_factura = $1', [numeroFactura]);
    if (!pago) throw new Error('Factura no encontrada');
    if (pago.estado === 'anulada') {
      throw new Error(
        'Esta factura ya fue anulada formalmente y no se puede modificar así. Revisa el historial de anulaciones.'
      );
    }

    const itemIdsFilas = await tx.all('SELECT item_id FROM pagos_items WHERE pago_id = $1', [
      pago.id,
    ]);
    const itemIds = itemIdsFilas.map((r) => r.item_id);

    for (const itemId of itemIds) {
      await tx.run("UPDATE items_cuenta SET estado = 'pendiente' WHERE id = $1", [itemId]);
    }

    await tx.run('DELETE FROM pagos_items WHERE pago_id = $1', [pago.id]);
    await tx.run('DELETE FROM pagos_metodos WHERE pago_id = $1', [pago.id]);
    await tx.run('DELETE FROM pagos WHERE id = $1', [pago.id]);

    const cuenta = await tx.get('SELECT * FROM cuentas WHERE id = $1', [pago.cuenta_id]);
    if (cuenta && cuenta.estado === 'cerrada') {
      await tx.run("UPDATE cuentas SET estado = 'abierta', fecha_cierre = NULL WHERE id = $1", [
        cuenta.id,
      ]);

      await tx.run('UPDATE grupos_mesa SET activo = 1 WHERE id = $1', [cuenta.grupo_id]);

      const puntos = await tx.all('SELECT punto_id FROM grupo_puntos WHERE grupo_id = $1', [
        cuenta.grupo_id,
      ]);
      for (const p of puntos) {
        await tx.run("UPDATE puntos_servicio SET estado = 'ocupada' WHERE id = $1", [p.punto_id]);
      }
    }

    return { cuentaId: pago.cuenta_id, itemsRevertidos: itemIds.length };
  });
}

// Quita un plato que todavía no se ha cobrado (el cliente cambió de opinión, por ejemplo).
// Solo funciona con items pendientes; devuelve el insumo al inventario porque nunca se cobró.
async function quitarItem(itemId) {
  return transaccion(async (tx) => {
    const item = await tx.get('SELECT * FROM items_cuenta WHERE id = $1', [itemId]);
    if (!item) throw new Error('Item no encontrado');
    if (item.estado !== 'pendiente') {
      throw new Error('Solo se pueden quitar items que todavía no se han cobrado');
    }

    await devolverInsumosPorPlato(item.plato_id, item.cantidad, tx);

    await tx.run('DELETE FROM items_cuenta WHERE id = $1', [itemId]);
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
