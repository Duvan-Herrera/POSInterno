// Nombre comercial del producto elegido, sin alterar el catálogo ni los precios.
function nombreSeleccionado(nombre, variante, categoria) {
  const base = String(nombre || '').trim();
  const opcion = String(variante || '').trim();
  const esCasado = /^casados?$/i.test(String(categoria || '').trim()) || /^casado\b/i.test(base);
  if (!esCasado) return opcion ? `${base} (${opcion})` : base;
  if (/^casado\s*\+\s*fresco natural$/i.test(base) && opcion)
    return `Casado de ${opcion} + fresco natural`;
  if (/^casado con giba o lengua \+ fresco$/i.test(base) && opcion)
    return `Casado de ${opcion} + fresco`;
  if (/^casado\b/i.test(base)) return opcion ? `${base} (${opcion})` : base;
  return `Casado de ${base}` + (opcion ? ` (${opcion})` : '');
}
module.exports = { nombreSeleccionado };
