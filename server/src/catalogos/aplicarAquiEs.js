const { menuAquiEs } = require('./aquiEs');
const VERSION = 'aqui-es-menu-2026-11-v1';

async function aplicarCatalogoAquiEs(codigo, transaccion) {
  if (codigo !== 'aqui_es') return false;
  return transaccion(async tx => {
    await tx.run('SELECT pg_advisory_xact_lock(726115,26)');
    await tx.run('CREATE TABLE IF NOT EXISTS catalogos_aplicados (version TEXT PRIMARY KEY)');
    if (await tx.get('SELECT version FROM catalogos_aplicados WHERE version=$1',[VERSION])) return false;
    // Conservar platos históricos, recetas, imágenes y referencias de pedidos.
    await tx.run('UPDATE platos SET disponible=0 WHERE disponible=1');
    let orden = 0;
    for (const [categoria, productos] of Object.entries(menuAquiEs)) {
      const nombres = ({ Pollo: ['Pollo','Pollos'], Ceviche: ['Ceviche','Ceviches'], Surtida: ['Surtida','Surtidas'] })[categoria] || [categoria];
      const previa = await tx.get(
        'SELECT id FROM categorias WHERE nombre=ANY($1::text[]) ORDER BY CASE WHEN nombre=$2 THEN 0 ELSE 1 END,id LIMIT 1',
        [nombres,categoria]);
      orden++;
      const categoriaId = previa ? previa.id : (await tx.run(
        'INSERT INTO categorias (nombre,orden) VALUES ($1,$2) RETURNING id',[categoria,orden])).lastInsertRowid;
      if (previa) await tx.run('UPDATE categorias SET nombre=$1,orden=$2 WHERE id=$3',[categoria,orden,categoriaId]);
      for (const [nombre, variantes, descripcion] of productos) {
        const anterior = await tx.get(
          'SELECT id FROM platos WHERE categoria_id=$1 AND lower(nombre)=lower($2) ORDER BY id LIMIT 1',
          [categoriaId,nombre]);
        const platoId = anterior ? anterior.id : (await tx.run(
          'INSERT INTO platos (categoria_id,nombre,descripcion) VALUES ($1,$2,$3) RETURNING id',[categoriaId,nombre,descripcion || null])).lastInsertRowid;
        if (anterior) await tx.run('UPDATE platos SET disponible=1,descripcion=COALESCE($2,descripcion) WHERE id=$1',[platoId,descripcion || null]);
        await tx.run('UPDATE precios_plato SET disponible=0 WHERE plato_id=$1',[platoId]);
        for (const [tamano,precio] of Array.isArray(variantes) ? variantes : [['único',variantes]]) {
          const precioAnterior = await tx.get('SELECT id FROM precios_plato WHERE plato_id=$1 AND tamano=$2 ORDER BY id LIMIT 1',[platoId,tamano]);
          if (precioAnterior) await tx.run('UPDATE precios_plato SET precio=$1,disponible=1 WHERE id=$2',[precio,precioAnterior.id]);
          else await tx.run('INSERT INTO precios_plato (plato_id,tamano,precio) VALUES ($1,$2,$3)',[platoId,tamano,precio]);
        }
      }
    }
    await tx.run('INSERT INTO catalogos_aplicados (version) VALUES ($1)',[VERSION]);
    return true;
  });
}
module.exports = { aplicarCatalogoAquiEs };
