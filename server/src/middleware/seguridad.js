const { posix } = require('node:path');

// Compara la misma ruta lógica con la política aunque cambien las mayúsculas
// o termine con una barra; ajusta también rutas de archivos estáticos.
function rutaParaPermisos(ruta) {
  try { return posix.normalize(decodeURIComponent(ruta).replace(/\\/g, '/')).replace(/\/+$/, '').toLowerCase() || '/'; }
  catch { return null; }
}

function nombreEvento(ruta, metodo, estado) {
  if (estado === 429) return 'limite_acceso';
  if (estado === 403) return 'acceso_denegado';
  if (ruta === '/api/auth/login' && metodo === 'POST' && (estado === 400 || estado === 401)) return 'login_rechazado';
  return null;
}

function vigilarSeguridad({ emitir = evento => console.warn(JSON.stringify(evento)), reloj = Date.now, maximo = 20 } = {}) {
  const ventanas = new Map();
  return (req, res, next) => {
    const ruta = rutaParaPermisos(req.path);
    res.once('finish', () => {
      const tipo = nombreEvento(ruta, req.method, res.statusCode);
      if (!tipo) return;
      const ahora = reloj();
      let actual = ventanas.get(tipo);
      if (!actual || ahora - actual.inicio >= 60000) {
        actual = {inicio: ahora, emitidos: 0};
        ventanas.set(tipo, actual);
      }
      if (actual.emitidos > maximo) return;
      const limitado = actual.emitidos++ === maximo;
      // No incluir URLs, tokens, contraseñas, IP, cuerpos ni correos de clientes.
      emitir({ evento: tipo, fecha: new Date(ahora).toISOString(), estado: res.statusCode,
        ...(limitado ? { resumen: 'Eventos adicionales limitados durante esta ventana' } : {}) });
    });
    next();
  };
}
module.exports = { rutaParaPermisos, vigilarSeguridad };
