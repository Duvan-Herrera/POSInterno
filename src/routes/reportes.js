const express = require('express');
const { db, transaccion } = require('../db');
const {
  reporteVentas,
  ventasPorDia,
  ventasPorSemana,
  ventasPorMes,
  ventasDeFecha,
} = require('../services/reporteVentasService');
const { enviarReporteConfiguracion } = require('../services/reporteInsumosService');
const { enviarInformeVentas } = require('../services/informeVentasService');
const { reprogramar } = require('../services/cronService');
const router = express.Router();

// Reporte de ventas: /api/reportes/ventas?periodo=dia|semana|mes
router.get('/reportes/ventas', (req, res) => {
  try {
    res.json(reporteVentas(req.query.periodo || 'dia'));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Series para los gráficos de barras
router.get('/reportes/ventas-por-dia', (req, res) => {
  res.json(ventasPorDia(Number(req.query.dias) || 14));
});
router.get('/reportes/ventas-por-semana', (req, res) => {
  res.json(ventasPorSemana(Number(req.query.semanas) || 8));
});
router.get('/reportes/ventas-por-mes', (req, res) => {
  res.json(ventasPorMes(Number(req.query.meses) || 6));
});

// Cuánto se vendió en una fecha exacta (formato aaaa-mm-dd)
router.get('/reportes/ventas-fecha', (req, res) => {
  const { fecha } = req.query;
  if (!fecha) return res.status(400).json({ error: 'fecha es obligatoria (aaaa-mm-dd)' });
  res.json(ventasDeFecha(fecha));
});

// Envía por correo el informe de lo vendido en esa fecha exacta
router.post('/reportes/ventas-fecha/enviar', async (req, res) => {
  const { fecha } = req.body;
  if (!fecha) return res.status(400).json({ error: 'fecha es obligatoria (aaaa-mm-dd)' });
  try {
    const resultado = await enviarInformeVentas(fecha);
    res.json({ ok: true, destinatario: resultado.destinatario });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Configuración de envíos automáticos (día, hora, varios correos)
router.get('/configuracion-reportes', (req, res) => {
  const configs = db.prepare('SELECT * FROM configuracion_reportes').all();
  const conDestinatarios = configs.map((c) => ({
    ...c,
    destinatarios: db
      .prepare('SELECT id, email FROM destinatarios_reporte WHERE config_id = ?')
      .all(c.id),
  }));
  res.json(conDestinatarios);
});

router.post('/configuracion-reportes', (req, res) => {
  const { nombre, dia_semana, hora, emails } = req.body;
  if (!nombre || !dia_semana || !hora || !Array.isArray(emails) || emails.length === 0) {
    return res
      .status(400)
      .json({ error: 'nombre, dia_semana, hora y emails (arreglo) son obligatorios' });
  }

  const configId = transaccion(() => {
    const id = db
      .prepare(
        'INSERT INTO configuracion_reportes (nombre, dia_semana, hora) VALUES (?, ?, ?)'
      )
      .run(nombre, dia_semana, hora).lastInsertRowid;

    const insertarEmail = db.prepare(
      'INSERT INTO destinatarios_reporte (config_id, email) VALUES (?, ?)'
    );
    for (const email of emails) insertarEmail.run(id, email);

    return id;
  });

  reprogramar(configId);
  res.status(201).json({ id: configId });
});

router.put('/configuracion-reportes/:id', (req, res) => {
  const { nombre, dia_semana, hora, activo, emails } = req.body;
  const id = Number(req.params.id);

  transaccion(() => {
    db.prepare(
      `UPDATE configuracion_reportes
       SET nombre = COALESCE(?, nombre),
           dia_semana = COALESCE(?, dia_semana),
           hora = COALESCE(?, hora),
           activo = COALESCE(?, activo)
       WHERE id = ?`
    ).run(
      nombre ?? null,
      dia_semana ?? null,
      hora ?? null,
      activo === undefined ? null : (activo ? 1 : 0),
      id
    );

    if (Array.isArray(emails)) {
      db.prepare('DELETE FROM destinatarios_reporte WHERE config_id = ?').run(id);
      const insertarEmail = db.prepare(
        'INSERT INTO destinatarios_reporte (config_id, email) VALUES (?, ?)'
      );
      for (const email of emails) insertarEmail.run(id, email);
    }
  });

  reprogramar(id);
  res.json({ ok: true });
});

router.delete('/configuracion-reportes/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM destinatarios_reporte WHERE config_id = ?').run(id);
  db.prepare('DELETE FROM configuracion_reportes WHERE id = ?').run(id);
  reprogramar(id);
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
