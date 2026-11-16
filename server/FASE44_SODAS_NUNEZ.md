# Fase 44 · Soda Núñez y Soda Núñez #2

Las dos sodas tienen el mismo menú (33 ítems en 7 categorías, con sus
variantes), 3 mesas, 3 puestos en barra, pago y reportes de ventas.
No tienen módulo de inventario ni reabastecimiento. Olla de carne se
rotula «Solo los viernes» sin bloqueo por calendario. El arranque carga el
catálogo una sola vez y no borra datos. Los otros tres locales conservan su
configuración y catálogo.

## Despliegue
1. Crear una base Supabase nueva por soda y un servicio Render por soda.
   Usar el mismo código del repositorio con Root Directory `server`. No
   reutilizar la base de ninguno de los restaurantes.
2. En cada servicio configurar `NODE_ENV=production`, `DATABASE_URL` (sin
   parámetros de consulta, como en Fase 43), `DUVLY_PG_CA_BASE64` si lo necesita
   ese endpoint, y `DUVLY_OWNER_EMAIL` y `DUVLY_OWNER_PASSWORD` para el dueño
   inicial. Valores de `DUVLY_RESTAURANTE`: `soda_nunez` y `soda_nunez_2`.
   Mantener las credenciales por local. Verificar el acceso antes de retirar
   la contraseña inicial del entorno.
3. Compartir el mismo `DUVLY_REPORTES_TOKEN` que usa el panel del dueño.
   Agregar `DUVLY_URL_SODA_NUNEZ` y `DUVLY_URL_SODA_NUNEZ_2` con sus URLs
   HTTPS en cada servicio desde el que se quiera consultar el panel.
   Si el dueño entra por cualquiera de los cinco, replicar las cinco URLs
   y el token en los cinco, y desplegar este código en todos.
4. Verificar en cada soda: menú, inicio de sesión, 3 mesas y 3 barras,
   un pedido y reporte de ventas. En el panel del dueño comprobar que la
   tarjeta de cada soda reporta sus propias ventas y que «Todos los locales»
   abarca los cinco. No usar cuentas ni pedidos reales para las pruebas.

El número SINPE que figura en la imagen no se configuró como un destino de
pago compartido. El POS conserva el registro interno por método de pago.
