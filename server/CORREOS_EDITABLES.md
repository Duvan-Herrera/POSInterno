# Correos de reportes desde el POS

- Basta **una cuenta Brevo** para los tres restaurantes, con `BREVO_API_KEY` y `EMAIL_FROM` configurados en cada servidor. El remitente debe estar verificado en Brevo; el destinatario no necesita confirmar nada.
- En **Reportes**, el administrador puede escribir la dirección destinataria del informe de ventas de un día.
- En **Inventario > Existencias**, se escribe el destinatario para los botones de informe de ventas y reabastecimiento manuales.
- En **Reportes > Envío automático**, los destinatarios se escriben directamente (máximo cinco, separados por comas). Se pueden guardar, editar y eliminar las programaciones.
- El servidor comprueba el formato de cada dirección. Que tenga formato válido no garantiza que exista ni que el mensaje llegue a la bandeja principal.
- Las bases de datos y las operaciones siguen separadas por restaurante; el campo de destinatario no cambia de base.
- El correo automático de avisos por reposición de stock sigue utilizando `ADMIN_EMAIL` del servidor.
- Ya no es necesario configurar `DUVLY_EMAILS_PERMITIDOS` para los reportes.
- Los envíos necesitan conectividad y valores válidos para `BREVO_API_KEY` y `EMAIL_FROM`.

**Seguridad:** solamente administradores y dueños autorizados deben usar el módulo de reportes. Registrar un destinatario equivocado podría revelar información comercial de ese restaurante: verificar que la dirección sea la deseada antes de enviar.
