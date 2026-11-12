# Fotos de platos y acceso a cada restaurante

## Entrar a los restaurantes

Se mantiene **una única base de código** con tres instalaciones independientes,
cada una con su propio servicio Render y base Supabase.

- **Rancho del Marisco**: dirección HTTPS de su servicio Render, configurado
  con `DUVLY_RESTAURANTE=rancho`.
- **Bar y Restaurante Aquí Es**: dirección HTTPS de su Render con
  `DUVLY_RESTAURANTE=aqui_es`.
- **SportBar La Cancha**: dirección HTTPS de su Render con
  `DUVLY_RESTAURANTE=cancha`.

Las tres direcciones serán diferentes, por ejemplo
`https://duvly-rancho.onrender.com`, pero son **ejemplos**, no URLs creadas.
No hay acceso de empleados entre locales: sus cuentas viven en bases separadas.
El dueño puede entrar a cada local desde **Reportes de restaurantes** si se
configuran `DUVLY_URL_RANCHO`, `DUVLY_URL_AQUI_ES` y `DUVLY_URL_CANCHA`.
Cada instalación solicita su propio inicio de sesión.

## Añadir fotos de platos

1. En **cada Supabase**, abre Storage y crea un bucket llamado **`platos`**.
2. Configúralo como **público** (las imágenes del menú serán accesibles mediante
   URL; no subas fotos confidenciales).
3. En las variables de entorno del Render de ese restaurante agrega
   `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` tomados **del mismo proyecto**.
   Esta última clave es privada y no debe ponerse en archivos públicos.
4. Entra como administrador o dueño a **Fotos del menú** desde la navegación.
5. Selecciona la foto, pulsa **Subir foto** y comprueba que se visualice al
   agregar productos en una cuenta.

Se admiten JPG, PNG y WebP hasta **3 MB**. El servidor verifica el formato
del archivo y autoriza la subida solo a administrador/dueño. Los archivos se
guardan en Supabase Storage; en PostgreSQL solo se guarda la URL.

**Nota:** Quitar una foto del menú elimina su referencia de la base, pero el
archivo anterior puede permanecer en Storage. Antes de producción debe
implantarse una limpieza controlada de archivos huérfanos.

## Funciones pendientes antes de usar con clientes

- Prueba de carga real contra PostgreSQL y cada servicio Render.
- Implementación del modo sin internet con cola persistente y reconciliación.
- Pruebas de recuperación de copias de seguridad y dispositivos desconectados.
- Consolidación de reportes de los tres locales en un solo cuadro numérico.

Las fotos no requieren rediseñar el POS; sí requieren crear y configurar un
bucket en cada cuenta Supabase.
