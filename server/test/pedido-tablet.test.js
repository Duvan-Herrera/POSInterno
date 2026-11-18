const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {normalizarBusquedaMenu,coincideBusquedaMenu}=require('../public/js/rotulos');

test('buscar bocanas 12 años encuentra Buchanan’s 12 pero no el 18',()=>{
  const query=normalizarBusquedaMenu(' Bocanas 12 años ');
  assert.equal(coincideBusquedaMenu('Buchanan’s 12',query),true);
  assert.equal(coincideBusquedaMenu('Buchanan’s 18',query),false);
});

function pantalla(apiPost){
  const nodos={};
  const controles=[{}];
  const doc={getElementById:id=>nodos[id]??=( {dataset:{}} ),querySelectorAll:sel=>sel.includes('data-agregar-item')?controles:[]};
  const html=readFileSync(require.resolve('../public/cuenta.html'),'utf8');
  const js=html.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/    cargar\(\);\s*$/, '');
  const ctx={window:{location:{search:'?id=9'},addEventListener(){}},URLSearchParams,document:doc,apiPost,nombreSeleccionado:require('../public/js/nombres-productos').nombreSeleccionado,
    clearTimeout(){},setTimeout(){},formatoMoneda:String};
  const ui=runInNewContext(js+`
    cuentaActual={subcuentas:[]};
    platos=[{id:1,nombre:'Buchanan’s 12',precios:[{id:4,tamano:'trago'}]}];
    aplicarCuenta=(cuenta)=>{ cuentaActual=cuenta; };
    ({agregarConCantidad,agregarPersona, estado:()=>({cuentaActual,filtroPersona})});
  `,ctx);
  return {ui,nodos,controles};
}

test('un toque guarda, un doble toque no duplica y la respuesta actualiza el pedido',async()=>{
  let aceptar;
  const llamadas=[];
  const {ui,nodos,controles}=pantalla((...args)=>{
    llamadas.push(args);
    return new Promise(resolve=>{aceptar=resolve;});
  });
  const enCurso=ui.agregarConCantidad(4,1);
  assert.equal(controles[0].disabled,true);
  await ui.agregarConCantidad(4,1);
  assert.equal(llamadas.length,1);
  assert.equal(llamadas[0][1].subcuenta_id,null);
  aceptar({subcuentas:[],items:[{id:55}]});
  await enCurso;
  assert.equal(ui.estado().cuentaActual.items[0].id,55);
  assert.match(nodos['aviso-pedido'].textContent,/Agregado a General/);
  assert.equal(controles[0].disabled,false);
});

test('selecciona la persona recién agregada y muestra el rechazo de inventario',async()=>{
  const llamadas=[];
  const {ui,nodos,controles}=pantalla((ruta,cuerpo)=>{
    llamadas.push(cuerpo);
    if(ruta.endsWith('subcuentas')) return {subcuentaCreadaId:31,subcuentas:[{id:31,nombre:'Ana'}],items:[]};
    throw new Error('Stock insuficiente: Buchanan’s 12');
  });
  nodos['nombre-persona']={value:'Ana'};
  await ui.agregarPersona();
  assert.equal(ui.estado().filtroPersona,31);
  await ui.agregarConCantidad(4,1);
  assert.equal(llamadas[1].subcuenta_id,31);
  assert.match(nodos['aviso-pedido'].textContent,/Stock insuficiente/);
  assert.equal(nodos['aviso-pedido'].dataset.tipo,'error');
  assert.equal(controles[0].disabled,false);
  assert.equal(ui.estado().cuentaActual.items.length,0);
});
