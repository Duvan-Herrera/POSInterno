const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const publicDir = path.resolve(__dirname, '../public');
const css = fs.readFileSync(path.join(publicDir, 'css/estilo.css'), 'utf8');
const mesas = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8');
const inventario = fs.readFileSync(path.join(publicDir, 'inventario.html'), 'utf8');

test('reservar mesa tiene botón de peligro rojo y estado reservado visible', () => {
  assert.match(mesas, /class="boton reservar-mesa diminuto"/);
  assert.match(css, /\.boton\.reservar-mesa\s*\{background:#b42332/);
  assert.match(css, /\.tarjeta\.reservada\s*\{background:#8c1d2b/);
});

test('existencias y acciones de inventario usan tamaños uniformes', () => {
  assert.match(css, /\.grid-botones-existencias \.boton\s*\{width:100%;height:100%;/);
  assert.match(inventario, /class="acciones-inventario"/);
  assert.match(css, /\.acciones-inventario \.boton\s*\{width:100%;min-height:44px/);
});

test('tarjetas de platos heredan la paleta del restaurante', () => {
  assert.match(css, /html\[data-tema\] \.plato-card/);
  assert.match(css, /html\[data-tema\] \.plato-img \{background:var\(--duvly-fondo\)/);
});

test('inventario distingue editar, corregir y quitar según intención', () => {
  assert.match(css, /html\[data-tema\] \.acciones-inventario \.boton\.secundario\s*\{\s*background:transparent/);
  assert.match(css, /html\[data-tema\] \.acciones-inventario \.boton\.advertencia \{background:#23835b/);
  assert.match(css, /html\[data-tema\] \.acciones-inventario \.boton\.peligro \{background:#b42332/);
});

test('los cuatro botones de existencias usan los mismos colores básicos en todos los negocios', () => {
  for (const [numero, color] of [[1, '#2563a6'], [2, '#374151'], [3, '#b42332'], [4, '#218351']]) {
    assert.ok(css.includes(`.grid-botones-existencias .boton:nth-child(${numero}) {background:${color}!important`));
  }
  assert.doesNotMatch(css, /html\[data-tema="marino"\] \.grid-botones-existencias/);
});

test('reserva compacta y fondo de página completo', () => {
  assert.match(css, /\.tarjeta \.boton\.reservar-mesa\s*\{\s*min-height:30px/);
  assert.match(css, /html\[data-tema\] body \{background:var\(--duvly-fondo\);min-height:100vh;/);
});
