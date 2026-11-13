const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {rotulo,buscarTexto}=require('../public/js/rotulos');
test('rótulos y búsqueda conservan valores internos y aceptan nombres sin tilde',()=>{
  assert.equal(rotulo('sinpe'),'SINPE Móvil');
  assert.equal(rotulo('efectivo'),'Efectivo');
  assert.equal(rotulo('pendiente'),'Pendiente');
  assert.equal(rotulo('miercoles'),'Miércoles');
  assert.equal(buscarTexto(' CAMARÓN '),'camaron');
});
test('cobra los consumos elegidos y reusa la misma operación después de un error de red',async()=>{
  class E {
    constructor(){this.children=[];this.style={};this.campos={};}
    append(...n){this.children.push(...n);}
    replaceChildren(...n){this.children=n;}
    focus(){}
    addEventListener(){}
    querySelector(k){return this.campos[k]??=(k==='select'?{value:'efectivo',focus(){}}:new E());}
  }
  const elementos={};
  const get=id=>elementos[id]??=new E();
  const peticiones=[];
  const registro=new Map();
  const contexto={rotulo,window:{},document:{getElementById:get,createElement:()=>new E()},
    crypto:{randomUUID:()=> 'op-'+(peticiones.length+1)},sessionStorage:{getItem:k=>registro.get(k),setItem:(k,v)=>registro.set(k,v),removeItem:k=>registro.delete(k)},
    avisar:async()=>{},apiPost:async(r,p)=>{
      peticiones.push({r,p});
      if(peticiones.length===1) throw new Error('Sin respuesta');
      return {numeroFactura:'F-1',montoTotal:3000};
    }};
  runInNewContext(readFileSync('public/js/cobro-abierto.js','utf8'),contexto);
  let recargas=0;
  contexto.window.abrirCobroAbierto({id:9,mesas:[{mesa:'Mesa 1'}],personas:[]},
    [{id:21,plato:'ceviche',cantidad:2,precio_unitario:1500}],async()=>{recargas++;},new E());
  get('cobro-metodos').children[0].querySelector('input').value=1000;
  await get('cobro-confirmar').onclick();
  assert.equal(peticiones.length,0);
  get('cobro-metodos').children[0].querySelector('input').value=3000;
  await get('cobro-confirmar').onclick();
  assert.equal(get('cobro-abierto').style.display,'flex');
  await get('cobro-confirmar').onclick();
  assert.equal(peticiones[1].r,'/cuentas/9/pagar');
  assert.equal(JSON.stringify(peticiones[0]),JSON.stringify(peticiones[1]));
  assert.equal(JSON.stringify(peticiones[1].p.item_ids),'[21]');
  assert.equal(recargas,1);
  assert.equal(get('cobro-abierto').style.display,'none');
});
