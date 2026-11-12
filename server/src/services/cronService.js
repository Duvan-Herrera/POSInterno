const cron = require('node-cron');
const { db } = require('../db');
const { enviarReporteConfiguracion } = require('./reporteInsumosService');

const DIAS = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
};

const tareasActivas = new Map();

function expresionCron(diaSemana, hora) {
  const [hh, mm] = hora.split(':').map(Number);
  const dia = DIAS[diaSemana.toLowerCase()];
  if (dia === undefined) throw new Error(`Día inválido: ${diaSemana}`);
  // minuto hora * * diaSemana
  return `${mm} ${hh} * * ${dia}`;
}

function detenerTarea(configId) {
  const tarea = tareasActivas.get(configId);
  if (tarea) {
    tarea.stop();
    tareasActivas.delete(configId);
  }
}

function programarTarea(config) {
  detenerTarea(config.id);
  if (!config.activo) return;

  const expresion = expresionCron(config.dia_semana, config.hora);
  const tarea = cron.schedule(
    expresion,
    () => {
      enviarReporteConfiguracion(config.id).catch((err) => {
        console.error(`Error enviando reporte ${config.id}:`, err.message);
      });
    },
    { timezone: 'America/Costa_Rica' }
  );

  tareasActivas.set(config.id, tarea);
}

// Lee todas las configuraciones activas y las programa al iniciar el servidor
async function inicializarTareasProgramadas() {
  const configs = await db.all('SELECT * FROM configuracion_reportes WHERE activo = 1');
  for (const config of configs) programarTarea(config);
  console.log(`Reportes automáticos programados: ${configs.length}`);
}

// Se llama cada vez que se crea o edita una configuración desde la app
async function reprogramar(configId) {
  const config = await db.get('SELECT * FROM configuracion_reportes WHERE id = $1', [configId]);
  if (!config) {
    detenerTarea(configId);
    return;
  }
  programarTarea(config);
}

module.exports = { inicializarTareasProgramadas, reprogramar };
