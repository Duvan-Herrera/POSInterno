const { vaACocina } = require('./comandasService');
const { descontarBar, devolverBar } = require('./stockBar');
const { db, transaccion } = require('../db');
const { descontarInsumosPorPlato, devolverInsumosPorPlato } = require('./inventarioService');
const { createHash } = require('node:crypto');
const { restaurante } = require('../configRestaurante');

function huellaPago(cuentaId, itemIds, metodos) {
  return createHash('sha256').update(JSON.stringify({
    cuentaId,
    itemIds: itemIds.map(Number).sort((a, b) => a - b),
    metodos: metodos.map((m) => [m.metodo_pago, m.monto]).sort((a, b) =>
      JSON.stringify(a).localeCompare(JSON.stringify(b))),
  })).digest('hex');
}

// Identificador interno: AAAAMMDD-0001. El número es único por base/restaurante,
// y el bloqueo transaccional impide que dos meseros reciban el mismo consecutivo.
async function siguienteNumeroFactura(tx) {
  await tx.run('SELECT pg_advisory_xact_lock(7319842)');
  const fecha = (await tx.get("SELECT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica','YYYYMMDD') AS fecha")).fecha;
  const fila = await tx.get(
    "SELECT MAX(CAST(RIGHT(numero_factura, 4) AS INTEGER)) AS n FROM pagos WHERE numero_factura LIKE $1 AND numero_factura ~ '^[0-9]{8}-[0-9]{4}$'",
    [`${fecha}-%`]
  );
  const numero = Number(fila.n || 0) + 1;
  if (numero > 9999) throw new Error('Se alcanzó el límite diario de comprobantes');
  return `${fecha}-${String(numero).padStart(4, '0')}`;
}

// Abre una cuenta para uno o varios puntos de servicio (mesas unidas o no)
async function abrirCuenta(puntoIds) {
  if (!Array.isArray(puntoIds) || puntoIds.length === 0 ||
      puntoIds.length > 20 || new Set(puntoIds.map(Number)).size !== puntoIds.length ||
      puntoIds.some((id) => !Number.isSafeInteger(Number(id)) || Number(id) <= 0)) {
    throw new Error('Selecciona mesas válidas, sin repetirlas');
  }
  return transaccion(async (tx) => {
    // Bloquear las mesas en orden evita que dos meseros abran cuentas distintas
    // simultáneamente sobre el mismo puesto de servicio.
    const ids = puntoIds.map(Number).sort((a, b) => a - b);
    const puntos = await tx.all('SELECT id FROM puntos_servicio WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE', [ids]);
    if (puntos.length !== ids.length) throw new Error('Una de las mesas no existe');
    const ocupadas = await tx.all(
      `SELECT gp.punto_id, c.id AS cuenta_id FROM grupo_puntos gp
       JOIN cuentas c ON c.grupo_id = gp.grupo_id
       WHERE gp.punto_id = ANY($1::int[]) AND c.estado = 'abierta'`, [ids]
    );
    if (ocupadas.length) throw new Error('Una mesa ya tiene una cuenta abierta');
    const grupoId = (await tx.run('INSERT INTO grupos_mesa DEFAULT VALUES RETURNING id'))
      .lastInsertRowid;

    for (const puntoId of ids) {
      await tx.run('INSERT INTO grupo_puntos (grupo_id, punto_id) VALUES ($1,$2)', [grupoId, puntoId]);
      await tx.run("UPDATE puntos_servicio SET estado = 'ocupada' WHERE id = $1", [puntoId]);
    }

    const cuentaId = (
      await tx.run('INSERT INTO cuentas (grupo_id) VALUES ($1) RETURNING id', [grupoId])
    ).lastInsertRowid;

    return { id: cuentaId, grupo_id: grupoId };
  });
}

