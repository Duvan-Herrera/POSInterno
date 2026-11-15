const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { fotoPilotoMenu } = require('../public/js/fotos-piloto');

test('el piloto solo asigna fotos a los siete platos del Rancho y los archivos son WebP', () => {
  const platos = [
    ['Casados', 'Lengua', 'casado-lengua'],
    ['Bocas', 'Chifrijo', 'chifrijo'],
    ['Mariscos', 'Pulpo al ajillo', 'pulpo-al-ajillo'],
    ['Bocas', 'Chicharrón', 'chicharron-costilla'],
    ['Bocas', 'Costilla', 'chicharron-costilla'],
    ['Bocas', 'Fajitas pollo', 'fajitas-pollo'],
    ['Tacos', 'Camarón', 'taco-camaron'],
  ];
  for (const [categoria_nombre, nombre, archivo] of platos) {
    const plato = { categoria_nombre, nombre };
    const url = fotoPilotoMenu('rancho', plato);
    assert.equal(url, '/images/platos/rancho/' + archivo + '.webp');
    const foto = readFileSync(join(__dirname, '../public', url));
    assert.equal(foto.toString('ascii', 0, 4), 'RIFF');
    assert.equal(foto.toString('ascii', 8, 12), 'WEBP');
    assert.ok(foto.length <= 100_000);
    for (const codigo of ['cancha', 'aqui_es', undefined]) assert.equal(fotoPilotoMenu(codigo, plato), '');
  }
  for (const [categoria_nombre, nombre] of [
    ['Bocas', 'Lengua'], ['Carnes', 'Plato de lengua'], ['Casados', 'Costilla'],
    ['Bocas', 'Chifrijo con pollo'], ['Arroces', 'Con pulpo'], ['Camarones', 'Camarón'],
    ['Casados', 'Fajitas empanizadas'],
  ]) assert.equal(fotoPilotoMenu('rancho', { categoria_nombre, nombre }), '');
});
