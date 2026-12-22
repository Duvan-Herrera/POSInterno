# Duvly

**Sistema web de punto de venta y gestión operativa para restaurantes, bares y sodas.**

Duvly centraliza las operaciones diarias de negocios gastronómicos desde una interfaz adaptable a computadoras y tablets. El sistema permite trabajar con mesas y cuentas, registrar ventas y cobros, controlar inventario donde corresponde y consultar reportes. Su arquitectura admite varias instalaciones con una misma base de código, pero con datos y configuraciones independientes para cada establecimiento.

> Proyecto de desarrollo de software presentado como parte de mi portafolio. Este repositorio contiene el código de la aplicación, no las bases de datos ni las credenciales de los establecimientos.

## Funcionalidades

- **Punto de venta:** gestión de mesas, puestos de barra, cuentas abiertas, productos por cuenta, cobros y facturas.
- **Operación de cocina:** registro y visualización de comandas con notas e indicaciones especiales.
- **Inventario:** existencias, entradas, consumo interno e informes en los locales que utilizan inventario.
- **Administración:** cuentas de usuario, roles de mesero, administrador y dueño, con restricciones según el tipo de local.
- **Reportes:** consulta de ventas, períodos y comparación de establecimientos desde el panel del dueño.
- **Gastos:** registro, consulta y anulación auditada de pagos a proveedores.
- **Interfaz adaptable:** navegación para pantallas de escritorio y tablets; instalación como aplicación web progresiva (PWA).
- **Contingencia:** almacenamiento local de determinados pedidos de cuentas previamente abiertas para sincronización posterior. **No reemplaza la conexión requerida para nuevas mesas, cobros y otras operaciones.**

## Tecnologías

| Capa | Tecnología |
| --- | --- |
| Backend y API | Node.js, Express, JavaScript (CommonJS) |
| Frontend | HTML, CSS y JavaScript |
| Base de datos | PostgreSQL (Supabase) |
| Despliegue | Render |
| Correos y reportes | Brevo, ExcelJS y tareas programadas |
| Control de versiones | Git y GitHub |
| Pruebas | Node.js Test Runner (`node:test`) |

## Arquitectura general

```text
Tablet o navegador
        |
        v
Frontend web / PWA
        |
        v
API REST (Node.js + Express, en Render)
        |
        +---- PostgreSQL (Supabase)
        |
        +---- Servicio de correo (Brevo)
        |
        +---- Reportes entre instalaciones (autenticación interna)
```

El mismo código admite distintas instalaciones mediante `DUVLY_RESTAURANTE`. Cada establecimiento utiliza su propia base PostgreSQL; la aplicación valida la identidad del local al iniciar para evitar conexiones cruzadas por error.

Los códigos configurados son `rancho`, `aqui_es`, `cancha`, `soda_nunez` y `soda_nunez_2`. Las dos sodas tienen una configuración operativa distinta, sin módulo de inventario y con acceso administrativo en lugar de meseros.

## Estructura del repositorio

```text
server/
├── public/             # Vistas HTML, CSS, JavaScript y PWA
├── src/
│   ├── catalogos/      # Catálogos y precios iniciales
│   ├── middleware/     # Autenticación y seguridad
│   ├── migrations/     # Esquema y migraciones PostgreSQL
│   ├── routes/         # Rutas de la API
│   └── services/       # Reglas de negocio y reportes
├── scripts/            # Utilidades administrativas
├── test/               # Pruebas automatizadas
├── .env.example        # Ejemplo de configuración sin secretos
└── package.json
```

## Instalación para desarrollo

**Requisitos:** Node.js compatible con el ejecutor integrado de pruebas, npm y una instancia de PostgreSQL. Para una instalación funcional se necesitan las configuraciones de base de datos y los servicios externos utilizados.

```bash
git clone https://github.com/Duvan-Herrera/POSInterno.git
cd POSInterno/server
npm ci
```

Creá un archivo `server/.env` a partir de `server/.env.example` y configurá las variables necesarias. **No subás el archivo `.env` ni tokens, certificados o contraseñas a GitHub.**

Para iniciar el servidor:

```bash
npm start
```

Para ejecutar la suite de pruebas:

```bash
npm test
```

> Algunas pruebas requieren las dependencias instaladas y determinadas condiciones del entorno. El arranque normal también ejecuta migraciones y requiere conectividad con la base correspondiente. No utilicés una base de producción para pruebas destructivas.

## Seguridad y operación

- Contraseñas almacenadas mediante funciones de derivación criptográfica, no en texto plano.
- Sesiones mediante cookies HttpOnly y comprobaciones de permisos por rol.
- Validaciones de origen, restricciones de acciones sensibles y separación de datos por establecimiento.
- Los secretos se configuran mediante variables de entorno en el servicio de despliegue.

Las medidas anteriores describen mecanismos presentes en el código; **no constituyen una certificación de seguridad**.

## Estado del proyecto

Proyecto implementado y evolucionado a través de versiones y pruebas. La integración automática con impresoras térmicas compartidas **no está incluida** en este repositorio; debe desarrollarse y validarse con hardware real antes de anunciarla como disponible.

## Autoría

Desarrollo del proyecto: **Duvan Herrera**.

---

**Duvly** · Solución web para la operación y administración de negocios gastronómicos.
