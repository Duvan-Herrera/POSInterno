const test = require('node:test');
const assert = require('node:assert/strict');

test('un reintento devuelve la misma factura y otro cobro no duplica el ítem', async () => {
  // Adaptador en memoria para probar las decisiones del servicio sin tocar
  // ninguna base de datos real del restaurante.
  const dbPath = require.resolve('../src/db');
  const realDb = require(dbPath);
  const almacen = {
    cuenta: 'abierta', item: 'pendiente', pagos: [], numero: 0,
  };
  let cola = Promise.resolve();
  const tx = {
    async get(sql, params) {
      if (sql.includes('FROM cuentas WHERE id = $1 FOR UPDATE')) return { estado: almacen.cuenta };
      if (sql.includes('FROM pagos WHERE operacion_id=')) return almacen.pagos.find((p) => p.operacion_id === params[0]);
      if (sql.includes("TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica','YYYYMMDD')")) return { fecha: '20261222' };
      if (sql.includes('MAX(CAST(RIGHT(numero_factura')) return { n: almacen.numero };
      if (sql.includes('COUNT(*) AS n FROM items_cuenta')) return { n: almacen.item === 'pendiente' ? 1 : 0 };
      if (sql.includes('SELECT * FROM cuentas WHERE id')) return { grupo_id: 1 };
      return undefined;
    },
    async all(sql) {
      if (sql.includes('FROM items_cuenta')) return almacen.item === 'pendiente' ?
        [{ id: 42, precio_unitario: 1000, cantidad: 1 }] : [];
      return [];
    },
    async run(sql, params = []) {
      if (sql.startsWith('INSERT INTO pagos (')) {
        const id = almacen.pagos.length + 1;
        almacen.pagos.push({ id, cuenta_id: params[0], monto_total: params[1],
          numero_factura: params[3], operacion_id: params[4], operacion_hash: params[5] });
        almacen.numero += 1;
        return { lastInsertRowid: id };
      }
      if (sql.includes("UPDATE items_cuenta SET estado = 'pagado'")) almacen.item = 'pagado';
      if (sql.includes("UPDATE cuentas SET estado = 'cerrada'")) almacen.cuenta = 'cerrada';
      return { lastInsertRowid: 1 };
    },
  };
  require.cache[dbPath].exports = {
    ...realDb,
    transaccion(fn) {
      const operacion = cola.then(() => fn(tx));
      cola = operacion.catch(() => {});
      return operacion;
    },
  };
  const servicioPath = require.resolve('../src/services/cuentaService');
  delete require.cache[servicioPath];
  const { pagarItems } = require(servicioPath);
  try {
    const id = 'd25a87a2-4488-412f-9e3e-58ce61785e10';
    const cobrar = () => pagarItems(1, [42], [{ metodo_pago: 'efectivo', monto: 1000 }], id);
    const [primero, segundo] = await Promise.all([cobrar(), cobrar()]);
    assert.equal(primero.numeroFactura, segundo.numeroFactura);
    assert.equal(segundo.repetido, true);
    assert.equal(almacen.pagos.length, 1);
    await assert.rejects(() => pagarItems(1, [42], [{ metodo_pago: 'efectivo', monto: 1000 }],
      'e157948f-7074-4de7-8a3d-ef1bcb436cb1'), /no está abierta/);
    await assert.rejects(() => pagarItems(1, [43], [{ metodo_pago: 'efectivo', monto: 1000 }], id),
      /otro cobro/);
    assert.equal(almacen.pagos.length, 1);
  } finally {
    require.cache[dbPath].exports = realDb;
    delete require.cache[servicioPath];
  }
});
