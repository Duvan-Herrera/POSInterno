function rendimientoPorDefecto(ml) {
  return ({700:15,750:15,1000:20})[ml];
}

function consumoPorVenta(modo, rendimiento, cantidad) {
  if (!Number.isSafeInteger(cantidad) || cantidad <= 0) throw new Error('Cantidad inválida');
  if (modo === 'unidad' || modo === 'botella') return cantidad;
  if (modo !== 'trago' || !Number.isSafeInteger(rendimiento) || rendimiento < 1) {
    throw new Error('Configura primero el tamaño y rendimiento de esta botella en Inventario');
  }
  return cantidad / rendimiento;
}

async function descontarBar(tx, id, modo, cantidad) {
  const insumo = await tx.get('SELECT * FROM insumos WHERE id=$1 AND bar_gestionado AND activo=1 FOR UPDATE',[id]);
  if (!insumo) throw new Error('Esta bebida no está disponible en inventario');
  const consumo = consumoPorVenta(modo, insumo.bar_rendimiento, Number(cantidad));
  if (insumo.stock_actual + 0.000001 < consumo) throw new Error('Stock insuficiente: ' + insumo.nombre);
  await tx.run(
    'UPDATE insumos SET stock_actual=GREATEST(0,stock_actual-$1),unidades_vendidas=unidades_vendidas+$1 WHERE id=$2',
    [consumo,id]);
  return consumo;
}

async function devolverBar(tx, item) {
  await tx.run(
    'UPDATE insumos SET stock_actual=stock_actual+$1,unidades_vendidas=GREATEST(0,unidades_vendidas-$1) WHERE id=$2',
    [item.consumo_bar,item.insumo_bar_id]);
}

module.exports = { rendimientoPorDefecto, consumoPorVenta, descontarBar, devolverBar };
