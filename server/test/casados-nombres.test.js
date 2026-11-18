const assert=require('node:assert/strict');
const { nombreSeleccionado }=require('../src/services/nombresProductos');
assert.equal(nombreSeleccionado('Carne en salsa',null,'Casados'),'Casado de Carne en salsa');
assert.equal(nombreSeleccionado('Casado + fresco natural','Carne en salsa','Almuerzos'),'Casado de Carne en salsa + fresco natural');
assert.equal(nombreSeleccionado('Casado con giba o lengua + fresco','Lengua','Almuerzos'),'Casado de Lengua + fresco');
assert.equal(nombreSeleccionado('Fajitas a la plancha',null,'Casados'),'Casado de Fajitas a la plancha');
assert.equal(nombreSeleccionado('Carne en salsa',null,'Bocas'),'Carne en salsa');
assert.equal(nombreSeleccionado('Sopa de mariscos','grande','Sopas'),'Sopa de mariscos (grande)');
console.log('Casados: nombres visibles correctos');
