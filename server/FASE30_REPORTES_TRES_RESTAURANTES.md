# Fase 30 · Reportes de los tres restaurantes

El dueño inicia sesión en cualquiera de los servicios y consulta ventas de todos o de un solo local, en la misma pantalla. El total parcial está identificado si un servicio no responde. No se comparten credenciales de Supabase ni se hacen cambios a las bases.

## Configuración en Render

1. Desplegar la misma versión en los tres servicios y conservar su DATABASE_URL y DUVLY_RESTAURANTE de siempre.
2. Verificar DUVLY_URL_RANCHO, DUVLY_URL_AQUI_ES y DUVLY_URL_CANCHA en cada servicio. Poner las URL públicas HTTPS reales que da Render.
3. Generar una sola clave aleatoria de 64 caracteres hexadecimales con Node:
   ```
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```
4. Guardar el mismo valor como DUVLY_REPORTES_TOKEN en Environment de los tres servicios. No guardar el valor en GitHub, el navegador o el chat.
5. Desplegar y probar con rol dueño. Elegir Todos y luego un local. Comparar con el reporte local para el mismo período. Probar también que una cuenta de mesero no pueda abrir el panel.

Si una tarjeta dice «Conexión pendiente», revisar su URL y que el token esté configurado. Si dice «Reporte no disponible», comprobar que el destino esté Live, que use esta versión, que comparta el mismo token y que corresponda al código de restaurante indicado. El endpoint de lectura rechaza redirecciones y la consulta verifica el restaurante devuelto.

No requiere comprar un dominio. Si después configurás un dominio propio, podés seguir usando los orígenes de Render para conectar los servicios mientras estén habilitados.
