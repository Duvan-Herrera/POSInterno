const { db } = require('../db');

// Hora "de ahora mismo" en Costa Rica, explícita — no depende de la zona horaria
// de la sesión/conexión (el Transaction Pooler de Supabase no la respeta siempre).
const AHORA_CR = "(NOW() AT TIME ZONE 'America/Costa_Rica')";

async function reporteVentasRango(inicio, fin) {
  const fechas = [inicio, fin];
  const condicion = "fecha::timestamp::date BETWEEN $1::date AND $2::date AND estado = 'activa'";
  const totales = await db.get(
    `SELECT COUNT(*) AS numero_facturas, COALESCE(SUM(monto_total),0) AS total_vendido,
       COALESCE(AVG(monto_total),0) AS ticket_promedio
     FROM pagos WHERE ${condicion}`, fechas);
  const porMetodoPago = await db.all(
    `SELECT metodo_pago, COUNT(*) AS numero_pagos, COALESCE(SUM(monto_total),0) AS total
     FROM pagos WHERE ${condicion} GROUP BY metodo_pago ORDER BY total DESC`, fechas);
  const platosMasVendidos = await db.all(
    `SELECT p.nombre, SUM(ic.cantidad) AS unidades, SUM(ic.cantidad*ic.precio_unitario) AS total
     FROM items_cuenta ic JOIN platos p ON p.id=ic.plato_id
     JOIN pagos_items pi ON pi.item_id=ic.id JOIN pagos pg ON pg.id=pi.pago_id
     WHERE pg.fecha::timestamp::date BETWEEN $1::date AND $2::date AND pg.estado='activa'
     GROUP BY p.id,p.nombre ORDER BY unidades DESC LIMIT 10`, fechas);
  const evolucion = await db.all(
    `SELECT TO_CHAR(fecha::timestamp::date,'YYYY-MM-DD') AS periodo,
       COUNT(*) AS numero_facturas,COALESCE(SUM(monto_total),0) AS total
     FROM pagos WHERE ${condicion} GROUP BY periodo ORDER BY periodo`, fechas);
  return { inicio, fin, ...totales, porMetodoPago, platosMasVendidos, evolucion };
}

// Calcula el punto de partida SQL según el periodo pedido
function inicioPorPeriodo(periodo) {
  switch (periodo) {
    case 'dia':
      return `date_trunc('day', ${AHORA_CR})`;
    case 'semana':
      return `date_trunc('week', ${AHORA_CR})`;
    case 'mes':
      return `date_trunc('month', ${AHORA_CR})`;
    default:
      throw new Error('Periodo inválido: use dia, semana o mes');
  }
}

async function reporteVentas(periodo) {
  const desde = inicioPorPeriodo(periodo);

  const totales = await db.get(
    `SELECT COUNT(*) AS numero_facturas, COALESCE(SUM(monto_total), 0) AS total_vendido
     FROM pagos
     WHERE fecha::timestamp >= ${desde} AND estado = 'activa'`
  );

  const porMetodoPago = await db.all(
    `SELECT metodo_pago, COUNT(*) AS numero_pagos, SUM(monto_total) AS total
     FROM pagos
     WHERE fecha::timestamp >= ${desde} AND estado = 'activa'
     GROUP BY metodo_pago`
  );

  const platosMasVendidos = await db.all(
    `SELECT p.nombre, SUM(ic.cantidad) AS unidades, SUM(ic.cantidad * ic.precio_unitario) AS total
     FROM items_cuenta ic
     JOIN platos p ON p.id = ic.plato_id
     JOIN pagos_items pi ON pi.item_id = ic.id
     JOIN pagos pg ON pg.id = pi.pago_id
     WHERE pg.fecha::timestamp >= ${desde} AND pg.estado = 'activa'
     GROUP BY p.id, p.nombre
     ORDER BY unidades DESC
     LIMIT 10`
  );

  return { periodo, ...totales, porMetodoPago, platosMasVendidos };
}

