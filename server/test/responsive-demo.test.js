const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
test('el selector de demostración requiere variable explícita',()=>{
 const app=read('src/app.js');
 assert.match(app,/DUVLY_DEMO_PREVIEW === 'true'/);
 assert.match(app,/NODE_ENV === 'development'/);
});
test('la vista del dueño permanece neutral y no cambia identidad real',()=>{
 const tema=read('public/js/tema.js');
 assert.match(tema,/vistaDueno \? 'dueno'/);
 assert.match(tema,/datos y operaciones siguen en/);
 assert.match(tema,/sessionStorage\.setItem\('duvly_vista_previa'/);
});
test('reportes admiten correos largos y botones responsivos',()=>{
 const r=read('public/reportes.html'),css=read('public/css/estilo.css');
 for (const cl of ['reporte-programado-detalle','reporte-programado-correo','reporte-programado-acciones']) {
  assert.match(r,new RegExp(`class="${cl}`));assert.match(css,new RegExp('\\.'+cl));
 }
 assert.match(css,/overflow-wrap:anywhere/);
 assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});
test('inventario en móvil apila controles sin desbordar',()=>{
 const inv=read('public/inventario.html'),css=read('public/css/estilo.css');
 assert.match(inv,/inventario-producto-controles/);
 assert.match(css,/\.inventario-producto-controles \{width:100%/);
 assert.match(css,/\.inventario-producto \.acciones-inventario/);
});
