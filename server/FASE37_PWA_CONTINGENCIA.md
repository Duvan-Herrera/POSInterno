# Fase 37 · PWA y contingencia

Se activa con el despliegue de este código en las tres instalaciones
(`rancho`, `aqui_es` y `cancha`). Cada dominio HTTPS instala su propio
nombre e icono. No hace falta un paquete de App Store ni de Google Play.
El servidor agrega dos tablas al arrancar. No cambia los pedidos ni borra datos existentes.

## Instalación y prueba
1. Abrir el dominio del propio local con conexión. En Chrome para Android,
   usar el menú ⋮ → Agregar a la pantalla principal o Instalar aplicación.
   En Safari de iPhone/iPad, usar Compartir → Añadir a pantalla de inicio,
   activando Abrir como app web si se muestra esa opción.
2. Abrir desde ese icono, iniciar sesión y abrir una mesa de prueba. Recargar
   una vez con internet si el navegador todavía está instalando la PWA.
3. Tocar Preparar esta mesa para uso offline. Repetir para las mesas necesarias
   en esa tablet. Solo las mesas preparadas pueden recibir pedidos sin conexión.
4. Cortar Wi-Fi y datos. Ir a Contingencia, guardar un pedido y recargar.
   Debe quedar pendiente. Cortar y regresar la conexión no debería duplicar pedidos.
5. Recuperar conexión con la app abierta o entrar de nuevo. Si hace falta,
   usar Sincronizar ahora. Verificar la cuenta y el inventario desde otra tablet.
6. Probar una cuenta que se cerró en otra tablet o un precio modificado.
   El pedido debe requerir revisión y no ir a una mesa diferente.

## Alcance
- La pantalla offline es una interfaz independiente para la cuenta general.
  Abrir o cerrar mesas, pagos, personas, anulaciones y reportes siguen en línea.
- Antes del corte, la preparación guarda identificadores, etiquetas de mesa y
  catálogo durante un turno de hasta ocho horas desde la última preparación.
  No guarda cookies, contraseñas, datos de pago ni nombres de clientes.
- Los pedidos pendientes sobreviven al cierre normal de la app o a una recarga.
  Borrar los datos del navegador elimina la cola local. No usar modo privado.
- La sincronización requiere el usuario original con sesión válida y la misma
  base. No se garantiza sincronización con la app cerrada.
- Antes de cerrar la mesa en otro dispositivo, revisar si quedan pedidos por
  sincronizar en la tablet que pasó por contingencia.
- Tras restaurar una copia o reemplazar una base, revisar los pedidos locales
  antes de reintentar. Para una restauración operativa, rotar el UUID de
  identidad_pedidos_offline antes de abrir el POS para impedir reenvíos viejos.
