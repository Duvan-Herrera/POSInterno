# Fotografías de platos sin carga desde el panel

El menú acepta fotografías incluidas dentro del código de la aplicación, sin que los empleados ni administradores deban subirlas.

1. Solicitar las fotografías originales de los platos (una por producto).
2. Convertirlas a **WebP**, con ancho aproximado de **640 píxeles** y calidad **70–80**. Procurar menos de 100 KB por foto cuando sea posible, sin perder nitidez.
3. Colocarlas en `public/images/platos/` con el **ID numérico del plato**: por ejemplo `42.webp` para el plato con ID `42` en ese restaurante.
4. Desplegar los archivos estáticos junto al servidor. El POS mostrará la foto cuando exista y, si no, el icono de la categoría.

Las fotos son independientes para cada instalación. No copiar un catálogo de imágenes entre restaurantes sin revisar sus IDs.

**Importante:** Para ampliar la cobertura se requieren los archivos originales de los demás platos. La pantalla antigua de carga queda fuera de la navegación; se conserva su código por compatibilidad.

## Piloto de Rancho del Marisco

Incluye seis fotos WebP para siete tarjetas del menú. La asignación usa
la categoría y el nombre exacto del catálogo, no el ID de la base de datos.
Se activa únicamente con el código de restaurante `rancho`. Las fotos ya
asignadas en Supabase conservan prioridad. No se modifica ningún plato,
precio ni registro de la base de datos.
