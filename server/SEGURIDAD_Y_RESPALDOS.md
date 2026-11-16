# Duvly · Fase 41

Esta entrega continúa sobre la Fase 39. No instala servidores en los locales.
No modifica ningún proyecto Supabase o servicio Render por sí sola.

## Antes de desplegar
- Probar un solo local en un entorno separado, con datos de prueba. Respaldar
  las tres bases antes de actualizar. Mantener cada URL y secreto en su
  servicio correspondiente.
- En Render configurar NODE_ENV=production. Usar DATABASE_URL existente,
  sin parámetros de consulta (quitar, por ejemplo, ?sslmode=require; la app
  fuerza TLS con verificación de nombre y certificado). Si la CA del endpoint
  no está en el almacén de confianza de Node, descargar la CA apropiada del
  endpoint de Supabase y codificar el PEM en Base64 para DUVLY_PG_CA_BASE64.
  No desactivar la verificación si falla. Probar primero en el piloto.
- Activar MFA para las cuentas de las plataformas, revisar accesos de
  colaboradores y rotar credenciales si se compartieron. No dejar archivos .env
  ni claves de reporte en Git. Si el POS no usa fotos, quitar
  SUPABASE_SERVICE_ROLE_KEY del servicio tras comprobar que no se usa en otro
  flujo. El S3/Storage no forma parte de este respaldo de PostgreSQL.
- La migración 002_privacidad.sql se aplica al arranque. Mantiene el backend
  actual con el usuario dueño de las tablas y bloquea a los roles de Data API.
  No ejecutar como un usuario sin permisos de migración. Como siguiente etapa,
  separar el rol de migración del rol de operación y validar cada permiso.
- Desactivar Data API en cada proyecto si solo usa la conexión PostgreSQL del
  POS. Revisar Storage público, tablas/vistas ajenas al POS y API Realtime en
  caso de haberlas configurado antes. Activar SSL Enforcement en una ventana
  de mantenimiento después de verificar que Render conecta en el piloto.
  Revisar restricciones de red solo tras identificar egresos autorizados para
  no dejar fuera al POS.
- Si el entorno comparte egreso para todos los clientes, el límite de
  intentos por IP puede agruparlos; el límite por cuenta se aplica igualmente.
  No confiar en cabeceras de IP enviadas por clientes sin configurar el proxy.
- Las nuevas contraseñas usan 10 caracteres como mínimo. Las existentes
  siguen verificando. La clave asignada al crear un usuario queda como definitiva.
  Las claves generadas en «Restablecer contraseña» siguen siendo temporales.
  Verificar login, cambio de contraseña temporal, cuenta de mesero,
  mesa nueva, pedido/cobro parcial, consulta de factura y reconexión.
  MFA del POS no forma parte de este cambio.
- Los pedidos offline siguen siendo locales hasta que llegan al servidor.
  Bloquear las tablets y cerrar la sesión al terminar. Eliminar datos
  del navegador borra los pedidos locales pendientes. No compartir usuarios.
  Revisar que destinatarios de reportes pertenezcan al local.

## Respaldos por local
1. Revisar Database > Backups en cada proyecto. En Pro, verificar una copia
   reciente y el período de retención. Evaluar PITR si no toleran perder los
   cambios desde la última copia diaria.
2. Para una copia externa cifrada, instalar pg_dump (versión compatible con
   el origen), psql y age. Configurar un PGSERVICE por base en un archivo
   de perfiles PostgreSQL, con host/puerto/usuario de Supabase, dbname,
   sslmode=verify-full y la CA correspondiente en sslrootcert. Mantener la
   contraseña en un PGPASSFILE privado, no en la línea de comandos.
3. Generar una identidad age y custodiar su llave privada en otro lugar.
   La tarea que genera copias solo necesita la clave pública age1...
   y un destino independiente con control de acceso.

       PGSERVICE=duvly-cancha bash scripts/respaldo-supabase.sh cancha age1... /ruta/copias

   Repetir para aqui_es y rancho. Programar la ejecución y alerta de fallo
   en un entorno de respaldo autorizado. No queda programada por esta entrega.
4. Probar una restauración en una base vacía de pruebas, nunca sobre
   producción. Usar un perfil de destino separado. En Bash:

       set -o pipefail
       age --decrypt -i /ruta/privada/llave.txt /ruta/copia.dump.age |
         pg_restore --dbname="service=duvly-verificacion sslmode=verify-full" --no-password --exit-on-error \
           --single-transaction --no-owner --no-privileges

   Revisar identidad del local, conteos y montos de facturas, pedidos y stock.
   En una restauración operativa, revocar sesiones restauradas y rotar la
   identidad offline después de reconciliar los pendientes de las tablets.
   La restauración debe mantener la Data API cerrada y reaplicar las ACL
   mediante las migraciones. No borrar el proyecto principal para probar.

Próxima verificación: despliegue en staging con Supabase real, restauración
de prueba, revisión de cuentas, sesiones y accesos, y pruebas de permisos UI
y API. La CSP conserva scripts inline mientras exista código legado que usa
handlers HTML. No es una certificación de seguridad.
