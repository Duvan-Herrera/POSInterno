# Fase 28 · Licores y bebidas

Incluye 62 precios por trago, 11 cervezas/refrescos/bebidas por unidad y 5 vinos por botella. En la lista de cervecería solo se usó la última columna. No se publicó el renglón sin precio de Glenfiddich. En la categoría Vodkas se conservó la agrupación de origen, que incluye Hpnotiq.

## Activación en los tres restaurantes

1. Subir los cambios al repositorio y desplegar sin modificar las credenciales de cada servicio.
2. Mantener `DUVLY_RESTAURANTE` en `cancha`, `aqui_es` o `rancho`, según el servicio, y su propia `DATABASE_URL`. El catálogo entra por defecto una sola vez en cada base. No se necesita `DUVLY_CATALOGO_BAR`. En el primer arranque que lo aplique, aparece `Catálogo de bar aplicado` en Logs. Si ya se aplicó la Fase 27, se conserva la carga previa y no se duplica.
3. En Inventario → Configurar botella, indicar los mililitros reales y el rendimiento por cada licor. Valores sugeridos: 1.000 ml → 20; 700 o 750 ml → 15. El restaurante puede indicar otro rendimiento.
4. Cargar las existencias reales en botellas enteras. Los insumos nuevos arrancan en cero. Si ya existe una cerveza o refresco con el mismo nombre y unidad, se conserva su stock.
5. Para ofrecer una botella completa, ingresar su precio de venta al configurar el licor. No se calcula automáticamente a partir del trago. Los vinos sí traen precios por botella en el PDF.

## Cómo se descuenta

Un trago consume 1 dividido por el rendimiento de una botella. La botella completa consume 1 del mismo insumo. Ejemplo: 2 Buchanan’s de 1 L menos 20 tragos dejan 1 botella equivalente. El stock representa cantidades equivalentes y no identifica botellas selladas por separado. El sistema guarda el consumo por ítem y lo devuelve al retirar el ítem o al anularlo si no se preparó. Si se sirvió y se anula, registra merma.

Cada restaurante define tamaños y precios de botella en su propia base. Una sola presentación física por licor a la vez. No asumir el tamaño por la marca: verificar etiqueta o factura de proveedor. No se eliminan ventas, facturas ni pedidos anteriores.

## Prueba rápida

Desde `server`: `node --test test/bar.test.js test/catalogo-cancha.test.js test/catalogo-aqui-es.test.js`.
