const { rutaParaPermisos } = require('./seguridad');
const { restaurante } = require('../configRestaurante');
const { buscarSesion, REMEMBER_SESSION_MS } = require('../services/authService');

function refrescarCookiePersistente(req, res, usuario) {
  if (!usuario?._sesion_persistente) return;
  res.cookie('duvly_session', cookies(req), {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict',
    path: '/', maxAge: REMEMBER_SESSION_MS,
  });
}


function cookies(req) {
  const value = req.headers.cookie || '';
  const item = value.split(';').map((s) => s.trim()).find((s) => s.startsWith('duvly_session='));
  return item ? item.slice('duvly_session='.length) : null;
}

async function autenticar(req, res, next) {
  try {
    const user = await buscarSesion(cookies(req));
    if (!user) return res.status(401).json({ error: 'Debes iniciar sesión' });
    refrescarCookiePersistente(req, res, user);
    delete user._sesion_persistente;
    req.usuario = user;
    next();
  } catch (err) { next(err); }
}

function permitir(...roles) {
  return (req, res, next) => {
    if (!req.usuario || !roles.includes(req.usuario.rol)) {
      return res.status(403).json({ error: 'No tienes permiso para esta acción' });
    }
    next();
  };
}

function protegerPaginas(req, res, next) {
  const ruta = rutaParaPermisos(req.path);
  if (ruta === null) return res.sendStatus(400);
  if (ruta === '/' || ruta.endsWith('.html')) {
    if (ruta === '/login.html') return next();
    return buscarSesion(cookies(req)).then((usuario) => {
      if (!usuario) return res.redirect('/login.html');
      if (usuario.password_temporal && ruta !== '/mi-cuenta.html') return res.redirect('/mi-cuenta.html');
      if (usuario.rol === 'dueno' && ['/', '/index.html', '/cuenta.html', '/cuentas-abiertas.html', '/cocina.html', '/facturas.html', '/reportes.html', '/inventario.html', '/informe-inventario.html'].includes(ruta)) {
        return res.redirect('/restaurantes.html');
      }
      if (usuario.rol !== 'dueno' && ['/restaurantes.html', '/reporte-dueno.html'].includes(ruta)) {
        return res.status(403).send('Solo el dueño puede acceder a esta pantalla');
      }
      if (restaurante.soloAdministradores && usuario.rol !== 'dueno' && ruta === '/usuarios.html') return res.redirect('/');
      if (usuario.rol === 'mesero' && ['/inventario.html','/informe-inventario.html','/reportes.html','/usuarios.html','/gastos.html'].includes(ruta)) {
        return res.status(403).send('Sin permisos para esta pantalla');
      }
      refrescarCookiePersistente(req, res, usuario);
      delete usuario._sesion_persistente;
      req.usuario = usuario;
      next();
    }).catch(next);
  }
  next();
}

function exigirCambioReal(req,res,next) {
  if (req.usuario?.password_temporal) return res.status(403).json({
    error: 'Cambiá tu contraseña temporal antes de continuar', cambiar_password: true,
  });
  next();
}

// El navegador debe efectuar solicitudes de escritura desde el mismo origen.
function protegerOrigen(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  const host = req.get('host');
  if (!origin || !host) return res.status(403).json({ error: 'Origen no autorizado' });
  try {
    const url = new URL(origin);
    if (url.host !== host || url.origin !== origin ||
        (process.env.NODE_ENV === 'production' && url.protocol !== 'https:')) throw new Error('Origen distinto');
  } catch {
    return res.status(403).json({ error: 'Origen no autorizado' });
  }
  next();
}

module.exports = { cookies, autenticar, permitir, protegerPaginas, protegerOrigen, exigirCambioReal };
