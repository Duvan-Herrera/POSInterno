const express = require('express');
const { db, transaccion } = require('../db');
const { rendimientoPorDefecto } = require('../services/stockBar');
const inventarioService = require('../services/inventarioService');
const { enviarNotificacionRelleno, enviarInformeVentasAhora, enviarReporteRellenoMultiple } = require('../services/reporteInsumosService');
const { validarDestinatarios } = require('../services/destinatariosService');
const router = express.Router();

router.get('/insumos', async (req, res) => {
  const insumos = await db.all(
    `SELECT i.*, p.nombre AS proveedor_nombre,
       (SELECT pp.precio FROM precios_plato pp WHERE pp.insumo_bar_id=i.id
        AND pp.modo_bar='botella' AND pp.disponible=1 ORDER BY pp.id LIMIT 1) AS bar_precio_botella
     FROM insumos i LEFT JOIN proveedores p ON p.id = i.proveedor_id
     WHERE i.activo = 1
     ORDER BY i.categoria, i.nombre`
  );
  res.json(insumos);
});

router.get('/proveedores', async (req, res) => {
  res.json(await db.all('SELECT * FROM proveedores'));
});

router.post('/proveedores', async (req, res) => {
  const { nombre, contacto, telefono } = req.body;
  if (!nombre) return res.status(400).json({ error: 'nombre es obligatorio' });
  const id = (
    await db.run('INSERT INTO proveedores (nombre, contacto, telefono) VALUES ($1,$2,$3) RETURNING id', [
      nombre,
      contacto || null,
      telefono || null,
    ])
  ).lastInsertRowid;
  res.status(201).json({ id });
});

