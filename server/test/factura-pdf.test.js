const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { crear } = require('../public/js/factura-pdf');
const factura = { numero_factura:'20261113-0001', mesas:'Mesa 4', estado:'activa', monto_total:7500,
  items:[{ cantidad:3, plato_nombre:'Camarón (ajo) \\ limón', precio_unitario:2500, subcuenta_nombre:'José' }],
  metodos:[{metodo_pago:'efectivo',monto:2500},{metodo_pago:'tarjeta',monto:5000}] };
test('genera PDF válido en bytes, conserva leyenda y maneja acentos y paréntesis',()=>{
  const pdf = crear(factura,'Aquí Es','13/11/2026 12:00');
  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.match(pdf,/DOCUMENTO INTERNO DE CONTROL/);
  assert.match(pdf,/Camar\\363n \\\(ajo\\\)/);
  assert.match(pdf,/Total: CRC 7 ?500/);
  assert.match(pdf,/efectivo/);
  assert.match(pdf,/tarjeta/);
  const xref = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(xref,xref+4),'xref');
  for (const [i,[,off]] of [...pdf.matchAll(/^(\d{10}) 00000 n /gm)].entries()) {
    assert.ok(pdf.slice(Number(off)).startsWith((i+1)+' 0 obj'));
  }
});
test('pagina órdenes largas y marca las anuladas',()=>{
  const pdf = crear({...factura, estado:'anulada',items:Array(100).fill(factura.items[0])},'Rancho','13/11/2026');
  assert.ok(Number(pdf.match(/\/Count (\d+)/)[1])>1);
  assert.match(pdf,/ORDEN ANULADA/);
  assert.equal((pdf.match(/Camar/g)||[]).length,100);
});
const html = fs.readFileSync(path.join(__dirname,'../public/facturas.html'),'utf8');
const funcion = html.slice(html.indexOf('    async function compartirFactura()'),html.indexOf('    async function compartirFactura()')+html.slice(html.indexOf('    async function compartirFactura()')).indexOf('\n    }')+6);
test('compartir usa el PDF correcto, descarga como alternativa y respeta cancelación',async()=>{
  for (const modo of ['comparte','sin soporte','fallo','cancelado']) {
    let compartio=0, descargo=0;
    const pdfFactura={name:'Factura-20261113-0001.pdf'};
    const boton={},estado={},enlace={click(){descargo++;},remove(){}};
    const contexto={pdfFactura,navigator:{canShare:()=>modo!=='sin soporte',share:async datos=>{
      assert.equal(datos.files[0],pdfFactura);
      compartio++;
      if(modo==='cancelado') throw {name:'AbortError'};
      if(modo==='fallo') throw {name:'NotAllowedError'};
    }}, document:{getElementById:id=>id==='compartir-factura'?boton:estado,
      createElement:()=>enlace,body:{appendChild(){}}},
    URL:{createObjectURL:()=> 'blob:prueba',revokeObjectURL(){}},setTimeout:fn=>fn()};
    vm.runInNewContext(funcion,contexto);
    await contexto.compartirFactura();
    assert.equal(compartio,modo==='sin soporte'?0:1);
    assert.equal(descargo,['sin soporte','fallo'].includes(modo)?1:0);
    assert.equal(boton.disabled,false);
  }
});
