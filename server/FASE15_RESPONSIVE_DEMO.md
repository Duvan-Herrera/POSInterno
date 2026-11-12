# Fase 15: móviles y presentación de temas en Render

- Pantalla de reportes: botones se reacomodan, correos largos cortan línea, sin desplazamiento lateral.
- Inventario: botones dentro de tarjeta y controles apilables.
- Para mostrar el selector de temas en Render, añadir variable `DUVLY_DEMO_PREVIEW=true` en Environment y volver a desplegar.
- Mantener `NODE_ENV=production`. El selector cambia **solamente** colores y nombre visible; todos los datos siguen en la instalación real `DUVLY_RESTAURANTE` y su Supabase.
- Desactivar eliminando `DUVLY_DEMO_PREVIEW` o cambiándola a `false` al salir de las demostraciones.
- NO usar datos reales durante la demo; usar base de pruebas.
- Limpiar caché del navegador y comprobar con iPhone y tablet.
