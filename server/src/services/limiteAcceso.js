const { createHash } = require('node:crypto');

async function reservarIntento(db, tipo, valor, maximo) {
  const clave = createHash('sha256').update(tipo + ':' + valor).digest('hex');
  const fila = await db.get(`
    INSERT INTO limite_acceso AS l (clave, vence_en, intentos)
    VALUES ($1, NOW() + INTERVAL '15 minutes', 1)
    ON CONFLICT (clave) DO UPDATE SET
      intentos = CASE WHEN l.vence_en <= NOW() THEN 1 ELSE l.intentos + 1 END,
      vence_en = CASE WHEN l.vence_en <= NOW() THEN NOW() + INTERVAL '15 minutes' ELSE l.vence_en END
    WHERE l.vence_en <= NOW() OR l.intentos < $2
    RETURNING intentos`, [clave, maximo]);
  return Boolean(fila);
}
module.exports = { reservarIntento };
