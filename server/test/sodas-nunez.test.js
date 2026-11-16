const {test} = require('node:test');
const assert = require('node:assert/strict');
const {menu, sembrarSoda} = require('../src/catalogos/sodaNunez');
const {locales, sinInventario} = require('../src/configRestaurante');
const {consultarLocales} = require('../src/services/reportesLocales');

function base(tieneDatos = false) {
  const escrituras = [];
  let iniciada = false, id = 0;
  return {escrituras, tx: fn => fn({
    get: async (sql,args) => {
      if (sql.startsWith('INSERT')) { escrituras.push([sql,args]); return {id:++id}; }
      if (sql.includes('tiene_datos')) return tieneDatos ? {tiene_datos:1} : null;
      if (sql.includes('catalogos_aplicados')) return iniciada ? {version:'v1'} : null;
      throw new Error(sql);
    },
    run: async (sql,args) => {
      escrituras.push([sql,args]);
      if (sql.startsWith('INSERT INTO catalogos_aplicados')) iniciada=true;
    }
  })};
}
test('las dos sodas reciben 3 mesas, 3 puestos y exclusivamente los 33 ítems de la carta', async () => {
  const sodas = locales.filter(l=>!l.inventario);
  assert.deepEqual(sodas.map(l=>l.id),['soda_nunez','soda_nunez_2']);
  for (const local of sodas) {
    const b = base();
    assert.equal(await sembrarSoda(b.tx),true,local.id);
    const puntos=b.escrituras.filter(([sql])=>sql.startsWith('INSERT INTO puntos_servicio'));
    assert.deepEqual(puntos.map(([,a])=>[a[1],a[2]]),[['mesa','Mesa 1'],['mesa','Mesa 2'],['mesa','Mesa 3'],['barra','B1'],['barra','B2'],['barra','B3']]);
    assert.equal(b.escrituras.filter(([sql])=>sql.startsWith('INSERT INTO platos')).length,33);
    assert.ok(!b.escrituras.some(([sql])=>/INSERT INTO (insumos|proveedores)|DELETE/.test(sql)));
    assert.equal(await sembrarSoda(b.tx),false);
  }
  const previa = base(true);
  await assert.rejects(sembrarSoda(previa.tx),{code:'SODA_BASE_NO_VACIA'});
  assert.ok(!previa.escrituras.some(([sql])=>sql.startsWith('INSERT')));
  const porCategoria = Object.fromEntries(menu.map(([cat,items])=>[cat,Object.fromEntries(items)]));
  assert.equal(porCategoria.Bebidas['Café negro'],600);
  assert.equal(porCategoria.Bebidas['Fresco natural'].length,9);
  assert.equal(porCategoria.Desayunos['Desayuno de gallo pinto'].length,6);
  assert.equal(porCategoria.Sopas['Olla de carne'],4000);
  assert.equal(porCategoria.Almuerzos['Arroz con camarones'],4500);
});

test('se bloquea inventario pero no caja ni reportes de ventas', () => {
  for (const ruta of ['/inventario.html','/informe-inventario.html','/insumos/enviar-informe-ventas','/menu/bebidas/','/configuracion-reportes/1/enviar-ahora','/reportes-inventario-enviados']) assert.equal(sinInventario(ruta),true,ruta);
  for (const ruta of ['/reportes/ventas','/cuentas','/offline-contexto','/facturas']) assert.equal(sinInventario(ruta),false,ruta);
});

test('el dueño agrega reportes de las dos sodas manteniendo identidad y acceso separado', async () => {
  const inicio='2026-11-01', fin='2026-11-16';
  const token='a'.repeat(64);
  const env={DUVLY_REPORTES_TOKEN:token};
  for (const l of locales) env[l.env]='https://'+l.id.replaceAll('_','-')+'.example';
  const reporte={total_vendido:1000,numero_facturas:1,porMetodoPago:[],platosMasVendidos:[],evolucion:[]};
  const args={inicio,fin,filtro:'todos',actual:'cancha',leerLocal:async()=>reporte,env,
    solicitar:async (url,opts)=>{
      assert.equal(opts.headers.authorization,'Bearer '+token);
      return {ok:true,json:async()=>({inicio,fin,reporte,restaurante:url.hostname.split('.')[0].replaceAll('-','_')})};
    }};
  const r=await consultarLocales(args);
  assert.equal(r.length,5);
  assert.ok(r.every(l=>l.estado==='ok'));
  assert.equal(r.reduce((n,l)=>n+l.reporte.total_vendido,0),5000);
});
