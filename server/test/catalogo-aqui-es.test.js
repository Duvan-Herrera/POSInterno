const {test}=require('node:test');
const assert=require('node:assert/strict');
const {menuAquiEs}=require('../src/catalogos/aquiEs');
const {aplicarCatalogoAquiEs}=require('../src/catalogos/aplicarAquiEs');

test('el PDF de Aquí Es conserva las 15 categorías, tamaños y precios propios',()=>{
  const buscar=(cat,nombre)=>menuAquiEs[cat].find(p=>p[0]===nombre);
  const variantes=(cat,nombre)=>Object.fromEntries(buscar(cat,nombre)[1]);
  assert.equal(Object.keys(menuAquiEs).length,15);
  const productos=Object.values(menuAquiEs).flat();
  assert.equal(productos.length,97);
  assert.equal(productos.reduce((n,[,p])=>n+(Array.isArray(p)?p.length:1),0),120);
  assert.equal(buscar('Bocas','Hamburguesa con papas')[1],3800);
  assert.equal(buscar('Bocas','Arroz con pollo')[1],3000);
  assert.deepEqual(variantes('Arroces','Arroz con pollo'),{medio:4000,entero:4500});
  assert.deepEqual(variantes('Sopas','Sopa de mariscos en agua'),{pequeña:3500,grande:5500});
  assert.deepEqual(variantes('Ceviche','Ceviche de camarón'),{boca:3500,fuente:4500});
  assert.deepEqual(variantes('Surtida','Surtida'),{personal:4000,mediana:8000,familiar:12000,burbuja:19000});
  assert.deepEqual(buscar('Casados','Bistec').slice(1),[3500,'Con fresco natural']);
  assert.equal(buscar('Casados','Lengua')[1],4500);
  assert.match(buscar('Mariscos','Pescado entero (pargo)')[2],/^Desde ₡8\.000/);
  assert.equal(buscar('Extras','Empaque para llevar')[1],200);
  assert.equal(menuAquiEs.Bebidas,undefined);
  for (const platos of Object.values(menuAquiEs)) {
    assert.equal(new Set(platos.map(([nombre])=>nombre.toLowerCase())).size,platos.length);
    for (const [,p] of platos) for(const [,precio] of Array.isArray(p)?p:[['único',p]]) assert.ok(Number.isInteger(precio)&&precio>0);
  }
});

test('se aplica una sola vez, solo en Aquí Es, y no borra registros históricos',async()=>{
  const ops=[];
  let aplicado=false, secuencia=20;
  const tx={
    async get(sql,args) {
      if (sql.includes('FROM catalogos_aplicados')) return aplicado ? {version:args[0]} : undefined;
      if (sql.includes('FROM categorias') && args[1]==='Bocas') return {id:4};
      if (sql.includes('FROM platos') && args[0]===4 && args[1]==='Hamburguesa con papas') return {id:7};
      if (sql.includes('FROM precios_plato') && args[0]===7 && args[1]==='único') return {id:8};
    },
    async run(sql,args) {
      ops.push({sql,args});
      if(sql.startsWith('INSERT INTO catalogos_aplicados')) aplicado=true;
      return {lastInsertRowid:++secuencia};
    }
  };
  const transaccion=fn=>fn(tx);
  assert.equal(await aplicarCatalogoAquiEs('cancha',transaccion),false);
  assert.equal(await aplicarCatalogoAquiEs('rancho',transaccion),false);
  assert.equal(ops.length,0);
  assert.equal(await aplicarCatalogoAquiEs('aqui_es',transaccion),true);
  assert.ok(ops.some(o=>o.sql==='UPDATE platos SET disponible=0 WHERE disponible=1'));
  assert.ok(ops.some(o=>o.sql.startsWith('UPDATE precios_plato SET precio=')&&o.args[0]===3800&&o.args[1]===8));
  assert.ok(ops.some(o=>o.sql.startsWith('INSERT INTO platos')&&o.args[2]?.startsWith('Desde ₡8.000')));
  assert.ok(!ops.some(o=>/^DELETE/i.test(o.sql)));
  const antes=ops.length;
  assert.equal(await aplicarCatalogoAquiEs('aqui_es',transaccion),false);
  assert.ok(ops.slice(antes).every(o=>!/^(UPDATE|INSERT)/.test(o.sql)));
});
