const nodemailer = require('nodemailer');
const ExcelJS = require('exceljs');
const { db } = require('../db');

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

async function obtenerInventarioCompleto() {
  return db.all(
    `SELECT i.*, p.nombre AS proveedor_nombre
     FROM insumos i LEFT JOIN proveedores p ON p.id = i.proveedor_id
     ORDER BY i.categoria, i.nombre`
  );
}

// Envuelve cualquier contenido en una plantilla formal tipo membrete,
// consistente en todos los correos que manda el sistema.
function plantillaCorreo(subtitulo, cuerpoHtml) {
  const fecha = new Date().toLocaleString('es-CR', {
    dateStyle: 'full',
    timeStyle: 'short',
  });

  return `
  <div style="font-family:Georgia,'Times New Roman',serif; max-width:650px; margin:0 auto; border:1px solid #d9c49c; border-radius:8px; overflow:hidden;">
    <div style="background:#4a3324; padding:24px 32px;">
      <h1 style="color:#ffffff; margin:0; font-size:22px; letter-spacing:0.5px;">RANCHO DEL MARISCO</h1>
      <p style="color:#e6dcc3; margin:4px 0 0; font-size:13px;">Bar y restaurante · Chilamate, Poás · Tel. 6407-0843</p>
    </div>
    <div style="padding:24px 32px; background:#fffaf0;">
      <p style="font-size:12px; color:#a5947a; text-transform:uppercase; letter-spacing:0.8px; margin:0 0 2px;">${subtitulo}</p>
      <p style="font-size:12px; color:#a5947a; margin:0 0 20px;">Generado el ${fecha}</p>
      ${cuerpoHtml}
    </div>
    <div style="padding:14px 32px; background:#f1e8d4; border-top:1px solid #d9c49c;">
      <p style="font-size:11px; color:#a5947a; margin:0;">
        Este correo se generó automáticamente desde el sistema interno de Rancho del Marisco.
        Cada registro queda guardado en la base de datos para auditoría y consulta posterior.
      </p>
    </div>
  </div>`;
}

function construirHtmlReporte(insumos) {
  if (insumos.length === 0) {
    return plantillaCorreo(
      'Reporte de inventario',
      '<p style="font-family:sans-serif;">Todavía no hay productos registrados en el inventario.</p>'
    );
  }

  const categorias = [...new Set(insumos.map((i) => i.categoria))];

  const secciones = categorias
    .map((categoria) => {
      const filas = insumos
        .filter((i) => i.categoria === categoria)
        .map(
          (i) => `
        <tr>
          <td style="padding:8px;border-bottom:1px solid #eee;">${i.nombre}</td>
          <td style="padding:8px;border-bottom:1px solid #eee;">${i.stock_inicial} ${i.unidad_medida}</td>
          <td style="padding:8px;border-bottom:1px solid #eee;">${i.unidades_vendidas}</td>
          <td style="padding:8px;border-bottom:1px solid #eee;"><strong>${i.stock_actual}</strong></td>
          <td style="padding:8px;border-bottom:1px solid #eee;">${i.proveedor_nombre || '-'}</td>
        </tr>`
        )
        .join('');

      return `
        <h3 style="font-family:sans-serif;text-transform:capitalize;margin:18px 0 6px;color:#4a3324;">${categoria.replace('_', ' ')}</h3>
        <table style="border-collapse:collapse;font-family:sans-serif;font-size:13px;width:100%;">
          <thead>
            <tr style="text-align:left;background:#f1e8d4;">
              <th style="padding:8px;">Producto</th>
              <th style="padding:8px;">Inicial</th>
              <th style="padding:8px;">Vendidas</th>
              <th style="padding:8px;">Queda</th>
              <th style="padding:8px;">Proveedor</th>
            </tr>
          </thead>
          <tbody>${filas}</tbody>
        </table>`;
    })
    .join('');

  return plantillaCorreo('Reporte de inventario', secciones);
}

