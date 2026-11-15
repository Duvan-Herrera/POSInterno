const { agregarBebida }=require('../services/bebidasMenuService');
const VERSION='bar-bebidas-adicionales-v1';
const VERSION_PRECIO_H2O='bar-h2o-precio-1500-v1';

// Precios iniciales de trabajo, no cotizaciones del PDF.
// Adán y Eva y Smirnoff (bebida) ya vienen del catálogo original a ₡2.000.
const nuevasBebidas=Object.freeze([
  {categoria:'Refrescos',nombre:'Coca-Cola vidrio',precio:1200},
  {categoria:'Refrescos',nombre:'Coca-Cola desechable',precio:1500},
  {categoria:'Refrescos',nombre:'H2O',precio:1500},
  {categoria:'Refrescos',nombre:'Refresco natural',precio:1500,preparado:true},
  ...['Bavaria Gold','Bavaria Light','Bavaria Dark','Smirnoff Guaraná','Smirnoff verde','Smirnoff negra','Smirnoff roja']
    .map(nombre=>({categoria:'Cervezas',nombre,precio:2000})),
]);

async function completarBebidas(codigo,transaccion){
  if(!['rancho','aqui_es','cancha'].includes(codigo)) return false;
  return transaccion(async tx=>{
    await tx.run('SELECT pg_advisory_xact_lock(726115,27)');
    const aplicado=await tx.get('SELECT version FROM catalogos_aplicados WHERE version=$1',[VERSION]);
    if(!aplicado){
      await cargarBebidas(tx);
      await tx.run('INSERT INTO catalogos_aplicados (version) VALUES ($1)',[VERSION]);
    }
    if(await tx.get('SELECT version FROM catalogos_aplicados WHERE version=$1',[VERSION_PRECIO_H2O])) return !aplicado;
    await tx.run(`UPDATE precios_plato pp SET precio=$1 FROM platos p JOIN categorias c ON c.id=p.categoria_id
      WHERE pp.plato_id=p.id AND lower(c.nombre)='refrescos' AND lower(p.nombre)='h2o'
        AND p.disponible=1 AND pp.disponible=1 AND pp.tamano='único' AND pp.precio=$2`,[1500,1200]);
    await tx.run('INSERT INTO catalogos_aplicados (version) VALUES ($1)',[VERSION_PRECIO_H2O]);
    return true;
  });
}

async function cargarBebidas(tx){
    for(const b of nuevasBebidas){
      const existente=await tx.get(`SELECT p.id FROM platos p JOIN categorias c ON c.id=p.categoria_id
        WHERE lower(c.nombre)=lower($1) AND lower(p.nombre)=lower($2) AND p.disponible=1 LIMIT 1`,[b.categoria,b.nombre]);
      if(existente) continue;
      // El fresco hecho en cocina se cobra por vaso, sin fingir stock de botellas.
      if(b.preparado){
        const c=await tx.get('SELECT id FROM categorias WHERE nombre=$1 ORDER BY id LIMIT 1',[b.categoria]);
        const cid=c?.id ?? (await tx.run('INSERT INTO categorias (nombre,orden) VALUES ($1,100) RETURNING id',[b.categoria])).lastInsertRowid;
        const {lastInsertRowid:id}=await tx.run('INSERT INTO platos (categoria_id,nombre) VALUES ($1,$2) RETURNING id',[cid,b.nombre]);
        await tx.run("INSERT INTO precios_plato (plato_id,tamano,precio) VALUES ($1,'único',$2)",[id,b.precio]);
      } else {
        // Si un local ya maneja ese nombre con una unidad distinta, no tocar
        // ese insumo ni bloquear el arranque del POS por el catálogo inicial.
        const previo=await tx.get('SELECT unidad_medida,categoria,bar_por_trago FROM insumos WHERE lower(nombre)=lower($1) AND activo=1 ORDER BY id LIMIT 1',[b.nombre]);
        if(previo && (previo.unidad_medida!=='unidad' || previo.categoria!==(b.categoria==='Refrescos'?'gaseosas':'cervezas') || previo.bar_por_trago)){
          console.warn('Se conservó el inventario existente de '+b.nombre+'; revisar presentación manualmente.');
          continue;
        }
        await agregarBebida(b,fn=>fn(tx));
      }
    }
}

module.exports={nuevasBebidas,completarBebidas};
