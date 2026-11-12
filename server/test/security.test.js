const test = require('node:test');
const assert = require('node:assert/strict');
const { hashPassword, verificarPassword, ROLES } = require('../src/services/authService');
const { permitir, protegerOrigen } = require('../src/middleware/auth');
const { validarDestinatarios, permitidos } = require('../src/services/destinatariosService');

test('contraseñas se almacenan con sal distinta y se verifican', async () => {
  const first = await hashPassword('Clave-Duvly-Excelente-123');
  const second = await hashPassword('Clave-Duvly-Excelente-123');
  assert.notEqual(first, second);
  assert.equal(await verificarPassword('Clave-Duvly-Excelente-123', first), true);
  assert.equal(await verificarPassword('Contraseña-incorrecta', first), false);
  await assert.rejects(() => hashPassword('corta'));
});

test('reportes: se pueden escribir correos válidos sin lista predefinida', () => {
  const previo = process.env.DUVLY_EMAILS_PERMITIDOS;
  try {
    process.env.DUVLY_EMAILS_PERMITIDOS = 'rancho@ejemplo.com,dueno@ejemplo.com';
    assert.deepEqual(permitidos(), ['rancho@ejemplo.com', 'dueno@ejemplo.com']);
    assert.deepEqual(validarDestinatarios(['RANCHO@ejemplo.com', 'rancho@ejemplo.com']), ['rancho@ejemplo.com']);
    assert.deepEqual(validarDestinatarios(['cancha@ejemplo.com']), ['cancha@ejemplo.com']);
    assert.throws(() => validarDestinatarios(['no-es-correo']), /válidos/);
    delete process.env.DUVLY_EMAILS_PERMITIDOS;
    assert.deepEqual(validarDestinatarios(['rancho@ejemplo.com']), ['rancho@ejemplo.com']);
    assert.throws(() => validarDestinatarios(Array(6).fill('prueba@gmail.com').map((x,i)=>`${i}${x}`)), /válidos/);
  } finally {
    if (previo === undefined) delete process.env.DUVLY_EMAILS_PERMITIDOS;
    else process.env.DUVLY_EMAILS_PERMITIDOS = previo;
  }
});

test('roles y protección contra escritura entre orígenes', () => {
  assert.deepEqual(ROLES, ['mesero', 'administrador', 'dueno']);
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
  permitir('administrador','dueno')({ usuario: { rol:'mesero' } }, res, () => assert.fail('mesero permitido'));
  assert.equal(res.code, 403);
  let called = false;
  permitir('administrador','dueno')({ usuario: { rol:'dueno' } }, res, () => { called = true; });
  assert.equal(called, true);
  protegerOrigen({ method:'POST', get(k) { return {origin:'https://evil.example',host:'pos.example'}[k]; } }, res,
    () => assert.fail('origen externo permitido'));
  assert.equal(res.code,403);
});
