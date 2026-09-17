const express = require('express');
const { db, transaccion } = require('../db');
const router = express.Router();

router.get('/categorias', (req, res) => {
  res.json(db.prepare('SELECT * FROM categorias ORDER BY orden').all());
});

router.get('/platos', (req, res) => {
  const platos = db
    .prepare(
      `SELECT p.*, c.nombre AS categoria_nombre
       FROM platos p JOIN categorias c ON c.id = p.categoria_id
       WHERE p.disponible = 1
       ORDER BY c.orden, p.nombre`
    )
    .all();

  const precios = db.prepare('SELECT * FROM precios_plato WHERE plato_id = ?');
  const platosConPrecios = platos.map((plato) => ({
    ...plato,
    precios: precios.all(plato.id),
  }));

  res.json(platosConPrecios);
});

router.post('/platos', (req, res) => {
  const { categoria_id, nombre, descripcion, precios } = req.body;
  if (!categoria_id || !nombre || !Array.isArray(precios) || precios.length === 0) {
    return res
      .status(400)
      .json({ error: 'categoria_id, nombre y precios (arreglo) son obligatorios' });
  }

  const id = transaccion(() => {
    const platoId = db
      .prepare('INSERT INTO platos (categoria_id, nombre, descripcion) VALUES (?, ?, ?)')
      .run(categoria_id, nombre, descripcion || null).lastInsertRowid;

    const insertarPrecio = db.prepare(
      'INSERT INTO precios_plato (plato_id, tamano, precio) VALUES (?, ?, ?)'
    );
    for (const p of precios) {
      insertarPrecio.run(platoId, p.tamano || 'único', p.precio);
    }
    return platoId;
  });

  res.status(201).json({ id });
});

module.exports = router;
