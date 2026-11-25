const express = require('express');
const crypto = require('crypto');
const { db, transaccion } = require('../db');
const { cookies, autenticar, permitir } = require('../middleware/auth');
const { ROLES, REMEMBER_SESSION_MS, emailNormalizado, hashPassword, verificarPassword,
  crearSesion, revocarSesion } = require('../services/authService');

const router = express.Router();
const { restaurante } = require('../configRestaurante');
function permiteAsignar(actor, rol) {
  if (restaurante.soloAdministradores) return actor === 'dueno' && rol === 'administrador';
  return rol === 'mesero' || (rol === 'administrador' && actor === 'dueno');
}
const { reservarIntento } = require('../services/limiteAcceso');
const { exigirCambioReal } = require('../middleware/auth');

function cookie(res, token, maxAge) {
  const opts = {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict',
    path: '/',
  };
  if (maxAge) opts.maxAge = maxAge;
  res.cookie('duvly_session', token, opts);
}

router.post('/auth/login', async (req, res, next) => {
  try {
    const email = emailNormalizado(req.body?.email);
    const password = req.body?.password;
    if (email.length > 254 || typeof password !== 'string' || Buffer.byteLength(password) > 1024) {
      return res.status(400).json({ error: 'Credenciales inválidas' });
    }
    if (!await reservarIntento(db, 'login-ip', req.ip, 240) ||
        !await reservarIntento(db, 'login-cuenta', email, 12)) {
      res.set('Retry-After', '900');
      return res.status(429).json({ error: 'Demasiados intentos. Reintentá en unos minutos.' });
    }
    const user = await db.get('SELECT * FROM usuarios WHERE email = $1 AND activo = TRUE AND eliminado = FALSE', [email]);
    // Ejecuta la misma verificación para cuentas que no existen.
    const hashDeRelleno = 'scrypt-v2:' + '0'.repeat(32) + ':' + '0'.repeat(128);
    const coincide = await verificarPassword(password, user?.password_hash || hashDeRelleno);
    const good = user && coincide && !(restaurante.soloAdministradores && user.rol === 'mesero');
    if (!good) return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
    const recordar = !user.password_temporal && req.body.recordar === true;
    const token = await crearSesion(user.id, recordar);
    cookie(res, token, recordar ? REMEMBER_SESSION_MS : undefined);
    res.json({ id: user.id, nombre: user.nombre, rol: user.rol, password_temporal: user.password_temporal });
  } catch (err) { next(err); }
});

