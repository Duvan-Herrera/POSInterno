const { db: dbDefault, transaccion } = require('../db');

// Cada vez que se vende un plato, se descuentan los insumos de su receta y se
// suma al contador acumulado de "vendidas" (que solo sube, nunca baja con reabastecimientos).
// Acepta un "conn" opcional (db normal o el de una transaccion en curso).
async function descontarInsumosPorPlato(platoId, cantidadVendida, conn = dbDefault) {
  const receta = await conn.all('SELECT * FROM receta_insumo WHERE plato_id = $1', [platoId]);
  if (receta.length === 0) return;

  for (const linea of receta) {
    const cantidad = linea.cantidad_consumida * cantidadVendida;
    await conn.run(
      'UPDATE insumos SET stock_actual = stock_actual - $1, unidades_vendidas = unidades_vendidas + $1 WHERE id = $2',
      [cantidad, linea.insumo_id]
    );
  }
}

// Cuando se quita un item antes de cobrarlo o se anula sin haberse preparado,
// el insumo regresa al stock y se resta del contador de vendidas (nunca se vendió de verdad).
async function devolverInsumosPorPlato(platoId, cantidadDevuelta, conn = dbDefault) {
  const receta = await conn.all('SELECT * FROM receta_insumo WHERE plato_id = $1', [platoId]);
  if (receta.length === 0) return;

  for (const linea of receta) {
    const cantidad = linea.cantidad_consumida * cantidadDevuelta;
    await conn.run(
      `UPDATE insumos
       SET stock_actual = stock_actual + $1,
           unidades_vendidas = GREATEST(0, unidades_vendidas - $1)
       WHERE id = $2`,
      [cantidad, linea.insumo_id]
    );
  }
}

async function listarInsumosBajoMinimo() {
  return dbDefault.all(
    `SELECT i.*, p.nombre AS proveedor_nombre
     FROM insumos i
     LEFT JOIN proveedores p ON p.id = i.proveedor_id
     WHERE i.stock_actual <= i.stock_minimo
     ORDER BY i.categoria, i.nombre`
  );
}

async function ajustarStock(insumoId, cantidad) {
  await dbDefault.run('UPDATE insumos SET stock_actual = stock_actual + $1 WHERE id = $2', [
    cantidad,
    insumoId,
  ]);
}

