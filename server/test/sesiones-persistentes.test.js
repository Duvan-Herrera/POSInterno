const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const dbPath = require.resolve('../src/db');
const configPath = require.resolve('../src/configRestaurante');
const stubDb = { rows: new Map(), async run(sql, vals) {
  if (sql.includes('INSERT INTO sesiones')) { this.rows.set(vals[0], { vencimiento: vals[2], persistente: vals[3] }); return {rowCount:1}; }
  if (sql.includes('UPDATE sesiones')) { const row=this.rows.get(vals[1]);if (!row) return {rowCount:0};row.vencimiento=vals[0];return {rowCount:1}; }
  if (sql.includes('DELETE FROM sesiones')) { const old=this.rows.delete(vals[0]);return {rowCount:Number(old)}; }
  return {rowCount:0};
}, async get(sql, vals) {
 const row=this.rows.get(vals[0]);if(!row || row.vencimiento <= new Date())return undefined;
 return {id:123,nombre:'Prueba', email:'p@example.com', rol:'administrador', password_temporal:false, _sesion_persistente: row.persistente, _sesion_vence_en:row.vencimiento};
}};
require.cache[dbPath]={id:dbPath,filename:dbPath,loaded:true,exports:{db:stubDb}};
require.cache[configPath]={id:configPath,filename:configPath,loaded:true,exports:{restaurante:{soloAdministradores:false}}};
const auth=require('../src/services/authService');
test('recordar habilita sesiones persistentes también para administrador y propietario',async()=>{
 const token=await auth.crearSesion(123,true);
 const user=await auth.buscarSesion(token);
 assert.equal(user.rol,'administrador');
 assert.equal(user._sesion_persistente,true);
 assert.ok(!Object.hasOwn(user,'_sesion_vence_en'));
 assert.equal(stubDb.rows.size,1);
 await auth.revocarSesion(token);
 assert.equal(await auth.buscarSesion(token),null);
});
test('renueva la sesión activa cuando se aproxima su caducidad',async()=>{
 const token=await auth.crearSesion(123,true);
 const crypto=require('crypto'); const hash=crypto.createHash('sha256').update(token).digest('hex');
 const row=stubDb.rows.get(hash);row.vencimiento = new Date(Date.now()+24*60*60*1000);
 await auth.buscarSesion(token);
 assert.ok(row.vencimiento.getTime()-Date.now()>300*24*60*60*1000);
 await auth.revocarSesion(token);
});
test('una sesión sin recordar conserva su duración limitada',async()=>{
 const token=await auth.crearSesion(123,false);
 const crypto=require('crypto'); const hash=crypto.createHash('sha256').update(token).digest('hex');
 const row=stubDb.rows.get(hash);
 assert.equal(row.persistente,false);
 assert.ok(row.vencimiento.getTime()-Date.now()<13*60*60*1000);
 await auth.revocarSesion(token);
});
