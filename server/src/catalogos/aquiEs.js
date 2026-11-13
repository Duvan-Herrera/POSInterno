// Menú de Bar y Restaurante Aquí Es, páginas 2–8. No incluye tragos ni bebidas independientes.
const medioEntero = (medio, entero) => [['medio', medio], ['entero', entero]];
const sopa = (pequena, grande) => [['pequeña', pequena], ['grande', grande]];
const ceviche = (boca, fuente) => [['boca', boca], ['fuente', fuente]];
const menuAquiEs = {
  Bocas: [
    ['Chicharrón', 3500], ['Chifrijo', 3500], ['Chifrijo grande', 4500], ['Chifrijo con pollo', 3500],
    ['Costilla', 3500], ['Lengua', 4000], ['Giba', 4000], ['Carne mexicana', 3500],
    ['Carne en salsa', 3500], ['Hígado', 3000], ['Raviol con papas', 2500], ['Hamburguesa con papas', 3800],
    ['Papas fritas', 2500], ['Chalupa con papas', 3500], ['Burrito con papas', 3800], ['Nachos', 3500],
    ['Patacones con carne', 3500], ['Patacones con pollo', 3500], ['Alitas', 3500], ['Fajitas de pollo', 3000],
    ['Prensada de la casa', 3500], ['Orden de yuca', 2500], ['Cazuela', 3500], ['Taco de alambre', 3500],
    ['Filete de pescado', 3500], ['Camarón empanizado', 3500], ['Morcilla', 3000], ['Deditos de queso', 2500],
    ['Papanachos', 3800], ['Arroz con pollo', 3000], ['Arroz con cerdo', 3000],
    ['Arroz cantonés', 3500], ['Arroz con camarones', 3500],
  ],
  'Especial del lunes': [['Olla de carne', 4000, 'Especial del lunes']],
  Sopas: [
    ['Sopa de mariscos en leche', sopa(4000, 6000)], ['Sopa de mariscos en agua', sopa(3500, 5500)],
    ['Sopa vuelve a la vida', 5000], ['Consomé', 3500], ['Consomé con pollo y verduras', 4500],
    ['Sopa negra', 3000], ['Costilla con elote', 3500],
  ],
  Arroces: [
    ['Arroz con pollo', medioEntero(4000, 4500)], ['Arroz con camarones', medioEntero(4500, 5000)],
    ['Camarones con arroz', medioEntero(5000, 5500)], ['Arroz con cerdo', medioEntero(4000, 4500)],
    ['Arroz cantonés', medioEntero(4500, 5000)], ['Mar y tierra', medioEntero(5000, 5500)],
    ['Marinera', medioEntero(4500, 5000)], ['Arroz mixto con camarones y pollo', medioEntero(4500, 5000)],
    ['Arroz de la casa', [['entero', 7000]], 'Porción entera'],
    ['Arroz con pulpo', [['entero', 5000]], 'Porción entera'],
  ],
  Pastas: [
    ['Pasta con pollo', [['salsa blanca', 5000], ['salsa roja', 5000]]],
    ['Pasta con camarón', [['salsa blanca', 5500], ['salsa roja', 5500]]],
    ['Pasta con mariscos', [['salsa blanca', 6000], ['salsa roja', 6000]]],
  ],
  Casados: [
    ...['Fajitas empanizadas', 'Fajitas a la plancha', 'Bistec', 'Chuleta', 'Pescado', 'Hígado',
      'Carne en salsa', 'Costilla', 'Chicharrón'].map(nombre => [nombre, 3500, 'Con fresco natural']),
    ['Lengua', 4500], ['Giba', 4500],
  ],
  Mariscos: [
    ['Pescado entero (pargo)', 8000, 'Desde ₡8.000. Ajustá el precio en la cuenta si corresponde.'],
    ['Lenguado', 5000, 'Desde ₡5.000. Ajustá el precio en la cuenta si corresponde.'],
    ['Filete de pescado empanizado', 4000], ['Plato de pescado al ajillo', 5000], ['Mariscada al ajillo', 5500],
  ],
  Pollo: [
    ['Fajitas empanizadas', 4000], ['Fajitas a la plancha', 4500], ['Pollo en salsa blanca', 5000],
    ['Pollo salteado con vegetales', 5000], ['Pollo suizo', 4500],
  ],
  Camarones: [
    ['Camarones empanizados', 4500], ['Camarones al ajillo', 5000], ['Camarones a la diabla', 5000],
    ['Canasta de camarón', 5000], ['Camarones salteados con vegetales', 5000],
  ],
  Carnes: [
    ['Plato de lengua', 5000], ['Plato de giba', 5000], ['Plato de taco de alambre', 4500],
    ['Lomo suizo', 6000], ['Lomo encebollado', 6000],
  ],
  Surtida: [['Surtida', [['personal', 4000], ['mediana', 8000], ['familiar', 12000], ['burbuja', 19000]]]],
  Tacos: [
    ['Taco', [['de maíz', 3500], ['de harina', 3500]]], ['Taco de camarón', 4000], ['Taco de chicharrón', 4000],
  ],
  Chicharrón: [['Chicharrón', [['pequeño', 5000], ['mediano', 7500], ['grande', 10000]]]],
  Ceviche: [
    ['Ceviche de pescado', ceviche(3000, 4000)], ['Ceviche costeño', ceviche(3500, 4500)],
    ['Ceviche de camarón', ceviche(3500, 4500)], ['Ceviche vuelve a la vida', ceviche(4000, 5000)],
    ['Cóctel de camarón', [['fuente', 5000]], 'Porción fuente'], ['Cóctel de camarón con aguacate', 5000],
  ],
  Extras: [['Empaque para llevar', 200]],
};
module.exports = { menuAquiEs };
