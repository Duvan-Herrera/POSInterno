const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const inventoryPath = require.resolve('../src/services/inventarioService');
function cargarConBase(fake) {
  delete require.cache[inventoryPath];
  const original = Module._load;
  Module._load = function(request, parent, isMain) {
    if (request === '../db' && parent?.filename === inventoryPath) {
      return { db: fake, transaccion: fake.transaccion };
    }
    return original.apply(this, arguments);
  };
  try { return require(inventoryPath); } finally { Module._load = original; }
}

function dbFalsa(stockA = 5, stockB = 4) {
  const almacen = new Map([[1, {id:1, activo:1, nombre:'Coca-Cola', stock_actual:stockA, bar_gestionado:0}], [2, {id:2, activo:1, nombre:'Bavaria', stock_actual:stockB, bar_gestionado:1}]]);
  const historial = [];
  return {
    almacen, historial,
    async transaccion(fn) {
      const copia = new Map([...almacen].map(([id, v]) => [id, {...v}]));
      const reportes = [];
      const tx = {
        async get(sql, params) { return copia.get(params[0]); },
        async run(sql, params) {
          if (sql.startsWith('UPDATE insumos')) {
            const [qty, id] = params;
            copia.get(id).stock_actual -= qty;
          } else if (sql.startsWith('INSERT INTO consumos_internos')) {
            reportes.push(params);
          }
          return {rowCount:1};
        }
      };
      const result = await fn(tx);
      for (const [k,v] of copia) almacen.set(k,v);
      historial.push(...reportes);
      return result;
    },
  };
}

test('descuenta varios productos sin contarlos como venta', async () => {
  const fake = dbFalsa();
  const service = cargarConBase(fake);
  const result = await service.registrarConsumoInternoMultiple([
    {insumo_id:2,cantidad:1},{insumo_id:1,cantidad:2}
  ], 'Consumo del dueño');
  assert.equal(result.length,2);
  assert.equal(fake.almacen.get(1).stock_actual,3);
  assert.equal(fake.almacen.get(2).stock_actual,3);
  assert.equal(fake.historial.length,2);
});
test('no descuenta nada si un producto no alcanza', async () => {
  const fake = dbFalsa();
  const service = cargarConBase(fake);
  await assert.rejects(() => service.registrarConsumoInternoMultiple([
    {insumo_id:1,cantidad:1},{insumo_id:2,cantidad:6}
  ], ''), /No hay suficientes/);
  assert.equal(fake.almacen.get(1).stock_actual,5);
  assert.equal(fake.historial.length,0);
});
test('rechaza productos repetidos y cantidades incorrectas', async () => {
  const fake = dbFalsa();
  const service = cargarConBase(fake);
  await assert.rejects(() => service.registrarConsumoInternoMultiple([
    {insumo_id:1,cantidad:2},{insumo_id:1,cantidad:1}
  ], ''), /No repitas/);
  await assert.rejects(() => service.registrarConsumoInternoMultiple([{insumo_id:1,cantidad:-1}], ''), /Revisa/);
  await assert.rejects(() => service.registrarConsumoInternoMultiple([{insumo_id:2,cantidad:0.5}], ''), /enteras/);
});