// Arma un Excel bien organizado, con una sección por categoría (encabezado propio
// y sus productos debajo), listo para adjuntar al correo.
async function construirExcelReporte(insumos) {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Inventario');

  hoja.columns = [
    { header: '', key: 'a', width: 28 },
    { header: '', key: 'b', width: 14 },
    { header: '', key: 'c', width: 14 },
    { header: '', key: 'd', width: 14 },
    { header: '', key: 'e', width: 22 },
  ];

  const filaTitulo = hoja.addRow(['Rancho del Marisco']);
  hoja.mergeCells(`A${filaTitulo.number}:E${filaTitulo.number}`);
  filaTitulo.font = { bold: true, size: 16, color: { argb: 'FF4A3324' } };
  filaTitulo.height = 24;

  const filaFecha = hoja.addRow([`Reporte de inventario · ${new Date().toLocaleDateString('es-CR')}`]);
  hoja.mergeCells(`A${filaFecha.number}:E${filaFecha.number}`);
  filaFecha.font = { italic: true, color: { argb: 'FF7A6650' } };
  hoja.addRow([]);

  const categorias = [...new Set(insumos.map((i) => i.categoria))];

  for (const categoria of categorias) {
    const filaCategoria = hoja.addRow([categoria.replace('_', ' ').toUpperCase()]);
    hoja.mergeCells(`A${filaCategoria.number}:E${filaCategoria.number}`);
    filaCategoria.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    filaCategoria.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4A3324' },
    };
    filaCategoria.alignment = { vertical: 'middle' };
    filaCategoria.height = 22;

    const filaEncabezado = hoja.addRow(['Producto', 'Inicial', 'Vendidas', 'Queda', 'Proveedor']);
    filaEncabezado.font = { bold: true };
    filaEncabezado.eachCell((celda) => {
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1E8D4' } };
      celda.border = { bottom: { style: 'thin', color: { argb: 'FFD9C49C' } } };
    });

    for (const insumo of insumos.filter((i) => i.categoria === categoria)) {
      const fila = hoja.addRow([
        `${insumo.nombre} (${insumo.unidad_medida})`,
        insumo.stock_inicial,
        insumo.unidades_vendidas,
        insumo.stock_actual,
        insumo.proveedor_nombre || '-',
      ]);
      fila.getCell(4).font = { bold: true };
      fila.eachCell((celda) => {
        celda.border = { bottom: { style: 'thin', color: { argb: 'FFEDE4CC' } } };
      });
    }

    hoja.addRow([]); // espacio entre categorías
  }

  return libro.xlsx.writeBuffer();
}

