const { db } = require('../db');

// Calcula el rango de fecha SQL según el periodo pedido
function rangoPorPeriodo(periodo) {
  switch (periodo) {
    case 'dia':
      return "datetime('now', 'start of day')";
    case 'semana':
      return "datetime('now', 'weekday 0', '-7 days')";
    case 'mes':
      return "datetime('now', 'start of month')";
    default:
      throw new Error('Periodo inválido: use dia, semana o mes');
  }
}

function reporteVentas(periodo) {
  const desde = rangoPorPeriodo(periodo);

  const totales = db
    .prepare(
      `SELECT COUNT(*) AS numero_facturas, COALESCE(SUM(monto_total), 0) AS total_vendido
       FROM pagos
       WHERE fecha >= ${desde} AND estado = 'activa'`
    )
    .get();

  const porMetodoPago = db
    .prepare(
      `SELECT metodo_pago, COUNT(*) AS numero_pagos, SUM(monto_total) AS total
       FROM pagos
       WHERE fecha >= ${desde} AND estado = 'activa'
       GROUP BY metodo_pago`
    )
    .all();

  const platosMasVendidos = db
    .prepare(
      `SELECT p.nombre, SUM(ic.cantidad) AS unidades, SUM(ic.cantidad * ic.precio_unitario) AS total
       FROM items_cuenta ic
       JOIN platos p ON p.id = ic.plato_id
       JOIN pagos_items pi ON pi.item_id = ic.id
       JOIN pagos pg ON pg.id = pi.pago_id
       WHERE pg.fecha >= ${desde} AND pg.estado = 'activa'
       GROUP BY p.id
       ORDER BY unidades DESC
       LIMIT 10`
    )
    .all();

  return { periodo, ...totales, porMetodoPago, platosMasVendidos };
}

// Ventas de cada día en los últimos N días (para el gráfico de barras)
function ventasPorDia(dias) {
  return db
    .prepare(
      `SELECT date(fecha) AS periodo, COALESCE(SUM(monto_total), 0) AS total, COUNT(*) AS numero_facturas
       FROM pagos
       WHERE estado = 'activa' AND fecha >= datetime('now', ?)
       GROUP BY periodo
       ORDER BY periodo ASC`
    )
    .all(`-${dias} days`);
}

// Ventas de cada semana en las últimas N semanas
function ventasPorSemana(semanas) {
  return db
    .prepare(
      `SELECT strftime('%Y-%W', fecha) AS periodo, MIN(date(fecha)) AS desde,
              COALESCE(SUM(monto_total), 0) AS total, COUNT(*) AS numero_facturas
       FROM pagos
       WHERE estado = 'activa' AND fecha >= datetime('now', ?)
       GROUP BY periodo
       ORDER BY periodo ASC`
    )
    .all(`-${semanas * 7} days`);
}

// Ventas de cada mes en los últimos N meses
function ventasPorMes(meses) {
  return db
    .prepare(
      `SELECT strftime('%Y-%m', fecha) AS periodo,
              COALESCE(SUM(monto_total), 0) AS total, COUNT(*) AS numero_facturas
       FROM pagos
       WHERE estado = 'activa' AND fecha >= datetime('now', ?)
       GROUP BY periodo
       ORDER BY periodo ASC`
    )
    .all(`-${meses} months`);
}

// Ventas de una fecha exacta (para el buscador de "¿cuánto se hizo tal día?")
function ventasDeFecha(fecha) {
  const totales = db
    .prepare(
      `SELECT COALESCE(SUM(monto_total), 0) AS total, COUNT(*) AS numero_facturas
       FROM pagos
       WHERE estado = 'activa' AND date(fecha) = ?`
    )
    .get(fecha);
  return { fecha, ...totales };
}

// Detalle completo de lo vendido en una fecha exacta: totales, por método de
// pago, y cada plato agrupado por categoría (para el informe que se envía por correo)
function detalleVentasDeFecha(fecha) {
  const totales = db
    .prepare(
      `SELECT COALESCE(SUM(monto_total), 0) AS total, COUNT(*) AS numero_facturas
       FROM pagos
       WHERE estado = 'activa' AND date(fecha) = ?`
    )
    .get(fecha);

  const porMetodoPago = db
    .prepare(
      `SELECT metodo_pago, COUNT(*) AS numero_pagos, SUM(monto_total) AS total
       FROM pagos
       WHERE estado = 'activa' AND date(fecha) = ?
       GROUP BY metodo_pago`
    )
    .all(fecha);

  const platos = db
    .prepare(
      `SELECT c.nombre AS categoria, p.nombre AS plato,
              SUM(ic.cantidad) AS unidades, SUM(ic.cantidad * ic.precio_unitario) AS total
       FROM pagos pg
       JOIN pagos_items pi ON pi.pago_id = pg.id
       JOIN items_cuenta ic ON ic.id = pi.item_id
       JOIN platos p ON p.id = ic.plato_id
       JOIN categorias c ON c.id = p.categoria_id
       WHERE pg.estado = 'activa' AND date(pg.fecha) = ?
       GROUP BY p.id
       ORDER BY c.orden, p.nombre`
    )
    .all(fecha);

  return { fecha, ...totales, porMetodoPago, platos };
}

module.exports = {
  reporteVentas,
  ventasPorDia,
  ventasPorSemana,
  ventasPorMes,
  ventasDeFecha,
  detalleVentasDeFecha,
};