// Cerrar una cuenta creada al abrir una mesa cuando no se hizo ninguna operación.
// Nunca borrar historial, pedidos ni pagos; una mesa real permanece ocupada.
async function cerrarCuentaVacia(cuentaId) {
  return transaccion(async (tx) => {
    const cuenta = await tx.get('SELECT id, grupo_id, estado FROM cuentas WHERE id = $1 FOR UPDATE', [cuentaId]);
    if (!cuenta) throw new Error('Cuenta no encontrada');
    if (cuenta.estado !== 'abierta') return { cerrada: false };
    const uso = await tx.get(`SELECT
      (SELECT COUNT(*) FROM items_cuenta WHERE cuenta_id = $1) AS items,
      (SELECT COUNT(*) FROM subcuentas WHERE cuenta_id = $1) AS personas,
      (SELECT COUNT(*) FROM pagos WHERE cuenta_id = $1) AS pagos`, [cuentaId]);
    if (Number(uso.items) || Number(uso.personas) || Number(uso.pagos)) return { cerrada: false };
    await tx.run("UPDATE cuentas SET estado='cerrada', fecha_cierre=TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica','YYYY-MM-DD HH24:MI:SS') WHERE id=$1", [cuentaId]);
    const puntos = await tx.all('SELECT punto_id FROM grupo_puntos WHERE grupo_id = $1', [cuenta.grupo_id]);
    for (const punto of puntos) {
      const otra = await tx.get(`SELECT c.id FROM grupo_puntos gp JOIN cuentas c ON c.grupo_id=gp.grupo_id
         WHERE gp.punto_id=$1 AND c.estado='abierta' LIMIT 1`, [punto.punto_id]);
      if (!otra) await tx.run("UPDATE puntos_servicio SET estado='libre' WHERE id=$1", [punto.punto_id]);
    }
    await tx.run('UPDATE grupos_mesa SET activo=0 WHERE id=$1', [cuenta.grupo_id]);
    return { cerrada: true };
  });
}

// Crea una subcuenta con nombre dentro de la mesa (ej. "Juan")
async function crearSubcuenta(cuentaId, nombre) {
  return transaccion(async (tx) => {
    const cuenta = await tx.get('SELECT estado FROM cuentas WHERE id=$1 FOR UPDATE', [cuentaId]);
    if (!cuenta || cuenta.estado !== 'abierta') throw new Error('La cuenta no está abierta');
    return (await tx.run('INSERT INTO subcuentas (cuenta_id, nombre) VALUES ($1,$2) RETURNING id', [
      cuentaId, nombre,
    ])).lastInsertRowid;
  });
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
    `SELECT ic.*, p.nombre AS plato_nombre, cat.nombre AS categoria_nombre, s.nombre AS subcuenta_nombre
     FROM items_cuenta ic
     JOIN platos p ON p.id = ic.plato_id
     JOIN categorias cat ON cat.id = p.categoria_id
     LEFT JOIN subcuentas s ON s.id = ic.subcuenta_id
     WHERE ic.cuenta_id = $1
     ORDER BY ic.id`,
    [cuentaId]
  );

  const pagos = await db.all('SELECT * FROM pagos WHERE cuenta_id = $1 ORDER BY id', [cuentaId]);

  const saldoPendiente = items
    .filter((i) => i.estado === 'pendiente')
    .reduce((suma, i) => suma + i.precio_unitario * i.cantidad, 0);

  return { ...cuenta, puntos, subcuentas, items: items.map(i => ({...i, va_a_cocina:vaACocina(i)})), pagos, saldoPendiente };
}

// Agrega un plato a la cuenta (o a la subcuenta de una persona), usando el precio
// del tamaño elegido (precioPlatoId), y descuenta el inventario según la receta
function errorPedido(mensaje, status = 409) {
  return Object.assign(new Error(mensaje), { pedidoStatus: status });
}

