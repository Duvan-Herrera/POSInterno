const {test}=require('node:test');
const assert=require('node:assert/strict');
const {tragos,unidades}=require('../src/catalogos/bar');
const {aplicarCatalogoBar}=require('../src/catalogos/aplicarBar');
const {rendimientoPorDefecto,consumoPorVenta,descontarBar,devolverBar}=require('../src/services/stockBar');

test('precios de venta de la última columna y vinos de botella',()=>{
  assert.equal(Object.values(tragos).flat().length,62);
  assert.equal(Object.values(unidades).flat().length,16);
  assert.equal(Object.fromEntries(unidades['Bebidas preparadas'])['Adán y Eva'],2000);
  assert.deepEqual(Object.fromEntries(unidades.Refrescos),{'Tropical Vidrio':1200,'Tropical Desechable':1500});
  assert.equal(Object.fromEntries(unidades.Vinos)['Luigi Bosca'],18000);
  assert.equal(Object.fromEntries(tragos.Whisky)['Buchanan’s 12'],3000);
  assert.equal(Object.fromEntries(tragos.Whisky).Glenfiddich,undefined);
});
test('fracciones de botella y venta por unidad',()=>{
  assert.equal(consumoPorVenta('trago',rendimientoPorDefecto(1000),20),1);
  assert.equal(consumoPorVenta('trago',rendimientoPorDefecto(700),15),1);
  assert.equal(consumoPorVenta('trago',rendimientoPorDefecto(750),15),1);
  assert.equal(consumoPorVenta('botella',20,1),1);
  assert.equal(consumoPorVenta('unidad',null,1),1);
  assert.throws(()=>consumoPorVenta('trago',null,1),/Configura/);
});
test('20 tragos de dos Buchanan’s dejan una botella y se devuelve la dosis histórica',async()=>{
  const i={nombre:'Buchanan’s',stock_actual:2,bar_rendimiento:20};
  const tx={get:async sql=>{assert.match(sql,/FOR UPDATE/);return i;},run:async (sql,[cantidad,id])=>{
    assert.equal(id,10);
    i.stock_actual += sql.includes('stock_actual+$1') ? cantidad : -cantidad;
  }};
  for(let n=0;n<20;n++) assert.equal(await descontarBar(tx,10,'trago',1),0.05);
  assert.ok(Math.abs(i.stock_actual-1)<1e-10);
  assert.equal(await descontarBar(tx,10,'botella',1),1);
  await assert.rejects(()=>descontarBar(tx,10,'trago',1),/insuficiente/);
  i.bar_rendimiento=15;
  await devolverBar(tx,{insumo_bar_id:10,consumo_bar:0.05});
  assert.ok(Math.abs(i.stock_actual-0.05)<1e-10);
});
test('los tres restaurantes reciben el mismo catálogo una vez en su propia base',async()=>{
  const crearBase=()=>{
    let aplicado=false,id=0;
    const writes=[];
    const tx={
      get:async sql=>sql.includes('FROM catalogos_aplicados') && aplicado ? {} : null,
      run:async (sql,args)=>{
        writes.push({sql,args});
        if(sql.startsWith('INSERT INTO catalogos_aplicados')) aplicado=true;
        return {lastInsertRowid:++id};
      },
    };
    return { writes, transaccion:fn=>fn(tx) };
  };
  assert.equal(await aplicarCatalogoBar('otro',()=>{throw Error('no debe tocar BD');}),false);
  for(const restaurante of ['cancha','aqui_es','rancho']){
    const {writes,transaccion}=crearBase();
    assert.equal(await aplicarCatalogoBar(restaurante,transaccion),true);
    const productos=writes.filter(x=>x.sql.startsWith('INSERT INTO precios_plato'));
    assert.equal(productos.length,78);
    assert.equal(productos.filter(x=>x.args.at(-1)==='trago').length,62);
    assert.equal(productos.filter(x=>x.args.at(-1)==='botella').length,5);
    const antes=writes.length;
    assert.equal(await aplicarCatalogoBar(restaurante,transaccion),false);
    assert.ok(writes.slice(antes).every(x=>! /^(UPDATE|INSERT|DELETE)/.test(x.sql)));
  }
});
