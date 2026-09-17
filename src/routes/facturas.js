const express = require('express');
const { db } = require('../db');
const cuentaService = require('../services/cuentaService');
const { anularFacturaCompleta } = require('../services/anulacionService');
const router = express.Router();

router.get('/facturas', async (req, res) => {
  const { desde, hasta, texto } = req.query;

  let sql = `
    SELECT pg.id, pg.cuenta_id, pg.monto_total, pg.metodo_pago, pg.estado, pg.fecha, pg.numero_factura,
      (SELECT STRING_AGG(ps.etiqueta, ' + ')
       FROM grupo_puntos gp
       JOIN puntos_servicio ps ON ps.id = gp.punto_id
       WHERE gp.grupo_id = c.grupo_id) AS mesas
    FROM pagos pg
    JOIN cuentas c ON c.id = pg.cuenta_id
    WHERE 1=1
  `;
  const params = [];

  if (desde) {
    params.push(desde);
    sql += ` AND pg.fecha >= $${params.length}`;
  }
  if (hasta) {
    params.push(hasta);
    sql += ` AND pg.fecha <= $${params.length}`;
  }
  if (texto) {
    params.push(`%${texto}%`);
    sql += ` AND pg.numero_factura LIKE $${params.length}`;
  }

  sql += ' ORDER BY pg.fecha DESC LIMIT 200';

  res.json(await db.all(sql, params));
});

router.get('/facturas/:numero', async (req, res) => {
  const pago = await db.get(
    `SELECT pg.*,
      (SELECT STRING_AGG(ps.etiqueta, ' + ')
       FROM grupo_puntos gp
       JOIN puntos_servicio ps ON ps.id = gp.punto_id
       JOIN cuentas c ON c.grupo_id = gp.grupo_id
       WHERE c.id = pg.cuenta_id) AS mesas
     FROM pagos pg
     WHERE pg.numero_factura = $1`,
    [req.params.numero]
  );
  if (!pago) return res.status(404).json({ error: 'Factura no encontrada' });

  const metodos = await db.all('SELECT metodo_pago, monto FROM pagos_metodos WHERE pago_id = $1', [
    pago.id,
  ]);

  const items = await db.all(
    `SELECT ic.*, p.nombre AS plato_nombre, s.nombre AS subcuenta_nombre
     FROM pagos_items pi
     JOIN items_cuenta ic ON ic.id = pi.item_id
     JOIN platos p ON p.id = ic.plato_id
     LEFT JOIN subcuentas s ON s.id = ic.subcuenta_id
     WHERE pi.pago_id = $1`,
    [pago.id]
  );

  res.json({ ...pago, metodos, items });
});

router.delete('/facturas/:numero', async (req, res) => {
  try {
    const resultado = await cuentaService.eliminarPago(req.params.numero);
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Anulación total de una factura ya cobrada, con PIN de administrador.
// No borra el registro: lo marca como 'anulada' y deja todo en historial_anulaciones.
router.post('/facturas/:numero/anular', async (req, res) => {
  const { pin, solicitado_por, autorizado_por, motivo, ya_se_preparo } = req.body;
  try {
    const resultado = await anularFacturaCompleta(req.params.numero, {
      pin,
      solicitadoPor: solicitado_por,
      autorizadoPor: autorizado_por,
      motivo,
      yaSePreparo: Boolean(ya_se_preparo),
    });
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
