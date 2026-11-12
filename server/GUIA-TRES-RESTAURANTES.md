# Duvly POS — tres restaurantes independientes

El mismo código se instala **tres veces**, cada una con su propio proyecto
Supabase, servicio web Render y variables de entorno. No reutilices
`DATABASE_URL` en dos locales.

| Restaurante | `DUVLY_RESTAURANTE` | Tema |
| --- | --- | --- |
| Rancho del Marisco | `rancho` | Turquesa |
| Bar y Restaurante Aquí Es | `aqui_es` | Naranja |
| SportBar La Cancha | `cancha` | Verde y negro |

## Configuración en Render (una vez por local)

1. Respalda la base actual. Asegúrate de saber a qué restaurante pertenecen
   sus datos: no la copies como base de operaciones de los demás.
2. Crea un proyecto Supabase diferente para cada nuevo local.
3. Crea un servicio Render para cada restaurante, usando el mismo repositorio.
   Usa raíz `server`, construcción `npm ci` e inicio `npm start`.
4. Configura `NODE_ENV=production`, `DUVLY_RESTAURANTE`, `DATABASE_URL`,
   `DUVLY_OWNER_EMAIL`, `DUVLY_OWNER_PASSWORD` (solo en el primer arranque),
   `BREVO_API_KEY`, `EMAIL_FROM`, `ADMIN_EMAIL` y
   `DUVLY_EMAILS_PERMITIDOS` **por separado** en cada servicio.
5. Opcionalmente configura las URLs HTTPS `DUVLY_URL_RANCHO`,
   `DUVLY_URL_AQUI_ES` y `DUVLY_URL_CANCHA` para enlazar los tres locales
   desde el panel del dueño.
6. Al comprobar que el dueño entra, borra `DUVLY_OWNER_PASSWORD` de Render.

Ejemplo para **La Cancha**:

```dotenv
DUVLY_RESTAURANTE=cancha
DATABASE_URL=postgresql://USUARIO:CLAVE@HOST_EXCLUSIVO_DE_CANCHA/postgres
ADMIN_EMAIL=supervisor-cancha@ejemplo.com
DUVLY_EMAILS_PERMITIDOS=supervisor-cancha@ejemplo.com,dueno@ejemplo.com
```

Reemplaza los ejemplos por valores reales y diferentes por local.

## Cómo agregar empleados

- Abre la dirección web de **ese restaurante**.
- Entra como dueño y crea su administrador en la sección **Usuarios**.
- Ese administrador podrá crear los meseros de ese restaurante.
- Los empleados solo existen en la base del local donde se registran. Un
  mesero de Rancho no puede iniciar sesión en La Cancha o Aquí Es a menos
  que otra persona cree expresamente otra cuenta allí.

## Reportes por correo

- En **Reportes**, el administrador escoge uno o varios correos de la lista
  autorizada de **su local**. La lista se configura con
  `DUVLY_EMAILS_PERMITIDOS` en el Render de ese restaurante.
- Los correos se validan en el servidor al guardar y al enviar, incluso en
  reportes automáticos. Sin lista configurada, no se manda el correo.
- Incluye `ADMIN_EMAIL` en la lista para permitir informes de ventas y
  notificaciones de inventario. `EMAIL_FROM` debe estar verificado en Brevo.
- El servidor guarda la identidad del local en Supabase. Si un Render se
  conecta a la base de otro restaurante, el arranque se detiene con el error
  `BASE DE DATOS INCORRECTA`.

## Qué queda pendiente antes de producción

El dueño tiene un panel neutral con enlaces a los tres locales, pero los
reportes **todavía se consultan de forma independiente**; no existe una
consolidación automática de cifras en un único gráfico.

Prueba con los tres roles, una venta, factura, anulación, inventario y envío
por correo de **cada restaurante**. Comprueba que un usuario de otro local no
puede entrar y que un correo ajeno es rechazado. Configura backups y servicio
Render sin suspensión durante la atención.

**Seguridad:** en versiones anteriores se compartió un `.env` con credenciales
reales. Cambia las contraseñas de Supabase y del dueño antes de usarlo con
clientes. Este ZIP actualizado no incluye `.env` ni `node_modules`.
