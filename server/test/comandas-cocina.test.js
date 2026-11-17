const test=require('node:test');
const assert=require('node:assert/strict');
const {enviarACocina,editarDetalle,vaACocina}=require('../src/services/comandasService');
const plato=(id,subcuenta_id,categoria_nombre,extras={})=>({id,subcuenta_id,categoria_nombre,plato_nombre:'Fajitas',cantidad:1,estado:'pendiente',...extras});
function base(items){
  const tickets=[];
  const tx={
    async get(sql,p){
      if(sql.includes('FROM cuentas'))return {estado:'abierta',grupo_id:4};
      if(sql.includes('FROM subcuentas'))return {id:p[1]};
      if(sql.includes('FROM items_cuenta'))return items.find(i=>i.id===p[0]);
      if(sql.includes('INSERT INTO comandas_cocina')){tickets.push(p);return {id:tickets.length};}
      assert.fail(sql);
    },
    async all(sql){
      if(sql.includes('grupo_puntos'))return [{etiqueta:'Mesa 4'}];
      if(sql.includes('items_cuenta'))return items.filter(i=>!i.comanda_cocina_id&&i.estado==='pendiente');
      assert.fail(sql);
    },
    async run(sql,p){
      if(sql.includes('SET comanda_cocina_id')){for(const i of items)if(p[2].includes(i.id))i.comanda_cocina_id=p[0];}
      else if(sql.includes('SET notas')) items.find(i=>i.id===p[1]).notas=p[0];
      else assert.fail(sql);
    }
  };
  return {transaccion:fn=>fn(tx),tickets};
}
test('solo cocina, agrupa por persona, guarda detalles y no repite al reenviar',async()=>{
  const items=[plato(1,7,'Bocas',{subcuenta_nombre:'Duan'}),plato(2,7,'Bebidas'),
    plato(3,null,'Sopas',{plato_nombre:'Sopa de mariscos',notas:'Sin olores'}),
    plato(4,null,'Bocas',{estado:'pagado'})];
  const {transaccion,tickets}=base(items);
  await editarDetalle(transaccion,1,1,'  Sin   arroz  ');
  assert.deepEqual(await enviarACocina(transaccion,1,'todos'),[1,2]);
  assert.deepEqual(tickets[0].slice(0,3),[1,'Duan','Mesa 4']);
  assert.deepEqual(JSON.parse(tickets[0][3]).map(i=>i.detalle),['Sin arroz']);
  assert.deepEqual(JSON.parse(tickets[1][3]).map(i=>i.detalle),['Sin olores']);
  assert.deepEqual(await enviarACocina(transaccion,1,'todos'),[]);
  await assert.rejects(editarDetalle(transaccion,1,1,'Cambiar'),/ya se envió/);
});
test('filtra por persona y no envía bebidas con ni sin control de stock',async()=>{
  const {transaccion}=base([plato(1,7,'Bocas'),plato(2,null,'Sopas'),plato(3,8,'Refrescos')]);
  assert.deepEqual(await enviarACocina(transaccion,1,8),[]);
  assert.deepEqual(await enviarACocina(transaccion,1,7),[1]);
  assert.equal(vaACocina(plato(5,7,'Cócteles')),false);
  assert.equal(vaACocina(plato(5,7,'Bebidas preparadas')),false);
  assert.equal(vaACocina(plato(5,7,'Bocas',{insumo_bar_id:1})),false);
});
