# Fotografías de platos sin carga desde el panel

El menú acepta fotografías incluidas dentro del código de la aplicación, sin que los empleados ni administradores deban subirlas.

1. Solicitar las fotografías originales de los platos (una por producto).
2. Convertirlas a **WebP**, con ancho aproximado de **640 píxeles** y calidad **70–80**. Procurar menos de 100 KB por foto cuando sea posible, sin perder nitidez.
3. Colocarlas en `public/images/platos/` con el **ID numérico del plato**: por ejemplo `42.webp` para el plato con ID `42` en ese restaurante.
4. Desplegar los archivos estáticos junto al servidor. El POS mostrará la foto cuando exista y, si no, el icono de la categoría.

Las fotos son independientes para cada instalación. No copiar un catálogo de imágenes entre restaurantes sin revisar sus IDs.

**Importante:** Esta entrega no incluye fotografías reales: se requieren los archivos originales del restaurante para optimizarlas e incorporarlas. La pantalla antigua de carga queda fuera de la navegación; se conserva su código por compatibilidad.
