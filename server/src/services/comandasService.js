const { nombreSeleccionado } = require('./nombresProductos');
const sinCocina = /\b(bebidas?|frescos?|refrescos?|gaseosas?|tragos?|licores?|cervezas?|cocteles?|vinos?|tequilas?|vodkas?|whisk(?:y|ies|ys)|ron(?:es)?|antioquenos?|jugos?|batidos?|cafes?|aguas?)\b/;
function vaACocina(item) {
  const categoria = String(item.categoria_nombre || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  return Boolean(categoria && !item.insumo_bar_id && !sinCocina.test(categoria));
}
function error(mensaje, status=409) { return Object.assign(new Error(mensaje),{comandaStatus:status}); }
function detalleValido(valor) {
  if (typeof valor !== 'string' || valor.length > 200) throw error('Escribí un detalle de hasta 200 caracteres.',400);
  return valor.replace(/\s+/g,' ').trim() || null;
}
async function cuentaAbierta(tx, id) {
  const cuenta = await tx.get('SELECT id, estado, grupo_id FROM cuentas WHERE id=$1 FOR UPDATE',[id]);
  if (!cuenta || cuenta.estado!=='abierta') throw error('La cuenta no está abierta.');
  return cuenta;
}
async function editarDetalle(transaccion, id, itemId, detalle) {
  const nota = detalleValido(detalle);
  return transaccion(async tx => {
    await cuentaAbierta(tx,id);
    const item=await tx.get(`SELECT i.*, c.nombre AS categoria_nombre FROM items_cuenta i
      JOIN platos p ON p.id=i.plato_id JOIN categorias c ON c.id=p.categoria_id
      WHERE i.id=$1 AND i.cuenta_id=$2 FOR UPDATE OF i`,[itemId,id]);
    if (!item || item.estado!=='pendiente' || !vaACocina(item)) throw error('Este producto no admite detalles de cocina.');
    if (item.comanda_cocina_id) throw error('El producto ya se envió. Coordiná el cambio con cocina.');
    await tx.run('UPDATE items_cuenta SET notas=$1 WHERE id=$2',[nota,itemId]);
  });
}
async function enviarACocina(transaccion,id,filtro) {
  return transaccion(async tx => {
    const cuenta=await cuentaAbierta(tx,id);
    if (typeof filtro==='number' && !await tx.get('SELECT id FROM subcuentas WHERE cuenta_id=$1 AND id=$2',[id,filtro])) {
      throw error('Esa persona no corresponde a esta cuenta.',400);
    }
    const items=await tx.all(`SELECT i.*, p.nombre AS plato_nombre, c.nombre AS categoria_nombre, s.nombre AS subcuenta_nombre
      FROM items_cuenta i JOIN platos p ON p.id=i.plato_id JOIN categorias c ON c.id=p.categoria_id
      LEFT JOIN subcuentas s ON s.id=i.subcuenta_id
      WHERE i.cuenta_id=$1 AND i.estado='pendiente' AND i.comanda_cocina_id IS NULL
      ORDER BY i.id FOR UPDATE OF i`,[id]);
    const grupos=new Map();
    for (const i of items) {
      if (!vaACocina(i) || (filtro!=='todos' && i.subcuenta_id!==filtro)) continue;
      if (!grupos.has(i.subcuenta_id)) grupos.set(i.subcuenta_id,[]);
      grupos.get(i.subcuenta_id).push(i);
    }
    if (!grupos.size) return [];
    const puntos=await tx.all(`SELECT ps.etiqueta FROM grupo_puntos gp JOIN puntos_servicio ps ON ps.id=gp.punto_id
      WHERE gp.grupo_id=$1 ORDER BY ps.id`,[cuenta.grupo_id]);
    const mesas=puntos.map(p=>p.etiqueta).join(' + ') || 'Cuenta '+id;
    const comandas=[];
    for (const grupo of grupos.values()) {
      const lineas=grupo.map(i=>({nombre:nombreSeleccionado(i.plato_nombre, i.tamano, i.categoria_nombre), variante:null, cantidad:i.cantidad, detalle:i.notas}));
      const ticket=await tx.get(`INSERT INTO comandas_cocina (cuenta_id,nombre_cuenta,mesas,lineas)
        VALUES ($1,$2,$3,$4::jsonb) RETURNING id`,[id,grupo[0].subcuenta_nombre || null,mesas,JSON.stringify(lineas)]);
      await tx.run('UPDATE items_cuenta SET comanda_cocina_id=$1 WHERE cuenta_id=$2 AND id=ANY($3::int[])',
        [ticket.id,id,grupo.map(i=>i.id)]);
      comandas.push(ticket.id);
    }
    return comandas;
  });
}
// La comanda original queda guardada. La cola muestra solo los ítems que
// siguen pendientes de cobro y asociados a una cuenta abierta.
async function listarActivas(db) {
  const comandas = await db.all(`SELECT cmd.id, cmd.cuenta_id, cmd.nombre_cuenta, cmd.mesas, cmd.creada_en,
    jsonb_agg(jsonb_build_object('nombre',p.nombre,'variante',i.tamano,'categoria',cat.nombre,
      'cantidad',i.cantidad,'detalle',i.notas) ORDER BY i.id) AS lineas
    FROM comandas_cocina cmd
    JOIN cuentas c ON c.id=cmd.cuenta_id AND c.estado='abierta'
    JOIN items_cuenta i ON i.comanda_cocina_id=cmd.id AND i.cuenta_id=c.id AND i.estado='pendiente'
    JOIN platos p ON p.id=i.plato_id
    JOIN categorias cat ON cat.id=p.categoria_id
    GROUP BY cmd.id, cmd.cuenta_id, cmd.nombre_cuenta, cmd.mesas, cmd.creada_en
    ORDER BY cmd.creada_en DESC, cmd.id DESC`);
  return comandas.map(comanda => ({...comanda, lineas: comanda.lineas.map(({categoria, ...linea}) => ({
    ...linea, nombre:nombreSeleccionado(linea.nombre, linea.variante, categoria), variante:null,
  }))}));
}
module.exports={vaACocina,editarDetalle,enviarACocina,listarActivas};
