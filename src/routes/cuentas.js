const express = require('express');
const cuentaService = require('../services/cuentaService');
const router = express.Router();

// Abre una cuenta para uno o varios puntos (mesas unidas)
router.post('/cuentas', (req, res) => {
  const { punto_ids } = req.body;
  if (!Array.isArray(punto_ids) || punto_ids.length === 0) {
    return res.status(400).json({ error: 'punto_ids debe ser un arreglo no vacío' });
  }
  try {
    const { id } = cuentaService.abrirCuenta(punto_ids);
    res.status(201).json(cuentaService.obtenerCuenta(id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/cuentas/:id', (req, res) => {
  const cuenta = cuentaService.obtenerCuenta(Number(req.params.id));
  if (!cuenta) return res.status(404).json({ error: 'Cuenta no encontrada' });
  res.json(cuenta);
});

// Crea una persona (subcuenta) dentro de la mesa, ej. "Juan"
router.post('/cuentas/:id/subcuentas', (req, res) => {
  const { nombre } = req.body;
  if (!nombre) return res.status(400).json({ error: 'nombre es obligatorio' });
  try {
    cuentaService.crearSubcuenta(Number(req.params.id), nombre);
    res.status(201).json(cuentaService.obtenerCuenta(Number(req.params.id)));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/cuentas/:id/items', (req, res) => {
  const { precio_plato_id, cantidad, notas, subcuenta_id } = req.body;
  if (!precio_plato_id || !cantidad) {
    return res.status(400).json({ error: 'precio_plato_id y cantidad son obligatorios' });
  }
  try {
    cuentaService.agregarItem(
      Number(req.params.id),
      Number(precio_plato_id),
      cantidad,
      notas,
      subcuenta_id ? Number(subcuenta_id) : null
    );
    res.status(201).json(cuentaService.obtenerCuenta(Number(req.params.id)));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/items/:id/precio', (req, res) => {
  const { precio_nuevo, motivo } = req.body;
  if (!precio_nuevo || !motivo) {
    return res.status(400).json({ error: 'precio_nuevo y motivo son obligatorios' });
  }
  try {
    cuentaService.ajustarPrecioItem(Number(req.params.id), precio_nuevo, motivo);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Quita un plato de la cuenta antes de cobrarlo (el cliente ya no lo quiere)
router.delete('/items/:id', (req, res) => {
  try {
    cuentaService.quitarItem(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Paga solo los items indicados, en uno o varios métodos (ej. mitad efectivo, mitad tarjeta)
router.post('/cuentas/:id/pagar', (req, res) => {
  const { item_ids, metodos } = req.body;
  if (!Array.isArray(item_ids) || item_ids.length === 0) {
    return res.status(400).json({ error: 'item_ids (arreglo) es obligatorio' });
  }
  if (!Array.isArray(metodos) || metodos.length === 0) {
    return res
      .status(400)
      .json({ error: 'metodos debe ser un arreglo de {metodo_pago, monto}' });
  }
  try {
    const resultado = cuentaService.pagarItems(Number(req.params.id), item_ids, metodos);
    res.status(201).json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
