require('dotenv').config();
const app = require('./app');
const { iniciar } = require('./db');
const { inicializarTareasProgramadas } = require('./services/cronService');

iniciar();
inicializarTareasProgramadas();

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor del restaurante corriendo en http://localhost:${PORT}`);
});
