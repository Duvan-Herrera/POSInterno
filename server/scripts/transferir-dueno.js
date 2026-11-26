#!/usr/bin/env node
'use strict';
// Herramienta de uso puntual, dentro del entorno del local (Render Shell o equipo con .env).
// No expone ningún endpoint HTTP ni conserva credenciales en archivos.
const readline = require('node:readline');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { Pool } = require('pg');
const { opcionesConexion } = require('../src/configConexion');
const { codigoRestaurante, restaurante } = require('../src/configRestaurante');
const scrypt = promisify(crypto.scrypt);
const IDS = new Set(['rancho','aqui_es','cancha','soda_nunez','soda_nunez_2']);

function ask(rl, question) { return new Promise(resolve => rl.question(question, resolve)); }
// Entrada de contraseña no visible en consola. No pasarla mediante argumentos ni env.
function passwordPrompt(prompt) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY) return reject(new Error('Ejecutá este script en una terminal interactiva.'));
    const rl = readline.createInterface({ input, output: process.stdout, terminal: true });
    const original = rl._writeToOutput;
    rl._writeToOutput = function(str) {
      if (this.__ocultar) {
        if (str === '\n' || str === '\r\n') this.output.write(str);
      } else original.call(this, str);
    };
    rl.__ocultar = true;
    process.stdout.write(prompt);
    rl.question('', answer => { rl.__ocultar = false; rl.close(); resolve(answer); });
    rl.on('SIGINT', () => reject(new Error('Cancelado por el usuario')));
  });
}
async function hash(password) {
  if ([...password].length < 10 || Buffer.byteLength(password) > 1024 ||
      /^(?:12345678|password|password1|contraseña|qwerty123|admin123|abcdefgh)$/i.test(password)) {
    throw new Error('La clave debe tener al menos 10 caracteres y no ser una contraseña común.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64, { N:32768, r:8, p:3, maxmem:48*1024*1024 });
  return `scrypt-v2:${salt}:${key.toString('hex')}`;
}
async function main() {
  if (!process.stdin.isTTY) throw new Error('Requiere terminal interactiva.');
  if (!IDS.has(codigoRestaurante) || !process.env.DUVLY_RESTAURANTE) {
    throw new Error('Configurá DUVLY_RESTAURANTE explícitamente para identificar el local.');
  }
  console.log(`\nTransferencia de dueño: ${restaurante.nombre} [${codigoRestaurante}]`);
  console.log('No se modificarán ventas, menús, administradores ni meseros.');
  // La BD se valida ANTES de pedir credenciales.
  const pool = new Pool({ ...opcionesConexion(process.env), max: 1, connectionTimeoutMillis:10000 });
  try {
    const iden = await pool.query('SELECT codigo FROM identidad_restaurante WHERE id=1');
    if (iden.rows.length !== 1 || iden.rows[0].codigo !== codigoRestaurante) {
      throw new Error('La identidad de esta base no coincide con DUVLY_RESTAURANTE. No se modificó nada.');
    }
    const owners = await pool.query("SELECT id,email,activo,eliminado FROM usuarios WHERE rol='dueno' ORDER BY id");
    if (owners.rows.length !== 1) throw new Error(`Se encontraron ${owners.rows.length} cuentas de dueño. Revisá la base manualmente.`);
    console.log(`Dueño actual: ${owners.rows[0].email}`);
    const rl = readline.createInterface({input:process.stdin,output:process.stdout});
    const nuevo = (await ask(rl, 'Correo nuevo del dueño: ')).trim().toLowerCase();
    rl.close();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nuevo) || nuevo.length > 254) throw new Error('Correo inválido.');
    const a = await passwordPrompt('Contraseña nueva (no se muestra): ');
    const b = await passwordPrompt('Repetir contraseña: ');
    if (a !== b) throw new Error('Las contraseñas no coinciden.');
    const nuevoHash = await hash(a);
    // No dejar password en memoria más tiempo del necesario (JS strings no garantizan borrado).
    const confirmRl = readline.createInterface({input:process.stdin,output:process.stdout});
    const confirmar = (await ask(confirmRl, `Escribí ${codigoRestaurante} para actualizar SOLAMENTE el dueño: `)).trim();
    confirmRl.close();
    if (confirmar !== codigoRestaurante) { console.log('Cancelado, sin cambios.'); return; }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Evita modificaciones concurrentes y asegura que seguimos en la misma BD.
      const lock = await client.query('SELECT codigo FROM identidad_restaurante WHERE id=1 FOR UPDATE');
      if (lock.rows[0]?.codigo !== codigoRestaurante) throw new Error('Identidad de base modificada.');
      const all = await client.query("SELECT id FROM usuarios WHERE rol='dueno' FOR UPDATE");
      if (all.rows.length !== 1 || all.rows[0].id !== owners.rows[0].id) throw new Error('Cuenta de dueño cambió durante la operación.');
      const collision = await client.query('SELECT id FROM usuarios WHERE lower(email)=lower($1) AND id<>$2 LIMIT 1',[nuevo,owners.rows[0].id]);
      if (collision.rows.length) throw new Error('Ese correo ya pertenece a otro usuario en este local.');
      const result = await client.query(`UPDATE usuarios
        SET email=$1,password_hash=$2,password_temporal=FALSE,activo=TRUE,eliminado=FALSE
        WHERE id=$3 AND rol='dueno'`,[nuevo,nuevoHash,owners.rows[0].id]);
      if (result.rowCount !== 1) throw new Error('No se encontró el dueño para actualizar.');
      await client.query('DELETE FROM sesiones WHERE usuario_id=$1',[owners.rows[0].id]);
      await client.query('COMMIT');
      console.log(`LISTO: dueño actualizado en ${restaurante.nombre}. Todas sus sesiones previas están cerradas.`);
      console.log('Probá iniciar sesión con el nuevo correo y contraseña antes de transferir otro local.');
    } catch(err) { await client.query('ROLLBACK'); throw err; }
    finally { client.release(); }
  } finally { await pool.end(); }
}
main().catch(err => { console.error('NO SE HICIERON CAMBIOS CONFIRMADOS:',err.message); process.exitCode=1; });
