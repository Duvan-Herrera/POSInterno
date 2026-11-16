const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const {locales} = require('../src/configRestaurante');
const leer = p => readFileSync(require.resolve('../'+p),'utf8');

test('solo las dos sodas usan café y deshabilitan el rol mesero', () => {
  assert.deepEqual(locales.filter(x=>x.tema==='cafe' && x.soloAdministradores).map(x=>x.id),['soda_nunez','soda_nunez_2']);
  assert.ok(locales.filter(x=>x.inventario).every(x=>!x.soloAdministradores && x.tema!=='cafe'));
  for (const path of ['public/css/estilo.css','public/login.html']) assert.match(leer(path),/data-tema="cafe"/);
});

test('en sodas el dueño crea administradores, no meseros, y el administrador no concede accesos', async ()=>{
  const routes = new Map();
  const router = {post:(r,...f)=>routes.set(r,f.at(-1)),get(){},patch(){},delete(){}};
  const db = {get:async (sql,args)=>({id:1,rol:args.at(-1)})};
  const source = leer('src/routes/auth.js');
  runInNewContext(source,{
    module:{exports:{}}, require(n){
      if(n==='express') return {Router:()=>router};
      if(n==='../db') return {db};
      if(n==='../configRestaurante') return {restaurante:locales.find(x=>x.id==='soda_nunez')};
      if(n==='../services/authService') return {emailNormalizado:s=>s,hashPassword:async()=>'hash'};
      if(n==='../middleware/auth') return {permitir:()=>()=>{}};
      if(n==='../services/limiteAcceso') return {};
      return require(n);
    }
  });
  for(const [actor,rol,expected] of [['dueno','administrador',201],['dueno','mesero',400],['administrador','administrador',400]]) {
    const res = {status(c){this.code=c;return this;},json(){}};
    await routes.get('/usuarios')({usuario:{rol:actor},body:{rol,nombre:'Test',email:'test@example.invalid'}},res,e=>{throw e;});
    assert.equal(res.code,expected);
  }
});

test('una sesión previa de mesero tampoco puede entrar a una soda', async ()=>{
  const source = leer('src/services/authService.js');
  const mod = {exports:{}};
  const db = {get:async()=>({id:1,rol:'mesero'})};
  const cargar = restaurante => {
    runInNewContext(source,{module:mod,require(n){
      if(n==='../db') return {db};
      if(n==='../configRestaurante') return {restaurante};
      return require(n);
    }});
    return mod.exports.buscarSesion('a'.repeat(64));
  };
  assert.equal(await cargar(locales.find(x=>x.id==='soda_nunez_2')),null);
  assert.equal((await cargar(locales.find(x=>x.id==='cancha'))).rol,'mesero');
});
