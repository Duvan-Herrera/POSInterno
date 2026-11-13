const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {planoValido}=require('../src/services/planoMesas');

test('el plano conserva espacios y exige todas las mesas de la zona exactamente una vez',()=>{
  assert.equal(planoValido([2,null,1,null],[1,2]),true);
  for (const plano of [[1,1],[1,99],[1],['1',2],Array(501).fill(null)]) {
    assert.equal(planoValido(plano,[1,2]),false);
  }
});
test('mapa libera estado ocupado sin cuenta y abre la cuenta existente aun si el estado era libre',async()=>{
  const rutas={};
  const db={all:async()=>[
    {id:1,estado:'ocupada',cuenta_activa_id:null},
    {id:2,estado:'libre',cuenta_activa_id:45},
    {id:3,estado:'reservada',cuenta_activa_id:null}
  ]};
  const router={get:(p,fn)=>{rutas[p]=fn;},post(){},put(){}};
  runInNewContext(readFileSync('src/routes/puntos.js','utf8'),{module:{exports:{}},require:n=>
    n==='express'?{Router:()=>router}:n==='../db'?{db}:n.includes('auth')?{permitir:()=>()=>{}}:{planoValido}});
  let salida;
  await rutas['/puntos']({}, {json:r=>{salida=r;}});
  assert.equal(Array.from(salida,x=>x.estado).join(','),'libre,ocupada,reservada');
});
