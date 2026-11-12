const RESTAURANTES = Object.freeze({
  rancho: { nombre: 'Rancho del Marisco', tema: 'marino' },
  aqui_es: { nombre: 'Bar y Restaurante Aquí Es', tema: 'naranja' },
  // Alias para instalaciones que ya guardaron el identificador anterior.
  quias: { nombre: 'Bar y Restaurante Aquí Es', tema: 'naranja' },
  cancha: { nombre: 'SportBar La Cancha', tema: 'deportivo' },
});
const codigoIngresado = (process.env.DUVLY_RESTAURANTE || 'rancho').trim().toLowerCase();
if (!RESTAURANTES[codigoIngresado]) {
  throw new Error(`DUVLY_RESTAURANTE inválido: ${codigoIngresado}. Usa rancho, aqui_es o cancha.`);
}
const codigoRestaurante = codigoIngresado === 'quias' ? 'aqui_es' : codigoIngresado;
const restaurante = RESTAURANTES[codigoRestaurante];
module.exports = { restaurante, codigoRestaurante };
