const nodemailer = require('nodemailer');
const ExcelJS = require('exceljs');
const { db } = require('../db');
const { detalleVentasDeFecha } = require('./reporteVentasService');

function crearTransportador() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

function construirHtmlVentas(detalle) {
  const filasMetodo = detalle.porMetodoPago
    .map((m) => `<li>${m.metodo_pago}: ₡${m.total} (${m.numero_pagos} pagos)</li>`)
    .join('');

  return `
    <h2 style="font-family:sans-serif;">Ventas del ${detalle.fecha}</h2>
    <p style="font-family:sans-serif;font-size:14px;">
      <strong>Total vendido:</strong> ₡${detalle.total}<br>
      <strong>Facturas:</strong> ${detalle.numero_facturas}
    </p>
    <p style="font-family:sans-serif;font-size:14px;"><strong>Por método de pago:</strong></p>
    <ul style="font-family:sans-serif;font-size:14px;">${filasMetodo || '<li>Sin ventas ese día</li>'}</ul>
    <p style="font-family:sans-serif;font-size:13px;color:#666;">El detalle completo por plato y categoría va en el Excel adjunto.</p>
  `;
}

// Arma un Excel del informe de ventas del día: un resumen arriba (total,
// facturas, métodos de pago) y luego cada plato vendido agrupado por categoría.
async function construirExcelVentas(detalle) {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Ventas del día');

  hoja.columns = [
    { header: '', key: 'a', width: 30 },
    { header: '', key: 'b', width: 14 },
    { header: '', key: 'c', width: 16 },
  ];

  const filaTitulo = hoja.addRow([`Ventas del ${detalle.fecha}`]);
  filaTitulo.font = { bold: true, size: 14 };
  hoja.addRow([`Total vendido: ₡${detalle.total}`]);
  hoja.addRow([`Facturas: ${detalle.numero_facturas}`]);
  hoja.addRow([]);

  const filaMetodoTitulo = hoja.addRow(['Método de pago', 'Pagos', 'Total']);
  filaMetodoTitulo.font = { bold: true };
  filaMetodoTitulo.eachCell((celda) => {
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1E8D4' } };
  });
  for (const m of detalle.porMetodoPago) {
    hoja.addRow([m.metodo_pago, m.numero_pagos, m.total]);
  }
  hoja.addRow([]);

  const categorias = [...new Set(detalle.platos.map((p) => p.categoria))];

  for (const categoria of categorias) {
    const filaCategoria = hoja.addRow([categoria.toUpperCase()]);
    hoja.mergeCells(`A${filaCategoria.number}:C${filaCategoria.number}`);
    filaCategoria.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    filaCategoria.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4A3324' } };
    filaCategoria.alignment = { vertical: 'middle' };
    filaCategoria.height = 22;

    const filaEncabezado = hoja.addRow(['Plato', 'Unidades', 'Total']);
    filaEncabezado.font = { bold: true };
    filaEncabezado.eachCell((celda) => {
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1E8D4' } };
      celda.border = { bottom: { style: 'thin', color: { argb: 'FFD9C49C' } } };
    });

    for (const plato of detalle.platos.filter((p) => p.categoria === categoria)) {
      const fila = hoja.addRow([plato.plato, plato.unidades, plato.total]);
      fila.getCell(3).font = { bold: true };
      fila.eachCell((celda) => {
        celda.border = { bottom: { style: 'thin', color: { argb: 'FFEDE4CC' } } };
      });
    }
    hoja.addRow([]);
  }

  return libro.xlsx.writeBuffer();
}

// Envía por correo el informe de ventas de una fecha exacta al administrador.
async function enviarInformeVentas(fecha) {
  const destinatario = process.env.ADMIN_EMAIL;
  if (!destinatario) throw new Error('No hay ADMIN_EMAIL configurado en el .env');

  const detalle = await detalleVentasDeFecha(fecha);
  const asunto = `Informe de ventas - ${fecha}`;
  const html = construirHtmlVentas(detalle);
  const excelBuffer = await construirExcelVentas(detalle);

  const transportador = crearTransportador();
  await transportador.sendMail({
    from: process.env.SMTP_FROM,
    to: destinatario,
    subject: asunto,
    html,
    attachments: [
      {
        filename: `ventas-${fecha}.xlsx`,
        content: excelBuffer,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    ],
  });

  return { asunto, destinatario, detalle };
}

module.exports = { enviarInformeVentas, construirExcelVentas, construirHtmlVentas };
