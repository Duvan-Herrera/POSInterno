# Fase 38 · Pedidos offline automáticos
La cuenta normal guarda una copia operativa al abrirla con conexión. Agregar
un producto escribe primero en IndexedDB y luego envía la misma operación.
No se necesita un botón de preparación ni un modo distinto. El servidor valida
cuenta, precio, usuario, stock y duplicados. Los conflictos quedan para revisión.
La copia local no incluye nombres de clientes, notas ni pagos. No sustituye un
respaldo de toda la base. La conexión se reintenta al volver, al enfocar el POS
o periódicamente mientras está abierto. Si cerraste la app, abrila de nuevo.

El modo offline solo permite agregar a cuentas ya visitadas en el dispositivo.
Se puede regresar a ellas desde Mesas recientes si el inicio se abre sin red.
Salir de la pantalla de cuenta no libera una mesa vacía automáticamente. Usá
la opción explícita de liberar desde Mesas cuando no queden pedidos pendientes.
Cobros, apertura de mesas, altas de personas y anulaciones requieren conexión.

## Prueba en cada instalación HTTPS
1. Abrí el POS e iniciá sesión. Si lo instalaste desde el navegador, entrá desde
   el icono instalado y usá ese mismo para toda la prueba.
2. Abrí una cuenta de prueba. Esperá a que cargue la app con conexión.
3. Cortá datos y Wi-Fi. Agregá dos productos desde la pantalla normal,
   recargá la página y comprobá que ambos sigan pendientes.
4. Reconectá, esperá el envío y verificá que cada producto llegue una vez.
5. Repetí con precio cambiado o cuenta cerrada desde otro dispositivo.
   El pedido debe quedar para revisión.
6. Repetí para rancho, aqui_es y cancha. Las bases siguen separadas.
