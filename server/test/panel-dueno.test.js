const {test}=require('node:test');
const assert=require('node:assert/strict');
const {runInNewContext}=require('node:vm');
const {readFileSync}=require('node:fs');

test('tarjetas seleccionan el reporte en la misma pantalla sin perder las fechas',async()=>{
  class Nodo {
    constructor(){this.children=[];this.dataset={};this.attrs={};}
    append(...children){this.children.push(...children);}
    replaceChildren(){this.children=[];}
    setAttribute(k,v){this.attrs[k]=v;}
    addEventListener(_,fn){this.click=fn;}
    focus(){this.enfocado=true;}
  }
  const nodos=new Map();
  const obtener=(id)=>{if(!nodos.has(id))nodos.set(id,new Nodo());return nodos.get(id);};
  obtener('periodo-ventas-dueno').value='mes';
  const llamadas=[];
  const reporte={total_vendido:2500,numero_facturas:1,evolucion:[],platosMasVendidos:[],porMetodoPago:[]};
  const html=readFileSync(require.resolve('../public/reporte-dueno.html'),'utf8');
  const codigo=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
  runInNewContext(codigo,{URLSearchParams,document:{getElementById:obtener,createElement:()=>new Nodo()},
    apiGet:async ruta=>{
      const q=new URLSearchParams(ruta.split('?')[1]);
      llamadas.push(q);
      return {locales:q.get('restaurante')==='todos'
        ? ['rancho','aqui_es','cancha'].map(id=>({id,estado:'ok',reporte}))
        : [{id:q.get('restaurante'),estado:'ok',nombre:'SportBar La Cancha',reporte}]};
    }});
  const esperar=()=>new Promise(resolve=>setImmediate(resolve));
  await esperar();
  const tarjetas=obtener('selector-locales').children;
  assert.equal(tarjetas.length,4);
  assert.equal(llamadas[0].get('restaurante'),'todos');
  assert.match(obtener('total').textContent,/7\D500/);
  tarjetas[1].children.at(-1).click();
  await esperar();
  assert.equal(llamadas.at(-1).get('restaurante'),'cancha');
  assert.equal(llamadas.at(-1).get('inicio'),llamadas[0].get('inicio'));
  assert.equal(obtener('detalle-local').hidden,false);
  assert.equal(obtener('titulo-reporte').enfocado,true);
  tarjetas[3].children.at(-1).click();
  await esperar();
  assert.equal(llamadas.at(-1).get('restaurante'),'todos');
  assert.equal(obtener('detalle-local').hidden,true);
});

test('la navegación del dueño pasa de dos enlaces de reportes a uno',async()=>{
  const hacerEnlace=href=>({href, getAttribute:()=>href, classList:{contains:()=>false,add(){}},
    setAttribute(){},remove(){this.eliminado=true;}});
  const enlaces=['/restaurantes.html','/reporte-dueno.html'].map(hacerEnlace);
  const nav={querySelectorAll:()=>enlaces,appendChild(){},prepend(){throw Error('enlace duplicado');}};
  runInNewContext(readFileSync(require.resolve('../public/js/nav.js'),'utf8'),{
    fetch:async()=>({ok:true,json:async()=>({rol:'dueno'})}),
    localStorage:{setItem(){}},location:{pathname:'/reporte-dueno.html'},
    document:{documentElement:{dataset:{}},querySelector:s=>s==='.nav'?nav:{},
      querySelectorAll:s=>s==='.nav a'?enlaces:[],createElement:()=>({addEventListener(){}})},
  });
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(enlaces.filter(a=>!a.eliminado).map(a=>a.textContent),['Reportes']);
});
