const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');

test('reintentar un pedido ya registrado no agrega otra línea ni baja inventario', async () => {
  const dbPath = require.resolve('../src/db');
  const recibos = new Map();
  let estado = 'abierta', inserciones = 0, descuentos = 0, precio = 1500;
  const apertura = '2026-11-15 12:00:00';
  const tx = {
    async get(sql, args) {
      if (sql.includes('FROM operaciones_pedido')) return recibos.get(args[0]);
      if (sql.includes('FROM cuentas')) return { estado, fecha_apertura: apertura };
      if (sql.includes('FROM precios_plato')) return { plato_id: 4, precio, tamano: 'único', insumo_bar_id: 3, modo_bar: 'unidad' };
      if (sql.includes('FROM insumos')) return { stock_actual: 5 };
      throw new Error('Consulta inesperada: ' + sql);
    },
    async run(sql, args) {
      if (sql.includes('pg_advisory_xact_lock')) return {};
      if (sql.includes('UPDATE insumos')) { descuentos++; return {}; }
      if (sql.includes('INTO items_cuenta')) return { lastInsertRowid: ++inserciones };
      if (sql.includes('INTO operaciones_pedido')) {
        recibos.set(args[0], { huella: args[1], item_id: args[2] });
        return {};
      }
      throw new Error('Consulta inesperada: ' + sql);
    },
  };
  require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true,
    exports: { db: {}, transaccion: fn => fn(tx) } };
  const { agregarItem } = require('../src/services/cuentaService');
  const op = { id: randomUUID(), usuario: 2, precio, apertura };
  assert.equal(await agregarItem(7, 4, 2, null, null, op), 1);
  estado = 'cerrada';
  assert.equal(await agregarItem(7, 4, 2, null, null, op), 1);
  await assert.rejects(agregarItem(7, 4, 3, null, null, op), /otro pedido/);
  await assert.rejects(agregarItem(7, 4, 2, null, null, { ...op, id: randomUUID() }), /no está abierta/);
  estado = 'abierta';
  precio = 1800;
  await assert.rejects(agregarItem(7, 4, 2, null, null, { ...op, id: randomUUID() }), /precio cambió/);
  assert.equal(inserciones, 1);
  assert.equal(descuentos, 1);
});

