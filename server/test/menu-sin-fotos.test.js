const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

test('las tarjetas de pedido solo muestran iconos aunque el plato tenga foto guardada', () => {
  const html = readFileSync(require('node:path').join(__dirname,'../public/cuenta.html'),'utf8');
  const fuente = html.match(/function iconoPlato\(plato\) \{[\s\S]*?\n    \}/)[0];
  const icono = runInNewContext(fuente+'\niconoPlato', { EMOJI_CATEGORIA: { Bocas: '🍽️' } });
  const salida = icono({ id: 12, categoria_nombre: 'Bocas', imagen: 'https://ejemplo.invalid/plato.webp' });
  assert.match(salida, /🍽️/);
  assert.doesNotMatch(salida, /<img|\.webp/);
  assert.equal((html.match(/\$\{iconoPlato\(plato\)\}/g)||[]).length,2);
  assert.doesNotMatch(html, /fotos-piloto|plato\.imagen|\/images\/platos/);
});
