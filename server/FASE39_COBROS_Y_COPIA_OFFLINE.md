# Fase 39 · Cobros y copia offline

- Registrar en la tablet los ítems del intento de cobro antes de enviarlo.
- Si el servidor confirma, marcar los productos pagados de inmediato y guardar la confirmación antes de mostrar la factura. Si se perdió la respuesta, no mostrar esos ítems como cobrables en la copia offline hasta verificar con el servidor.
- Un cierre confirmado ya no muestra la mesa como abierta en el acceso offline de esta tablet.
- Las pantallas antiguas de Fase 38 se actualizan al cargar la mesa con internet. No borrar IndexedDB ni la cola al actualizar.

Prueba sugerida en un local de pruebas:
1. Agregar dos productos a una mesa y sincronizarlos.
2. Cobrar uno con internet. En cuanto salga el número de factura, desconectar la tablet y recargar la mesa. Solo el otro producto debe figurar como pendiente.
3. Agregar otro producto desde la pantalla habitual y reconectar. Debe llegar una sola vez.
4. Repetir cobrando el total y comprobar que la mesa cerrada no permite agregar pedidos offline.
5. Interrumpir la conexión durante un cobro. No volver a cobrar a ciegas. Consultar en línea o reintentar con el mismo identificador si la confirmación se perdió.

La tablet no puede conocer un cobro que otro dispositivo hizo mientras estuvo desconectada. Apertura de mesas y emisión de facturas siguen necesitando conexión.