// Consumo interno (el dueño se toma algo): descuenta stock real, NO cuenta como venta
router.post('/insumos/:id/consumo-interno', async (req, res) => {
  const { cantidad, motivo } = req.body;
  if (typeof cantidad !== 'number' || cantidad <= 0) {
    return res.status(400).json({ error: 'cantidad debe ser un número mayor a 0' });
  }
  try {
    const resultado = await inventarioService.registrarConsumoInterno(
      Number(req.params.id),
      cantidad,
      motivo
    );
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Busca en el historial de consumo interno
router.get('/consumos-internos', async (req, res) => {
  const { desde, hasta, texto } = req.query;
  res.json(await inventarioService.buscarConsumosInternos({ desde, hasta, texto }));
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
    const reporte = await inventarioService.rellenarStock(Number(req.params.id), cantidad);

    const resultadoCorreo = await enviarNotificacionRelleno(reporte);
    await inventarioService.marcarCorreoRelleno(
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
    const reportes = await inventarioService.rellenarMultiple(rellenos);
    if (reportes.length === 0) {
      return res.status(400).json({ error: 'Ingresa al menos una cantidad mayor a 0' });
    }

    const resultadoCorreo = await enviarReporteRellenoMultiple(reportes);
    for (const reporte of reportes) {
      await inventarioService.marcarCorreoRelleno(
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
    const [email] = validarDestinatarios(req.body.email);
    const reportes = await inventarioService.obtenerRellenosDeHoy();
    if (reportes.length === 0) {
      return res.status(400).json({ error: 'Todavía no has rellenado nada hoy' });
    }
    const resultado = await enviarReporteRellenoMultiple(reportes, email);
    res.json({ ...resultado, reportes });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Manda ya mismo el informe de lo vendido (por categoría, con Excel adjunto)
router.post('/insumos/enviar-informe-ventas', async (req, res) => {
  try {
    const [email] = validarDestinatarios(req.body.email);
    const resultado = await enviarInformeVentasAhora(email);
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Busca en el historial de reabastecimientos por fecha o nombre de producto
router.get('/rellenos', async (req, res) => {
  const { desde, hasta, texto } = req.query;
  res.json(await inventarioService.buscarRellenos({ desde, hasta, texto }));
});

// Lista los informes de inventario que se han enviado (automáticos o "enviar ahora"),
// con su contenido completo guardado, para poder verlos de nuevo después.
router.get('/reportes-inventario-enviados', async (req, res) => {
  const { desde, hasta, texto } = req.query;
  let sql = `
    SELECT re.*, cr.nombre AS config_nombre
    FROM reportes_enviados re
    LEFT JOIN configuracion_reportes cr ON cr.id = re.config_id
    WHERE 1=1
  `;
  const params = [];
  if (desde) {
    params.push(desde);
    sql += ` AND re.fecha >= $${params.length}`;
  }
  if (hasta) {
    params.push(hasta);
    sql += ` AND re.fecha <= $${params.length}`;
  }
  if (texto) {
    params.push(`%${texto}%`);
    sql += ` AND (re.asunto LIKE $${params.length} OR re.contenido_html LIKE $${params.length})`;
  }
  sql += ' ORDER BY re.fecha DESC LIMIT 100';
  res.json(await db.all(sql, params));
});

// Crea un nuevo producto para trackear en inventario (ej. una marca de cerveza)
router.post('/insumos', async (req, res) => {
  const { nombre, unidad_medida, categoria, proveedor_id, stock_actual } = req.body;
  if (!nombre || !unidad_medida || !categoria) {
    return res
      .status(400)
      .json({ error: 'nombre, unidad_medida y categoria son obligatorios' });
  }

  const existente = await db.get(
    'SELECT id FROM insumos WHERE activo = 1 AND LOWER(nombre) = LOWER($1)',
    [nombre.trim()]
  );
  if (existente) {
    return res.status(400).json({
      error: `Ya existe un producto llamado "${nombre.trim()}". Si le va a llegar más stock, usa "Rellenar Stock" en vez de crear uno nuevo — así no se duplica.`,
    });
  }

  const inicial = stock_actual || 0;
  const id = (
    await db.run(
      `INSERT INTO insumos (nombre, unidad_medida, categoria, proveedor_id, stock_actual, stock_inicial)
       VALUES ($1,$2,$3,$4,$5,$5) RETURNING id`,
      [nombre.trim(), unidad_medida, categoria, proveedor_id || null, inicial]
    )
  ).lastInsertRowid;

  res.status(201).json({ id });
});

// Solo inventario autorizado por el middleware de la aplicación.
router.put('/insumos/:id/bar', async (req,res) => {
  const id=Number(req.params.id);
  const ml=req.body.ml;
  const rendimiento=req.body.rendimiento ?? rendimientoPorDefecto(ml);
  const precio=req.body.precio_botella;
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(ml) || ml < 50 || ml > 5000 ||
      !Number.isSafeInteger(rendimiento) || rendimiento < 1 || rendimiento > 200 ||
      (precio !== null && (!Number.isSafeInteger(precio) || precio < 1 || precio > 10000000))) {
    return res.status(400).json({error:'Revisa los mililitros, el rendimiento y el precio de botella'});
  }
  try {
    await transaccion(async tx => {
      const insumo=await tx.get('SELECT * FROM insumos WHERE id=$1 AND activo=1 AND bar_por_trago FOR UPDATE',[id]);
      if (!insumo) throw new Error('Licor por trago no encontrado');
      if (insumo.bar_ml && insumo.bar_ml !== ml && (Math.abs(insumo.stock_actual) > 0.000001 ||
          await tx.get("SELECT id FROM items_cuenta WHERE insumo_bar_id=$1 AND estado='pendiente' LIMIT 1",[id]))) {
        throw new Error('No puedes cambiar el tamaño con botellas en stock o pedidos pendientes');
      }
      const trago=await tx.get("SELECT plato_id FROM precios_plato WHERE insumo_bar_id=$1 AND modo_bar='trago'",[id]);
      if (!trago) throw new Error('El licor no está vinculado al menú');
      await tx.run('UPDATE insumos SET bar_ml=$1,bar_rendimiento=$2 WHERE id=$3',[ml,rendimiento,id]);
      const previa=await tx.get("SELECT id FROM precios_plato WHERE insumo_bar_id=$1 AND modo_bar='botella'",[id]);
      if (previa && precio === null) await tx.run('UPDATE precios_plato SET disponible=0 WHERE id=$1',[previa.id]);
      else if (previa) await tx.run('UPDATE precios_plato SET precio=$1,disponible=1 WHERE id=$2',[precio,previa.id]);
      else if (precio !== null) await tx.run(
        "INSERT INTO precios_plato (plato_id,tamano,precio,insumo_bar_id,modo_bar) VALUES ($1,'botella completa',$2,$3,'botella')",
        [trago.plato_id,precio,id]);
    });
    res.json({ok:true});
  } catch (err) { res.status(400).json({error:err.message}); }
});

// Edita nombre/categoría/unidad y corrige el stock inicial si hubo un error al crearlo
router.put('/insumos/:id', async (req, res) => {
  const { nombre, categoria, unidad_medida, stock_actual, proveedor_id } = req.body;
  const insumo = await db.get('SELECT * FROM insumos WHERE id = $1', [req.params.id]);
  if (!insumo) return res.status(404).json({ error: 'Producto no encontrado' });

  const nombreFinal = nombre ? nombre.trim() : insumo.nombre;
  const categoriaFinal = categoria || insumo.categoria;
  const unidadFinal = insumo.bar_gestionado ? insumo.unidad_medida : unidad_medida || insumo.unidad_medida;
  const proveedorFinal = proveedor_id === undefined ? insumo.proveedor_id : proveedor_id || null;

  if (nombreFinal.toLowerCase() !== insumo.nombre.toLowerCase()) {
    const existente = await db.get(
      'SELECT id FROM insumos WHERE activo = 1 AND LOWER(nombre) = LOWER($1) AND id != $2',
      [nombreFinal, req.params.id]
    );
    if (existente) {
      return res
        .status(400)
        .json({ error: `Ya existe otro producto llamado "${nombreFinal}".` });
    }
  }

  // Solo si de verdad viene una cantidad en el body se corrige el stock y se
  // reinicia el conteo — un simple cambio de nombre/categoría nunca toca números.
  const seCorrigioStock = stock_actual !== undefined && stock_actual !== null;

  if (seCorrigioStock) {
    const nuevoStock = Number(stock_actual);
    if (!Number.isFinite(nuevoStock) || nuevoStock < 0 || (nuevoStock > 0 && insumo.bar_por_trago && !insumo.bar_rendimiento)) {
      return res.status(400).json({ error: 'Revisa el stock y configura la botella antes de cargar existencias' });
    }
    await db.run(
      `UPDATE insumos
       SET nombre = $1, categoria = $2, unidad_medida = $3, proveedor_id = $4,
           stock_actual = $5, stock_inicial = $5, unidades_vendidas = 0, consumo_interno = 0
       WHERE id = $6`,
      [nombreFinal, categoriaFinal, unidadFinal, proveedorFinal, nuevoStock, req.params.id]
    );
  } else {
    await db.run(
      `UPDATE insumos
       SET nombre = $1, categoria = $2, unidad_medida = $3, proveedor_id = $4
       WHERE id = $5`,
      [nombreFinal, categoriaFinal, unidadFinal, proveedorFinal, req.params.id]
    );
  }

  res.json({ ok: true });
});

// "Quita" un producto de la vista sin borrar su historial real (ventas, rellenos,
// mermas, etc.) — lo oculta en vez de eliminarlo, para no romper reportes pasados.
router.delete('/insumos/:id', async (req, res) => {
  await db.run('UPDATE insumos SET activo = 0 WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
});

module.exports = router;
