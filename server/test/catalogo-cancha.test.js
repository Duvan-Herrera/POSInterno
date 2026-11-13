const {test}=require('node:test');
const assert=require('node:assert/strict');
const {menuCancha}=require('../src/catalogos/cancha');
const {aplicarCatalogoCancha}=require('../src/catalogos/aplicarCancha');
test('el catálogo conserva las 12 opciones mini y los 12 casados del POS base',()=>{
  assert.equal(Object.values(menuCancha).flat().length,86);
  assert.equal(menuCancha['Mini menús'].length,12);
  assert.equal(menuCancha.Casados.length,12);
  const variantes=(categoria,plato)=>Object.fromEntries(menuCancha[categoria].find(p=>p[0]===plato)[1]);
  assert.deepEqual(variantes('Ceviches','Ceviche de pescado'),{boca:3000,fuente:4000});
  assert.deepEqual(variantes('Mini menús','Mini taco'),{'de maíz':2000,'de harina':2000});
  for (const platos of Object.values(menuCancha)) assert.equal(new Set(platos.map(([nombre])=>nombre)).size,platos.length);
});
test('solo cambia La Cancha, se aplica una vez y conserva las referencias existentes',async()=>{
  const operaciones=[];
  let aplicado=false, secuencia=20;
  const tx={
    async get(sql,args) {
      if (sql.includes('FROM catalogos_aplicados')) return aplicado ? {version:args[0]} : undefined;
      if (sql.includes('FROM categorias') && args[1]==='Bocas') return {id:4};
      if (sql.includes('FROM platos') && args[0]===4 && args[1]==='Chicharrón') return {id:7};
      if (sql.includes('FROM precios_plato') && args[0]===7 && args[1]==='único') return {id:8};
    },
    async run(sql,args) {
      operaciones.push({sql,args});
      if (sql.startsWith('INSERT INTO catalogos_aplicados')) aplicado=true;
      return {lastInsertRowid:++secuencia};
    }
  };
  const transaccion=fn=>fn(tx);
  assert.equal(await aplicarCatalogoCancha('rancho',transaccion),false);
  assert.equal(await aplicarCatalogoCancha('aqui_es',transaccion),false);
  assert.equal(operaciones.length,0);
  assert.equal(await aplicarCatalogoCancha('cancha',transaccion),true);
  assert.ok(operaciones.some(o=>o.sql==='UPDATE platos SET disponible=0 WHERE disponible=1'));
  assert.ok(operaciones.some(o=>o.sql.startsWith('UPDATE precios_plato SET precio=')&&o.args[1]===8&&o.args[0]===3500));
  assert.ok(!operaciones.some(o=>/^DELETE/i.test(o.sql)));
  const antes=operaciones.length;
  assert.equal(await aplicarCatalogoCancha('cancha',transaccion),false);
  assert.ok(operaciones.slice(antes).every(o=>! /^(UPDATE|INSERT)/.test(o.sql)));
});
