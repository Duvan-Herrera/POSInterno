const express = require('express');
const { db, transaccion } = require('../db');
const router = express.Router();

router.get('/categorias', async (req, res) => {
  res.json(await db.all('SELECT * FROM categorias ORDER BY orden'));
});

router.get('/platos', async (req, res) => {
  const platos = await db.all(
    `SELECT p.*, c.nombre AS categoria_nombre
     FROM platos p JOIN categorias c ON c.id = p.categoria_id
     WHERE p.disponible = 1
     ORDER BY c.orden, p.nombre`
  );

  const platosConPrecios = await Promise.all(
    platos.map(async (plato) => ({
      ...plato,
      precios: await db.all('SELECT * FROM precios_plato WHERE plato_id = $1', [plato.id]),
    }))
  );

  res.json(platosConPrecios);
});

router.post('/platos', async (req, res) => {
  const { categoria_id, nombre, descripcion, precios } = req.body;
  if (!categoria_id || !nombre || !Array.isArray(precios) || precios.length === 0) {
    return res
      .status(400)
      .json({ error: 'categoria_id, nombre y precios (arreglo) son obligatorios' });
  }

  const id = await transaccion(async (tx) => {
    const platoId = (
      await tx.run(
        'INSERT INTO platos (categoria_id, nombre, descripcion) VALUES ($1,$2,$3) RETURNING id',
        [categoria_id, nombre, descripcion || null]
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

module.exports = router;
