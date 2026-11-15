const {test}=require('node:test');
const assert=require('node:assert/strict');
const {nuevasBebidas,completarBebidas}=require('../src/catalogos/completarBebidas');
test('carga una vez por base: presentaciones por unidad, fresco preparado y sin duplicar lo existente',async()=>{
  for(const codigo of ['rancho','aqui_es','cancha']){
    const operaciones=[]; let id=100; const versiones=new Set();
    const tx={
      get:async(sql,args)=>sql.includes('catalogos_aplicados') ? (versiones.has(args[0])?{version:args[0]}:null)
        : sql.includes('FROM categorias WHERE') ? {id:1}
        : sql.includes('JOIN categorias') && args[1]==='H2O' ? {id:9}:null,
      run:async(sql,args)=>{operaciones.push({sql,args}); if(sql.startsWith('INSERT INTO catalogos_aplicados')) versiones.add(args[0]);return{lastInsertRowid:++id};},
    };
    assert.equal(await completarBebidas(codigo,fn=>fn(tx)),true);
    assert.equal(await completarBebidas(codigo,fn=>fn(tx)),false);
    const precios=operaciones.filter(x=>x.sql.startsWith('INSERT INTO precios_plato'));
    assert.equal(precios.length,nuevasBebidas.length-1);
    assert.equal(precios.filter(x=>x.args.at(-1)==='unidad').length,nuevasBebidas.length-2);
    assert.ok(precios.some(x=>x.sql.includes("'único'") && x.args[1]===1500));
    assert.ok(!operaciones.some(x=>/^(DELETE|TRUNCATE|UPDATE platos)/.test(x.sql)));
  }
});

test('H2O se carga a 1500 y el catálogo instalado recibe solo la corrección del precio anterior',async()=>{
  assert.equal(nuevasBebidas.find(b=>b.nombre==='H2O').precio,1500);
  const versiones=new Set(['bar-bebidas-adicionales-v1']);
  const cambios=[];
  const tx={
    get:async(sql,[version])=>{
      assert.match(sql,/FROM catalogos_aplicados/);
      return versiones.has(version)?{version}:null;
    },
    run:async(sql,args)=>{
      if(sql.startsWith('SELECT')) return;
      if(sql.startsWith('INSERT INTO catalogos_aplicados')) return versiones.add(args[0]);
      cambios.push({sql,args});
    },
  };
  const transaccion=fn=>fn(tx);
  assert.equal(await completarBebidas('cancha',transaccion),true);
  assert.equal(await completarBebidas('cancha',transaccion),false);
  assert.equal(cambios.length,1);
  assert.match(cambios[0].sql,/UPDATE precios_plato.*SET precio=\$1/);
  assert.match(cambios[0].sql,/lower\(p.nombre\)='h2o'/);
  assert.match(cambios[0].sql,/pp.precio=\$2/);
  assert.deepEqual(cambios[0].args,[1500,1200]);
});