async function enviarReporteConfiguracion(configId) {
  const config = await db.get('SELECT * FROM configuracion_reportes WHERE id = $1', [configId]);
  if (!config) throw new Error('Configuración de reporte no encontrada');

  const destinatariosFilas = await db.all(
    'SELECT email FROM destinatarios_reporte WHERE config_id = $1',
    [configId]
  );
  const destinatarios = destinatariosFilas.map((r) => r.email);

  if (destinatarios.length === 0) {
    throw new Error('La configuración no tiene destinatarios');
  }

  const insumos = await obtenerInventarioCompleto();
  const fechaTexto = new Date().toLocaleDateString('es-CR');
  const asunto = `Reporte de inventario - ${config.nombre} - ${fechaTexto}`;
  const html = construirHtmlReporte(insumos);
  const excelBuffer = await construirExcelReporte(insumos);

  let exito = true;
  let error = null;

  try {
    const transportador = crearTransportador();
    await transportador.sendMail({
      from: process.env.SMTP_FROM,
      to: destinatarios.join(','),
      subject: asunto,
      html,
      attachments: [
        {
          filename: `inventario-${fechaTexto.replace(/\//g, '-')}.xlsx`,
          content: excelBuffer,
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      ],
    });
  } catch (err) {
    exito = false;
    error = err.message;
  }

  await db.run(
    `INSERT INTO reportes_enviados (config_id, destinatarios, asunto, contenido_html, exito, error)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [configId, destinatarios.join(','), asunto, html, exito ? 1 : 0, error]
  );

  if (!exito) throw new Error(error);

  return { asunto, destinatarios, insumos };
}

// Avisa al administrador cada vez que se rellena stock de un producto.
// No lanza error si el correo falla: el relleno en la base de datos ya quedó
// hecho de todas formas, esto es solo la notificación.
async function enviarNotificacionRelleno(reporte) {
  const destinatario = process.env.ADMIN_EMAIL;
  if (!destinatario) {
    return { exito: false, error: 'No hay ADMIN_EMAIL configurado en el .env' };
  }

  const asunto = `Reabastecimiento: ${reporte.nombre} - ${new Date().toLocaleDateString('es-CR')}`;
  const cuerpo = `
    <table style="border-collapse:collapse;font-family:sans-serif;font-size:14px;width:100%;">
      <tr><td style="padding:6px 0;color:#7a6650;">Producto</td><td style="padding:6px 0;font-weight:bold;">${reporte.nombre}</td></tr>
      <tr><td style="padding:6px 0;color:#7a6650;">Había</td><td style="padding:6px 0;">${reporte.habia}</td></tr>
      <tr><td style="padding:6px 0;color:#7a6650;">Se agregó</td><td style="padding:6px 0;color:#3b6d11;font-weight:bold;">+${reporte.seAgrego}</td></tr>
      <tr><td style="padding:6px 0;color:#7a6650;">Ahora hay</td><td style="padding:6px 0;font-weight:bold;">${reporte.ahora}</td></tr>
    </table>`;
  const html = plantillaCorreo('Aviso de reabastecimiento', cuerpo);

  try {
    const transportador = crearTransportador();
    await transportador.sendMail({
      from: process.env.SMTP_FROM,
      to: destinatario,
      subject: asunto,
      html,
    });
    return { exito: true };
  } catch (err) {
    return { exito: false, error: err.message };
  }
}

// Envía de una vez el informe de cuánto se ha vendido de cada producto (por categoría),
// para poder decidir cuánto pedir. No depende de tener una configuración automática creada.
async function enviarInformeVentasAhora() {
  const destinatario = process.env.ADMIN_EMAIL;
  if (!destinatario) {
    throw new Error('No hay ADMIN_EMAIL configurado en el .env');
  }

  const insumos = await obtenerInventarioCompleto();
  const fechaTexto = new Date().toLocaleDateString('es-CR');
  const asunto = `Informe de ventas de inventario - ${fechaTexto}`;
  const html = construirHtmlReporte(insumos);
  const excelBuffer = await construirExcelReporte(insumos);

  let exito = true;
  let error = null;

  try {
    const transportador = crearTransportador();
    await transportador.sendMail({
      from: process.env.SMTP_FROM,
      to: destinatario,
      subject: asunto,
      html,
      attachments: [
        {
          filename: `informe-ventas-${fechaTexto.replace(/\//g, '-')}.xlsx`,
          content: excelBuffer,
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      ],
    });
  } catch (err) {
    exito = false;
    error = err.message;
  }

  await db.run(
    `INSERT INTO reportes_enviados (config_id, destinatarios, asunto, contenido_html, exito, error)
     VALUES (NULL,$1,$2,$3,$4,$5)`,
    [destinatario, asunto, html, exito ? 1 : 0, error]
  );

  if (!exito) throw new Error(error);

  return { asunto, destinatario, insumos };
}

// Arma el Excel del relleno masivo: mismo estilo por categoría, con Había/Se agregó/Ahora hay.
async function construirExcelReposicion(reportes) {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Reabastecimiento');

  hoja.columns = [
    { header: '', key: 'a', width: 28 },
    { header: '', key: 'b', width: 14 },
    { header: '', key: 'c', width: 14 },
    { header: '', key: 'd', width: 16 },
  ];

  const filaTitulo = hoja.addRow(['Rancho del Marisco']);
  hoja.mergeCells(`A${filaTitulo.number}:D${filaTitulo.number}`);
  filaTitulo.font = { bold: true, size: 16, color: { argb: 'FF4A3324' } };
  filaTitulo.height = 24;

  const filaFecha = hoja.addRow([`Reabastecimiento de inventario · ${new Date().toLocaleDateString('es-CR')}`]);
  hoja.mergeCells(`A${filaFecha.number}:D${filaFecha.number}`);
  filaFecha.font = { italic: true, color: { argb: 'FF7A6650' } };
  hoja.addRow([]);

  const categorias = [...new Set(reportes.map((r) => r.categoria))];

  for (const categoria of categorias) {
    const filaCategoria = hoja.addRow([categoria.replace('_', ' ').toUpperCase()]);
    hoja.mergeCells(`A${filaCategoria.number}:D${filaCategoria.number}`);
    filaCategoria.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
    filaCategoria.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4A3324' } };
    filaCategoria.alignment = { vertical: 'middle' };
    filaCategoria.height = 22;

    const filaEncabezado = hoja.addRow(['Producto', 'Había', 'Se agregó', 'Ahora hay']);
    filaEncabezado.font = { bold: true };
    filaEncabezado.eachCell((celda) => {
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1E8D4' } };
      celda.border = { bottom: { style: 'thin', color: { argb: 'FFD9C49C' } } };
    });

    for (const r of reportes.filter((x) => x.categoria === categoria)) {
      const fila = hoja.addRow([
        `${r.nombre} (${r.unidad_medida})`,
        r.habia,
        `+${r.seAgrego}`,
        r.ahora,
      ]);
      fila.getCell(3).font = { bold: true, color: { argb: 'FF3B6D11' } };
      fila.getCell(4).font = { bold: true };
      fila.eachCell((celda) => {
        celda.border = { bottom: { style: 'thin', color: { argb: 'FFEDE4CC' } } };
      });
    }

    hoja.addRow([]);
  }

  return libro.xlsx.writeBuffer();
}

