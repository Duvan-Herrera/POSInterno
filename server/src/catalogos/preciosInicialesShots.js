// Aplicación única de los precios iniciales de los shots del catálogo recibido.
// Después de aplicarse no se vuelven a sobrescribir ajustes del restaurante.
const { tragos } = require('./bar');
const VERSION = 'shots-precios-iniciales-2026-11-v1';
const RESTAURANTES = new Set(['rancho', 'aqui_es', 'cancha']);

async function aplicarPreciosInicialesShots(codigo, transaccion) {
  if (!RESTAURANTES.has(codigo)) return { aplicados: 0, omitido: true };
  return transaccion(async tx => {
    await tx.run('SELECT pg_advisory_xact_lock(726115,27)');
    await tx.run('CREATE TABLE IF NOT EXISTS catalogos_aplicados (version TEXT PRIMARY KEY)');
    if (await tx.get('SELECT version FROM catalogos_aplicados WHERE version=$1', [VERSION])) {
      return { aplicados: 0, omitido: true };
    }
    let aplicados = 0;
    const faltantes = [];
    for (const productos of Object.values(tragos)) {
      for (const [nombre, precio] of productos) {
        // Actualizar únicamente la presentación por trago del catálogo administrado.
        // Nunca alterar el precio de la botella completa ni pedidos ya abiertos.
        const resultado = await tx.run(`UPDATE precios_plato pp SET precio=$1
          FROM platos p JOIN insumos i ON i.nombre=p.nombre
          WHERE pp.plato_id=p.id AND pp.insumo_bar_id=i.id
            AND pp.modo_bar='trago' AND pp.disponible=1 AND p.disponible=1
            AND i.bar_gestionado=TRUE AND i.bar_por_trago=TRUE
            AND lower(p.nombre)=lower($2)
          RETURNING pp.id`, [precio, nombre]);
        const filas = Number(resultado.changes ?? resultado.rowCount ?? 0);
        if (filas === 0) faltantes.push(nombre);
        else aplicados += filas;
      }
    }
    // No marcar la inicialización como completa si faltaron productos: todo se
    // revierte, sin dejar algunos precios inicializados y otros no.
    if (faltantes.length) throw new Error('No se configuraron shots: faltan en el catálogo ' + faltantes.join(', '));
    await tx.run('INSERT INTO catalogos_aplicados (version) VALUES ($1)', [VERSION]);
    return { aplicados, omitido: false };
  });
}

module.exports = { aplicarPreciosInicialesShots, VERSION };
