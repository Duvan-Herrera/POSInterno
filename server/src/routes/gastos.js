const express = require('express');
const { db, transaccion } = require('../db');
const { permitir } = require('../middleware/auth');
const router = express.Router();
const METODOS = new Set(['efectivo','sinpe','transferencia','tarjeta','otro']);
const fechaValida = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v + 'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10) === v;
const normalizar = (v, max) => typeof v === 'string' ? v.trim().slice(0,max+1) : '';
const error = (res, msg) => res.status(400).json({error:msg});

router.get('/gastos', permitir('administrador','dueno'), async (req,res,next) => {
 try {
  const { desde, hasta } = req.query;
  if (!fechaValida(desde) || !fechaValida(hasta) || hasta < desde ||
      (Date.parse(hasta)-Date.parse(desde))/86400000 > 366) return error(res,'Seleccioná un rango válido de máximo 366 días');
  const rango = [desde,hasta];
  const condicion = `registrado_en >= ($1::date AT TIME ZONE 'America/Costa_Rica') AND registrado_en < (($2::date + 1) AT TIME ZONE 'America/Costa_Rica')`;
  const [movimientos, resumen, ventas] = await Promise.all([
   db.all(`SELECT g.id,g.proveedor,g.concepto,g.monto_colones,g.metodo_pago,g.referencia,g.registrado_en,
      g.anulado,g.motivo_anulacion,g.anulado_en,u.nombre AS registrado_por_nombre,ua.nombre AS anulado_por_nombre
     FROM gastos_proveedores g JOIN usuarios u ON u.id=g.registrado_por
     LEFT JOIN usuarios ua ON ua.id=g.anulado_por
     WHERE ${condicion} ORDER BY g.registrado_en DESC,g.id DESC LIMIT 1000`, rango),
   db.all(`SELECT metodo_pago, COUNT(*) AS cantidad, COALESCE(SUM(monto_colones),0) AS total
       FROM gastos_proveedores WHERE ${condicion} AND anulado=FALSE GROUP BY metodo_pago ORDER BY metodo_pago`, rango),
   db.get(`SELECT COALESCE(SUM(pg.monto_total),0) AS total,
      COALESCE(SUM(COALESCE((SELECT SUM(pm.monto) FROM pagos_metodos pm
         WHERE pm.pago_id=pg.id AND pm.metodo_pago='efectivo'),
         CASE WHEN pg.metodo_pago='efectivo' THEN pg.monto_total ELSE 0 END)),0) AS efectivo
     FROM pagos pg WHERE pg.estado='activa' AND pg.fecha::timestamp::date BETWEEN $1::date AND $2::date`, rango),
  ]);
  res.json({ movimientos, resumen, total:resumen.reduce((a,x)=>a+Number(x.total),0),
    efectivo: Number(resumen.find(x=>x.metodo_pago==='efectivo')?.total || 0),
    ventas: {total:Number(ventas?.total||0), efectivo:Number(ventas?.efectivo||0)},
    limite:1000 });
 } catch(e) { next(e); }
});

router.post('/gastos', permitir('administrador'), async (req,res,next) => {
 try {
  const { proveedor, concepto, monto, metodo_pago, referencia } = req.body || {};
  const pr=normalizar(proveedor,120), co=normalizar(concepto,250), re=normalizar(referencia || '',120);
  if (pr.length < 2 || pr.length>120) return error(res,'Indicá el nombre del proveedor (2 a 120 caracteres)');
  if (co.length < 3 || co.length>250) return error(res,'Indicá el concepto del gasto (3 a 250 caracteres)');
  if (re.length>120) return error(res,'Referencia demasiado larga');
  if (!Number.isSafeInteger(monto) || monto <= 0 || monto > 100000000) return error(res,'Monto inválido: ingresá colones enteros');
  if (!METODOS.has(metodo_pago)) return error(res,'Método de pago inválido');
  const registro=await db.get(`INSERT INTO gastos_proveedores
   (proveedor,concepto,monto_colones,metodo_pago,referencia,registrado_por)
   VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,[pr,co,monto,metodo_pago,re||null,req.usuario.id]);
  res.status(201).json({id:registro.id,ok:true});
 } catch(e) { next(e); }
});

router.post('/gastos/:id/anular', permitir('administrador'), async(req,res,next)=>{
 try {
  const id=Number(req.params.id),motivo=normalizar(req.body?.motivo,250);
  if (!Number.isSafeInteger(id)||id<=0) return error(res,'Identificador inválido');
  if (motivo.length<6||motivo.length>250) return error(res,'Indicá el motivo (6 a 250 caracteres)');
  const resultado=await db.run(`UPDATE gastos_proveedores SET anulado=TRUE,
      motivo_anulacion=$2,anulado_por=$3,anulado_en=NOW()
      WHERE id=$1 AND anulado=FALSE RETURNING id`,[id,motivo,req.usuario.id]);
  if (!resultado.rowCount) return res.status(409).json({error:'El gasto no existe o ya fue anulado'});
  res.json({ok:true});
 } catch(e) { next(e); }
});
module.exports=router;
