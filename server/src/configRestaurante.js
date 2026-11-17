const locales = Object.freeze([
  { id:'rancho', nombre:'Rancho del Marisco', tema:'marino', inventario:true, env:'DUVLY_URL_RANCHO', corto:'Duvly Rancho', icono:'🌊', color:'#1e4c61' },
  { id:'aqui_es', nombre:'Bar y Restaurante Aquí Es', tema:'naranja', inventario:true, env:'DUVLY_URL_AQUI_ES', corto:'Duvly Aquí Es', icono:'🍽️', color:'#a64720' },
  { id:'cancha', nombre:'SportBar La Cancha', tema:'deportivo', inventario:true, env:'DUVLY_URL_CANCHA', corto:'Duvly Cancha', icono:'⚽', color:'#204e36' },
  { id:'soda_nunez', nombre:'Soda Núñez', tema:'cafe', inventario:false, soloAdministradores:true, permiteAnularFacturas:false, env:'DUVLY_URL_SODA_NUNEZ', corto:'Duvly Núñez', icono:'☕', color:'#79583f' },
  { id:'soda_nunez_2', nombre:'Soda Núñez #2', tema:'cafe', inventario:false, soloAdministradores:true, permiteAnularFacturas:false, env:'DUVLY_URL_SODA_NUNEZ_2', corto:'Duvly Núñez #2', icono:'🍽️', color:'#79583f' },
].map(Object.freeze));
const ingresado = (process.env.DUVLY_RESTAURANTE || 'rancho').trim().toLowerCase();
const codigoRestaurante = ingresado === 'quias' ? 'aqui_es' : ingresado;
const restaurante = locales.find(l => l.id === codigoRestaurante);
if (!restaurante) throw new Error('DUVLY_RESTAURANTE inválido');
function sinInventario(path) {
  let ruta;
  try { ruta = decodeURIComponent(path).toLowerCase(); } catch { return true; }
  return /^\/(?:inventario\.html|informe-inventario\.html|insumos|proveedores|rellenos|consumos-internos|reportes-inventario-enviados|configuracion-reportes)(?:\/|$)/.test(ruta)
    || /^\/menu\/bebidas\/?$/.test(ruta);
}
module.exports = { restaurante, codigoRestaurante, locales, sinInventario };