router.post('/auth/logout', autenticar, async (req, res, next) => {
  try {
    await revocarSesion(cookies(req));
    res.clearCookie('duvly_session', { path: '/', httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.get('/auth/me', autenticar, (req, res) => res.json(req.usuario));

router.post('/auth/cambiar-password', autenticar, async (req, res, next) => {
  try {
    const { actual, nueva } = req.body || {};
    if (!await reservarIntento(db, 'cambiar-clave', req.usuario.id, 10)) {
      return res.status(429).json({ error: 'Demasiados intentos. Reintentá en unos minutos.' });
    }
    const usuario = await db.get('SELECT password_hash FROM usuarios WHERE id = $1', [req.usuario.id]);
    if (!usuario || !await verificarPassword(actual, usuario.password_hash)) {
      return res.status(400).json({ error: 'La contraseña actual es incorrecta' });
    }
    const hash = await hashPassword(nueva);
    const aplicada = await transaccion(async tx => {
      const fila = await tx.get('UPDATE usuarios SET password_hash=$1, password_temporal=FALSE WHERE id=$2 AND password_hash=$3 RETURNING id',
        [hash, req.usuario.id, usuario.password_hash]);
      if (!fila) return false;
      await tx.run('DELETE FROM sesiones WHERE usuario_id=$1', [req.usuario.id]);
      return true;
    });
    if (!aplicada) return res.status(409).json({ error: 'La contraseña cambió. Iniciá sesión de nuevo.' });
    res.clearCookie('duvly_session', { path: '/', httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' });
    res.json({ ok: true, mensaje: 'Contraseña actualizada. Inicia sesión de nuevo.' });
  } catch (err) {
    if (err.code === 'PASSWORD_INVALIDA') return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.get('/usuarios', autenticar, exigirCambioReal, permitir('administrador', 'dueno'), async (req, res, next) => {
  try {
    if (restaurante.soloAdministradores && req.usuario.rol !== 'dueno') return res.json([]);
    const sql = req.usuario.rol === 'dueno'
      ? 'SELECT id, nombre, email, rol, activo FROM usuarios WHERE eliminado = FALSE ORDER BY id'
      : "SELECT id, nombre, email, rol, activo FROM usuarios WHERE rol = 'mesero' AND eliminado = FALSE ORDER BY id";
    res.json(await db.all(sql));
  }
  catch (err) { next(err); }
});

function validarDatos(nombre, email) {
  const normalized = emailNormalizado(email);
  if (typeof nombre !== 'string' || !nombre.trim() || nombre.trim().length > 120 ||
      normalized.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized)) {
    throw Object.assign(new Error('Nombre o correo inválido'), { statusCode: 400 });
  }
  return { nombre: nombre.trim(), email: normalized };
}

async function usuarioGestionable(req, res) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) { res.status(400).json({ error: 'Identificador inválido' }); return null; }
  const target = await db.get('SELECT id, rol, activo, eliminado FROM usuarios WHERE id = $1', [id]);
  if (!target || target.eliminado) { res.status(404).json({ error: 'Usuario no encontrado' }); return null; }
  if (target.rol === 'dueno' || (req.usuario.rol === 'administrador' && (restaurante.soloAdministradores || target.rol !== 'mesero')) || id === req.usuario.id) {
    res.status(403).json({ error: 'No tienes permiso para modificar este usuario' }); return null;
  }
  return target;
}

router.post('/usuarios', autenticar, exigirCambioReal, permitir('administrador', 'dueno'), async (req, res, next) => {
  try {
    const { nombre, email, password, rol } = req.body;
    const validado = validarDatos(nombre, email);
    if (!permiteAsignar(req.usuario.rol, rol)) {
      return res.status(400).json({ error: 'Datos de usuario inválidos' });
    }
    const hash = await hashPassword(password);
    const row = await db.get('INSERT INTO usuarios (nombre, email, password_hash, rol, password_temporal) VALUES ($1,$2,$3,$4,FALSE) RETURNING id,nombre,email,rol', [validado.nombre, validado.email, hash, rol]);
    res.status(201).json(row);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ese correo ya está registrado' });
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    if (err.code === 'PASSWORD_INVALIDA') return res.status(400).json({ error: err.message });
    next(err);
  }
});

router.patch('/usuarios/:id/activo', autenticar, exigirCambioReal, permitir('administrador', 'dueno'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const activo = req.body?.activo;
    if (!Number.isSafeInteger(id) || id <= 0 || typeof activo !== 'boolean') {
      return res.status(400).json({ error: 'Datos inválidos' });
    }
    if (id === req.usuario.id) return res.status(400).json({ error: 'No puedes desactivar tu propia cuenta' });
    // La política de esta instalación permite que el administrador gestione solo meseros.
    const target = await usuarioGestionable(req, res);
    if (!target) return;
    await transaccion(async (tx) => {
      await tx.run('UPDATE usuarios SET activo = $1 WHERE id = $2', [activo, id]);
      if (!activo) await tx.run('DELETE FROM sesiones WHERE usuario_id = $1', [id]);
    });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.patch('/usuarios/:id', autenticar, exigirCambioReal, permitir('administrador', 'dueno'), async (req, res, next) => {
  try {
    const target = await usuarioGestionable(req, res); if (!target) return;
    const { nombre, email, rol } = req.body || {};
    const validado = validarDatos(nombre, email);
    if (!permiteAsignar(req.usuario.rol, rol)) {
      return res.status(403).json({ error: 'No puedes asignar ese rol' });
    }
    const row = await transaccion(async (tx) => {
      const actualizado = await tx.get('UPDATE usuarios SET nombre=$1, email=$2, rol=$3 WHERE id=$4 RETURNING id,nombre,email,rol,activo',
        [validado.nombre, validado.email, rol, target.id]);
      await tx.run('DELETE FROM sesiones WHERE usuario_id=$1', [target.id]);
      return actualizado;
    });
    res.json(row);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ese correo ya está registrado' });
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    next(err);
  }
});

router.delete('/usuarios/:id', autenticar, exigirCambioReal, permitir('administrador', 'dueno'), async (req, res, next) => {
  try {
    const target = await usuarioGestionable(req, res); if (!target) return;
    // Eliminación lógica: cuentas y auditoría permanecen para trazabilidad.
    await transaccion(async (tx) => {
      await tx.run('UPDATE usuarios SET eliminado=TRUE, activo=FALSE WHERE id=$1', [target.id]);
      await tx.run('DELETE FROM sesiones WHERE usuario_id=$1', [target.id]);
    });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/usuarios/:id/restablecer-password', autenticar, exigirCambioReal, permitir('administrador', 'dueno'), async (req, res, next) => {
  try {
    const target = await usuarioGestionable(req, res); if (!target) return;
    // La contraseña temporal solo se devuelve una vez, por HTTPS, al responsable.
    const temporal = `Duvly-${crypto.randomBytes(12).toString('base64url')}`;
    const hash = await hashPassword(temporal);
    await transaccion(async (tx) => {
      await tx.run('UPDATE usuarios SET password_hash=$1, password_temporal=TRUE WHERE id=$2', [hash, target.id]);
      await tx.run('DELETE FROM sesiones WHERE usuario_id=$1', [target.id]);
    });
    res.json({ temporal, mensaje: 'Entrega esta contraseña directamente al colaborador; deberá cambiarla al ingresar.' });
  } catch (err) { next(err); }
});

module.exports = router;