// Rellena stock (llegó mercancía nueva). Fija un nuevo "stock inicial" de referencia
// y reinicia el contador de vendidas, para que Inicial/Vendidas/Queda vuelvan a cuadrar
// desde este momento. Guarda el reporte en el historial (con fecha) y lo devuelve.
async function rellenarStock(insumoId, cantidad) {
  return transaccion(async tx => {
    const insumo = await tx.get('SELECT * FROM insumos WHERE id = $1 FOR UPDATE', [insumoId]);
    if (!insumo) throw new Error('Producto no encontrado');
    if (insumo.bar_por_trago && !insumo.bar_rendimiento) throw new Error('Configura la botella antes de registrar entradas');
    if (insumo.bar_gestionado && !Number.isSafeInteger(cantidad)) throw new Error('Registra botellas o unidades enteras en cada entrada');

    const habia = insumo.stock_actual;
    const ahora = habia + cantidad;

    await tx.run(
      'UPDATE insumos SET stock_actual = $1, stock_inicial = $1, unidades_vendidas = 0, consumo_interno = 0 WHERE id = $2',
      [ahora, insumoId]
    );

    const rellenoId = (
      await tx.run(
        `INSERT INTO rellenos_stock (insumo_id, nombre_insumo, habia, se_agrego, ahora)
         VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [insumoId, insumo.nombre, habia, cantidad, ahora]
      )
    ).lastInsertRowid;

    return {
      rellenoId,
      nombre: insumo.nombre,
      categoria: insumo.categoria,
      unidad_medida: insumo.unidad_medida,
      habia,
      seAgrego: cantidad,
      ahora,
    };
  });
}

// Rellena varios productos a la vez (uno por cada fila con cantidad > 0 en el formulario).
// Devuelve el reporte de cada uno, para armar un solo correo con todo junto.
async function rellenarMultiple(rellenos) {
  const reportes = [];
  const entradas = rellenos.filter(r => r.cantidad > 0);
  // Validar el lote antes de sumar la primera fila para evitar reintentos parciales
  // por un producto del bar sin configurar.
  for (const r of entradas) {
    const insumo = await dbDefault.get('SELECT * FROM insumos WHERE id=$1', [r.insumo_id]);
    if (!insumo) throw new Error('Producto no encontrado');
    if (insumo.bar_por_trago && !insumo.bar_rendimiento) throw new Error('Configura la botella de ' + insumo.nombre);
    if (insumo.bar_gestionado && !Number.isSafeInteger(r.cantidad)) throw new Error('Registra botellas o unidades enteras para ' + insumo.nombre);
  }
  for (const r of entradas) {
    reportes.push(await rellenarStock(r.insumo_id, r.cantidad));
  }
  return reportes;
}

async function buscarRellenos({ desde, hasta, texto }) {
  let sql = 'SELECT * FROM rellenos_stock WHERE 1=1';
  const params = [];
  if (desde) {
    params.push(desde);
    sql += ` AND fecha >= $${params.length}`;
  }
  if (hasta) {
    params.push(hasta);
    sql += ` AND fecha <= $${params.length}`;
  }
  if (texto) {
    params.push(`%${texto}%`);
    sql += ` AND nombre_insumo ILIKE $${params.length}`;
  }
  sql += ' ORDER BY fecha DESC LIMIT 200';
  return dbDefault.all(sql, params);
}

async function marcarCorreoRelleno(rellenoId, exito, error) {
  await dbDefault.run('UPDATE rellenos_stock SET correo_enviado = $1, correo_error = $2 WHERE id = $3', [
    exito ? 1 : 0,
    error || null,
    rellenoId,
  ]);
}

// Junta TODOS los rellenos de hoy en un solo registro por producto, aunque se hayan
// hecho en varias veces (por ejemplo 2 cervezas en la mañana y 1 más en la tarde).
// "Había" es el primero del día, "se agregó" es la suma, "ahora hay" es el último.
async function obtenerRellenosDeHoy() {
  return dbDefault.all(
    `SELECT
       r.insumo_id,
       r.nombre_insumo AS nombre,
       i.categoria,
       i.unidad_medida,
       (SELECT habia FROM rellenos_stock d
        WHERE d.insumo_id = r.insumo_id AND (d.fecha::timestamp)::date = (NOW() AT TIME ZONE 'America/Costa_Rica')::date
        ORDER BY d.fecha ASC, d.id ASC LIMIT 1) AS habia,
       SUM(r.se_agrego) AS "seAgrego",
       (SELECT ahora FROM rellenos_stock d
        WHERE d.insumo_id = r.insumo_id AND (d.fecha::timestamp)::date = (NOW() AT TIME ZONE 'America/Costa_Rica')::date
        ORDER BY d.fecha DESC, d.id DESC LIMIT 1) AS ahora
     FROM rellenos_stock r
     JOIN insumos i ON i.id = r.insumo_id
     WHERE (r.fecha::timestamp)::date = (NOW() AT TIME ZONE 'America/Costa_Rica')::date
     GROUP BY r.insumo_id, r.nombre_insumo, i.categoria, i.unidad_medida
     ORDER BY i.categoria, r.nombre_insumo`
  );
}

// Consumo interno (ej. el dueño se toma unas gaseosas): descuenta el stock real,
// pero a propósito NO toca unidades_vendidas — esto nunca fue una venta.
async function registrarConsumoInterno(insumoId, cantidad, motivo) {
  const insumo = await dbDefault.get('SELECT * FROM insumos WHERE id = $1', [insumoId]);
  if (!insumo) throw new Error('Producto no encontrado');

  await dbDefault.run(
    'UPDATE insumos SET stock_actual = stock_actual - $1, consumo_interno = consumo_interno + $1 WHERE id = $2',
    [cantidad, insumoId]
  );

  await dbDefault.run(
    `INSERT INTO consumos_internos (insumo_id, nombre_insumo, cantidad, motivo)
     VALUES ($1,$2,$3,$4)`,
    [insumoId, insumo.nombre, cantidad, motivo || 'Consumo del dueño']
  );

  const stockNuevo = insumo.stock_actual - cantidad;
  return { nombre: insumo.nombre, cantidad, stockAnterior: insumo.stock_actual, stockNuevo };
}

// Registra en una sola transacción todos los consumos internos indicados desde
// las filas de existencias. El stock nunca se vuelve negativo por este flujo.
async function registrarConsumoInternoMultiple(consumos, motivo) {
  if (!Array.isArray(consumos) || consumos.length === 0 || consumos.length > 200) {
    throw new Error('Selecciona entre 1 y 200 productos');
  }
  if (typeof motivo !== 'string' || motivo.length > 200) {
    throw new Error('El motivo no puede superar 200 caracteres');
  }
  const ids = new Set();
  for (const item of consumos) {
    if (!item || !Number.isSafeInteger(item.insumo_id) || item.insumo_id <= 0 ||
        typeof item.cantidad !== 'number' || !Number.isFinite(item.cantidad) ||
        item.cantidad <= 0 || item.cantidad > 1000000) {
      throw new Error('Revisa los productos y las cantidades');
    }
    if (ids.has(item.insumo_id)) throw new Error('No repitas el mismo producto');
    ids.add(item.insumo_id);
  }

  return transaccion(async tx => {
    const reportes = [];
    // Bloqueo ordenado: evita conflictos si dos tablets registran consumo a la vez.
    for (const item of [...consumos].sort((a, b) => a.insumo_id - b.insumo_id)) {
      const insumo = await tx.get(
        'SELECT * FROM insumos WHERE id = $1 AND activo = 1 FOR UPDATE',
        [item.insumo_id]
      );
      if (!insumo) throw new Error('Producto no encontrado en inventario');
      if (insumo.bar_gestionado && !Number.isSafeInteger(item.cantidad)) {
        throw new Error(`Indica unidades o botellas enteras para ${insumo.nombre}`);
      }
      if (Number(insumo.stock_actual) < item.cantidad) {
        throw new Error(`No hay suficientes existencias de ${insumo.nombre}`);
      }
      await tx.run(
        `UPDATE insumos SET stock_actual = stock_actual - $1,
         consumo_interno = consumo_interno + $1 WHERE id = $2`,
        [item.cantidad, item.insumo_id]
      );
      await tx.run(
        `INSERT INTO consumos_internos (insumo_id, nombre_insumo, cantidad, motivo)
         VALUES ($1,$2,$3,$4)`,
        [item.insumo_id, insumo.nombre, item.cantidad, motivo.trim() || 'Consumo interno']
      );
      reportes.push({
        nombre: insumo.nombre, cantidad: item.cantidad,
        stockAnterior: Number(insumo.stock_actual),
        stockNuevo: Number(insumo.stock_actual) - item.cantidad,
      });
    }
    return reportes;
  });
}

async function buscarConsumosInternos({ desde, hasta, texto }) {
  let sql = 'SELECT * FROM consumos_internos WHERE 1=1';
  const params = [];
  if (desde) {
    params.push(desde);
    sql += ` AND fecha >= $${params.length}`;
  }
  if (hasta) {
    params.push(hasta);
    sql += ` AND fecha <= $${params.length}`;
  }
  if (texto) {
    params.push(`%${texto}%`);
    sql += ` AND nombre_insumo ILIKE $${params.length}`;
  }
  sql += ' ORDER BY fecha DESC LIMIT 200';
  return dbDefault.all(sql, params);
}

module.exports = {
  descontarInsumosPorPlato,
  devolverInsumosPorPlato,
  listarInsumosBajoMinimo,
  ajustarStock,
  rellenarStock,
  rellenarMultiple,
  buscarRellenos,
  marcarCorreoRelleno,
  obtenerRellenosDeHoy,
  registrarConsumoInterno,
  registrarConsumoInternoMultiple,
  buscarConsumosInternos,
};
