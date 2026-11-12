const test = require('node:test');
const assert = require('node:assert/strict');
const { tipoImagen } = require('../src/routes/menu');

test('las fotos aceptadas se reconocen por sus bytes, no por su extensión', () => {
  assert.equal(tipoImagen(Buffer.from('ffd8ff00', 'hex')).mime, 'image/jpeg');
  assert.equal(tipoImagen(Buffer.from('89504e470d0a1a0a', 'hex')).ext, 'png');
  assert.equal(tipoImagen(Buffer.from('RIFF1234WEBP', 'ascii')).ext, 'webp');
  assert.equal(tipoImagen(Buffer.from('<script>alert(1)</script>')), null);
});
