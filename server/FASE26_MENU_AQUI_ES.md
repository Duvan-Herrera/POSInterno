# Fase 26 · Bar y Restaurante Aquí Es

El catálogo tiene 15 secciones, 97 productos y 120 combinaciones de producto y precio. Las bebidas independientes y los tragos quedan pendientes de la lista del restaurante. Los casados de ₡3.500 mantienen el fresco natural indicado en la carta.

- La olla de carne se muestra en Especial del lunes.
- El empaque para llevar se agrega manualmente desde Extras (₡200).
- Pargo y lenguado usan como base ₡8.000 y ₡5.000. El POS indica «Desde» y permite ajustar el precio del ítem pendiente antes de cobrarlo.
- Se conservan las presentaciones de la carta, como boca/fuente, medio/entero y maíz/harina.

## Aplicación en Render

1. Subir el contenido del proyecto al repositorio sin sobrescribir secretos.
2. Verificar que el servicio de Aquí Es use `DUVLY_RESTAURANTE=aqui_es` y su propia `DATABASE_URL`.
3. Desplegar el commit y buscar `Catálogo de Aquí Es aplicado` en los logs del primer arranque.
4. Verificar en el POS que Hamburguesa con papas cuesta ₡3.800 y que Arroz con pollo en Arroces cuesta ₡4.000 (medio) o ₡4.500 (entero).

La carga se aplica una sola vez y no modifica el catálogo de Rancho ni el de La Cancha. En la base de Aquí Es, se desactivan las entradas anteriores que no correspondan al menú nuevo, incluidas bebidas que aún no están confirmadas. No se eliminan ventas, pedidos, insumos ni registros históricos. La carga no se reaplica en cada reinicio.

## Pruebas del catálogo

Desde `server`: `node --test test/catalogo-aqui-es.test.js test/catalogo-cancha.test.js`.
