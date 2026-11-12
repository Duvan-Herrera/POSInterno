// Validación sintáctica para correos digitados en el POS. La separación de
// información por restaurante se mantiene en la base de datos y el servidor.
function permitidos() {
  return [...new Set((process.env.DUVLY_EMAILS_PERMITIDOS || '')
    .split(',').map((v) => v.trim().toLowerCase()).filter(Boolean))];
}

function validarDestinatarios(valor) {
  const correos = Array.isArray(valor) ? valor : [valor];
  const normalizados = [...new Set(correos.map((v) => String(v || '').trim().toLowerCase()))];
  if (!normalizados.length || normalizados.length > 5 || normalizados.some((v) => v.length > 254 || !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(v))) {
    throw new Error('Indica correos electrónicos válidos');
  }
  return normalizados;
}

module.exports = { permitidos, validarDestinatarios };
