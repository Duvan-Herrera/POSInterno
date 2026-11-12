# Duvly POS — Fase 5: operaciones concurrentes

## Cambios de esta entrega

- Cada cobro usa `operacion_id` (UUID) y una huella de su contenido.
- La base guarda un índice único en `pagos.operacion_id` y reconoce reintentos
  de la misma solicitud. Un identificador no puede reutilizarse con otro cobro.
- El frontend conserva el identificador en `sessionStorage` durante reintentos.
  Solo lo elimina después de recibir una confirmación satisfactoria.
- Ajustar precio y quitar productos bloquea primero la **cuenta** dentro de la
  transacción, en el mismo orden utilizado al pagar. Un ítem pagado no se puede
  ajustar ni quitar como si estuviera pendiente.
- El número de factura ya utilizaba un bloqueo transaccional de Postgres;
  se conserva.

## Verificación automatizada

Ejecuta en la carpeta `server` después de `npm ci`:

```bash
node --test test/*.test.js
```

Hay pruebas de autenticación, control de correos y una **simulación con
adaptador en memoria** que envía dos reintentos de pago simultáneos y comprueba
que solo se genera una factura.

## Importante: lo que NO se ha probado todavía

- Concurrencia real contra PostgreSQL / Supabase.
- Pruebas de carga de 5, 10 y 20 meseros y 30 cuentas por restaurante.
- Pérdida del enlace a internet y recuperación tras reiniciar el celular.
- Almacenamiento local y sincronización sin conexión (fase pendiente).
- Restauración real de copias de seguridad y fallos de infraestructura.

No usar esta versión como certificación de disponibilidad del 99,9 % ni
como garantía de integridad absoluta. Antes de producción debemos ejecutar
pruebas reales con una base de ensayo y revisar la lógica completa de
inventario, anulaciones, división de cuentas y posibles carreras adicionales.

No insertar las contraseñas de producción en los archivos del ZIP.
