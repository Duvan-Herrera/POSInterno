const { db } = require('../db');

// Cada vez que se vende un plato, se descuentan los insumos de su receta y se
// suma al contador acumulado de "vendidas" (que solo sube, nunca baja con reabastecimientos).
function descontarInsumosPorPlato(platoId, cantidadVendida) {
  const receta = db
    .prepare('SELECT * FROM receta_insumo WHERE plato_id = ?')
    .all(platoId);

  if (receta.length === 0) return;

  const actualizarStock = db.prepare(
    'UPDATE insumos SET stock_actual = stock_actual - ?, unidades_vendidas = unidades_vendidas + ? WHERE id = ?'
  );

  for (const linea of receta) {
    const cantidad = linea.cantidad_consumida * cantidadVendida;
    actualizarStock.run(cantidad, cantidad, linea.insumo_id);
  }
}

// Cuando se quita un item antes de cobrarlo o se anula sin haberse preparado,
// el insumo regresa al stock y se resta del contador de vendidas (nunca se vendió de verdad).
function devolverInsumosPorPlato(platoId, cantidadDevuelta) {
  const receta = db
    .prepare('SELECT * FROM receta_insumo WHERE plato_id = ?')
    .all(platoId);

  if (receta.length === 0) return;

  const actualizarStock = db.prepare(
    'UPDATE insumos SET stock_actual = stock_actual + ?, unidades_vendidas = MAX(0, unidades_vendidas - ?) WHERE id = ?'
  );

  for (const linea of receta) {
    const cantidad = linea.cantidad_consumida * cantidadDevuelta;
    actualizarStock.run(cantidad, cantidad, linea.insumo_id);
  }
}

function listarInsumosBajoMinimo() {
  return db
    .prepare(
      `SELECT i.*, p.nombre AS proveedor_nombre
       FROM insumos i
       LEFT JOIN proveedores p ON p.id = i.proveedor_id
       WHERE i.stock_actual <= i.stock_minimo
       ORDER BY i.categoria, i.nombre`
    )
    .all();
}

function ajustarStock(insumoId, cantidad) {
  db.prepare('UPDATE insumos SET stock_actual = stock_actual + ? WHERE id = ?').run(
    cantidad,
    insumoId
  );
}

// Rellena stock (llegó mercancía nueva). Fija un nuevo "stock inicial" de referencia
// y reinicia el contador de vendidas, para que Inicial/Vendidas/Queda vuelvan a cuadrar
// desde este momento. Guarda el reporte en el historial (con fecha) y lo devuelve.
function rellenarStock(insumoId, cantidad) {
  const insumo = db.prepare('SELECT * FROM insumos WHERE id = ?').get(insumoId);
  if (!insumo) throw new Error('Producto no encontrado');

  const habia = insumo.stock_actual;
  const ahora = habia + cantidad;

  db.prepare(
    'UPDATE insumos SET stock_actual = ?, stock_inicial = ?, unidades_vendidas = 0 WHERE id = ?'
  ).run(ahora, ahora, insumoId);

  const rellenoId = db
    .prepare(
      `INSERT INTO rellenos_stock (insumo_id, nombre_insumo, habia, se_agrego, ahora)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(insumoId, insumo.nombre, habia, cantidad, ahora).lastInsertRowid;

  return {
    rellenoId,
    nombre: insumo.nombre,
    categoria: insumo.categoria,
    unidad_medida: insumo.unidad_medida,
    habia,
    seAgrego: cantidad,
    ahora,
  };
}

// Rellena varios productos a la vez (uno por cada fila con cantidad > 0 en el formulario).
// Devuelve el reporte de cada uno, para armar un solo correo con todo junto.
function rellenarMultiple(rellenos) {
  return rellenos
    .filter((r) => r.cantidad && r.cantidad > 0)
    .map((r) => rellenarStock(r.insumo_id, r.cantidad));
}

function buscarRellenos({ desde, hasta, texto }) {
  let sql = 'SELECT * FROM rellenos_stock WHERE 1=1';
  const params = [];
  if (desde) {
    sql += ' AND fecha >= ?';
    params.push(desde);
  }
  if (hasta) {
    sql += ' AND fecha <= ?';
    params.push(hasta);
  }
  if (texto) {
    sql += ' AND nombre_insumo LIKE ?';
    params.push(`%${texto}%`);
  }
  sql += ' ORDER BY fecha DESC LIMIT 200';
  return db.prepare(sql).all(...params);
}

function marcarCorreoRelleno(rellenoId, exito, error) {
  db.prepare(
    'UPDATE rellenos_stock SET correo_enviado = ?, correo_error = ? WHERE id = ?'
  ).run(exito ? 1 : 0, error || null, rellenoId);
}

// Junta TODOS los rellenos de hoy en un solo registro por producto, aunque se hayan
// hecho en varias veces (por ejemplo 2 cervezas en la mañana y 1 más en la tarde).
// "Había" es el primero del día, "se agregó" es la suma, "ahora hay" es el último.
function obtenerRellenosDeHoy() {
  return db
    .prepare(
      `SELECT
         r.insumo_id,
         r.nombre_insumo AS nombre,
         i.categoria,
         i.unidad_medida,
         (SELECT habia FROM rellenos_stock d
          WHERE d.insumo_id = r.insumo_id AND date(d.fecha) = date('now')
          ORDER BY d.fecha ASC, d.id ASC LIMIT 1) AS habia,
         SUM(r.se_agrego) AS seAgrego,
         (SELECT ahora FROM rellenos_stock d
          WHERE d.insumo_id = r.insumo_id AND date(d.fecha) = date('now')
          ORDER BY d.fecha DESC, d.id DESC LIMIT 1) AS ahora
       FROM rellenos_stock r
       JOIN insumos i ON i.id = r.insumo_id
       WHERE date(r.fecha) = date('now')
       GROUP BY r.insumo_id
       ORDER BY i.categoria, r.nombre_insumo`
    )
    .all();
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
};
