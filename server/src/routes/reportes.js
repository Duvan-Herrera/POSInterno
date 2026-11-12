const express = require('express');
const { db, transaccion } = require('../db');
const {
  reporteVentasRango,
  reporteVentas,
  ventasPorDia,
  ventasPorSemana,
  ventasPorMes,
  ventasDeFecha,
} = require('../services/reporteVentasService');
const { enviarReporteConfiguracion } = require('../services/reporteInsumosService');
const { enviarInformeVentas } = require('../services/informeVentasService');
const { reprogramar } = require('../services/cronService');
const { validarDestinatarios, permitidos } = require('../services/destinatariosService');
const { restaurante } = require('../configRestaurante');
const router = express.Router();

router.get('/reportes/ventas-rango', async (req, res) => {
  const { inicio, fin } = req.query;
  const valido = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') &&
    !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
    new Date(`${v}T00:00:00Z`).toISOString().slice(0,10) === v;
  if (!valido(inicio) || !valido(fin) || fin < inicio ||
      (Date.parse(fin) - Date.parse(inicio)) / 86400000 > 366) {
    return res.status(400).json({ error:'Selecciona un rango válido de máximo 366 días' });
  }
  try { res.json(await reporteVentasRango(inicio, fin)); }
  catch(err) { res.status(400).json({ error:err.message }); }
});

router.get('/reportes/destinatarios-permitidos', (req, res) => {
  res.json({ restaurante: restaurante.nombre, emails: permitidos() });
});

// Reporte de ventas: /api/reportes/ventas?periodo=dia|semana|mes
router.get('/reportes/ventas', async (req, res) => {
  try {
    res.json(await reporteVentas(req.query.periodo || 'dia'));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Series para los gráficos de barras
router.get('/reportes/ventas-por-dia', async (req, res) => {
  res.json(await ventasPorDia(Number(req.query.dias) || 14));
});
router.get('/reportes/ventas-por-semana', async (req, res) => {
  res.json(await ventasPorSemana(Number(req.query.semanas) || 8));
});
router.get('/reportes/ventas-por-mes', async (req, res) => {
  res.json(await ventasPorMes(Number(req.query.meses) || 6));
});

// Cuánto se vendió en una fecha exacta (formato aaaa-mm-dd)
router.get('/reportes/ventas-fecha', async (req, res) => {
  const { fecha } = req.query;
  if (!fecha) return res.status(400).json({ error: 'fecha es obligatoria (aaaa-mm-dd)' });
  res.json(await ventasDeFecha(fecha));
});

// Envía por correo el informe de lo vendido en esa fecha exacta
router.post('/reportes/ventas-fecha/enviar', async (req, res) => {
  const { fecha, email } = req.body;
  if (!fecha) return res.status(400).json({ error: 'fecha es obligatoria (aaaa-mm-dd)' });
  let destinatario;
  try { destinatario = validarDestinatarios(email)[0]; }
  catch (err) { return res.status(400).json({ error: err.message }); }
  try {
    const resultado = await enviarInformeVentas(fecha, destinatario);
    res.json({ ok: true, destinatario: resultado.destinatario });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Configuración de envíos automáticos (día, hora, varios correos)
router.get('/configuracion-reportes', async (req, res) => {
  const configs = await db.all('SELECT * FROM configuracion_reportes');
  const conDestinatarios = await Promise.all(
    configs.map(async (c) => ({
      ...c,
      destinatarios: await db.all('SELECT id, email FROM destinatarios_reporte WHERE config_id = $1', [
        c.id,
      ]),
    }))
  );
  res.json(conDestinatarios);
});

router.post('/configuracion-reportes', async (req, res) => {
  const { nombre, dia_semana, hora, emails } = req.body;
  if (!nombre || !dia_semana || !hora || !Array.isArray(emails) || emails.length === 0) {
    return res
      .status(400)
      .json({ error: 'nombre, dia_semana, hora y emails (arreglo) son obligatorios' });
  }

  try { validarDestinatarios(emails); }
  catch (err) { return res.status(400).json({ error: err.message }); }

  const configId = await transaccion(async (tx) => {
    const id = (
      await tx.run(
        'INSERT INTO configuracion_reportes (nombre, dia_semana, hora) VALUES ($1,$2,$3) RETURNING id',
        [nombre, dia_semana, hora]
      )
    ).lastInsertRowid;

    for (const email of emails) {
      await tx.run('INSERT INTO destinatarios_reporte (config_id, email) VALUES ($1,$2)', [id, email]);
    }

    return id;
  });

  await reprogramar(configId);
  res.status(201).json({ id: configId });
});

router.put('/configuracion-reportes/:id', async (req, res) => {
  const { nombre, dia_semana, hora, activo, emails } = req.body;
  const id = Number(req.params.id);
  if (Array.isArray(emails)) {
    try { validarDestinatarios(emails); }
    catch (err) { return res.status(400).json({ error: err.message }); }
  }

  await transaccion(async (tx) => {
    await tx.run(
      `UPDATE configuracion_reportes
       SET nombre = COALESCE($1, nombre),
           dia_semana = COALESCE($2, dia_semana),
           hora = COALESCE($3, hora),
           activo = COALESCE($4, activo)
       WHERE id = $5`,
      [
        nombre ?? null,
        dia_semana ?? null,
        hora ?? null,
        activo === undefined ? null : activo ? 1 : 0,
        id,
      ]
    );

    if (Array.isArray(emails)) {
      await tx.run('DELETE FROM destinatarios_reporte WHERE config_id = $1', [id]);
      for (const email of emails) {
        await tx.run('INSERT INTO destinatarios_reporte (config_id, email) VALUES ($1,$2)', [id, email]);
      }
    }
  });

  await reprogramar(id);
  res.json({ ok: true });
});

router.delete('/configuracion-reportes/:id', async (req, res) => {
  const id = Number(req.params.id);
  await db.run('DELETE FROM destinatarios_reporte WHERE config_id = $1', [id]);
  await db.run('DELETE FROM configuracion_reportes WHERE id = $1', [id]);
  await reprogramar(id);
  res.json({ ok: true });
});

// Permite mandar el reporte ya mismo, para probar que llegue bien
router.post('/configuracion-reportes/:id/enviar-ahora', async (req, res) => {
  try {
    const resultado = await enviarReporteConfiguracion(Number(req.params.id));
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
