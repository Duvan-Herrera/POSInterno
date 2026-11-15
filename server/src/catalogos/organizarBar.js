const VERSION='bar-menu-secciones-v2';
const ORIGEN_TRAGOS=['Tequilas','Vodkas','Ron','Whisky','Antioqueños','Otros licores','Vinos'];
async function organizarBar(codigo, transaccion) {
  if (!['cancha','aqui_es','rancho'].includes(codigo)) return false;
  return transaccion(async tx=>{
    await tx.run('SELECT pg_advisory_xact_lock(726115,27)');
    if(await tx.get('SELECT version FROM catalogos_aplicados WHERE version=$1',[VERSION])) return false;
    for(const [origen,destino] of [[ORIGEN_TRAGOS,'Tragos'],[['Bebidas preparadas'],'Cervezas']]){
      const categoria=await tx.get('SELECT id FROM categorias WHERE nombre=$1 ORDER BY id LIMIT 1',[destino]);
      const id=categoria?.id ?? (await tx.run('INSERT INTO categorias (nombre,orden) VALUES ($1,100) RETURNING id',[destino])).lastInsertRowid;
      await tx.run(`UPDATE platos p SET categoria_id=$1 FROM categorias c
        WHERE p.categoria_id=c.id AND c.nombre=ANY($2::text[])
        AND EXISTS (SELECT 1 FROM precios_plato pp WHERE pp.plato_id=p.id AND pp.insumo_bar_id IS NOT NULL)`,[id,origen]);
    }
    // Renombrar el menú, sin cambiar IDs, precio, presentación o stock.
    for(const formato of ['Vidrio','Desechable']){
      await tx.run(`UPDATE platos p SET nombre=$1 FROM categorias c
        WHERE p.categoria_id=c.id AND c.nombre='Refrescos' AND p.nombre=$2
        AND EXISTS (SELECT 1 FROM precios_plato pp WHERE pp.plato_id=p.id AND pp.insumo_bar_id IS NOT NULL)`,
      ['Tropical '+formato.toLowerCase(),'Tropical '+formato]);
    }
    await tx.run('INSERT INTO catalogos_aplicados (version) VALUES ($1)',[VERSION]);
    return true;
  });
}
module.exports={organizarBar};
