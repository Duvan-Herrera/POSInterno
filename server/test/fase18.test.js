const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const leer = p => readFileSync(new URL('../' + p, 'file://' + __filename), 'utf8');
class Elemento {
  constructor() { this.children = []; this.value = ''; this.dataset = {}; this.eventos = {}; }
  replaceChildren(...items) { this.children = items; }
  append(...items) { this.children.push(...items); }
  focus() {}
  addEventListener(nombre, fn) { this.eventos[nombre] = fn; }
  querySelectorAll() { return this.children.filter(n => n.dataset.cuentaId); }
}
function documento() {
  const elementos = new Map();
  const porId = id => {
    if (!elementos.has(id)) elementos.set(id, new Elemento());
    return elementos.get(id);
  };
  return {getElementById:porId, querySelector:s=>porId(s.slice(1)), createElement:()=>new Elemento()};
}
test('dueño consulta rango predefinido y personalizado y rechaza fechas invertidas', async () => {
  const document = documento();
  const porId = document.getElementById;
  const peticiones = [];
  porId('periodo-ventas-dueno').value = 'mes';
  const contexto = {document, URLSearchParams, window:{}, apiGet:async ruta => {
    peticiones.push(ruta);
    return {total_vendido:34000, numero_facturas:3, platosMasVendidos:[], porMetodoPago:[]};
  }};
  runInNewContext(leer('public/reporte-dueno.html').match(/<script>\s*(document.querySelector\('#nombre-local'\)[\s\S]*?)<\/script>/)[1], contexto);
  porId('periodo-ventas-dueno').value = '7dias';
  contexto.cambiarPeriodoVentas();
  const query = new URL('http://test' + peticiones.at(-1)).searchParams;
  assert.equal((Date.parse(query.get('fin'))-Date.parse(query.get('inicio')))/86400000, 6);
  contexto.seleccionarPeriodoPersonalizado();
  assert.equal(porId('periodo-ventas-dueno').value, 'personalizado');
  porId('rango-desde').value='2026-10-01';
  porId('rango-hasta').value='2026-10-12';
  await contexto.cargar();
  assert.equal(peticiones.at(-1), '/reportes/ventas-rango?inicio=2026-10-01&fin=2026-10-12');
  assert.equal(porId('facturas').textContent,'3');
  const total = peticiones.length;
  porId('rango-hasta').value='2026-09-30';
  await contexto.cargar();
  assert.equal(peticiones.length,total);
  assert.match(porId('error-reporte').textContent,/rango/);
});
test('cuentas de una misma mesa quedan separadas y el enlace depende de los permisos recibidos', async () => {
  for (const puedeGestionar of [false,true]) {
    const document = documento();
    const cuentas = [10,11].map(id => ({id, fecha_apertura:'2026-11-13', mesas:[{mesa:'Mesa 4'}],
      personas:[{id:8,nombre:'José'}], items:[{subcuenta_id:8,plato:'Ceviche',cantidad:2,precio_unitario:2500,estado:'pendiente'}]}));
    runInNewContext(leer('public/js/cuentas-abiertas.js'), {document,URLSearchParams,window:{},rotulo:x=>x,
      apiGet:async ruta => { assert.equal(ruta,'/cuentas-abiertas');return {cuentas,puedeGestionar}; }});
    await new Promise(setImmediate);
    const lista = document.getElementById('lista-abiertas');
    assert.deepEqual(lista.children.map(e=>e.dataset.cuentaId),['10','11']);
    assert.match(lista.children[0].children[0].textContent,/Mesa 4/);
    assert.equal(lista.children[0].children[2].children[0].textContent,'José · Subcuenta #8');
    assert.equal(lista.children[0].children.at(-1).children[0].href,
      puedeGestionar ? '/cuenta.html?id=10' : undefined);
    const buscar = document.getElementById('buscar-abiertas');
    buscar.value='Jose';
    buscar.eventos.input();
    assert.equal(lista.children.length,2);
    buscar.value='#11';
    buscar.eventos.input();
    assert.equal(lista.children.length,1);
  }
});
