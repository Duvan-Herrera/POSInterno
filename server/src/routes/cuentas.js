const express = require('express');
const cuentaService = require('../services/cuentaService');
const { restaurante } = require('../configRestaurante');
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

// Un identificador por base evita enviar una cola vieja a una base reemplazada.
const { db, transaccion } = require('../db');
const comandas = require('../services/comandasService');
const { permitir } = require('../middleware/auth');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const caja = permitir('mesero', 'administrador');
const idPositivo = n => Number.isSafeInteger(n) && n > 0 && n <= 2147483647;
router.put('/cuentas/:id/items/:itemId/detalle-cocina', caja, async (req,res,next) => {
  const id=Number(req.params.id), itemId=Number(req.params.itemId);
  if (!idPositivo(id) || !idPositivo(itemId)) return res.status(400).json({error:'Cuenta o producto inválido.'});
  try {
    await comandas.editarDetalle(transaccion,id,itemId,req.body?.detalle);
    res.json(await cuentaService.obtenerCuenta(id));
  } catch(err) {
    if (err.comandaStatus) return res.status(err.comandaStatus).json({error:err.message});
    next(err);
  }
});
router.post('/cuentas/:id/comandas', caja, async (req,res,next) => {
  const id=Number(req.params.id), filtro=req.body?.filtro;
  if (!idPositivo(id) || (filtro!=='todos' && filtro!==null && !idPositivo(filtro))) return res.status(400).json({error:'Cuenta o selección inválida.'});
  try {
    const ids=await comandas.enviarACocina(transaccion,id,filtro);
    res.json({ids});
  } catch(err) {
    if (err.comandaStatus) return res.status(err.comandaStatus).json({error:err.message});
    next(err);
  }
});
router.get('/cocina/comandas', caja, async (req,res,next) => {
  try {
    res.json(await comandas.listarActivas(db));
  } catch(err) { next(err); }
});
router.get('/offline-contexto', caja, async (req, res, next) => {
  try {
    const fila = await db.get('SELECT id FROM identidad_pedidos_offline WHERE singleton=TRUE');
    res.json({ base: fila.id, usuario: req.usuario.id });
  } catch (err) { next(err); }
});
router.post('/cuentas/:id/pedidos-offline', caja, async (req, res, next) => {
  const { id, base, usuario, precioPlatoId, cantidad, subcuentaId, apertura, precio } = req.body || {};
  const cuentaId = Number(req.params.id);
  const positivo = n => Number.isSafeInteger(n) && n > 0;
  if (!uuid.test(id || '') || !uuid.test(base || '') || !positivo(cuentaId) ||
      !positivo(precioPlatoId) || !positivo(cantidad) || cantidad > 1000 ||
      (subcuentaId !== null && !positivo(subcuentaId)) ||
      typeof apertura !== 'string' || apertura.length > 32 || !Number.isFinite(precio) || precio < 0) {
    return res.status(400).json({ error: 'El pedido guardado no es válido' });
  }
  if (usuario !== req.usuario.id) return res.status(403).json({ error: 'Ingresá con el usuario que guardó el pedido' });
  try {
    const fila = await db.get('SELECT id FROM identidad_pedidos_offline WHERE singleton=TRUE');
    if (fila?.id !== base) return res.status(409).json({ error: 'La base de este local cambió. Revisá el pedido antes de volver a ingresarlo.' });
    const itemId = await cuentaService.agregarItem(cuentaId, precioPlatoId, cantidad, null, subcuentaId,
      { id, usuario, precio, apertura });
    res.json({ id, itemId });
  } catch (err) {
    if (err.pedidoStatus) return res.status(err.pedidoStatus).json({ error: err.message });
    next(err);
  }
});

router.post('/cuentas/:id/items', async (req, res) => {
  const { precio_plato_id, cantidad, notas, subcuenta_id } = req.body || {};
  const id = Number(req.params.id);
  if (!idPositivo(id) || !idPositivo(precio_plato_id) ||
      !Number.isInteger(cantidad) || cantidad < 1 || cantidad > 1000 ||
      (subcuenta_id != null && !idPositivo(subcuenta_id)) ||
      (notas != null && (typeof notas !== 'string' || notas.length > 200))) {
    return res.status(400).json({ error: 'Cuenta, producto, cantidad o detalle inválido' });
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
  if (!restaurante.inventario) return res.status(404).json({ error: 'En las sodas no está disponible Ajustar precio.' });
  const { precio_nuevo, motivo } = req.body || {};
  if (!Number.isSafeInteger(precio_nuevo) || precio_nuevo <= 0 || precio_nuevo > 10000000 || !motivo) {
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