async function agregarItem(cuentaId, precioPlatoId, cantidad, notas, subcuentaId, operacion = null) {
  cantidad = Number(cantidad);
  if (!Number.isSafeInteger(cantidad) || cantidad <= 0 || cantidad > 1000) {
    throw errorPedido('Cantidad inválida', 400);
  }
  const huella = operacion && createHash('sha256').update(JSON.stringify([
    cuentaId, precioPlatoId, cantidad, subcuentaId, notas || null,
    operacion.usuario, operacion.precio, operacion.apertura,
  ])).digest('hex');

  return transaccion(async (tx) => {
    if (operacion) {
      await tx.run('SELECT pg_advisory_xact_lock(381207, hashtext($1))', [operacion.id]);
      const previa = await tx.get('SELECT item_id, huella FROM operaciones_pedido WHERE id=$1', [operacion.id]);
      if (previa) {
        if (previa.huella !== huella) throw errorPedido('El identificador pertenece a otro pedido');
        return previa.item_id;
      }
    }
    const cuenta = await tx.get('SELECT estado, fecha_apertura FROM cuentas WHERE id = $1 FOR UPDATE', [cuentaId]);
    if (!cuenta || cuenta.estado !== 'abierta') throw errorPedido('La cuenta no está abierta');
    if (operacion && cuenta?.fecha_apertura !== operacion.apertura) throw errorPedido('Esta mesa ya no corresponde a la cuenta guardada');
    const precioPlato = await tx.get(
      `SELECT pp.*, p.nombre AS plato_nombre
       FROM precios_plato pp JOIN platos p ON p.id = pp.plato_id
       WHERE pp.id = $1 AND pp.disponible=1 AND p.disponible=1`,
      [precioPlatoId]
    );
    if (!precioPlato) throw errorPedido('El producto o la presentación ya no está disponible');
    if (operacion && Number(precioPlato.precio) !== operacion.precio) throw errorPedido('El precio cambió desde que se preparó la mesa');
    if (subcuentaId) {
      const subcuenta = await tx.get('SELECT id FROM subcuentas WHERE id = $1 AND cuenta_id = $2', [subcuentaId, cuentaId]);
      if (!subcuenta) throw errorPedido('La persona no pertenece a esta cuenta');
    }
    let consumoBar = null;
    if (restaurante.inventario && precioPlato.insumo_bar_id) {
      try {
        consumoBar = await descontarBar(tx, precioPlato.insumo_bar_id, precioPlato.modo_bar, cantidad);
      } catch (err) {
        if (!err.code && /^(Stock insuficiente|Configura|Insumo|Esta bebida)/i.test(err.message)) throw errorPedido(err.message);
        throw err;
      }
    }
    const itemId = (
    await tx.run(
      `INSERT INTO items_cuenta (cuenta_id, subcuenta_id, plato_id, tamano, cantidad, precio_unitario, notas, insumo_bar_id, consumo_bar)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [
        cuentaId,
        subcuentaId || null,
        precioPlato.plato_id,
        precioPlato.tamano === 'único' ? null : precioPlato.tamano,
        cantidad,
        precioPlato.precio,
        notas || null,
        restaurante.inventario ? precioPlato.insumo_bar_id || null : null,
        consumoBar,
      ]
    )
  ).lastInsertRowid;

    if (restaurante.inventario && !precioPlato.insumo_bar_id) await descontarInsumosPorPlato(precioPlato.plato_id, cantidad, tx);
    if (operacion) await tx.run('INSERT INTO operaciones_pedido (id, huella, item_id) VALUES ($1,$2,$3)',
      [operacion.id, huella, itemId]);
    return itemId;
  });
}

// Registra un pago parcial o total: solo cubre los items indicados.
// metodos es un arreglo [{ metodo_pago, monto }, ...] que debe sumar el total de los items.
async function pagarItems(cuentaId, itemIds, metodos, operacionId) {
  if (!Array.isArray(itemIds) || itemIds.length === 0 ||
      itemIds.some((id) => !Number.isSafeInteger(Number(id))) ||
      new Set(itemIds.map(Number)).size !== itemIds.length ||
      !Array.isArray(metodos) || metodos.length === 0 ||
      metodos.some((m) => !m || !['efectivo', 'tarjeta', 'sinpe'].includes(m.metodo_pago) ||
        typeof m.monto !== 'number' || !Number.isFinite(m.monto) || m.monto <= 0)) {
    throw new Error('Los ítems o métodos de pago son inválidos');
  }
  if (typeof operacionId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(operacionId)) {
    throw new Error('Falta el identificador único de la operación de cobro');
  }
  const huella = huellaPago(cuentaId, itemIds, metodos);
  return transaccion(async (tx) => {
    const cuenta = await tx.get('SELECT estado FROM cuentas WHERE id = $1 FOR UPDATE', [cuentaId]);
    // Reintento del MISMO cobro después de perder la respuesta de red.
    // El bloqueo de la cuenta impide que dos cobros simultáneos la adelanten.
    const anterior = await tx.get(
      'SELECT id, cuenta_id, numero_factura, monto_total, operacion_hash FROM pagos WHERE operacion_id=$1',
      [operacionId]
    );
    if (anterior) {
      if (anterior.cuenta_id !== cuentaId || anterior.operacion_hash !== huella) {
        throw new Error('Este identificador ya se utilizó para otro cobro');
      }
      return { pagoId: anterior.id, numeroFactura: anterior.numero_factura,
        montoTotal: anterior.monto_total, cuentaCerrada: cuenta?.estado === 'cerrada', repetido: true };
    }
    if (!cuenta || cuenta.estado !== 'abierta') throw new Error('La cuenta no está abierta');
    const placeholders = itemIds.map((_, i) => `$${i + 2}`).join(',');
    const items = await tx.all(
      `SELECT * FROM items_cuenta WHERE cuenta_id = $1 AND id IN (${placeholders}) AND estado = 'pendiente' FOR UPDATE`,
      [cuentaId, ...itemIds]
    );

    if (items.length !== itemIds.length) throw new Error('Hay ítems inexistentes, repetidos o ya cobrados');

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
        'INSERT INTO pagos (cuenta_id, monto_total, metodo_pago, numero_factura, operacion_id, operacion_hash) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
        [cuentaId, montoTotal, metodoResumen, numeroFactura, operacionId, huella]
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
  if (!Number.isFinite(Number(precioNuevo)) || Number(precioNuevo) <= 0 || !String(motivo || '').trim()) {
    throw new Error('Precio positivo y motivo son obligatorios');
  }
  await transaccion(async (tx) => {
    const idCuenta = await tx.get('SELECT cuenta_id FROM items_cuenta WHERE id=$1', [itemId]);
    if (!idCuenta) throw new Error('Item no encontrado');
    const cuenta = await tx.get('SELECT estado FROM cuentas WHERE id=$1 FOR UPDATE', [idCuenta.cuenta_id]);
    if (!cuenta || cuenta.estado !== 'abierta') throw new Error('La cuenta ya no está abierta');
    const item = await tx.get('SELECT * FROM items_cuenta WHERE id = $1 FOR UPDATE', [itemId]);
    if (!item || item.estado !== 'pendiente') throw new Error('Solo se puede ajustar un ítem pendiente');
    await tx.run(
      'INSERT INTO ajustes_precio (item_id, precio_anterior, precio_nuevo, motivo) VALUES ($1,$2,$3,$4)',
      [itemId, item.precio_unitario, precioNuevo, motivo]
    );

    await tx.run('UPDATE items_cuenta SET precio_unitario = $1 WHERE id = $2', [precioNuevo, itemId]);
  });
}

// Quita un plato que todavía no se ha cobrado (el cliente cambió de opinión, por ejemplo).
// Solo funciona con items pendientes; devuelve el insumo al inventario porque nunca se cobró.
async function quitarItem(itemId) {
  return transaccion(async (tx) => {
    const idCuenta = await tx.get('SELECT cuenta_id FROM items_cuenta WHERE id=$1', [itemId]);
    if (!idCuenta) throw new Error('Item no encontrado');
    const cuenta = await tx.get('SELECT estado FROM cuentas WHERE id=$1 FOR UPDATE', [idCuenta.cuenta_id]);
    if (!cuenta || cuenta.estado !== 'abierta') throw new Error('La cuenta ya no está abierta');
    const item = await tx.get('SELECT * FROM items_cuenta WHERE id = $1 FOR UPDATE', [itemId]);
    if (!item) throw new Error('Item no encontrado');
    if (item.estado !== 'pendiente') {
      throw new Error('Solo se pueden quitar items que todavía no se han cobrado');
    }

    if (restaurante.inventario && item.insumo_bar_id) await devolverBar(tx, item);
    else if (restaurante.inventario) await devolverInsumosPorPlato(item.plato_id, item.cantidad, tx);

    await tx.run('DELETE FROM items_cuenta WHERE id = $1', [itemId]);
  });
}

module.exports = {
  abrirCuenta,
  cerrarCuentaVacia,
  obtenerCuenta,
  crearSubcuenta,
  agregarItem,
  pagarItems,
  ajustarPrecioItem,
  quitarItem,
};
