const crypto = require('crypto');
const { promisify } = require('util');
const { db } = require('../db');

const scrypt = promisify(crypto.scrypt);
const SESSION_MS = 12 * 60 * 60 * 1000;
const REMEMBER_SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const HASH_LEN = 64;
const ROLES = ['mesero', 'administrador', 'dueno'];

function emailNormalizado(email) {
  return String(email || '').trim().toLowerCase();
}

async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 1024 ||
      /^(?:12345678|password|password1|contraseña|qwerty123|admin123|abcdefgh)$/i.test(password)) {
    throw new Error('Usa al menos 8 caracteres y evita las contraseñas comunes');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scrypt(password, salt, HASH_LEN);
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

async function verificarPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const [alg, salt, digest] = stored.split(':');
  if (alg !== 'scrypt' || !/^[a-f0-9]{32}$/.test(salt || '') || !/^[a-f0-9]{128}$/.test(digest || '')) return false;
  const actual = await scrypt(password, salt, HASH_LEN);
  return crypto.timingSafeEqual(actual, Buffer.from(digest, 'hex'));
}

function tokenHash(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function crearSesion(usuarioId, recordar = false) {
  const token = crypto.randomBytes(32).toString('hex');
  const duracion = recordar ? REMEMBER_SESSION_MS : SESSION_MS;
  await db.run('INSERT INTO sesiones (token_hash, usuario_id, vence_en) VALUES ($1,$2,$3)', [
    tokenHash(token), usuarioId, new Date(Date.now() + duracion),
  ]);
  return token;
}

async function buscarSesion(token) {
  if (!/^[a-f0-9]{64}$/.test(token || '')) return null;
  return db.get(`SELECT u.id, u.nombre, u.email, u.rol, u.password_temporal
    FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
    WHERE s.token_hash = $1 AND s.vence_en > NOW() AND u.activo = TRUE AND u.eliminado = FALSE`, [tokenHash(token)]);
}

async function revocarSesion(token) {
  if (/^[a-f0-9]{64}$/.test(token || '')) {
    await db.run('DELETE FROM sesiones WHERE token_hash = $1', [tokenHash(token)]);
  }
}

module.exports = { ROLES, SESSION_MS, REMEMBER_SESSION_MS, emailNormalizado, hashPassword, verificarPassword,
  crearSesion, buscarSesion, revocarSesion };
