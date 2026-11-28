const path = require('path');
const express = require('express');
const { rutaParaPermisos, vigilarSeguridad } = require('./middleware/seguridad');
const { autenticar, permitir, protegerPaginas, protegerOrigen } = require('./middleware/auth');
const { restaurante, codigoRestaurante, locales, sinInventario } = require('./configRestaurante');

const { rangoValido, autorizarInterno, resumenVentas, consultarLocales } = require('./services/reportesLocales');
const { reporteVentasRango } = require('./services/reporteVentasService');

const app = express();

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.supabase.co", "connect-src 'self'",
    "frame-src 'self' about:", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'self'",
  ].join('; '));
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use('/api', (req,res,next) => {
  if (rutaParaPermisos(req.path) === null) return res.status(400).json({error:'Ruta inválida'});
  next();
});
app.use(vigilarSeguridad());
app.use('/api', protegerOrigen);
app.use(express.json({ limit: '32kb' }));
app.get('/config-restaurante.js', (req, res) => {
  res.type('application/javascript').send(`window.DUVLY_RESTAURANTE = ${JSON.stringify({ nombre:restaurante.nombre, tema:restaurante.tema, inventario:restaurante.inventario, soloAdministradores:restaurante.soloAdministradores === true, permiteAnularFacturas:restaurante.permiteAnularFacturas !== false })};\nwindow.DUVLY_MODO_DESARROLLO = ${process.env.NODE_ENV === 'development'};\nwindow.DUVLY_VISTA_PREVIA_HABILITADA = ${process.env.NODE_ENV === 'development' || process.env.DUVLY_DEMO_PREVIEW === 'true'};`);
});
app.get('/app.webmanifest', (req, res) => {
  const color = restaurante.color;
  res.type('application/manifest+json').send(JSON.stringify({
    id: '/', start_url: '/', scope: '/', name: 'Duvly POS · ' + restaurante.nombre,
    short_name: restaurante.corto,
    display: 'standalone', lang: 'es-CR', background_color: '#faf7ef', theme_color: color,
    icons: [192, 512].map(size => ({
      src: '/icons/' + codigoRestaurante + '-' + size + '.png?v=logos47', sizes: size + 'x' + size, type: 'image/png',
      purpose: 'any maskable',
    })),
  }));
});
app.get('/logo-reporte.png', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/icons', codigoRestaurante + '-reporte.png'));
});
app.get('/app-icon.png', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/icons', codigoRestaurante + '-192.png'));
});
app.use('/api', require('./routes/auth'));
// Consulta entre servidores. No acepta la sesión del navegador como autorización.
app.get('/api/interno/reportes/ventas-rango', async (req,res) => {
  if (!autorizarInterno(req.get('authorization'), process.env.DUVLY_REPORTES_TOKEN)) {
    return res.status(401).json({error:'No autorizado'});
  }
  const {inicio,fin}=req.query;
  if (!rangoValido(inicio,fin)) return res.status(400).json({error:'Rango inválido'});
  try {
    const reporte=resumenVentas(await reporteVentasRango(inicio,fin));
    res.json({restaurante:codigoRestaurante,inicio,fin,reporte});
  } catch { res.status(503).json({error:'Reporte no disponible'}); }
});
app.use('/api', autenticar);
app.use('/api', (req, res, next) => {
  if (req.usuario.password_temporal) return res.status(403).json({
    error: 'Debes cambiar tu contraseña temporal en Mi cuenta antes de continuar',
    cambiar_password: true,
  });
  next();
});
app.get('/api/reportes-dueno/locales', permitir('dueno'), async (req,res) => {
  const {inicio,fin}=req.query;
  const filtro=req.query.restaurante ?? 'todos';
  try {
    const locales=await consultarLocales({inicio,fin,filtro,actual:codigoRestaurante,leerLocal:reporteVentasRango});
    res.json({inicio,fin,locales});
  } catch { res.status(400).json({error:'Seleccioná un restaurante y un rango válido de máximo 366 días'}); }
});
app.get('/api/restaurantes-disponibles', (req, res) => {
  if (req.usuario.rol !== 'dueno') return res.status(403).json({ error: 'Solo el dueño puede consultar los restaurantes' });
  res.json(locales.map((o) => {
    const value = process.env[o.env];
    let url = null;
    try { if (value && new URL(value).protocol === 'https:') url = new URL(value).origin; } catch {}
    return { id:o.id, nombre:o.nombre, tema:o.tema,
      actual:o.id === codigoRestaurante, url };
  }));
});
app.get('/api/cuentas-abiertas', permitir('administrador', 'mesero'), async (req, res, next) => {
  try {
    const { listarCuentasAbiertas } = require('./services/cuentasAbiertasService');
    const cuentas = await listarCuentasAbiertas();
    res.json({ cuentas, puedeGestionar: true });
  } catch (err) { next(err); }
});

