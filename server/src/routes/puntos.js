const express = require('express');
const { db, transaccion } = require('../db');
const { permitir } = require('../middleware/auth');
const { planoValido } = require('../services/planoMesas');
const router = express.Router();

router.get('/zonas', async (req, res) => {
  res.json(await db.all('SELECT * FROM zonas'));
});

router.put('/zonas/:id/plano', permitir('administrador'), async (req, res, next) => {
  const id = Number(req.params.id);
  const { plano } = req.body || {};
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({error:'Zona inválida'});
  try {
    const resultado = await transaccion(async tx => {
      if (!await tx.get('SELECT id FROM zonas WHERE id=$1 FOR UPDATE', [id])) return 404;
      const puntos = await tx.all('SELECT id FROM puntos_servicio WHERE zona_id=$1', [id]);
      if (!planoValido(plano, puntos.map(p => p.id))) return 409;
      await tx.run('UPDATE zonas SET plano=$1::jsonb WHERE id=$2', [JSON.stringify(plano), id]);
      return 200;
    });
    if (resultado === 404) return res.status(404).json({error:'Zona no encontrada'});
    if (resultado === 409) return res.status(409).json({error:'El plano no coincide con las mesas actuales. Recargá la página.'});
    res.json({ok:true});
  } catch (err) { next(err); }
});

router.get('/puntos', async (req, res) => {
  const puntos = await db.all(
    `SELECT ps.*, z.nombre AS zona_nombre, activa.id AS cuenta_activa_id,
      (activa.id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM items_cuenta WHERE cuenta_id=activa.id)
       AND NOT EXISTS (SELECT 1 FROM subcuentas WHERE cuenta_id=activa.id)
       AND NOT EXISTS (SELECT 1 FROM pagos WHERE cuenta_id=activa.id)) AS cuenta_vacia
     FROM puntos_servicio ps
     JOIN zonas z ON z.id = ps.zona_id
     LEFT JOIN LATERAL (
       SELECT c.id FROM grupo_puntos gp JOIN cuentas c ON c.grupo_id = gp.grupo_id
       WHERE gp.punto_id = ps.id AND c.estado = 'abierta' ORDER BY c.id DESC LIMIT 1
     ) activa ON true
     ORDER BY z.id, ps.id`
  );
  // Un estado 'ocupada' heredado sin cuenta abierta no debe bloquear el mapa.
  res.json(puntos.map((p) => ({ ...p, estado: p.cuenta_activa_id ? 'ocupada' : p.estado === 'ocupada' ? 'libre' : p.estado })));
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

// Cambia entre 'libre' y 'reservada' (sin PIN: una reserva no tiene cobro real detrás).
// El paso a/desde 'ocupada' lo manejan las cuentas.
router.put('/puntos/:id/estado', async (req, res, next) => {
  const { estado } = req.body;
  if (!['libre', 'reservada'].includes(estado)) {
    return res
      .status(400)
      .json({ error: "Desde aquí solo puedes poner el estado en 'libre' o 'reservada'" });
  }

  try {
    const resultado = await transaccion(async (tx) => {
      const punto = await tx.get('SELECT id FROM puntos_servicio WHERE id = $1 FOR UPDATE', [req.params.id]);
      if (!punto) return 404;
      const abierta = await tx.get(`SELECT c.id FROM grupo_puntos gp
        JOIN cuentas c ON c.grupo_id=gp.grupo_id
        WHERE gp.punto_id=$1 AND c.estado='abierta' LIMIT 1`, [punto.id]);
      if (abierta) return 409;
      await tx.run('UPDATE puntos_servicio SET estado = $1 WHERE id = $2', [estado, punto.id]);
      return 200;
    });
    if (resultado === 404) return res.status(404).json({error:'Mesa o puesto no encontrado'});
    if (resultado === 409) return res.status(409).json({error:'La mesa tiene una cuenta abierta. Abrila para continuar.'});
    res.json({ok:true});
  } catch (err) { next(err); }
});

module.exports = router;
