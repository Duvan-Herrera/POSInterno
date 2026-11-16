const { test } = require('node:test');
const assert = require('node:assert/strict');
const { scryptSync } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { opcionesConexion } = require('../src/configConexion');
const dbPath = require.resolve('../src/db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { db: {} } };
const { hashPassword, verificarPassword } = require('../src/services/authService');
const { reservarIntento } = require('../src/services/limiteAcceso');
const { exigirCambioReal, protegerOrigen } = require('../src/middleware/auth');
const leer = archivo => readFileSync(join(__dirname,'..',archivo), 'utf8');

test('TLS valida el certificado y el nombre, sin aceptar parámetros que lo anulen', () => {
  const DATABASE_URL = 'postgresql://usuario:secreto@pooler.example:5432/postgres';
  assert.deepEqual(opcionesConexion({ DATABASE_URL, NODE_ENV:'production' }).ssl, {
    rejectUnauthorized:true, minVersion:'TLSv1.2', servername:'pooler.example'
  });
  assert.throws(() => opcionesConexion({DATABASE_URL:DATABASE_URL+'?sslmode=no-verify'}));
  assert.throws(() => opcionesConexion({DATABASE_URL, DUVLY_PG_CA_BASE64:'invalid'}));
  assert.throws(() => opcionesConexion({NODE_ENV:'production'}));
  assert.equal(opcionesConexion({}).ssl, false);
});

test('hashes nuevos reforzados, validación y compatibilidad de contraseñas existentes', async () => {
  await assert.rejects(hashPassword('CafeRio27'), {code:'PASSWORD_INVALIDA'});
  const clave = 'Cafe-Rio27';
  const nuevo = await hashPassword(clave);
  assert.match(nuevo,/^scrypt-v2:/);
  assert.equal(await verificarPassword(clave,nuevo),true);
  assert.equal(await verificarPassword('otra frase de prueba',nuevo),false);
  const salt = 'ab'.repeat(16);
  assert.equal(await verificarPassword('ClaveAnterior', 'scrypt:'+salt+':'+scryptSync('ClaveAnterior',salt,64).toString('hex')), true);
});

test('contraseña temporal no habilita administración y las escrituras comparan con el Host real', () => {
  const res = { status(c){this.code=c;return this}, json(x){return x} };
  exigirCambioReal({usuario:{password_temporal:true}},res,()=>assert.fail());
  assert.equal(res.code,403);
  const headers = {origin:'https://otro.example',host:'duvly.example','x-forwarded-host':'otro.example'};
  protegerOrigen({method:'POST',get:k=>headers[k]},res,()=>assert.fail());
  assert.equal(res.code,403);
  headers.origin='https://duvly.example';
  protegerOrigen({method:'POST',get:k=>headers[k]},res,()=>{res.code=200});
  assert.equal(res.code,200);
});

test('el límite de acceso se reserva en PostgreSQL sin almacenar correos en claro', async () => {
  const mail = 'caja@example.invalid';
  const db = { async get(sql,args) {
    assert.match(sql, /ON CONFLICT/); assert.match(sql,/l.intentos < \$2/);
    assert.match(args[0], /^[a-f0-9]{64}$/); assert.equal(args[1], 12);
    assert.ok(!sql.includes(mail)); return null;
  } };
  assert.equal(await reservarIntento(db,'login-cuenta',mail,12),false);
});

test('la migración incluye todas las tablas del POS y el informe no se inserta como HTML activo', () => {
  const migracion = leer('src/migrations/002_privacidad.sql');
  for (const [, tabla] of leer('src/migrations/001_init.sql').matchAll(/^CREATE TABLE IF NOT EXISTS (\w+)/gm)) {
    assert.ok(migracion.includes("'"+tabla+"'"),tabla);
  }
  assert.match(migracion,/ENABLE ROW LEVEL SECURITY/);
  assert.match(migracion,/REVOKE ALL ON TABLE/);
  const html = leer('public/informe-inventario.html');
  assert.match(html,/createElement\('template'\)/);
  assert.match(html,/setAttribute\('sandbox', ''\)/);
  assert.doesNotMatch(html,/contenido-informe'\)\.innerHTML/);
});

test('la clave asignada al crear queda definitiva y el restablecimiento sigue siendo temporal', async () => {
  const { runInNewContext } = require('node:vm');
  const rutas = new Map();
  const router = { post: (ruta, ...fn) => rutas.set(ruta, fn.at(-1)), get() {}, patch() {}, delete() {} };
  const db = { async get(sql, valores) {
    assert.match(sql, /password_temporal\) VALUES \(\$1,\$2,\$3,\$4,FALSE\)/);
    assert.equal(await verificarPassword('Cafe-Rio27', valores[2]), true);
    return {id: 2, rol: valores[3]};
  } };
  const mod = { exports: {} };
  runInNewContext(leer('src/routes/auth.js'), {
    module: mod,
    require(nombre) {
      if (nombre === 'express') return { Router: () => router };
      if (nombre === '../configRestaurante') return require('../src/configRestaurante');
      if (nombre === '../db') return {db};
      if (nombre === '../middleware/auth') return { permitir: () => () => {} };
      if (nombre === '../services/authService') return require('../src/services/authService');
      if (nombre === '../services/limiteAcceso') return { reservarIntento: () => true };
      if (nombre === 'crypto') return require('node:crypto');
      throw new Error(nombre);
    }
  });
  let status = 0;
  const res = { status(n) { status = n; return this; }, json() {} };
  await rutas.get('/usuarios')({
    usuario: {rol:'administrador'}, body:{nombre:'Prueba',email:'prueba@example.invalid',password:'Cafe-Rio27',rol:'mesero'}
  }, res, err => { throw err; });
  assert.equal(status, 201);
  assert.match(String(rutas.get('/usuarios/:id/restablecer-password')), /SET password_hash=\$1, password_temporal=TRUE/);
});
