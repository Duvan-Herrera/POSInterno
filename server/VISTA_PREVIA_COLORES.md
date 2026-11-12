# Vista previa de las tres paletas

1. En el archivo `.env`, usa `NODE_ENV=development`. Mantén `DUVLY_RESTAURANTE` y `DATABASE_URL` apuntando al **mismo restaurante real** (por ejemplo, `aqui_es`).
2. Ejecuta `npm start` y entra normalmente a `http://localhost:3000`.
3. Dentro del POS verás un selector flotante abajo a la izquierda: **Vista previa · Solo desarrollo**.
4. Elige Rancho del Marisco, Bar y Restaurante Aquí Es o SportBar La Cancha. La página se recargará con los colores de ese tema.
5. Elige **Real** para regresar a la apariencia del restaurante conectado. El selector funciona también en el panel del dueño para comparar las paletas.

**Importante:** cambiar la vista previa **no cambia la base de datos, los empleados, los permisos, los cobros ni el restaurante verdadero**. Todas las operaciones siguen usando el restaurante configurado en el servidor. No hagas operaciones de prueba suponiendo que el selector cambió de base.

Con `NODE_ENV=production` el selector no aparece ni se aplica la selección guardada. No configures `NODE_ENV=development` en Render cuando publiques el POS.
