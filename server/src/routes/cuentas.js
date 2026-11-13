const express = require('express');
const cuentaService = require('../services/cuentaService');
const router = express.Router();

// Abre una cuenta para uno o varios puntos (mesas unidas)
router.post('/cuentas', async (req, res) => {
  const { punto_ids } = req.body;
  if (!Array.isArray(punto_ids) || punto_ids.length === 0) {
    return res.status(400).json({ error: 'punto_ids debe ser un arreglo no vacío' });
  }
  try {
    const { id } = await cuentaService.abrirCuenta(punto_ids);
    res.status(201).json(await cuentaService.obtenerCuenta(id));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/cuentas/:id', async (req, res) => {
  const cuenta = await cuentaService.obtenerCuenta(Number(req.params.id));
  if (!cuenta) return res.status(404).json({ error: 'Cuenta no encontrada' });
  res.json(cuenta);
});

router.post('/cuentas/:id/cerrar-vacia', async (req, res) => {
  try { res.json(await cuentaService.cerrarCuentaVacia(Number(req.params.id))); }
  catch (err) { res.status(400).json({ error: err.message }); }
});

// Crea una persona (subcuenta) dentro de la mesa, ej. "Juan"
router.post('/cuentas/:id/subcuentas', async (req, res) => {
  const { nombre } = req.body;
  if (!nombre) return res.status(400).json({ error: 'nombre es obligatorio' });
  try {
    const subcuentaCreadaId = await cuentaService.crearSubcuenta(Number(req.params.id), nombre);
    const cuenta = await cuentaService.obtenerCuenta(Number(req.params.id));
    res.status(201).json({ ...cuenta, subcuentaCreadaId });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/cuentas/:id/items', async (req, res) => {
  const { precio_plato_id, cantidad, notas, subcuenta_id } = req.body;
  if (!precio_plato_id || !cantidad) {
    return res.status(400).json({ error: 'precio_plato_id y cantidad son obligatorios' });
  }
  try {
    await cuentaService.agregarItem(
      Number(req.params.id),
      Number(precio_plato_id),
      cantidad,
      notas,
      subcuenta_id ? Number(subcuenta_id) : null
    );
    res.status(201).json(await cuentaService.obtenerCuenta(Number(req.params.id)));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/items/:id/precio', async (req, res) => {
  const { precio_nuevo, motivo } = req.body;
  if (!precio_nuevo || !motivo) {
    return res.status(400).json({ error: 'precio_nuevo y motivo son obligatorios' });
  }
  try {
    await cuentaService.ajustarPrecioItem(Number(req.params.id), precio_nuevo, motivo);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Quita un plato de la cuenta antes de cobrarlo (el cliente ya no lo quiere)
router.delete('/items/:id', async (req, res) => {
  try {
    await cuentaService.quitarItem(Number(req.params.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Paga solo los items indicados, en uno o varios métodos (ej. mitad efectivo, mitad tarjeta)
router.post('/cuentas/:id/pagar', async (req, res) => {
  const { item_ids, metodos, operacion_id } = req.body;
  if (!Array.isArray(item_ids) || item_ids.length === 0) {
    return res.status(400).json({ error: 'item_ids (arreglo) es obligatorio' });
  }
  if (!Array.isArray(metodos) || metodos.length === 0) {
    return res
      .status(400)
      .json({ error: 'metodos debe ser un arreglo de {metodo_pago, monto}' });
  }
  try {
    const resultado = await cuentaService.pagarItems(Number(req.params.id), item_ids, metodos, operacion_id);
    res.status(201).json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
