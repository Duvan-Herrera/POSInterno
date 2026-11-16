const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const leer = (f) => readFileSync(join(__dirname,'..',f),'utf8');

test('el formulario único distingue venta, tragos e insumos sin enviar proveedor', async () => {
  const html = leer('public/inventario.html');
  assert.doesNotMatch(html,/proveedor|placeholder|sugerencias-bebida/i);
  assert.equal((html.match(/<form id="form-producto"/g)||[]).length,1);
  const inicio = html.indexOf('    function ajustarAltaProducto');
  const fin = html.indexOf('    async function cargar()',inicio);
  const nodos = {};
  const get = id => nodos[id] ??= {};
  const envios = [];
  Object.entries({'producto-categoria':'Cervezas','producto-nombre':' Cerveza ','producto-precio':'1800','producto-stock':'4','producto-unidad':'litro'}).forEach(([k,v])=>get(k).value=v);
  const ctx = { document:{ getElementById:get }, apiPost:(ruta,body)=>envios.push([ruta,JSON.parse(JSON.stringify(body))]), cargar:async()=>{} };
  const ui = runInNewContext(html.slice(inicio,fin)+'; ({ajustarAltaProducto,guardarProducto})',ctx);
  const guardar = () => ui.guardarProducto({ preventDefault(){}, target:{reset(){}} });
  await guardar();
  assert.deepEqual(envios[0],['/menu/bebidas',{categoria:'Cervezas',nombre:'Cerveza',stock:4,precio:1800}]);
  get('producto-categoria').value='Tragos';
  ui.ajustarAltaProducto();
  assert.equal(get('campo-stock').hidden,true);
  await guardar();
  assert.equal(envios[1][1].stock,0);
  get('producto-categoria').value='otros';
  ui.ajustarAltaProducto();
  assert.equal(get('campo-precio').hidden,true);
  await guardar();
  assert.deepEqual(envios[2],['/insumos',{categoria:'otros',nombre:'Cerveza',stock_actual:4,unidad_medida:'litro'}]);
});

test('proveedores no se gestionan en el POS ni se muestran en informes nuevos', () => {
  assert.doesNotMatch(leer('src/routes/inventario.js'),/\/proveedores|proveedor_id/);
  assert.doesNotMatch(leer('src/services/reporteInsumosService.js'),/proveedor/i);
});
