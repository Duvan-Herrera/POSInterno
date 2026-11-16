const opciones = (precio, ...nombres) => nombres.map(n => [n, precio]);
const desayuno = ['Carne en salsa', 'Pollo en salsa', 'Salchichón'].flatMap(p =>
  opciones(3000, p + ' + fresco', p + ' + café'));
const menu = [
  ['Desayunos', [
    ['Desayuno de gallo pinto', desayuno, 'Gallo pinto, huevo, maduros y tajada de pan.'],
  ]],
  ['Almuerzos', [
    ['Casado + fresco natural', opciones(3500, 'Pollo', 'Carne en salsa', 'Chuleta', 'Bistec', 'Hígado', 'Pescado')],
    ['Casado con giba o lengua + fresco', opciones(4000, 'Giba', 'Lengua')],
    ['Chifrijo', 3500],
    ['Plato de lengua o giba', opciones(4000, 'Lengua', 'Giba')],
    ['Plato de pescado empanizado', 4000],
    ['Fajitas de pollo', opciones(4000, 'A la plancha', 'Empanizadas')],
    ['Carne en salsa', 4000],
    ['Camarones empanizados', 4000],
    ['Arroz con pollo', 3500],
    ['Arroz con camarones', 4500],
  ]],
  ['Antojos', [
    ['Raviol + papas', 2500],
    ['Taco + papas', opciones(2500, 'Maíz', 'Harina')],
    ['Hamburguesa + papas', opciones(3500, 'Carne', 'Pollo')],
    ['Nachos', opciones(3500, 'Pollo', 'Carne', 'Mixto')],
    ['Caldosa', 1500],
    ['Orden de papas', 2000],
    ['Empanada', opciones(2000, 'Carne', 'Pollo', 'Frijol', 'Queso')],
    ['Empanada arreglada', 2500],
  ]],
  ['Sopas', [
    ['Olla de carne', 4000, 'Solo los viernes.'],
    ['Sopa de mariscos en agua', 3500],
    ['Sopa de mariscos en leche', 4000],
  ]],
  ['Ceviches', [['Ceviche', 3500], ['Ceviche costeño', 4000]]],
  ['Tortas y Omelette', [['Torta de carne', 1500], ['Torta de huevo', 1500], ['Omelette', 2500]]],
  ['Bebidas', [
    ['Fresco natural', opciones(1000, 'Cas', 'Chan', 'Frutas', 'Maracuyá', 'Linaza', 'Tamarindo', 'Naranja', 'Zanahoria', 'Piña con hierbabuena')],
    ['Café negro', 600], ['Café con leche', 800], ['Chocolate', 1000],
    ['Aguadulce en agua', 800], ['Aguadulce en leche', 1000],
  ]],
];
async function sembrarSoda(transaccion) {
  return transaccion(async tx => {
    await tx.run('SELECT pg_advisory_xact_lock(726115, 44)');
    await tx.run('CREATE TABLE IF NOT EXISTS catalogos_aplicados (version TEXT PRIMARY KEY)');
    const version = 'soda-nunez-menu-inicial-v1';
    if (await tx.get('SELECT version FROM catalogos_aplicados WHERE version=$1', [version])) return false;
    const ocupada = await tx.get(`SELECT 1 AS tiene_datos
      WHERE EXISTS (SELECT 1 FROM zonas) OR EXISTS (SELECT 1 FROM puntos_servicio)
         OR EXISTS (SELECT 1 FROM categorias) OR EXISTS (SELECT 1 FROM platos)
         OR EXISTS (SELECT 1 FROM cuentas) OR EXISTS (SELECT 1 FROM insumos)`);
    if (ocupada) throw Object.assign(new Error('La soda necesita una base nueva, sin catálogo previo'), {code:'SODA_BASE_NO_VACIA'});
    for (const [zona, tipo, prefijo, capacidad] of [['Salón', 'mesa', 'Mesa ', 4], ['Barra', 'barra', 'B', 1]]) {
      const z = await tx.get('INSERT INTO zonas (nombre) VALUES ($1) RETURNING id', [zona]);
      for (let i=1;i<=3;i++) {
        await tx.run('INSERT INTO puntos_servicio (zona_id,tipo,etiqueta,capacidad) VALUES ($1,$2,$3,$4)',
          [z.id,tipo,prefijo+i,capacidad]);
      }
    }
    for (const [orden,[categoria,platos]] of menu.entries()) {
      const c = await tx.get('INSERT INTO categorias (nombre,orden) VALUES ($1,$2) RETURNING id', [categoria,orden+1]);
      for (const [nombre,precio,descripcion] of platos) {
        const p = await tx.get('INSERT INTO platos (categoria_id,nombre,descripcion) VALUES ($1,$2,$3) RETURNING id',
          [c.id,nombre,descripcion ?? null]);
        for (const [variante,monto] of typeof precio === 'number' ? [['único',precio]] : precio) {
          await tx.run('INSERT INTO precios_plato (plato_id,tamano,precio) VALUES ($1,$2,$3)', [p.id,variante,monto]);
        }
      }
    }
    await tx.run('INSERT INTO catalogos_aplicados (version) VALUES ($1)', [version]);
    return true;
  });
}
module.exports = { menu, sembrarSoda };
