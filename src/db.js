const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = path.join(__dirname, '..', 'data.sqlite');
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

function transaccion(fn) {
  db.exec('BEGIN');
  try {
    const resultado = fn();
    db.exec('COMMIT');
    return resultado;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function ejecutarMigraciones() {
  const migracion = fs.readFileSync(
    path.join(__dirname, 'migrations', '001_init.sql'),
    'utf8'
  );
  db.exec(migracion);
}

// El menú completo de Rancho del Marisco, organizado tal como viene en la carta física.
// "único" significa que el plato solo tiene un precio (no boca/plato ni pequeña/grande).
const MENU = {
  Bocas: [
    ['Chicharrón', 3500], ['Chifrijo', 3500], ['Chifrijo grande', 4500],
    ['Chifrijo con pollo', 3500], ['Costilla', 3500], ['Lengua', 4000],
    ['Giba', 4000], ['Carne mexicana', 3500], ['Carne en salsa', 3500],
    ['Hígado', 3000], ['Papas fritas', 2500], ['Chalupa con papas', 3500],
    ['Burrito con papas', 3800], ['Nachos', 3500], ['Patacones con carne', 3500],
    ['Patacones con pollo', 3500], ['Alitas', 3500], ['Fajitas pollo', 3000],
    ['Prensada de la casa', 3500], ['Orden de yuca', 2500], ['Carne molida', 3500],
    ['Taco de alambre', 3500], ['Filet de pescado', 3500], ['Camarón empanizado', 3500],
    ['Morcilla', 3000], ['Deditos de queso', 2500], ['Papanachos', 3800],
    ['Atún', 3800], ['Chuleta de pescado', 3800],
  ],
  Casados: [
    ['Fajitas empanizadas', 3500], ['Fajitas a la plancha', 3500], ['Bistec', 3500],
    ['Chuleta', 3500], ['Pescado', 3500], ['Hígado', 3500], ['Carne en salsa', 3500],
    ['Costilla', 3500], ['Chicharrón', 3500], ['Camarón', 4500], ['Lengua', 4500],
    ['Giba', 4500],
  ],
  Mariscos: [
    ['Pescado entero con espinas (desde)', 8000],
    ['Pescado entero sin espinas (desde)', 7000],
    ['Relleno con mariscos o camarón', 12000],
    ['Filet pescado empanizado', 4000], ['Plato de pescado al ajillo', 5000],
    ['Mariscada al ajillo', 5500], ['Pulpo al ajillo', 5500],
    ['Colitas de langosta', 14000],
  ],
  Pastas: [
    ['Salsa blanca con pollo', 5000], ['Salsa roja con pollo', 5000],
    ['Salsa blanca con camarón', 5500], ['Salsa roja con camarón', 5500],
    ['Salsa blanca con mariscos', 6000], ['Salsa roja con mariscos', 6000],
    ['Al ajillo mariscos', 6000], ['Al ajillo en pollo', 6000],
    ['Al ajillo en camarón', 6000],
  ],
  Pollo: [
    ['Fajitas empanizadas', 4000], ['Fajitas a la plancha', 4500],
    ['Pollo en salsa blanca', 5000], ['Pollo salteado con vegetales', 5000],
  ],
  Camarones: [
    ['Empanizados', 4500], ['Al ajillo', 5000], ['A la diabla', 5000],
    ['Canasta de camarón', 5000], ['Salteado con vegetales', 5000],
    ['Torta de huevo con camarón', 3500],
  ],
  Carnes: [
    ['Plato de lengua', 5000], ['Plato de giba', 5000],
    ['Plato taco de alambre', 4500], ['Canasta de chicharrón', 5000],
    ['Canasta de costilla', 5000],
  ],
  Tacos: [
    ['Maíz o harina', 3500], ['Camarón', 4000], ['Chicharrón', 4000],
  ],
  // Precios estimados — ajústalos a los reales del bar, no venían en la carta
  // que me pasaste. Cada una está conectada 1 a 1 con su producto de inventario.
  Bebidas: [
    ['Cerveza Imperial', 1500], ['Cerveza Pilsen', 1500], ['Cerveza Bavaria', 1300],
    ['Coca-Cola', 1000], ['Fanta', 1000],
  ],
  Extras: [
    ['Pico de gallo', 500], ['Vegetales', 500], ['Aguacate', 500],
    ['Arroz', 500], ['Puré', 500], ['Empaque para llevar', 200],
  ],
};

// Platos con más de un tamaño: [nombre, [[tamano, precio], ...]]
const MENU_CON_TAMANOS = {
  Arroces: [
    ['Pollo', [['boca', 3500], ['plato', 4500]]],
    ['Camarones', [['boca', 4000], ['plato', 5000]]],
    ['Camarones con arroz', [['único', 5500]]],
    ['Cerdo', [['boca', 4000], ['plato', 5000]]],
    ['Cantones', [['boca', 4000], ['plato', 5000]]],
    ['Mar y tierra', [['único', 5500]]],
    ['Marinera', [['único', 5000]]],
    ['Camarones y pollo (mixto)', [['único', 5000]]],
    ['De la casa', [['único', 7000]]],
    ['Con pulpo', [['único', 5000]]],
  ],
  Sopas: [
    ['Sopa de mariscos en leche', [['pequeña', 4000], ['grande', 6000]]],
    ['Sopa de mariscos en agua', [['pequeña', 3500], ['grande', 5500]]],
    ['Vuelve a la vida', [['único', 5000]]],
    ['Consomé', [['único', 3500]]],
    ['Consomé con pollo y verduras', [['único', 4500]]],
    ['Costilla con elote', [['único', 3500]]],
  ],
  Ceviche: [
    ['Pescado', [['boca', 3500], ['fuente', 4500]]],
    ['Costeño', [['boca', 4000], ['fuente', 5000]]],
    ['Camarón', [['boca', 4000], ['fuente', 5000]]],
    ['Vuelve a la vida', [['boca', 4000], ['fuente', 5000]]],
    ['Chucheca', [['boca', 4000], ['fuente', 5000]]],
    ['Mixto', [['boca', 4000], ['fuente', 5000]]],
    ['Coctel de camarón', [['único', 5000]]],
  ],
  Batidos: [
    'Fresa', 'Guanábana', 'Piña', 'Piña con hierbabuena', 'Pitahaya', 'Papaya',
    'Cas', 'Tamarindo', 'Mora', 'Limonada', 'Limonada con hierbabuena',
    'Maracuyá', 'Sandía',
  ].map((nombre) => [nombre, [['agua', 1200], ['leche', 1500]]]),
};

function sembrarDatosDemo() {
  const yaHayDatos = db.prepare('SELECT COUNT(*) AS n FROM zonas').get().n > 0;
  if (yaHayDatos) return;

  const insertarZona = db.prepare('INSERT INTO zonas (nombre) VALUES (?)');
  const zonaA = insertarZona.run('Zona A - Salón').lastInsertRowid;
  const zonaB = insertarZona.run('Zona B - Barra').lastInsertRowid;

  const insertarPunto = db.prepare(
    'INSERT INTO puntos_servicio (zona_id, tipo, etiqueta, capacidad) VALUES (?, ?, ?, ?)'
  );
  for (let i = 1; i <= 8; i++) insertarPunto.run(zonaA, 'mesa', `Mesa ${i}`, 4);
  for (let i = 1; i <= 6; i++) insertarPunto.run(zonaB, 'barra', `B${i}`, 1);

  const insertarCategoria = db.prepare(
    'INSERT INTO categorias (nombre, orden) VALUES (?, ?)'
  );
  const insertarPlato = db.prepare(
    'INSERT INTO platos (categoria_id, nombre) VALUES (?, ?)'
  );
  const insertarPrecio = db.prepare(
    'INSERT INTO precios_plato (plato_id, tamano, precio) VALUES (?, ?, ?)'
  );

  let orden = 1;
  const categoriasOrdenadas = [
    'Bocas', 'Casados', 'Mariscos', 'Arroces', 'Pastas', 'Pollo',
    'Camarones', 'Carnes', 'Sopas', 'Tacos', 'Ceviche', 'Batidos', 'Bebidas', 'Extras',
  ];

  for (const nombreCategoria of categoriasOrdenadas) {
    const categoriaId = insertarCategoria.run(nombreCategoria, orden++).lastInsertRowid;

    if (MENU[nombreCategoria]) {
      for (const [nombrePlato, precio] of MENU[nombreCategoria]) {
        const platoId = insertarPlato.run(categoriaId, nombrePlato).lastInsertRowid;
        insertarPrecio.run(platoId, 'único', precio);
      }
    }

    if (MENU_CON_TAMANOS[nombreCategoria]) {
      for (const [nombrePlato, tamanos] of MENU_CON_TAMANOS[nombreCategoria]) {
        const platoId = insertarPlato.run(categoriaId, nombrePlato).lastInsertRowid;
        for (const [tamano, precio] of tamanos) {
          insertarPrecio.run(platoId, tamano, precio);
        }
      }
    }
  }

  // Insumos de ejemplo: cervezas, licores y gaseosas — lo que de verdad
  // se controla por unidad/botella. La comida solo se sigue por ventas
  // (Reportes > Más vendidos), no por inventario de ingredientes.
  const insertarProveedor = db.prepare(
    'INSERT INTO proveedores (nombre, contacto, telefono) VALUES (?, ?, ?)'
  );
  const provDistribuidora = insertarProveedor.run(
    'Distribuidora La Central',
    'Marco Ureña',
    '8888-1234'
  ).lastInsertRowid;

  const insertarInsumo = db.prepare(
    `INSERT INTO insumos (nombre, unidad_medida, categoria, proveedor_id, stock_actual, stock_inicial)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  insertarInsumo.run('Cerveza Imperial', 'unidad', 'cervezas', provDistribuidora, 48, 48);
  insertarInsumo.run('Cerveza Pilsen', 'unidad', 'cervezas', provDistribuidora, 36, 36);
  insertarInsumo.run('Cerveza Bavaria', 'unidad', 'cervezas', provDistribuidora, 24, 24);
  insertarInsumo.run('Ron añejo', 'botella', 'licores', provDistribuidora, 5, 5);
  insertarInsumo.run('Guaro', 'botella', 'licores', provDistribuidora, 6, 6);
  insertarInsumo.run('Coca-Cola', 'unidad', 'gaseosas', provDistribuidora, 30, 30);
  insertarInsumo.run('Fanta', 'unidad', 'gaseosas', provDistribuidora, 20, 20);

  // Conecta cada bebida del menú (categoría "Bebidas") con su producto de inventario
  // del mismo nombre, 1 unidad vendida = 1 unidad descontada del stock.
  const buscarPlatoBebida = db.prepare(
    `SELECT p.id FROM platos p JOIN categorias c ON c.id = p.categoria_id
     WHERE c.nombre = 'Bebidas' AND p.nombre = ?`
  );
  const buscarInsumo = db.prepare('SELECT id FROM insumos WHERE nombre = ?');
  const insertarReceta = db.prepare(
    'INSERT INTO receta_insumo (plato_id, insumo_id, cantidad_consumida) VALUES (?, ?, 1)'
  );

  for (const nombre of ['Cerveza Imperial', 'Cerveza Pilsen', 'Cerveza Bavaria', 'Coca-Cola', 'Fanta']) {
    const plato = buscarPlatoBebida.get(nombre);
    const insumo = buscarInsumo.get(nombre);
    if (plato && insumo) insertarReceta.run(plato.id, insumo.id);
  }
}

function iniciar() {
  ejecutarMigraciones();
  sembrarDatosDemo();
}

module.exports = { db, iniciar, transaccion };