test('la tablet conserva los pedidos al recargar y separa usuario, base y conflictos', async () => {
  const mapas = new Map();
  const indexedDB = { open() {
    const req = {};
    const db = {
      createObjectStore(n) { mapas.set(n, new Map()); },
      transaction(n) {
        const data = mapas.get(n);
        const tx = { objectStore: () => ({
          get: k => ({ result: structuredClone(data.get(k)) }),
          getAll: () => ({ result: structuredClone([...data.values()]) }),
          put: (val,k) => (data.set(k ?? val.id, structuredClone(val)), {}),
          delete: k => (data.delete(k), {}),
        }) };
        queueMicrotask(() => tx.oncomplete());
        return tx;
      },
    };
    queueMicrotask(() => {
      req.result = db;
      if (!mapas.size) req.onupgradeneeded();
      req.onsuccess();
    });
    return req;
  } };
  const fuente = fs.readFileSync(path.join(__dirname, '../public/js/contingencia-db.js'), 'utf8');
  let usuario = 7, base = randomUUID(), red = true, modo = 0;
  const enviados = [];
  const abrir = () => {
    const caja = { window: {}, navigator: { serviceWorker: { controller: {} } }, indexedDB,
      crypto: { randomUUID }, AbortSignal,
      fetch: async (url, opciones) => {
        if (!red) throw new TypeError('sin red');
        if (url === '/api/offline-contexto') return { ok:true, json:async () => ({ usuario, base }) };
        const { id } = JSON.parse(opciones.body); enviados.push(id);
        if (modo === 1) throw new TypeError('respuesta perdida');
        if (modo === 2) return { ok:false, status:409, json:async () => ({ error:'Mesa cerrada' }) };
        return { ok:true, json:async () => ({ id }) };
      } };
    vm.runInNewContext(fuente, caja);
    return caja.window.DuvlyContingencia;
  };
  const primera = abrir();
  const mesa = await primera.preparar({ id: 1, estado:'abierta', fecha_apertura:'2026-11-15 12:00:00',
    puntos:[{etiqueta:'Mesa 1'}] },
    [{ nombre:'H2O', categoria_nombre:'Refrescos', precios:[{ id:2, precio:1500, tamano:'único' }] }]);
  const fijar = async (id, estado = 'abierta') => primera.preparar({
    id, estado, fecha_apertura:'2026-11-15 12:00:00', puntos:[{etiqueta:'Mesa'}],
    items:[{ id:101, estado:'pendiente', precio_unitario:1500, cantidad:1 },
           { id:102, estado:'pendiente', precio_unitario:2000, cantidad:1 }],
  }, [{ nombre:'H2O', precios:[{ id:2, precio:1500, tamano:'único' }] }]);
  await fijar(1);
  await fijar(2);
  const idCobro = randomUUID();
  await primera.guardarCobro(1, idCobro, [101]);
  const sinRespuesta = (await abrir().copiaCuenta(1)).cuenta;
  assert.equal(sinRespuesta.cobroPorVerificar, true);
  assert.equal(sinRespuesta.saldoPendiente, 2000);
  await primera.guardarCobro(1, idCobro, [101], { cuentaCerrada:false });
  const cobrada = (await abrir().copiaCuenta(1)).cuenta;
  assert.equal(cobrada.items[0].estado, 'pagado');
  assert.equal(cobrada.cobroPorVerificar, false);
  assert.equal(cobrada.saldoPendiente, 2000);
  assert.equal((await primera.copiaCuenta(2)).cuenta.saldoPendiente, 3500);
  const cierre = randomUUID();
  await primera.guardarCobro(2, cierre, [101,102]);
  await primera.guardarCobro(2, cierre, [101,102], { cuentaCerrada:true });
  assert.equal((await abrir().copiaCuenta(2)).cuenta.estado, 'cerrada');
  await assert.rejects(primera.crear({id:2,apertura:mesa.apertura}, {id:2,precio:1500}, 1));
  red = false;
  const primero = await primera.crear(mesa, { id:2, nombre:'H2O', precio:1500 }, 2);
  await assert.rejects(primera.sincronizar(), /sin red/);
  const recargada = abrir();
  assert.equal((await recargada.listar())[0].id, primero.id);
  red = true; usuario = 8;
  await assert.rejects(recargada.sincronizar(), /usuario o la base cambiaron/);
  usuario = 7; modo = 1;
  assert.equal(await recargada.sincronizar(), 0);
  modo = 0;
  assert.equal(await recargada.sincronizar(), 1);
  assert.deepEqual(enviados, [primero.id, primero.id]);
  assert.equal((await recargada.listar()).length, 0);
  const segundo = await recargada.crear(mesa, { id:2, nombre:'H2O', precio:1500 }, 1);
  modo = 2;
  await recargada.sincronizar();
  assert.equal((await recargada.listar())[0].estado, 'revision');
  const anterior = base;
  base = randomUUID();
  await assert.rejects(recargada.descartarConflicto(segundo.id));
  base = anterior;
  await recargada.descartarConflicto(segundo.id);
  await recargada.cerrarTurno();
  assert.equal(await recargada.estado(), null);
});

