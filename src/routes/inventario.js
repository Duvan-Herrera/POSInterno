const express = require('express');
const { db } = require('../db');
const inventarioService = require('../services/inventarioService');
const { enviarNotificacionRelleno, enviarInformeVentasAhora, enviarReporteRellenoMultiple } = require('../services/reporteInsumosService');
const router = express.Router();

router.get('/insumos', (req, res) => {
  const insumos = db
    .prepare(
      `SELECT i.*, p.nombre AS proveedor_nombre
       FROM insumos i LEFT JOIN proveedores p ON p.id = i.proveedor_id
       ORDER BY i.categoria, i.nombre`
    )
    .all();
  res.json(insumos);
});

router.get('/proveedores', (req, res) => {
  res.json(db.prepare('SELECT * FROM proveedores').all());
});

router.post('/proveedores', (req, res) => {
  const { nombre, contacto, telefono } = req.body;
  if (!nombre) return res.status(400).json({ error: 'nombre es obligatorio' });
  const id = db
    .prepare('INSERT INTO proveedores (nombre, contacto, telefono) VALUES (?, ?, ?)')
    .run(nombre, contacto || null, telefono || null).lastInsertRowid;
  res.status(201).json({ id });
});

// Rellena stock: suma la cantidad indicada, fija un nuevo stock inicial de
// referencia y reinicia el contador de vendidas. Guarda el reporte con fecha
// y avisa por correo al administrador. Devuelve el reporte de la recarga.
router.post('/insumos/:id/rellenar', async (req, res) => {
  const { cantidad } = req.body;
  if (typeof cantidad !== 'number' || cantidad <= 0) {
    return res.status(400).json({ error: 'cantidad debe ser un número mayor a 0' });
  }
  try {
    const reporte = inventarioService.rellenarStock(Number(req.params.id), cantidad);

    const resultadoCorreo = await enviarNotificacionRelleno(reporte);
    inventarioService.marcarCorreoRelleno(
      reporte.rellenoId,
      resultadoCorreo.exito,
      resultadoCorreo.error
    );

    res.json({ ...reporte, correoEnviado: resultadoCorreo.exito });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Rellena varios productos a la vez (uno por cada fila con cantidad puesta),
// y manda UN solo correo consolidado con todo lo que se agregó, por categoría.
router.post('/insumos/rellenar-multiple', async (req, res) => {
  const { rellenos } = req.body;
  if (!Array.isArray(rellenos) || rellenos.length === 0) {
    return res.status(400).json({ error: 'rellenos (arreglo) es obligatorio' });
  }
  try {
    const reportes = inventarioService.rellenarMultiple(rellenos);
    if (reportes.length === 0) {
      return res.status(400).json({ error: 'Ingresa al menos una cantidad mayor a 0' });
    }

    const resultadoCorreo = await enviarReporteRellenoMultiple(reportes);
    for (const reporte of reportes) {
      inventarioService.marcarCorreoRelleno(
        reporte.rellenoId,
        resultadoCorreo.exito,
        resultadoCorreo.error
      );
    }

    res.json({ reportes, correoEnviado: resultadoCorreo.exito, correoError: resultadoCorreo.error });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Manda UN solo correo con todo lo que se ha rellenado HOY, aunque se haya hecho
// en varias veces separadas — junta cada producto en un solo renglón.
router.post('/insumos/enviar-informe-reabastecimiento', async (req, res) => {
  try {
    const reportes = inventarioService.obtenerRellenosDeHoy();
    if (reportes.length === 0) {
      return res.status(400).json({ error: 'Todavía no has rellenado nada hoy' });
    }
    const resultado = await enviarReporteRellenoMultiple(reportes);
    res.json({ ...resultado, reportes });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Manda ya mismo el informe de lo vendido (por categoría, con Excel adjunto)
router.post('/insumos/enviar-informe-ventas', async (req, res) => {
  try {
    const resultado = await enviarInformeVentasAhora();
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Busca en el historial de reabastecimientos por fecha o nombre de producto
router.get('/rellenos', (req, res) => {
  const { desde, hasta, texto } = req.query;
  res.json(inventarioService.buscarRellenos({ desde, hasta, texto }));
});

// Lista los informes de inventario que se han enviado (automáticos o "enviar ahora"),
// con su contenido completo guardado, para poder verlos de nuevo después.
router.get('/reportes-inventario-enviados', (req, res) => {
  const { desde, hasta, texto } = req.query;
  let sql = `
    SELECT re.*, cr.nombre AS config_nombre
    FROM reportes_enviados re
    LEFT JOIN configuracion_reportes cr ON cr.id = re.config_id
    WHERE 1=1
  `;
  const params = [];
  if (desde) {
    sql += ' AND re.fecha >= ?';
    params.push(desde);
  }
  if (hasta) {
    sql += ' AND re.fecha <= ?';
    params.push(hasta);
  }
  if (texto) {
    sql += ' AND (re.asunto LIKE ? OR re.contenido_html LIKE ?)';
    params.push(`%${texto}%`, `%${texto}%`);
  }
  sql += ' ORDER BY re.fecha DESC LIMIT 100';
  res.json(db.prepare(sql).all(...params));
});

// Crea un nuevo producto para trackear en inventario (ej. una marca de cerveza)
router.post('/insumos', (req, res) => {
  const { nombre, unidad_medida, categoria, proveedor_id, stock_actual } = req.body;
  if (!nombre || !unidad_medida || !categoria) {
    return res
      .status(400)
      .json({ error: 'nombre, unidad_medida y categoria son obligatorios' });
  }

  const inicial = stock_actual || 0;
  const id = db
    .prepare(
      `INSERT INTO insumos (nombre, unidad_medida, categoria, proveedor_id, stock_actual, stock_inicial)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(nombre, unidad_medida, categoria, proveedor_id || null, inicial, inicial).lastInsertRowid;

  res.status(201).json({ id });
});

// Edita nombre/categoría/unidad y corrige el stock inicial si hubo un error al crearlo
router.put('/insumos/:id', (req, res) => {
  const { nombre, categoria, unidad_medida, stock_actual, proveedor_id } = req.body;
  const insumo = db.prepare('SELECT * FROM insumos WHERE id = ?').get(req.params.id);
  if (!insumo) return res.status(404).json({ error: 'Producto no encontrado' });

  const nuevoStock = stock_actual === undefined || stock_actual === null ? insumo.stock_actual : Number(stock_actual);

  db.prepare(
    `UPDATE insumos
     SET nombre = ?, categoria = ?, unidad_medida = ?, stock_actual = ?, stock_inicial = ?, unidades_vendidas = 0, proveedor_id = ?
     WHERE id = ?`
  ).run(
    nombre || insumo.nombre,
    categoria || insumo.categoria,
    unidad_medida || insumo.unidad_medida,
    nuevoStock,
    nuevoStock,
    proveedor_id === undefined ? insumo.proveedor_id : (proveedor_id || null),
    req.params.id
  );

  res.json({ ok: true });
});

// Elimina un producto de inventario (si ya no lo vas a manejar)
router.delete('/insumos/:id', (req, res) => {
  db.prepare('DELETE FROM insumos WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
