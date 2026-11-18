const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const {nombreSeleccionado} = require('../src/services/nombresProductos');
const {listarActivas} = require('../src/services/comandasService');

test('el nombre completo conserva el plato y la opción elegida, sin alterar otros productos', () => {
  const casos = [
    [['Carne en salsa',null,'Casados'],'Casado de carne en salsa'],
    [['Carne en salsa',null,'Bocas'],'Carne en salsa'],
    [['Casado + fresco natural','Carne en salsa','Almuerzos'],'Casado de carne en salsa + fresco natural'],
    [['Casado con giba o lengua + fresco','Lengua','Almuerzos'],'Casado de lengua + fresco'],
    [['Pollo','boca','Arroces'],'Arroz con pollo (boca)'],
    [['Camarones con arroz','entero','Arroces'],'Camarones con arroz (entero)'],
    [['Marinera','entero','Arroces'],'Arroz a la marinera (entero)'],
    [['Salsa blanca con pollo',null,'Pastas'],'Pasta con pollo en salsa blanca'],
    [['Pasta con camarones','salsa roja','Pastas'],'Pasta con camarones en salsa roja'],
    [['Al ajillo',null,'Camarones'],'Camarones al ajillo'],
    [['Camarones','con vegetales','Camarones'],'Camarones con vegetales'],
    [['Taco','de maíz','Tacos'],'Taco de maíz'],
    [['Taco de carne','de harina','Tacos'],'Taco de carne (de harina)'],
    [['Camarón','único','Tacos'],'Taco de camarón'],
    [['Pescado','fuente','Ceviche'],'Ceviche de pescado (fuente)'],
    [['Fresa','leche','Batidos'],'Batido de fresa en leche'],
    [['Fresco natural','Cas','Bebidas'],'Fresco natural (Cas)'],
  ];
  const browser = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../public/js/nombres-productos.js'),'utf8'),browser);
  for (const [args, esperado] of casos) {
    assert.equal(nombreSeleccionado(...args),esperado);
    assert.equal(browser.nombreSeleccionado(...args),esperado);
  }
});
test('una comanda pendiente mantiene variedad y detalle, sin duplicar el rótulo', async () => {
  const lista = await listarActivas({all:async consulta => {
    assert.match(consulta,/i.estado='pendiente'/);
    return [{id:1,lineas:[{nombre:'Pollo',variante:'boca',categoria:'Arroces',cantidad:2,detalle:'Sin chile'}]}];
  }});
  assert.deepEqual(lista[0].lineas,[{nombre:'Arroz con pollo (boca)',variante:null,cantidad:2,detalle:'Sin chile'}]);
});
