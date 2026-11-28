const path = require('path');
const fs = require('fs');
const { Pool, types } = require('pg');

// Por defecto, pg devuelve BIGINT (como el de COUNT(*)) como texto para no perder
// precisión en números gigantes. Para este sistema nunca vamos a tener conteos tan
// grandes, así que lo forzamos a número normal para no tener bugs de "0" (texto) vs 0.
types.setTypeParser(20, (valor) => parseInt(valor, 10));

const { opcionesConexion } = require('./configConexion');
const pool = new Pool({
  ...opcionesConexion(process.env),
  max: 10,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
});

// Adaptador con la misma forma en toda la app: get() una fila, all() varias,
// run() para INSERT/UPDATE/DELETE (usa RETURNING id cuando hace falta el id nuevo).
const db = {
  async get(sql, params = []) {
    const res = await pool.query(sql, params);
    return res.rows[0];
  },
  async all(sql, params = []) {
    const res = await pool.query(sql, params);
    return res.rows;
  },
  async run(sql, params = []) {
    const res = await pool.query(sql, params);
    return { lastInsertRowid: res.rows[0]?.id, rowCount: res.rowCount };
  },
};

// Todo lo que pase dentro de fn corre en una sola conexión con BEGIN/COMMIT/ROLLBACK.
// fn recibe su propio "db" (conectado a esa transacción) — usarlo en vez del de arriba
// mientras se esté dentro de una transaccion().
async function transaccion(fn) {
  const client = await pool.connect();
  const txDb = {
    async get(sql, params = []) {
      const res = await client.query(sql, params);
      return res.rows[0];
    },
    async all(sql, params = []) {
      const res = await client.query(sql, params);
      return res.rows;
    },
    async run(sql, params = []) {
      const res = await client.query(sql, params);
      return { lastInsertRowid: res.rows[0]?.id, rowCount: res.rowCount };
    },
  };

  try {
    await client.query('BEGIN');
    const resultado = await fn(txDb);
    await client.query('COMMIT');
    return resultado;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function ejecutarMigraciones() {
  const migracion = fs.readFileSync(
    path.join(__dirname, 'migrations', '001_init.sql'),
    'utf8'
  );
  await pool.query(migracion);
}

// Impide que dos servicios Render con identidades diferentes reutilicen por
// accidente el mismo proyecto Supabase. Se conserva en la base de datos.
async function verificarIdentidadRestaurante() {
  const { codigoRestaurante } = require('./configRestaurante');
  if (process.env.NODE_ENV === 'production' && !process.env.DUVLY_RESTAURANTE) {
    throw new Error('Debes configurar DUVLY_RESTAURANTE explícitamente en Render');
  }
  await pool.query(`CREATE TABLE IF NOT EXISTS identidad_restaurante (
    id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    codigo VARCHAR(30) NOT NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query(
    'INSERT INTO identidad_restaurante (id, codigo) VALUES (1, $1) ON CONFLICT (id) DO NOTHING',
    [codigoRestaurante]
  );
  const identidad = await db.get('SELECT codigo FROM identidad_restaurante WHERE id = 1');
  if (identidad?.codigo !== codigoRestaurante) {
    throw new Error(`BASE DE DATOS INCORRECTA: pertenece a ${identidad?.codigo}, pero este servicio es ${codigoRestaurante}. No se modificaron ventas ni empleados.`);
  }
}

async function bootstrapDueno() {
  const { emailNormalizado, hashPassword } = require('./services/authService');
  const existente = await db.get("SELECT id FROM usuarios WHERE rol = 'dueno' LIMIT 1");
  if (existente) return;
  const email = emailNormalizado(process.env.DUVLY_OWNER_EMAIL);
  const password = process.env.DUVLY_OWNER_PASSWORD;
  if (!email || !password) {
    throw new Error('Falta configurar DUVLY_OWNER_EMAIL y DUVLY_OWNER_PASSWORD para crear el dueño inicial');
  }
  const hash = await hashPassword(password);
  await db.run("INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ('Dueño',$1,$2,'dueno')", [email, hash]);
  console.log('Cuenta inicial del dueño creada; retira DUVLY_OWNER_PASSWORD del entorno tras confirmar el acceso');
}

async function sembrarDatosDemo() {
  const yaHayDatos = (await db.get('SELECT COUNT(*) AS n FROM zonas')).n > 0;
  if (yaHayDatos) return;

  const zonaA = (await db.run("INSERT INTO zonas (nombre) VALUES ('Zona A - Salón') RETURNING id"))
    .lastInsertRowid;
  const zonaB = (await db.run("INSERT INTO zonas (nombre) VALUES ('Zona B - Barra') RETURNING id"))
    .lastInsertRowid;

  for (let i = 1; i <= 8; i++) {
    await db.run(
      'INSERT INTO puntos_servicio (zona_id, tipo, etiqueta, capacidad) VALUES ($1,$2,$3,$4)',
      [zonaA, 'mesa', `Mesa ${i}`, 4]
    );
  }
  for (let i = 1; i <= 6; i++) {
    await db.run(
      'INSERT INTO puntos_servicio (zona_id, tipo, etiqueta, capacidad) VALUES ($1,$2,$3,$4)',
      [zonaB, 'barra', `B${i}`, 1]
    );
  }

  const insertarCategoria = async (nombre, orden) =>
    (await db.run('INSERT INTO categorias (nombre, orden) VALUES ($1,$2) RETURNING id', [nombre, orden]))
      .lastInsertRowid;

  const catBocas = await insertarCategoria('Bocas', 1);
  const catCasados = await insertarCategoria('Casados', 2);
  const catMariscos = await insertarCategoria('Mariscos', 3);
  const catArroces = await insertarCategoria('Arroces', 4);
  const catPastas = await insertarCategoria('Pastas', 5);
  const catPollo = await insertarCategoria('Pollo', 6);
  const catCamarones = await insertarCategoria('Camarones', 7);
  const catCarnes = await insertarCategoria('Carnes', 8);
  const catSopas = await insertarCategoria('Sopas', 9);
  const catTacos = await insertarCategoria('Tacos', 10);
  const catCeviche = await insertarCategoria('Ceviche', 11);
  const catBatidos = await insertarCategoria('Batidos', 12);
  const catBebidas = await insertarCategoria('Bebidas', 13);
  const catExtras = await insertarCategoria('Extras', 14);

  const plato = async (categoriaId, nombre) =>
    (await db.run('INSERT INTO platos (categoria_id, nombre) VALUES ($1,$2) RETURNING id', [categoriaId, nombre]))
      .lastInsertRowid;
  const precioUnico = async (platoId, precio) =>
    db.run("INSERT INTO precios_plato (plato_id, tamano, precio) VALUES ($1,'único',$2)", [platoId, precio]);
  const precioTamano = async (platoId, tamano, precio) =>
    db.run('INSERT INTO precios_plato (plato_id, tamano, precio) VALUES ($1,$2,$3)', [platoId, tamano, precio]);

  const bocas = [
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
  ];
  for (const [nombre, precio] of bocas) await precioUnico(await plato(catBocas, nombre), precio);

  const casados = [
    ['Fajitas empanizadas', 3500], ['Fajitas a la plancha', 3500], ['Bistec', 3500],
    ['Chuleta', 3500], ['Pescado', 3500], ['Hígado', 3500], ['Carne en salsa', 3500],
    ['Costilla', 3500], ['Chicharrón', 3500], ['Camarón', 4500], ['Lengua', 4500],
    ['Giba', 4500],
  ];
  for (const [nombre, precio] of casados) await precioUnico(await plato(catCasados, nombre), precio);

  const mariscos = [
    ['Pescado entero con espinas (desde)', 8000],
    ['Pescado entero sin espinas (desde)', 7000],
    ['Relleno con mariscos o camarón', 12000],
    ['Filet pescado empanizado', 4000], ['Plato de pescado al ajillo', 5000],
    ['Mariscada al ajillo', 5500], ['Pulpo al ajillo', 5500],
    ['Colitas de langosta', 14000],
  ];
  for (const [nombre, precio] of mariscos) await precioUnico(await plato(catMariscos, nombre), precio);

  const pastas = [
    ['Salsa blanca con pollo', 5000], ['Salsa roja con pollo', 5000],
    ['Salsa blanca con camarón', 5500], ['Salsa roja con camarón', 5500],
    ['Salsa blanca con mariscos', 6000], ['Salsa roja con mariscos', 6000],
    ['Al ajillo mariscos', 6000], ['Al ajillo en pollo', 6000],
    ['Al ajillo en camarón', 6000],
  ];
  for (const [nombre, precio] of pastas) await precioUnico(await plato(catPastas, nombre), precio);

  const pollo = [
    ['Fajitas empanizadas', 4000], ['Fajitas a la plancha', 4500],
    ['Pollo en salsa blanca', 5000], ['Pollo salteado con vegetales', 5000],
  ];
  for (const [nombre, precio] of pollo) await precioUnico(await plato(catPollo, nombre), precio);

  const camarones = [
    ['Empanizados', 4500], ['Al ajillo', 5000], ['A la diabla', 5000],
    ['Canasta de camarón', 5000], ['Salteado con vegetales', 5000],
    ['Torta de huevo con camarón', 3500],
  ];
  for (const [nombre, precio] of camarones) await precioUnico(await plato(catCamarones, nombre), precio);

  const carnes = [
    ['Plato de lengua', 5000], ['Plato de giba', 5000],
    ['Plato taco de alambre', 4500], ['Canasta de chicharrón', 5000],
    ['Canasta de costilla', 5000],
  ];
  for (const [nombre, precio] of carnes) await precioUnico(await plato(catCarnes, nombre), precio);

  const tacos = [
    ['Maíz o harina', 3500], ['Camarón', 4000], ['Chicharrón', 4000],
  ];
  for (const [nombre, precio] of tacos) await precioUnico(await plato(catTacos, nombre), precio);

  const extras = [
    ['Pico de gallo', 500], ['Vegetales', 500], ['Aguacate', 500],
    ['Arroz', 500], ['Puré', 500], ['Empaque para llevar', 200],
  ];
  for (const [nombre, precio] of extras) await precioUnico(await plato(catExtras, nombre), precio);

  const arroces = [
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
  ];
  for (const [nombre, tamanos] of arroces) {
    const id = await plato(catArroces, nombre);
    for (const [tamano, precio] of tamanos) await precioTamano(id, tamano, precio);
  }

  const sopas = [
    ['Sopa de mariscos en leche', [['pequeña', 4000], ['grande', 6000]]],
    ['Sopa de mariscos en agua', [['pequeña', 3500], ['grande', 5500]]],
    ['Vuelve a la vida', [['único', 5000]]],
    ['Consomé', [['único', 3500]]],
    ['Consomé con pollo y verduras', [['único', 4500]]],
    ['Costilla con elote', [['único', 3500]]],
  ];
  for (const [nombre, tamanos] of sopas) {
    const id = await plato(catSopas, nombre);
    for (const [tamano, precio] of tamanos) await precioTamano(id, tamano, precio);
  }

  const ceviche = [
    ['Pescado', [['boca', 3500], ['fuente', 4500]]],
    ['Costeño', [['boca', 4000], ['fuente', 5000]]],
    ['Camarón', [['boca', 4000], ['fuente', 5000]]],
    ['Vuelve a la vida', [['boca', 4000], ['fuente', 5000]]],
    ['Chucheca', [['boca', 4000], ['fuente', 5000]]],
    ['Mixto', [['boca', 4000], ['fuente', 5000]]],
    ['Coctel de camarón', [['único', 5000]]],
  ];
  for (const [nombre, tamanos] of ceviche) {
    const id = await plato(catCeviche, nombre);
    for (const [tamano, precio] of tamanos) await precioTamano(id, tamano, precio);
  }

  const sabores = [
    'Fresa', 'Guanábana', 'Piña', 'Piña con hierbabuena', 'Pitahaya', 'Papaya',
    'Cas', 'Tamarindo', 'Mora', 'Limonada', 'Limonada con hierbabuena',
    'Maracuyá', 'Sandía',
  ];
  for (const nombre of sabores) {
    const id = await plato(catBatidos, nombre);
    await precioTamano(id, 'agua', 1200);
    await precioTamano(id, 'leche', 1500);
  }

  // Bebidas conectadas 1 a 1 con su producto de inventario (precios estimados)
  const bebidas = [
    ['Cerveza Imperial', 1500], ['Cerveza Pilsen', 1500], ['Cerveza Bavaria', 1300],
    ['Coca-Cola', 1000], ['Fanta', 1000],
  ];
  const idBebidaPorNombre = {};
  for (const [nombre, precio] of bebidas) {
    const id = await plato(catBebidas, nombre);
    idBebidaPorNombre[nombre] = id;
    await precioUnico(id, precio);
  }

  const provDistribuidora = (
    await db.run(
      "INSERT INTO proveedores (nombre, contacto, telefono) VALUES ('Distribuidora La Central','Marco Ureña','8888-1234') RETURNING id"
    )
  ).lastInsertRowid;

  const insumo = async (nombre, unidad, categoria, stock) =>
    (
      await db.run(
        `INSERT INTO insumos (nombre, unidad_medida, categoria, proveedor_id, stock_actual, stock_inicial)
         VALUES ($1,$2,$3,$4,$5,$5) RETURNING id`,
        [nombre, unidad, categoria, provDistribuidora, stock]
      )
    ).lastInsertRowid;

  const idInsumoImperial = await insumo('Cerveza Imperial', 'unidad', 'cervezas', 48);
  const idInsumoPilsen = await insumo('Cerveza Pilsen', 'unidad', 'cervezas', 36);
  const idInsumoBavaria = await insumo('Cerveza Bavaria', 'unidad', 'cervezas', 24);
  await insumo('Ron añejo', 'botella', 'licores', 5);
  await insumo('Guaro', 'botella', 'licores', 6);
  const idInsumoCoca = await insumo('Coca-Cola', 'unidad', 'gaseosas', 30);
  const idInsumoFanta = await insumo('Fanta', 'unidad', 'gaseosas', 20);

  const receta = async (platoId, insumoId) =>
    db.run('INSERT INTO receta_insumo (plato_id, insumo_id, cantidad_consumida) VALUES ($1,$2,1)', [
      platoId,
      insumoId,
    ]);

  await receta(idBebidaPorNombre['Cerveza Imperial'], idInsumoImperial);
  await receta(idBebidaPorNombre['Cerveza Pilsen'], idInsumoPilsen);
  await receta(idBebidaPorNombre['Cerveza Bavaria'], idInsumoBavaria);
  await receta(idBebidaPorNombre['Coca-Cola'], idInsumoCoca);
  await receta(idBebidaPorNombre['Fanta'], idInsumoFanta);
}

async function iniciar() {
  if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL) {
    throw new Error('Falta DATABASE_URL: cada restaurante requiere su propia base de datos');
  }
  await verificarIdentidadRestaurante();
  await ejecutarMigraciones();
  const { restaurante, codigoRestaurante } = require('./configRestaurante');
  if (!restaurante.inventario) {
    const { sembrarSoda } = require('./catalogos/sodaNunez');
    await sembrarSoda(transaccion);
  } else {
    await sembrarDatosDemo();
    const { aplicarCatalogoCancha } = require('./catalogos/aplicarCancha');
    if (await aplicarCatalogoCancha(codigoRestaurante, transaccion)) console.log('Catálogo de La Cancha aplicado');
    const { aplicarCatalogoAquiEs } = require('./catalogos/aplicarAquiEs');
    if (await aplicarCatalogoAquiEs(codigoRestaurante, transaccion)) console.log('Catálogo de Aquí Es aplicado');
    const { aplicarCatalogoBar } = require('./catalogos/aplicarBar');
    if (await aplicarCatalogoBar(codigoRestaurante, transaccion)) console.log('Catálogo de bar aplicado');
    const { organizarBar } = require('./catalogos/organizarBar');
    if (await organizarBar(codigoRestaurante, transaccion)) console.log('Secciones de bebidas actualizadas');
    const { completarBebidas } = require('./catalogos/completarBebidas');
    if (await completarBebidas(codigoRestaurante, transaccion)) console.log('Bebidas adicionales cargadas');
    const { aplicarPreciosInicialesShots } = require('./catalogos/preciosInicialesShots');
    try {
      const shots = await aplicarPreciosInicialesShots(codigoRestaurante, transaccion);
      if (!shots.omitido) console.log('Precios iniciales de shots configurados:', shots.aplicados);
    } catch (err) {
      console.error('REVISAR: no se pudieron inicializar los precios de shots:', err.message);
    }
  }
  await bootstrapDueno();
  await pool.query(fs.readFileSync(path.join(__dirname, 'migrations', '002_privacidad.sql'), 'utf8'));
  await pool.query(fs.readFileSync(path.join(__dirname, 'migrations', '003_sesiones_persistentes.sql'), 'utf8'));
  await pool.query(fs.readFileSync(path.join(__dirname, 'migrations', '004_gastos_proveedores.sql'), 'utf8'));
  await pool.query('DELETE FROM limite_acceso WHERE vence_en < NOW()');
  const limpiar = setInterval(() => {
    pool.query('DELETE FROM limite_acceso WHERE vence_en < NOW()').catch(() => console.warn('No se pudo limpiar el límite de acceso'));
  }, 60 * 60 * 1000);
  limpiar.unref();
}

module.exports = { db, pool, iniciar, transaccion, verificarIdentidadRestaurante };
