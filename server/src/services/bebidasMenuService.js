const TIPOS=Object.freeze({
  Tragos:['licores','botella','trago'],
  Refrescos:['gaseosas','unidad','unidad'],
  Cervezas:['cervezas','unidad','unidad'],
});
function validarBebida(datos) {
  const {nombre,categoria,precio,stock=0}=datos ?? {};
  if(typeof nombre!=='string' || !nombre.trim() || nombre.trim().length>100 ||
      !Object.hasOwn(TIPOS,categoria) || !Number.isSafeInteger(precio) || precio<=0 || precio>10000000 ||
      !Number.isSafeInteger(stock) || stock<0 || stock>1000000 || (categoria==='Tragos' && stock!==0)) {
    throw new Error('Ingresá un nombre, categoría, precio y stock válidos. Para Tragos, configurá la botella antes de cargar stock.');
  }
  return {nombre:nombre.trim(),categoria,precio,stock};
}
async function agregarBebida(datos,transaccion){
  const {nombre,categoria,precio,stock}=validarBebida(datos);
  const [tipo,unidad,modo]=TIPOS[categoria];
  return transaccion(async tx=>{
    await tx.run('SELECT pg_advisory_xact_lock(726115,27)');
    const grupo=await tx.get('SELECT id FROM categorias WHERE nombre=$1 ORDER BY id LIMIT 1',[categoria]);
    const categoriaId=grupo?.id ?? (await tx.run('INSERT INTO categorias (nombre,orden) VALUES ($1,100) RETURNING id',[categoria])).lastInsertRowid;
    if(await tx.get('SELECT id FROM platos WHERE categoria_id=$1 AND lower(nombre)=lower($2) AND disponible=1 LIMIT 1',[categoriaId,nombre])){
      throw new Error('Ya existe un producto con ese nombre en esta sección.');
    }
    const previo=await tx.get('SELECT id, unidad_medida, categoria, bar_por_trago FROM insumos WHERE lower(nombre)=lower($1) AND activo=1 ORDER BY id LIMIT 1',[nombre]);
    const esTrago=modo==='trago';
    if(previo && (previo.unidad_medida!==unidad || previo.categoria!==tipo || (previo.bar_por_trago && !esTrago))) {
      throw new Error('Ya existe un insumo con este nombre y otra presentación. Usá un nombre que distinga la presentación.');
    }
    const insumo=previo?.id ?? (await tx.run(`INSERT INTO insumos
      (nombre,unidad_medida,categoria,stock_actual,stock_inicial,bar_gestionado,bar_por_trago)
      VALUES ($1,$2,$3,$4,$4,TRUE,$5) RETURNING id`,[nombre,unidad,tipo,stock,esTrago])).lastInsertRowid;
    if(previo) {
      if(stock!==0) throw new Error('Ya existe este insumo. Usá stock inicial 0 para conservar sus existencias.');
      await tx.run('UPDATE insumos SET bar_gestionado=TRUE,bar_por_trago=$2 WHERE id=$1',[insumo,esTrago]);
    }
    const id=(await tx.run('INSERT INTO platos (categoria_id,nombre,descripcion) VALUES ($1,$2,$3) RETURNING id',[categoriaId,nombre,esTrago?'Precio por trago':null])).lastInsertRowid;
    await tx.run('INSERT INTO precios_plato (plato_id,tamano,precio,insumo_bar_id,modo_bar) VALUES ($1,$2,$3,$4,$5)',
      [id,esTrago?'trago':'único',precio,insumo,modo]);
    return id;
  });
}
module.exports={validarBebida,agregarBebida};
