# Fase 14 · Análisis de ventas y comprobantes internos

## Reportes

En **Reportes > Análisis de ventas**, los usuarios autorizados filtran entre dos fechas (máximo 366 días). Se muestran ventas de comprobantes activos, número de comprobantes, promedio por comprobante, medios de pago, productos más vendidos y evolución diaria. Los períodos usan fechas de Costa Rica. La programación de informes automáticos de inventario se conserva.

## Reposición de inventario y correos

Al usar **Rellenar Stock**, la operación se guarda en PostgreSQL y el sistema intenta mandar el aviso al `ADMIN_EMAIL` configurado para **esa instalación**. Cada instalación tiene base de datos y configuración propia. La plantilla HTML del reporte lleva el nombre y los colores del restaurante (`marino`, `naranja` o `deportivo`). El historial distingue envíos logrados y fallidos. Si falla el correo, la reposición ya realizada no se revierte.

## Numeración de comprobantes internos

Los **nuevos** cobros reciben números como `20261110-0001`, `20261110-0002`, y al día siguiente comienza otro prefijo. La fecha se calcula en horario de Costa Rica mediante PostgreSQL. La selección del siguiente número se realiza dentro de la transacción de cobro bajo bloqueo de asesoría; la columna `numero_factura` ya tiene una restricción `UNIQUE`. Si se supera 9999 cobros en un día, se detiene el nuevo cobro con un error explícito.

Los números anteriores, por ejemplo `0001`, permanecen iguales para conservar el historial y las referencias. No hace falta migrar los registros antiguos.

**Nota:** estos números identifican comprobantes **internos** del POS. No representan por sí solos la clave numérica ni la numeración fiscal de una factura electrónica costarricense.

## Comprobaciones antes de producción

- Probar dos cobros simultáneos contra una base de pruebas Supabase y verificar números distintos.
- Probar el cambio de día en horario de Costa Rica.
- Comprobar que cada restaurante envía su plantilla desde su propia instalación.
- Probar correo correcto, destinatario inexistente, caída del proveedor y reintento.
- Confirmar visualmente la pantalla de análisis en computadora, celular y tableta.
