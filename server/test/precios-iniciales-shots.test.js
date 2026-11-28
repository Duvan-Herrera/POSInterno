const test = require('node:test');
const assert = require('node:assert/strict');
const { tragos } = require('../src/catalogos/bar');
const { aplicarPreciosInicialesShots, VERSION } = require('../src/catalogos/preciosInicialesShots');

const lista = Object.values(tragos).flat();

test('la carga inicial usa todos los precios del catálogo y no cambia botellas', async () => {
  const vistos = [];
  const tx = {
    async get() { return undefined; },
    async run(sql, params=[]) {
      if (sql.includes('UPDATE precios_plato')) {
        assert.match(sql, /pp\.modo_bar='trago'/);
        assert.match(sql, /i\.bar_por_trago=TRUE/);
        vistos.push(params);
        return {rowCount:1};
      }
      return {rowCount:1};
    },
  };
  const r = await aplicarPreciosInicialesShots('cancha', fn => fn(tx));
  assert.equal(r.aplicados, lista.length);
  assert.deepEqual(vistos, lista.map(([nombre, precio]) => [precio, nombre]));
});

test('no se ejecuta en ninguna soda ni vuelve a pisar precios después de la primera vez', async () => {
  const noEjecutar = async () => { throw new Error('Soda no debe ejecutar SQL'); };
  for(const codigo of ['soda_nunez','soda_nunez_2']) {
    assert.equal((await aplicarPreciosInicialesShots(codigo, noEjecutar)).omitido, true);
  }
  const tx = {
    async get(sql, params) { assert.equal(params[0],VERSION); return {version:VERSION}; },
    async run(sql) { assert.doesNotMatch(sql, /UPDATE precios_plato/); return {rowCount:0}; },
  };
  assert.equal((await aplicarPreciosInicialesShots('rancho', fn => fn(tx))).omitido,true);
});

test('si falta algún shot detiene la configuración para evitar precios incompletos', async () => {
  const tx = {
    async get(){return undefined;},
    async run(sql){return {rowCount: sql.includes('UPDATE precios_plato') ? 0 : 1};},
  };
  await assert.rejects(aplicarPreciosInicialesShots('aqui_es',fn => fn(tx)), /faltan en el catálogo/);
});
