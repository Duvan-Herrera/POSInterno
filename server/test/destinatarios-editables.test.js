const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validarDestinatarios } = require('../src/services/destinatariosService');

test('acepta destinatarios escritos sin confirmación ni lista predefinida', () => {
  assert.deepEqual(validarDestinatarios(['Gerencia@Gmail.com']), ['gerencia@gmail.com']);
  assert.deepEqual(validarDestinatarios(['uno@gmail.com', 'dos@gmail.com']), ['uno@gmail.com', 'dos@gmail.com']);
});

test('rechaza formatos inválidos y más de cinco destinatarios', () => {
  assert.throws(() => validarDestinatarios(['falta-arroba.com']), /válidos/);
  assert.throws(() => validarDestinatarios(['']), /válidos/);
  assert.throws(() => validarDestinatarios(Array.from({length:6},(_,i)=>`prueba${i}@gmail.com`)), /válidos/);
});
