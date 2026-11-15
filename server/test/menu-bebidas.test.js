const {test}=require('node:test');
const assert=require('node:assert/strict');
const {organizarBar}=require('../src/catalogos/organizarBar');
const {validarBebida,agregarBebida}=require('../src/services/bebidasMenuService');

test('reordena bebidas existentes una sola vez sin recrear productos, precios ni existencias',async()=>{
  let aplicado=false;
  const writes=[];
  const tx={get:async sql=>sql.includes('catalogos_aplicados')?(aplicado?{version:'v'}:null):{id:8},
    run:async (sql,args)=>{writes.push({sql,args}); if(sql.startsWith('INSERT INTO catalogos_aplicados')) aplicado=true;}};
  const transaccion=fn=>fn(tx);
  assert.equal(await organizarBar('otro',transaccion),false);
  assert.equal(await organizarBar('aqui_es',transaccion),true);
  assert.equal(await organizarBar('aqui_es',transaccion),false);
  const movimientos=writes.filter(x=>x.sql.startsWith('UPDATE platos p SET categoria_id'));
  assert.equal(movimientos.length,2);
  assert.ok(movimientos[0].args[1].includes('Vinos'));
  assert.deepEqual(movimientos[1].args[1],['Bebidas preparadas']);
  assert.ok(!writes.some(x=>/^(DELETE|INSERT INTO (platos|precios_plato|insumos)|UPDATE insumos)/.test(x.sql)));
});
test('bebida nueva exige precio y vincula inventario al mismo local',async()=>{
  const base={nombre:' Coca-Cola vidrio ',categoria:'Refrescos',precio:1200,stock:10};
  assert.throws(()=>validarBebida({...base,precio:0}));
  assert.throws(()=>validarBebida({...base,categoria:'Tragos'}));
  assert.throws(()=>validarBebida({...base,categoria:'Comidas'}));
  const writes=[];let id=5;
  const tx={get:async sql=>sql.includes('FROM categorias')?{id:1}:null,
    run:async (sql,args)=>{writes.push({sql,args});return{lastInsertRowid:++id};}};
  await agregarBebida(base,fn=>fn(tx));
  assert.deepEqual(writes.find(x=>x.sql.startsWith('INSERT INTO insumos')).args,['Coca-Cola vidrio','unidad','gaseosas',10,false]);
  assert.deepEqual(writes.at(-1).args,[8,'único',1200,7,'unidad']);
});
