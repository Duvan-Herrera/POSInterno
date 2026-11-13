// Transcripción del menú principal y Mini Menú de SportBar La Cancha.
// Casados conserva las opciones y precios del catálogo base a petición del usuario.
const menuCancha = {
  Bocas: [
    ['Chicharrón',3500],['Chifrijo',[['chicharrón',3500],['pollo',3500]]],
    ['Costilla',3500],['Lengua',4000],['Giba',4000],['Carne mexicana',3500],
    ['Carne en salsa',3500],['Hígado',3000],['Hamburguesa con papas',3500],
    ['Papas fritas',2500],['Burrito con papas',3800],['Nachos',3500],
    ['Patacones',[['con carne',3500],['con pollo',3500]]],['Atún',3500],['Chuleta de pescado',3500],
    ['Fajitas de pollo',3000],['Orden de yuca',2500],['Taco de alambre',3500],
    ['Filete de pescado',3500],['Camarón empanizado',3500],['Morcilla',3000],
    ['Dedos de queso',2500],['Empanadas',2500],['Carne molida',3500],
    ['Arroz con pollo (boca)',3000],['Boca de arroz con camarones',3500],['Arroz cantonés (boca)',3000],
  ],
  Casados: [
    ['Fajitas empanizadas',3500],['Fajitas a la plancha',3500],['Bistec',3500],
    ['Chuleta',3500],['Pescado',3500],['Hígado',3500],['Carne en salsa',3500],
    ['Costilla',3500],['Chicharrón',3500],['Camarón',4500],['Lengua',4500],['Giba',4500],
  ],
  'Mini menús': [
    ['Mini taco',[['de maíz',2000],['de harina',2000]]],['Mini alitas de pollo',2000],
    ['Mini chifrijo',2500],['Mini gallo de pescado empanizado',1500],
    ['Mini costeño o ceviche',[['costeño',2000],['ceviche',2000]]],['Mini dedos de queso',1500],
    ['Torta de huevo',1500],['Torta de carne',2000],['Gallo de salchichón',1500],
    ['Mini de chicharrón o costilla',[['chicharrón',2000],['costilla',2000]]],
    ['Orden de mini yuca',1000],['Empanadas',2000],
  ],
  Arroces: [
    ['Arroz con camarones',4500],['Camarones con arroz',5500],['Arroz con pollo',4000],
    ['Cantonés',4500],['Mar y tierra',5000],['Marinera',3500],
  ],
  Pollos: [
    ['Fajitas empanizadas',4000],['Fajitas a la plancha',4000],['Pollo en salsa blanca',5000],
    ['Pollo',[['con vegetales',5000],['con puré de papa',5000]]],
  ],
  Sopas: [
    ['Sopa de mariscos en leche',4000],['Sopa de mariscos en agua',3500],['Consomé',3500],
    ['Sopa vuelve a la vida',5000],['Sopa negra',3000],['Costilla de res con elote',3500],
    ['Sopa de pollo',4500],
  ],
  Carnes: [['Plato de lengua',5000],['Plato de giba',5500],['Plato de taco de alambre',4500]],
  Camarones: [
    ['Camarones empanizados',4500],['Camarones al ajillo',5500],['Camarones a la diabla',5000],
    ['Camarones',[['con vegetales',5500],['con puré de papa',5500]]],
  ],
  Ceviches: [
    ['Ceviche de pescado',[['boca',3000],['fuente',4000]]],
    ['Ceviche costeño',[['boca',3500],['fuente',4500]]],
    ['Ceviche de camarón',[['boca',4000],['fuente',5000]]],
    ['Ceviche mixto',[['boca',4500],['fuente',5500]]],
  ],
  Pastas: [
    ['Pasta con pollo',[['salsa blanca',5000],['salsa roja',5000]]],
    ['Pasta con camarones',[['salsa blanca',5500],['salsa roja',5500]]],
  ],
  Surtidas: [['Surtida',[['personal',4000],['mediana',8000]]]],
  Tacos: [
    ['Taco',[['de maíz',3000],['de harina',3000]]],['Taco de camarón',4000],
    ['Taco de carne',[['de maíz',3000],['de harina',3000]]],['Taco de chicharrón',4000],
  ],
};
module.exports = { menuCancha };
