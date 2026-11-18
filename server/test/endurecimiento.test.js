const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {rutaParaPermisos,vigilarSeguridad}=require('../src/middleware/seguridad');

test('la política obtiene el mismo nombre de ruta para las variantes que admite el servidor',()=>{
  for(const ruta of ['/platos','/Platos','/PLATOS/']) assert.equal(rutaParaPermisos(ruta),'/platos');
  assert.equal(rutaParaPermisos('/'),'/');
  assert.equal(rutaParaPermisos('/REPORTES.HTML'),'/reportes.html');
});
test('el registro de seguridad clasifica sin incluir los datos de la solicitud y acota el volumen',()=>{
  const eventos=[];
  let ahora=0;
  const registrar=vigilarSeguridad({emitir:e=>eventos.push(e),reloj:()=>ahora,maximo:2});
  function simular(path, statusCode){
    const res=new EventEmitter();
    res.statusCode=statusCode;
    registrar({path,method:'POST',body:{password:'dato de prueba'},headers:{cookie:'dato de prueba'}},res,()=>{});
    res.emit('finish');
  }
  simular('/api/auth/login',200);
  for(let i=0;i<8;i++) simular('/api/auth/login',401);
  simular('/api/usuarios',403);
  simular('/api/auth/login',429);
  assert.deepEqual(eventos.map(e=>e.evento),['login_rechazado','login_rechazado','login_rechazado','acceso_denegado','limite_acceso']);
  assert.ok(eventos[2].resumen);
  assert.ok(eventos.every(e=>Object.keys(e).every(k=>['evento','fecha','estado','resumen'].includes(k))));
  ahora=60000;simular('/api/auth/login',401);
  assert.equal(eventos.length,6);
});