// Envía un solo correo con todo lo que se rellenó de una vez (varios productos juntos),
// agrupado por categoría igual que el informe general, pero mostrando había/se agregó/ahora.
// Incluye Excel adjunto y queda guardado en reportes_enviados para consulta posterior.
async function enviarReporteRellenoMultiple(reportes) {
  const destinatario = process.env.ADMIN_EMAIL;
  const fechaTexto = new Date().toLocaleDateString('es-CR');
  const asunto = `Reabastecimiento de inventario - ${fechaTexto}`;

  const categorias = [...new Set(reportes.map((r) => r.categoria))];
  const secciones = categorias
    .map((categoria) => {
      const filas = reportes
        .filter((r) => r.categoria === categoria)
        .map(
          (r) => `
        <tr>
          <td style="padding:8px;border-bottom:1px solid #eee;">${r.nombre}</td>
          <td style="padding:8px;border-bottom:1px solid #eee;">${r.habia} ${r.unidad_medida}</td>
          <td style="padding:8px;border-bottom:1px solid #eee;color:#3b6d11;font-weight:bold;">+${r.seAgrego}</td>
          <td style="padding:8px;border-bottom:1px solid #eee;"><strong>${r.ahora} ${r.unidad_medida}</strong></td>
        </tr>`
        )
        .join('');

      return `
        <h3 style="font-family:sans-serif;text-transform:capitalize;margin:18px 0 6px;color:#4a3324;">${categoria.replace('_', ' ')}</h3>
        <table style="border-collapse:collapse;font-family:sans-serif;font-size:13px;width:100%;">
          <thead>
            <tr style="text-align:left;background:#f1e8d4;">
              <th style="padding:8px;">Producto</th>
              <th style="padding:8px;">Había</th>
              <th style="padding:8px;">Se agregó</th>
              <th style="padding:8px;">Ahora hay</th>
            </tr>
          </thead>
          <tbody>${filas}</tbody>
        </table>`;
    })
    .join('');

  const resumen = `<p style="font-family:sans-serif;font-size:14px;color:#4a3324;"><strong>${reportes.length}</strong> producto(s) reabastecido(s) en esta operación.</p>`;
  const html = plantillaCorreo('Reabastecimiento de inventario', resumen + secciones);
  const excelBuffer = await construirExcelReposicion(reportes);

  let exito = true;
  let error = null;

  if (!destinatario) {
    exito = false;
    error = 'No hay ADMIN_EMAIL configurado en el .env';
  } else {
    try {
      const transportador = crearTransportador();
      await transportador.sendMail({
        from: process.env.SMTP_FROM,
        to: destinatario,
        subject: asunto,
        html,
        attachments: [
          {
            filename: `reabastecimiento-${fechaTexto.replace(/\//g, '-')}.xlsx`,
            content: excelBuffer,
            contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
        ],
      });
    } catch (err) {
      exito = false;
      error = err.message;
    }
  }

  await db.run(
    `INSERT INTO reportes_enviados (config_id, destinatarios, asunto, contenido_html, exito, error)
     VALUES (NULL,$1,$2,$3,$4,$5)`,
    [destinatario || '(sin configurar)', asunto, html, exito ? 1 : 0, error]
  );

  return { exito, error, destinatario };
}

module.exports = {
  enviarReporteConfiguracion,
  construirHtmlReporte,
  construirExcelReporte,
  construirExcelReposicion,
  obtenerInventarioCompleto,
  enviarNotificacionRelleno,
  enviarInformeVentasAhora,
  enviarReporteRellenoMultiple,
};
