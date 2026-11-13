function planoValido(plano, ids) {
  const mesas = new Set(ids);
  if (!Array.isArray(plano) || plano.length > 500) return false;
  const ubicadas = new Set();
  for (const id of plano) {
    if (id === null) continue;
    if (!Number.isSafeInteger(id) || !mesas.has(id) || ubicadas.has(id)) return false;
    ubicadas.add(id);
  }
  return ubicadas.size === mesas.size;
}
module.exports = { planoValido };
