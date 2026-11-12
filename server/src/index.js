require('dotenv').config();
const app = require('./app');
const { iniciar } = require('./db');
const { inicializarTareasProgramadas } = require('./services/cronService');

async function arrancar() {
  await iniciar();
  await inicializarTareasProgramadas();

  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Servidor del restaurante corriendo en http://localhost:${PORT}`);
  });
}

arrancar().catch((err) => {
  console.error('No se pudo arrancar el servidor:', err);
  process.exit(1);
});
