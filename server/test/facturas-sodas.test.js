const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { locales } = require('../src/configRestaurante');
const leer = archivo => readFileSync(path.join(__dirname,'..',archivo),'utf8');

function respuesta() {
  return { codigo:200, status(codigo) { this.codigo=codigo; return this; }, json(datos) { this.datos=datos; return this; } };
}
test('las dos sodas bloquean la anulación en la API sin tocar facturas; los otros locales mantienen su flujo', async () => {
  const bloqueados = [];
  for (const restaurante of locales) {
    const post = new Map();
    const router = { get() {}, post(ruta,fn) { post.set(ruta,fn); } };
    const module = {exports:{}};
    let anulaciones=0;
    const modulos = new Map([
      ['../services/nombresProductos',require('../src/services/nombresProductos')],
      ['express',{Router:()=>router}], ['../db',{}], ['../configRestaurante',{restaurante}],
      ['../services/anulacionService',{anularFacturaCompleta:async () => { anulaciones++; return {ok:true}; }}],
    ]);
    vm.runInNewContext(leer('src/routes/facturas.js'),{module,require:n=>modulos.get(n)});
    const res=respuesta();
    await post.get('/facturas/:numero/anular')({params:{numero:'INT-001'},usuario:{rol:'administrador'},body:{motivo:'Motivo de prueba'}},res);
    if (res.codigo===403) bloqueados.push(restaurante.id);
    assert.equal(anulaciones,res.codigo===403 ? 0 : 1);
    if (res.codigo!==403) assert.equal(res.datos.ok,true);
  }
  assert.deepEqual(bloqueados,['soda_nunez','soda_nunez_2']);
});

test('borrar sigue bloqueado y se pueden consultar facturas en los cinco locales', () => {
  const codigo = leer('src/app.js');
  const middleware = codigo.match(/app\.use\('\/api', \(req, res, next\) => \{\s+const path = rutaParaPermisos\(req\.path\);[\s\S]*?\n\}\);/)[0];
  for (const restaurante of locales) {
    let permiso;
    vm.runInNewContext(middleware,{restaurante,rutaParaPermisos:require('../src/middleware/seguridad').rutaParaPermisos,app:{use:(ruta,fn)=>{permiso=fn;}}});
    const atender = method => {
      const res=respuesta();
      permiso({path:'/facturas/INT-001',method,usuario:{rol:'administrador'}},res,()=>{res.siguiente=true;});
      return res;
    };
    assert.equal(atender('DELETE').codigo,405);
    assert.equal(atender('GET').siguiente,true);
  }
});

test('la pantalla respeta la política del local y bloquea incluso abrir o enviar el diálogo', async () => {
  const html=leer('public/facturas.html');
  const guard=html.match(/const permiteAnularFacturas = .*;/)[0];
  const funciones=html.match(/    function abrirAnulacion\(\) \{[\s\S]*?(?=\n    \}\n\n    )/)[0]+'\n    }';
  const confirmar=html.match(/    async function confirmarAnulacion\(\) \{[\s\S]*?\n    \}/)[0];
  assert.match(html,/permiteAnularFacturas\(\) && f\.estado === 'activa'/);
  const ctx=vm.createContext({window:{DUVLY_RESTAURANTE:{permiteAnularFacturas:false}},facturaActual:'INT-001',
    document:{getElementById(){assert.fail('No se debe abrir el diálogo ni enviar una solicitud');}}});
  await vm.runInContext(guard+'\n'+funciones+'\n'+confirmar+'\nabrirAnulacion(); confirmarAnulacion();',ctx);
});
