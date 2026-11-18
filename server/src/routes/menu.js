const express = require('express');
const { db, transaccion } = require('../db');
const { randomUUID } = require('node:crypto');
const { permitir } = require('../middleware/auth');
const { agregarBebida } = require('../services/bebidasMenuService');
const router = express.Router();

function tipoImagen(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return { ext: 'png', mime: 'image/png' };
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  return null;
}

router.get('/categorias', async (req, res) => {
  res.json(await db.all('SELECT c.* FROM categorias c WHERE EXISTS (SELECT 1 FROM platos p JOIN precios_plato pp ON pp.plato_id=p.id WHERE p.categoria_id=c.id AND p.disponible=1 AND pp.disponible=1) ORDER BY c.orden,c.id'));
});

router.get('/platos', async (req, res) => {
  const platos = await db.all(
    `SELECT p.*, c.nombre AS categoria_nombre
     FROM platos p JOIN categorias c ON c.id = p.categoria_id
     WHERE p.disponible = 1 AND EXISTS (SELECT 1 FROM precios_plato pp WHERE pp.plato_id=p.id AND pp.disponible=1)
     ORDER BY c.orden, p.nombre`
  );

  const platosConPrecios = await Promise.all(
    platos.map(async (plato) => ({
      ...plato,
      precios: await db.all('SELECT * FROM precios_plato WHERE plato_id = $1 AND disponible=1 ORDER BY id', [plato.id]),
    }))
  );

  res.json(platosConPrecios);
});

router.post('/platos', permitir('administrador', 'dueno'), async (req, res) => {
  const { categoria_id, nombre, descripcion, precios } = req.body || {};
  if (!Number.isSafeInteger(categoria_id) || categoria_id < 1 || categoria_id > 2147483647 ||
      typeof nombre !== 'string' || !nombre.trim() || nombre.length > 140 ||
      (descripcion != null && (typeof descripcion !== 'string' || descripcion.length > 300)) ||
      !Array.isArray(precios) || !precios.length || precios.length > 50 ||
      precios.some(p => !p || typeof p.precio !== 'number' || !Number.isFinite(p.precio) ||
        p.precio < 0 || !Number.isFinite(Math.fround(p.precio)) ||
        (p.tamano != null && (typeof p.tamano !== 'string' || p.tamano.length > 100)))) {
    return res.status(400).json({ error: 'Categoría, nombre, descripción o precios inválidos' });
  }

  const id = await transaccion(async (tx) => {
    const platoId = (
      await tx.run(
        'INSERT INTO platos (categoria_id, nombre, descripcion) VALUES ($1,$2,$3) RETURNING id',
        [categoria_id, nombre.trim(), descripcion?.trim() || null]
      )
    ).lastInsertRowid;

    for (const p of precios) {
      await tx.run('INSERT INTO precios_plato (plato_id, tamano, precio) VALUES ($1,$2,$3)', [
        platoId,
        p.tamano || 'único',
        p.precio,
      ]);
    }
    return platoId;
  });

  res.status(201).json({ id });
});

router.post('/menu/bebidas', permitir('administrador', 'dueno'), async (req,res) => {
  try {
    const id=await agregarBebida(req.body,transaccion);
    res.status(201).json({id});
  } catch(err) {
    if(err.code) return res.status(500).json({error:'No se pudo guardar la bebida.'});
    res.status(400).json({error:err.message});
  }
});

// Fotos del menú: solo administrador/dueño, y siempre al Storage de este local.
// La clave privilegiada NUNCA llega al navegador.
router.post('/platos/:id/foto', permitir('administrador', 'dueno'),
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '3mb' }),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Plato inválido' });
    if (process.env.DUVLY_FOTOS_HABILITADAS !== 'true') {
      return res.status(403).json({ error: 'La carga de fotos está deshabilitada para este local' });
    }
    const foto = req.body;
    const tipo = Buffer.isBuffer(foto) ? tipoImagen(foto) : null;
    if (!tipo || foto.length > 3 * 1024 * 1024) {
      return res.status(400).json({ error: 'Selecciona una imagen JPG, PNG o WebP de máximo 3 MB' });
    }
    const plato = await db.get('SELECT id FROM platos WHERE id=$1', [id]);
    if (!plato) return res.status(404).json({ error: 'Plato no encontrado' });
    const origen = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
    const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(origen) || !clave) {
      return res.status(503).json({ error: 'Configura SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY del restaurante en Render' });
    }
    const nombre = `${id}/${randomUUID()}.${tipo.ext}`;
    const destino = `${origen}/storage/v1/object/platos/${nombre}`;
    try {
      const subida = await fetch(destino, {
        method: 'POST',
        headers: { apikey: clave, Authorization: `Bearer ${clave}`, 'Content-Type': tipo.mime, 'x-upsert': 'false' },
        body: foto,
        signal: AbortSignal.timeout(20000),
      });
      if (!subida.ok) {
        return res.status(502).json({ error: 'No se pudo subir la foto. Verifica que exista el bucket público "platos" en Supabase.' });
      }
      const url = `${origen}/storage/v1/object/public/platos/${nombre}`;
      await db.run('UPDATE platos SET imagen=$1 WHERE id=$2', [url, id]);
      return res.json({ ok: true, imagen: url });
    } catch {
      return res.status(502).json({ error: 'Falló el servicio de imágenes. Vuelve a intentar.' });
    }
  });

router.delete('/platos/:id/foto', permitir('administrador', 'dueno'), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Plato inválido' });
  const resultado = await db.run('UPDATE platos SET imagen=NULL WHERE id=$1', [id]);
  if (!resultado.rowCount) return res.status(404).json({ error: 'Plato no encontrado' });
  return res.json({ ok: true });
});

module.exports = router;
module.exports.tipoImagen = tipoImagen;
