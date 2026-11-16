const {test}=require('node:test');
const assert=require('node:assert/strict');
const {rangoValido,autorizarInterno,consultarLocales}=require('../src/services/reportesLocales');
const inicio='2026-11-01',fin='2026-11-15',token='aa'.repeat(32);
const reporte={total_vendido:8400,numero_facturas:'2',porMetodoPago:[],platosMasVendidos:[],evolucion:[]};
const env={DUVLY_REPORTES_TOKEN:token,DUVLY_URL_RANCHO:'https://rancho.example',DUVLY_URL_AQUI_ES:'https://aqui.example'};
const leerLocal=async()=>reporte;
test('solo admite token válido y fechas reales',()=>{
  assert.equal(autorizarInterno('Bearer '+token,token),true);
  assert.equal(autorizarInterno('Bearer '+'bb'.repeat(32),token),false);
  assert.equal(autorizarInterno(undefined,token),false);
  assert.equal(autorizarInterno('Bearer a', 'a'),false);
  assert.equal(rangoValido(inicio,fin),true);
  assert.equal(rangoValido('2026-02-30',fin),false);
  assert.equal(rangoValido(['2026-11-01'],fin),false);
});
test('consulta local y remotas con el mismo período y sin redirecciones',async()=>{
  const solicitar=async(url,opciones)=>{
    assert.equal(url.pathname,'/api/interno/reportes/ventas-rango');
    assert.equal(url.searchParams.get('inicio'),inicio);
    assert.equal(url.searchParams.get('fin'),fin);
    assert.equal(opciones.headers.authorization,'Bearer '+token);
    assert.equal(opciones.redirect,'error');
    return {ok:true,json:async()=>({restaurante:url.hostname==='rancho.example'?'rancho':'aqui_es',inicio,fin,reporte})};
  };
  const locales=await consultarLocales({inicio,fin,filtro:'todos',actual:'cancha',leerLocal,env,solicitar});
  assert.deepEqual(locales.map(l=>[l.id,l.estado,l.reporte?.numero_facturas]),[['rancho','ok',2],['aqui_es','ok',2],['cancha','ok',2],['soda_nunez','sin_configurar',undefined],['soda_nunez_2','sin_configurar',undefined]]);
  assert.ok(!JSON.stringify(locales).includes(token));
});
test('un filtro no consulta los otros locales y los errores no se convierten en ventas cero',async()=>{
  const solicitar=async()=>({ok:true,json:async()=>({restaurante:'rancho',inicio,fin,reporte})});
  const args={inicio,fin,filtro:'aqui_es',actual:'cancha',leerLocal:async()=>assert.fail('no consultar el local'),env,solicitar};
  assert.deepEqual((await consultarLocales(args)).map(l=>[l.id,l.estado,l.reporte]),[['aqui_es','no_disponible',undefined]]);
  assert.equal((await consultarLocales({...args,env:{}}))[0].estado,'sin_configurar');
  await assert.rejects(consultarLocales({...args,filtro:'otro'}),TypeError);
});