// Ventas de cada día en los últimos N días (para el gráfico de barras)
async function ventasPorDia(dias) {
  return db.all(
    `SELECT TO_CHAR(fecha::timestamp, 'YYYY-MM-DD') AS periodo,
            COALESCE(SUM(monto_total), 0) AS total, COUNT(*) AS numero_facturas
     FROM pagos
     WHERE estado = 'activa' AND fecha::timestamp >= (NOW() AT TIME ZONE 'America/Costa_Rica') - ($1 * INTERVAL '1 day')
     GROUP BY periodo
     ORDER BY periodo DESC`,
    [dias]
  );
}

// Ventas de cada semana en las últimas N semanas
async function ventasPorSemana(semanas) {
  return db.all(
    `SELECT TO_CHAR(fecha::timestamp, 'IYYY-IW') AS periodo,
            TO_CHAR(MIN(fecha::timestamp)::date, 'YYYY-MM-DD') AS desde,
            COALESCE(SUM(monto_total), 0) AS total, COUNT(*) AS numero_facturas
     FROM pagos
     WHERE estado = 'activa' AND fecha::timestamp >= (NOW() AT TIME ZONE 'America/Costa_Rica') - ($1 * INTERVAL '1 day')
     GROUP BY periodo
     ORDER BY periodo DESC`,
    [semanas * 7]
  );
}

// Ventas de cada mes en los últimos N meses
async function ventasPorMes(meses) {
  return db.all(
    `SELECT TO_CHAR(fecha::timestamp, 'YYYY-MM') AS periodo,
            COALESCE(SUM(monto_total), 0) AS total, COUNT(*) AS numero_facturas
     FROM pagos
     WHERE estado = 'activa' AND fecha::timestamp >= (NOW() AT TIME ZONE 'America/Costa_Rica') - ($1 * INTERVAL '1 month')
     GROUP BY periodo
     ORDER BY periodo DESC`,
    [meses]
  );
}

// Ventas de una fecha exacta (para el buscador de "¿cuánto se hizo tal día?")
async function ventasDeFecha(fecha) {
  const totales = await db.get(
    `SELECT COALESCE(SUM(monto_total), 0) AS total, COUNT(*) AS numero_facturas
     FROM pagos
     WHERE estado = 'activa' AND (fecha::timestamp)::date = $1::date`,
    [fecha]
  );
  return { fecha, ...totales };
}

// Detalle completo de lo vendido en una fecha exacta: totales, por método de
// pago, y cada plato agrupado por categoría (para el informe que se envía por correo)
async function detalleVentasDeFecha(fecha) {
  const totales = await db.get(
    `SELECT COALESCE(SUM(monto_total), 0) AS total, COUNT(*) AS numero_facturas
     FROM pagos
     WHERE estado = 'activa' AND (fecha::timestamp)::date = $1::date`,
    [fecha]
  );

  const porMetodoPago = await db.all(
    `SELECT metodo_pago, COUNT(*) AS numero_pagos, SUM(monto_total) AS total
     FROM pagos
     WHERE estado = 'activa' AND (fecha::timestamp)::date = $1::date
     GROUP BY metodo_pago`,
    [fecha]
  );

  const platos = await db.all(
    `SELECT c.nombre AS categoria, p.nombre AS plato,
            SUM(ic.cantidad) AS unidades, SUM(ic.cantidad * ic.precio_unitario) AS total
     FROM pagos pg
     JOIN pagos_items pi ON pi.pago_id = pg.id
     JOIN items_cuenta ic ON ic.id = pi.item_id
     JOIN platos p ON p.id = ic.plato_id
     JOIN categorias c ON c.id = p.categoria_id
     WHERE pg.estado = 'activa' AND (pg.fecha::timestamp)::date = $1::date
     GROUP BY p.id, p.nombre, c.nombre, c.orden
     ORDER BY c.orden, p.nombre`,
    [fecha]
  );

  return { fecha, ...totales, porMetodoPago, platos };
}

module.exports = {
  reporteVentasRango,
  reporteVentas,
  ventasPorDia,
  ventasPorSemana,
  ventasPorMes,
  ventasDeFecha,
  detalleVentasDeFecha,
};
