const { timingSafeEqual } = require('node:crypto');
const locales = Object.freeze([
  { id:'rancho', nombre:'Rancho del Marisco', tema:'marino', env:'DUVLY_URL_RANCHO' },
  { id:'aqui_es', nombre:'Bar y Restaurante Aquí Es', tema:'naranja', env:'DUVLY_URL_AQUI_ES' },
  { id:'cancha', nombre:'SportBar La Cancha', tema:'deportivo', env:'DUVLY_URL_CANCHA' },
]);

function rangoValido(inicio, fin) {
  const valido = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number.isFinite(Date.parse(v)) && v.slice(0,4) !== '0000' &&
    new Date(v).toISOString().slice(0,10) === v;
  return valido(inicio) && valido(fin) && fin >= inicio &&
    Date.parse(fin)-Date.parse(inicio) <= 366*86400000;
}

function tokenValido(token) { return typeof token === 'string' && /^[a-f0-9]{64}$/i.test(token); }
function autorizarInterno(header, token) {
  const candidato = typeof header === 'string' ? /^Bearer ([a-f0-9]{64})$/i.exec(header)?.[1] : null;
  return tokenValido(token) && tokenValido(candidato) &&
    timingSafeEqual(Buffer.from(candidato),Buffer.from(token));
}

function resumenVentas(reporte) {
  const { total_vendido, numero_facturas, porMetodoPago, platosMasVendidos, evolucion } = reporte;
  if (total_vendido == null || !Number.isFinite(Number(total_vendido)) ||
      numero_facturas == null || !Number.isSafeInteger(Number(numero_facturas)) || Number(numero_facturas) < 0 ||
      ![porMetodoPago, platosMasVendidos, evolucion].every(Array.isArray)) throw new Error('Reporte inválido');
  return {total_vendido:Number(total_vendido),numero_facturas:Number(numero_facturas),porMetodoPago,platosMasVendidos,evolucion};
}

async function consultarLocales({inicio,fin,filtro,actual,leerLocal,env=process.env,solicitar=fetch}) {
  if (!rangoValido(inicio,fin) || (filtro !== 'todos' && !locales.some(l=>l.id===filtro))) {
    throw new TypeError('Seleccioná un restaurante y un rango de fechas válido');
  }
  return Promise.all(locales.filter(l=>filtro==='todos' || l.id===filtro).map(async l=>{
    const base={id:l.id,nombre:l.nombre,tema:l.tema};
    try {
      if (l.id===actual) return {...base,estado:'ok',reporte:resumenVentas(await leerLocal(inicio,fin))};
      if (!env[l.env] || !tokenValido(env.DUVLY_REPORTES_TOKEN)) return {...base,estado:'sin_configurar'};
      const url=new URL(env[l.env]);
      if(url.protocol!=='https:' || url.username || url.password) return {...base,estado:'sin_configurar'};
      const destino=new URL('/api/interno/reportes/ventas-rango',url.origin);
      destino.search=new URLSearchParams({inicio,fin});
      const r=await solicitar(destino,{
        method:'GET',headers:{authorization:'Bearer '+env.DUVLY_REPORTES_TOKEN},
        redirect:'error',signal:AbortSignal.timeout(5500),
      });
      if(!r.ok) return {...base,estado:'no_disponible'};
      const datos=await r.json();
      if(datos.restaurante!==l.id || datos.inicio!==inicio || datos.fin!==fin) return {...base,estado:'no_disponible'};
      return {...base,estado:'ok',reporte:resumenVentas(datos.reporte)};
    } catch { return {...base,estado:'no_disponible'}; }
  }));
}

module.exports={rangoValido,autorizarInterno,resumenVentas,consultarLocales};
