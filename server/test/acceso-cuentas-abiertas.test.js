const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const leer = p => readFileSync(new URL('../' + p, 'file://' + __filename), 'utf8');

test('la pantalla admite mesero y administrador y redirige al dueño', async () => {
  for (const rol of ['mesero', 'administrador', 'dueno']) {
    const contexto = {module:{exports:{}}, require:nombre=>nombre==='./seguridad' ? require('../src/middleware/seguridad') : { buscarSesion:async()=>({rol}), restaurante:{} }};
    runInNewContext(leer('src/middleware/auth.js'), contexto);
    const {protegerPaginas, permitir} = contexto.module.exports;
    let pasa = false, destino;
    await protegerPaginas({path:'/cuentas-abiertas.html',headers:{}},
      {redirect: ruta=>{destino=ruta;}}, ()=>{pasa=true;});
    assert.equal(pasa,rol!=='dueno');
    assert.equal(destino,rol==='dueno'?'/restaurantes.html':undefined);
    let httpStatus;
    pasa=false;
    permitir('administrador','mesero')({usuario:{rol}},
      {status(n){httpStatus=n;return this;},json(){}},()=>{pasa=true;});
    assert.equal(pasa,rol!=='dueno');
    assert.equal(httpStatus,rol==='dueno'?403:undefined);
  }
  assert.match(leer('src/app.js'),/app\.get\('\/api\/cuentas-abiertas', permitir\('administrador', 'mesero'\)/);
  assert.match(leer('public/js/nav.js'),/\['administrador', 'mesero'\]\.includes\(user\.rol\)\) \{\s*const abiertas[\s\S]+?if \(principal\) principal\.before\(abiertas\)/);
});
