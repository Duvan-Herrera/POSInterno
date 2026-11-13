const { tragos, unidades } = require('./bar');
const VERSION = 'bar-2026-11-v1';
const RESTAURANTES_CON_BAR = new Set(['cancha', 'aqui_es', 'rancho']);

async function aplicarCatalogoBar(codigoRestaurante, transaccion) {
  if (!RESTAURANTES_CON_BAR.has(codigoRestaurante)) return false;
  return transaccion(async tx => {
    await tx.run('SELECT pg_advisory_xact_lock(726115,27)');
    await tx.run('CREATE TABLE IF NOT EXISTS catalogos_aplicados (version TEXT PRIMARY KEY)');
    if (await tx.get('SELECT version FROM catalogos_aplicados WHERE version=$1',[VERSION])) return false;
    for (const [categoria, productos] of Object.entries({...tragos,...unidades})) {
      const grupo = await tx.get('SELECT id FROM categorias WHERE nombre=$1 ORDER BY id LIMIT 1',[categoria]);
      const categoriaId = grupo?.id ?? (await tx.run(
        'INSERT INTO categorias (nombre,orden) VALUES ($1,100) RETURNING id',[categoria])).lastInsertRowid;
      const porTrago = Object.hasOwn(tragos,categoria);
      const vino = categoria === 'Vinos';
      const clase = ['Cervezas','Refrescos'].includes(categoria) ? (categoria === 'Cervezas' ? 'cervezas' : 'gaseosas') : 'licores';
      for (const [nombre,precio] of productos) {
        // Un insumo nuevo no hereda cantidades sembradas como demostración.
        const existente = !porTrago && !vino && await tx.get(
          "SELECT id FROM insumos WHERE lower(nombre)=lower($1) AND unidad_medida='unidad' AND activo=1 ORDER BY id LIMIT 1",[nombre]);
        const insumo = existente?.id ?? (await tx.run(
          'INSERT INTO insumos (nombre,unidad_medida,categoria,bar_gestionado,bar_por_trago) VALUES ($1,$2,$3,TRUE,$4) RETURNING id',
          [nombre,porTrago || vino ? 'botella' : 'unidad',clase,porTrago])).lastInsertRowid;
        if (existente) await tx.run('UPDATE insumos SET bar_gestionado=TRUE WHERE id=$1',[insumo]);
        // Desactivar duplicados del menú viejo sin borrar pedidos ni inventario.
        await tx.run('UPDATE platos SET disponible=0 WHERE lower(nombre)=lower($1) AND id IN (SELECT p.id FROM platos p JOIN categorias c ON c.id=p.categoria_id WHERE c.nombre=ANY($2::text[]))',
          [nombre,['Bebidas',categoria]]);
        const plato = (await tx.run('INSERT INTO platos (categoria_id,nombre,descripcion) VALUES ($1,$2,$3) RETURNING id',
          [categoriaId,nombre,porTrago ? 'Precio por trago' : null])).lastInsertRowid;
        await tx.run('INSERT INTO precios_plato (plato_id,tamano,precio,insumo_bar_id,modo_bar) VALUES ($1,$2,$3,$4,$5)',
          [plato,porTrago ? 'trago' : vino ? 'botella' : 'único',precio,insumo,porTrago ? 'trago' : vino ? 'botella' : 'unidad']);
      }
    }
    await tx.run('INSERT INTO catalogos_aplicados (version) VALUES ($1)',[VERSION]);
    return true;
  });
}
module.exports = { aplicarCatalogoBar };