test('la PWA empaqueta su pantalla y no almacena respuestas de la API', () => {
  const leer = n => fs.readFileSync(path.join(__dirname, '../public', n), 'utf8');
  const fuente = leer('sw.js');
  const archivos = [...fuente.matchAll(/'\/(contingencia\.html|js\/[\w-]+\.js)'/g)].map(m => m[1]);
  for (const f of new Set(archivos)) assert.ok(leer(f));
  assert.match(fuente,/req.method !== 'GET'/);
  // La caché puede actualizar JS/CSS públicos; nunca debe guardar respuestas API.
  assert.match(fuente,/ARCHIVOS\.includes\(url\.pathname\)/);
  assert.match(fuente,/cache\.put\(url\.pathname, res\.clone\(\)\)/);
  assert.doesNotMatch(fuente,/cache\.put\([^)]*\/api\//);
  assert.doesNotMatch(fuente,/caches\.open\([^)]*\)\.then\([^)]*req\)/);
  for (const pagina of ['index.html','login.html','cuenta.html','reporte-dueno.html']) {
    assert.match(leer(pagina),/rel="manifest" href="\/app.webmanifest"/);
    assert.match(leer(pagina),/rel="apple-touch-icon"/);
  }
  for (const local of ['rancho','aqui_es','cancha']) for (const size of [192,512]) {
    const bytes = fs.readFileSync(path.join(__dirname, '../public/icons', local + '-' + size + '.png'));
    assert.equal(bytes.readUInt32BE(16),size);
    assert.equal(bytes.readUInt32BE(20),size);
  }
});

test('la cuenta normal se prepara sola, se recupera sin red y agrega a la cola desde el mismo botón', async () => {
  const html = fs.readFileSync(path.join(__dirname, '../public/cuenta.html'), 'utf8');
  const js = html.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/    cargar\(\);\s*$/, '');
  assert.doesNotMatch(html, /preparar-mesa-offline|Tomar pedidos en contingencia/);
  const cuenta = { id:9, estado:'abierta', fecha_apertura:'2026-11-15 12:00:00', subcuentas:[], puntos:[{etiqueta:'Mesa 1'}] };
  const platos = [{id:1,nombre:'H2O',precios:[{id:4,tamano:'único',precio:1500}]}];
  const mesa = { id:9, apertura:cuenta.fecha_apertura, contexto:{usuario:7,base:'la-cancha'} };
  const copia = { cuenta, platos, categorias:[{id:1}] };
  const nodos = {};
  const nodo = () => ({dataset:{}, replaceChildren(...hijos) { this.hijos = hijos; }});
  const guardados = [];
  let conectado = true, preparaciones = 0;
  const d = {
    async preparar() { preparaciones++; return mesa; },
    async copiaCuenta(id) { assert.equal(id,'9'); return copia; },
    async estado() { return {mesas:{9:mesa}, contexto:mesa.contexto}; },
    async listar() { return guardados; },
    async crear(m, producto, cantidad, persona) {
      assert.equal(m.id,9);
      guardados.push({...m.contexto, cuentaId:m.id, apertura:m.apertura, nombre:producto.nombre, cantidad, persona, estado:'pendiente'});
    },
    coincide(a,b) { return a.usuario === b?.usuario && a.base === b?.base; },
    async sincronizar() { if (!conectado) throw new TypeError('red caída'); return 0; },
  };
  const pantalla = () => vm.runInNewContext(js + `
    aplicarCuenta=c=>{cuentaActual=c};
    renderizarChips=()=>{};
    renderizarPlatos=()=>{};
    ({cargar,agregarConCantidad,estado:()=>usandoCopia});
  `, {URLSearchParams, nombreSeleccionado:require('../public/js/nombres-productos').nombreSeleccionado, setInterval(){}, setTimeout(){}, clearTimeout(){},
    window:{location:{search:'?id=9'}, DuvlyContingencia:d, addEventListener(){}},
    document:{getElementById:id=>nodos[id]??=nodo(), querySelectorAll:()=>[], createElement:nodo},
    apiGet:async ruta => {
      if (!conectado) throw new TypeError('red caída');
      return ruta === '/platos' ? platos : ruta === '/categorias' ? copia.categorias : cuenta;
    },
    apiPost:()=>{ throw new Error('No se debe usar el POST sin protección de duplicados'); },
  });
  const online = pantalla();
  await online.cargar();
  assert.equal(preparaciones, 1);
  conectado = false;
  await online.agregarConCantidad(4,1);
  assert.match(nodos['pedidos-locales'].hijos[0].textContent,/pendiente de sincronizar/);
  const recargada = pantalla();
  await recargada.cargar();
  assert.equal(recargada.estado(), true);
  await recargada.agregarConCantidad(4,1);
  assert.equal(guardados.length,2);
  assert.equal(preparaciones,1);
});
