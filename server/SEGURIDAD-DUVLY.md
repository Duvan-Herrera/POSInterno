# Duvly POS — primera fase de seguridad

Esta versión es una **copia de desarrollo**. No desplegar en el restaurante sin respaldo previo, pruebas de integración y revisión de las variables de producción.

## Cambios

- Usuarios `mesero`, `administrador` y `dueno` con contraseñas `scrypt` y sales aleatorias.
- Sesiones en PostgreSQL mediante tokens aleatorios; solamente se guarda el SHA-256 del token. Cookie HttpOnly, SameSite Strict y Secure al ejecutar con `NODE_ENV=production`.
- Inicio de sesión `/login.html`; administración de usuarios `/usuarios.html` exclusiva del dueño.
- Protección del API y de las páginas administrativas; las solicitudes de escritura deben provenir del mismo origen.
- Se retiró el endpoint de borrado físico de facturas y su servicio.
- Se serializa la generación del consecutivo de facturas con bloqueo consultivo transaccional.
- Los cobros bloquean la cuenta e ítems hasta terminar la operación; los cambios de ítems e inventario se realizan juntos.

## Preparación de un entorno de PRUEBAS

1. Restaurar una copia de la base de datos en otro proyecto PostgreSQL. **No empezar en la base del restaurante.**
2. Configurar `DATABASE_URL` del proyecto de pruebas y `NODE_ENV=production` en HTTPS.
3. Configurar temporalmente `DUVLY_OWNER_EMAIL` y `DUVLY_OWNER_PASSWORD` (mínimo 12 caracteres, contraseña única y robusta) en el entorno del servidor.
4. Ejecutar la aplicación. La migración crea `usuarios` y `sesiones`; si no hay dueño, crea uno con las credenciales iniciales.
5. Confirmar que el dueño puede ingresar por `/login.html`; eliminar `DUVLY_OWNER_PASSWORD` de las variables del servidor y desplegar de nuevo. No volver a registrar contraseñas en los archivos del proyecto.
6. Desde `/usuarios.html`, crear las cuentas individuales para meseros y administradores.
7. Verificar que un mesero no puede acceder a `/api/reportes/ventas`, cambiar precios ni anular facturas, aunque conozca el URL.
8. Probar dos pagos simultáneos sobre los mismos ítems y comprobar que solo uno se registra.
9. Probar los informes programados, el proceso de anulación, inventarios y cierres de mesa.

## Pendientes antes de producción

- Pruebas de integración reales contra una copia de PostgreSQL y pruebas de carga con múltiples meseros.
- Revisar todas las validaciones de entrada, concurrencia en apertura de mesas y movimientos de inventario, registros de auditoría y restablecimiento de contraseñas.
- Incorporar recuperación segura de cuentas, rotación/revocación de sesiones, auditoría de accesos y limitación de intentos distribuida si se ejecutan varias instancias.
- Implementar respaldos externos verificables, monitoreo, alertas y una política formal de recuperación.
- Revisar el manejo de errores asíncronos del backend Express 4 y la correcta verificación TLS hacia Supabase.
- Mantener un solo proceso `node-cron` por instalación; no escalar el Web Service a varias instancias sin rediseñar la programación.
- Diseñar e implementar la PWA instalable después de validar seguridad y operaciones críticas.

## Despliegue

Esta entrega deliberadamente **no altera** Render, Supabase ni el repositorio GitHub en producción. Solo contiene una versión candidata para pruebas.
