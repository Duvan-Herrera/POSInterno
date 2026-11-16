const { X509Certificate } = require('node:crypto');

function opcionesConexion(env) {
  const cadena = env.DATABASE_URL ?? (env.NODE_ENV === 'production' ? null :
    'postgresql://postgres:postgres@localhost:5432/rancho_test');
  if (!cadena) throw new Error('Falta DATABASE_URL');
  let url;
  try { url = new URL(cadena); } catch { throw new Error('DATABASE_URL inválida'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) {
    throw new Error('DATABASE_URL debe usar PostgreSQL');
  }
  // Evitar que pg-connection-string reemplace silenciosamente los ajustes TLS.
  if ([...url.searchParams.keys()].length) throw new Error('Usá DATABASE_URL sin parámetros; el POS configura TLS');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const ssl = env.NODE_ENV === 'production' || !local;
  let ca;
  if (env.DUVLY_PG_CA_BASE64) {
    ca = Buffer.from(env.DUVLY_PG_CA_BASE64, 'base64').toString('utf8');
    try { new X509Certificate(ca); } catch { throw new Error('Certificado DUVLY_PG_CA_BASE64 inválido'); }
  }
  return { connectionString: cadena, ssl: ssl ? {
    rejectUnauthorized: true, servername: url.hostname, minVersion: 'TLSv1.2',
    ...(ca ? { ca } : {}),
  } : false };
}
module.exports = { opcionesConexion };
