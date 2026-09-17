const express = require('express');
const { db } = require('../db');
const { liberarMesaForzado } = require('../services/anulacionService');
const router = express.Router();

router.get('/zonas', async (req, res) => {
  res.json(await db.all('SELECT * FROM zonas'));
});

router.get('/puntos', async (req, res) => {
  const puntos = await db.all(
    `SELECT ps.*, z.nombre AS zona_nombre,
      (SELECT c.id FROM grupo_puntos gp
       JOIN cuentas c ON c.grupo_id = gp.grupo_id
       WHERE gp.punto_id = ps.id AND c.estado = 'abierta' LIMIT 1) AS cuenta_activa_id
     FROM puntos_servicio ps
     JOIN zonas z ON z.id = ps.zona_id
     ORDER BY z.id, ps.id`
  );
  res.json(puntos);
});

// Agrega una mesa o puesto de barra nuevo a una zona existente
router.post('/puntos', async (req, res) => {
  const { zona_id, tipo, etiqueta, capacidad } = req.body;
  if (!zona_id || !tipo || !etiqueta) {
    return res.status(400).json({ error: 'zona_id, tipo y etiqueta son obligatorios' });
  }
  if (!['mesa', 'barra'].includes(tipo)) {
    return res.status(400).json({ error: "tipo debe ser 'mesa' o 'barra'" });
  }

  const id = (
    await db.run(
      'INSERT INTO puntos_servicio (zona_id, tipo, etiqueta, capacidad) VALUES ($1,$2,$3,$4) RETURNING id',
      [zona_id, tipo, etiqueta, capacidad || 4]
    )
  ).lastInsertRowid;

  res.status(201).json({ id });
});

// Libera una mesa atascada por la fuerza, con PIN de administrador
router.post('/puntos/:id/liberar', async (req, res) => {
  const { pin, autorizado_por, motivo } = req.body;
  try {
    const resultado = await liberarMesaForzado(Number(req.params.id), {
      pin,
      autorizadoPor: autorizado_por,
      motivo,
    });
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Cambia entre 'libre' y 'reservada' (sin PIN: una reserva no tiene cobro real detrás).
// El paso a/desde 'ocupada' sigue manejado por /cuentas y /puntos/:id/liberar.
router.put('/puntos/:id/estado', async (req, res) => {
  const { estado } = req.body;
  if (!['libre', 'reservada'].includes(estado)) {
    return res
      .status(400)
      .json({ error: "Desde aquí solo puedes poner el estado en 'libre' o 'reservada'" });
  }

  const punto = await db.get('SELECT * FROM puntos_servicio WHERE id = $1', [req.params.id]);
  if (!punto) return res.status(404).json({ error: 'Mesa o puesto no encontrado' });
  if (punto.estado === 'ocupada') {
    return res.status(400).json({
      error: 'Esta mesa está ocupada con una cuenta real. Ciérrala cobrando, o usa "Liberar (admin)" si quedó atascada.',
    });
  }

  await db.run('UPDATE puntos_servicio SET estado = $1 WHERE id = $2', [estado, req.params.id]);
  res.json({ ok: true });
});

module.exports = router;
