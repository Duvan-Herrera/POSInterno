// Envía correos por la API HTTPS de Brevo, no por SMTP — importante porque
// muchos hostings gratis (incluido Render) bloquean los puertos SMTP salientes
// (25, 465, 587) para evitar spam. La API de Brevo funciona sobre HTTPS normal
// (puerto 443), así que ese bloqueo nunca la afecta.
//
// Necesita en el .env:
//   BREVO_API_KEY   -> la API key que genera Brevo en su panel
//   EMAIL_FROM      -> el correo remitente, verificado en Brevo (puede ser un Gmail normal)
const { restaurante } = require('../configRestaurante');
const { validarDestinatarios } = require('./destinatariosService');

async function enviarCorreo({ to, subject, html, attachments = [] }) {
  // Validación final de formato; el destinatario no necesita estar registrado en Brevo.
  let correos;
  try { correos = validarDestinatarios(to); }
  catch (err) { return { exito: false, error: err.message }; }
  const apiKey = process.env.BREVO_API_KEY;
  const remitente = process.env.EMAIL_FROM;

  if (!apiKey || !remitente) {
    return {
      exito: false,
      error: 'Falta BREVO_API_KEY o EMAIL_FROM en el .env',
    };
  }

  const destinatarios = correos.map((email) => ({ email }));

  try {
    const respuesta = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { email: remitente, name: restaurante.nombre },
        to: destinatarios,
        subject,
        htmlContent: html,
        attachment: attachments.map((a) => ({
          name: a.filename,
          content: Buffer.isBuffer(a.content) ? a.content.toString('base64') : a.content,
        })),
      }),
    });

    if (!respuesta.ok) {
      const cuerpo = await respuesta.text().catch(() => '');
      throw new Error(`Brevo respondió ${respuesta.status}: ${cuerpo.slice(0, 300)}`);
    }

    return { exito: true };
  } catch (err) {
    return { exito: false, error: err.message };
  }
}

module.exports = { enviarCorreo };
