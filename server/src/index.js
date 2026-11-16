require('dotenv').config();
const app = require('./app');
const { iniciar } = require('./db');
const { inicializarTareasProgramadas } = require('./services/cronService');

async function arrancar() {
  await iniciar();
  if (require('./configRestaurante').restaurante.inventario) await inicializarTareasProgramadas();

  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Servidor del restaurante corriendo en http://localhost:${PORT}`);
  });
}

arrancar().catch((err) => {
  const codigo = /^[A-Z0-9_]{1,40}$/.test(err?.code || '') ? err.code : 'ARRANQUE';
  console.error('No se pudo arrancar el servidor. Revisá configuración, TLS y migraciones. Código:', codigo);
  process.exit(1);
});