app.use('/api', (req, res, next) => {
  const path = rutaParaPermisos(req.path);
  const admin = () => permitir('administrador', 'dueno')(req, res, next);
  // El dueño consulta reportes y administra usuarios, pero no opera la caja.
  if (req.usuario.rol === 'dueno' && (
    path.startsWith('/cuentas') || path.startsWith('/items') ||
    (path.startsWith('/puntos') && req.method !== 'GET') ||
    (path.startsWith('/facturas') && req.method !== 'GET')
  )) return res.status(403).json({ error: 'El dueño utiliza el panel de reportes, no la caja' });
  if (req.method === 'DELETE' && /^\/facturas\/[^/]+$/.test(path)) {
    return res.status(405).json({ error: restaurante.permiteAnularFacturas === false
      ? 'En este local no se permite borrar ni anular facturas'
      : 'No se permite borrar facturas; utiliza la anulación auditada' });
  }
  // La ruta de anulación verifica la política del local, la identidad y el motivo.
  if (path.startsWith('/facturas')) return next();
  if (path.startsWith('/reportes') || path.startsWith('/configuracion-reportes') ||
      path.startsWith('/insumos') ||
      path.startsWith('/proveedores') || path.startsWith('/rellenos') ||
      path.startsWith('/consumos-internos') || path.startsWith('/reportes-inventario-enviados') ||
      path === '/items/privilegiado') return admin();
  if (req.method === 'PUT' && /^\/items\/[^/]+\/precio$/.test(path)) return admin();
  if (req.method === 'POST' && path === '/puntos') return admin();
  if (req.method !== 'GET' && path === '/platos') return admin();
  next();
});

if (!restaurante.inventario) {
  app.use('/api', (req, res, next) => {
    if (sinInventario(rutaParaPermisos(req.path)) || (req.method === 'POST' && rutaParaPermisos(req.path) === '/puntos')) {
      return res.status(404).json({error:'Función no disponible en este local'});
    }
    next();
  });
}
app.use('/api', require('./routes/puntos'));
app.use('/api', require('./routes/menu'));
app.use('/api', require('./routes/cuentas'));
app.use('/api', require('./routes/facturas'));
if (restaurante.inventario) app.use('/api', require('./routes/inventario'));
app.use('/api', require('./routes/reportes'));
app.use('/api', require('./routes/gastos'));

// Sirve el frontend estático (HTML/CSS/JS sin build)
// Cascarón estático sin datos ni credenciales. Los datos de cuenta siempre pasan por la API.
app.get('/cuenta-offline-shell', (req, res) => res.sendFile(path.join(__dirname, '../public/cuenta.html')));
app.get('/contingencia.html', (req, res) => res.sendFile(path.join(__dirname, '../public/contingencia.html')));
if (!restaurante.inventario) {
  app.use((req,res,next) => {
    let pagina;
    try { pagina = path.posix.normalize(decodeURIComponent(req.path).replace(/\\/g, '/')); }
    catch { return res.sendStatus(400); }
    if (sinInventario(pagina)) return res.sendStatus(404);
    next();
  });
}
app.use(protegerPaginas);
app.get('/restaurantes.html', (req,res) => res.sendFile(path.join(__dirname,'..','public','reporte-dueno.html')));
app.use(express.static(path.join(__dirname, '..', 'public'), {dotfiles:'deny', redirect:false}));

app.use((err, req, res, next) => {
  if (!res.headersSent && err?.type === 'entity.too.large') return res.status(413).json({error:'La solicitud es demasiado grande'});
  if (!res.headersSent && err?.type === 'entity.parse.failed') return res.status(400).json({error:'La solicitud no contiene JSON válido'});
  console.error('Error de servidor:', /^[A-Z0-9_]{1,40}$/.test(err?.code || '') ? err.code : 'INTERNO');
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

module.exports = app;
