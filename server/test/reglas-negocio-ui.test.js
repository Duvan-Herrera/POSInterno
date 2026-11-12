const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const leer = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('comprobante interno usa fecha Costa Rica y secuencia bajo bloqueo transaccional', () => {
  const codigo = leer('src/services/cuentaService.js');
  assert.match(codigo, /pg_advisory_xact_lock/);
  assert.match(codigo, /America\/Costa_Rica/);
  assert.match(codigo, /fecha\}-\$\{String\(numero\)\.padStart\(4, '0'\)/);
  assert.match(codigo, /numero > 9999/);
});

test('análisis de ventas utiliza rango, total, cantidad, evolución y medios', () => {
  const pagina = leer('public/reportes.html');
  assert.match(pagina, /id="rango-desde"/);
  assert.match(pagina, /id="rango-hasta"/);
  assert.match(pagina, /resumen-ventas-simple/);
  assert.match(pagina, /r.total_vendido/);
  assert.match(pagina, /r.numero_facturas/);
  assert.doesNotMatch(pagina, /ticket_promedio|Ticket promedio/);
  assert.match(pagina, /porMetodoPago/);
  assert.match(pagina, /r\.evolucion/);
  const rutas = leer('src/routes/reportes.js');
  assert.match(rutas, /ventas-rango/);
  assert.match(rutas, /366/);
});

test('informes de inventario usan plantilla temática por restaurante', () => {
  const codigo = leer('src/services/reporteInsumosService.js');
  for (const tema of ['marino', 'naranja', 'deportivo']) {
    assert.match(codigo, new RegExp(tema+': \\{ principal:'));
  }
  assert.match(codigo, /restaurante\.nombre/);
});
