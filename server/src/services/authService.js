const crypto = require('crypto');
const { promisify } = require('util');
const { db } = require('../db');
const { restaurante } = require('../configRestaurante');

const scrypt = promisify(crypto.scrypt);
const SESSION_MS = 12 * 60 * 60 * 1000;
// Sesión persistente renovable: navegadores limitan la duración de cookies.
// 400 días es un máximo práctico; se renueva durante el uso del POS.
const REMEMBER_SESSION_MS = 400 * 24 * 60 * 60 * 1000;
const RENOVAR_SI_FALTAN_MS = 60 * 24 * 60 * 60 * 1000;
const HASH_LEN = 64;
const SCRYPT_V2 = { N: 32768, r: 8, p: 3, maxmem: 48 * 1024 * 1024 };
const ROLES = ['mesero', 'administrador', 'dueno'];

function emailNormalizado(email) {
  return String(email || '').trim().toLowerCase();
}

async function hashPassword(password) {
  if (typeof password !== 'string' || [...password].length < 10 || Buffer.byteLength(password) > 1024 ||
      /^(?:12345678|password|password1|contraseña|qwerty123|admin123|abcdefgh)$/i.test(password)) {
    throw Object.assign(new Error('Usá al menos 10 caracteres y evitá contraseñas comunes'), { code: 'PASSWORD_INVALIDA' });
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scrypt(password, salt, HASH_LEN, SCRYPT_V2);
  return `scrypt-v2:${salt}:${derived.toString('hex')}`;
}

async function verificarPassword(password, stored) {
  if (typeof password !== 'string' || Buffer.byteLength(password) > 1024 || typeof stored !== 'string') return false;
  const [alg, salt, digest] = stored.split(':');
  if (!['scrypt','scrypt-v2'].includes(alg) || !/^[a-f0-9]{32}$/.test(salt || '') || !/^[a-f0-9]{128}$/.test(digest || '')) return false;
  const actual = await scrypt(password, salt, HASH_LEN, alg === 'scrypt-v2' ? SCRYPT_V2 : {});
  return crypto.timingSafeEqual(actual, Buffer.from(digest, 'hex'));
}

function tokenHash(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function crearSesion(usuarioId, recordar = false) {
  const token = crypto.randomBytes(32).toString('hex');
  const duracion = recordar ? REMEMBER_SESSION_MS : SESSION_MS;
  await db.run('INSERT INTO sesiones (token_hash, usuario_id, vence_en, persistente) VALUES ($1,$2,$3,$4)', [
    tokenHash(token), usuarioId, new Date(Date.now() + duracion), Boolean(recordar),
  ]);
  return token;
}

async function buscarSesion(token) {
  if (!/^[a-f0-9]{64}$/.test(token || '')) return null;
  const huella = tokenHash(token);
  const usuario = await db.get(`SELECT u.id, u.nombre, u.email, u.rol, u.password_temporal,
      s.persistente AS _sesion_persistente, s.vence_en AS _sesion_vence_en
    FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
    WHERE s.token_hash = $1 AND s.vence_en > NOW() AND u.activo = TRUE AND u.eliminado = FALSE`, [huella]);
  if (restaurante.soloAdministradores && usuario?.rol === 'mesero') return null;
  if (!usuario) return null;
  if (usuario._sesion_persistente && new Date(usuario._sesion_vence_en).getTime() - Date.now() < RENOVAR_SI_FALTAN_MS) {
    // Solo actualiza la fila de esta sesión; un cambio de contraseña o logout la revocan.
    const actualizada = await db.run(`UPDATE sesiones SET vence_en=$1
      WHERE token_hash=$2 AND persistente=TRUE AND vence_en>NOW()`,
      [new Date(Date.now() + REMEMBER_SESSION_MS), huella]);
    if (!actualizada.rowCount) return null;
  }
  delete usuario._sesion_vence_en;
  return usuario;
}

async function revocarSesion(token) {
  if (/^[a-f0-9]{64}$/.test(token || '')) {
    await db.run('DELETE FROM sesiones WHERE token_hash = $1', [tokenHash(token)]);
  }
}

module.exports = { ROLES, SESSION_MS, REMEMBER_SESSION_MS, emailNormalizado, hashPassword, verificarPassword,
  crearSesion, buscarSesion, revocarSesion };
