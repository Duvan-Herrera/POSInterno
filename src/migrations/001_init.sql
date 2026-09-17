-- ==========================================================
-- Zonas y puntos de servicio (mesas de salón y puestos de barra)
-- ==========================================================
CREATE TABLE IF NOT EXISTS zonas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS puntos_servicio (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  zona_id INTEGER NOT NULL REFERENCES zonas(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('mesa', 'barra')),
  etiqueta TEXT NOT NULL,
  capacidad INTEGER NOT NULL DEFAULT 4,
  estado TEXT NOT NULL DEFAULT 'libre' CHECK (estado IN ('libre', 'ocupada', 'reservada'))
);

-- Grupos de mesas unidas: una cuenta puede colgar de un grupo con 1 o varios puntos
CREATE TABLE IF NOT EXISTS grupos_mesa (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha_creacion TEXT NOT NULL DEFAULT (datetime('now')),
  activo INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS grupo_puntos (
  grupo_id INTEGER NOT NULL REFERENCES grupos_mesa(id),
  punto_id INTEGER NOT NULL REFERENCES puntos_servicio(id),
  PRIMARY KEY (grupo_id, punto_id)
);

-- ==========================================================
-- Menú: categorías, platos y recetas (consumo de insumos)
-- ==========================================================
CREATE TABLE IF NOT EXISTS categorias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  orden INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS platos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  categoria_id INTEGER NOT NULL REFERENCES categorias(id),
  nombre TEXT NOT NULL,
  descripcion TEXT,
  imagen TEXT,
  disponible INTEGER NOT NULL DEFAULT 1
);

-- Cada plato tiene uno o más precios. Si solo tiene un tamaño, tamano = 'único'.
-- Si tiene varios (boca/plato, boca/fuente, pequeña/grande, agua/leche), una fila por cada uno.
CREATE TABLE IF NOT EXISTS precios_plato (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plato_id INTEGER NOT NULL REFERENCES platos(id),
  tamano TEXT NOT NULL DEFAULT 'único',
  precio REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS proveedores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  contacto TEXT,
  telefono TEXT
);

CREATE TABLE IF NOT EXISTS insumos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  unidad_medida TEXT NOT NULL, -- litro, unidad, caja, saco
  categoria TEXT NOT NULL,     -- bebidas, licores, insumos_cocina
  proveedor_id INTEGER REFERENCES proveedores(id),
  stock_inicial REAL NOT NULL DEFAULT 0, -- se fija al crear o al rellenar, no cambia con las ventas
  stock_actual REAL NOT NULL DEFAULT 0,
  stock_minimo REAL NOT NULL DEFAULT 0,
  capacidad REAL,
  unidades_vendidas REAL NOT NULL DEFAULT 0 -- se resetea a 0 cada vez que se rellena stock
);

-- Receta: cuánto insumo consume un plato/trago cada vez que se vende
CREATE TABLE IF NOT EXISTS receta_insumo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plato_id INTEGER NOT NULL REFERENCES platos(id),
  insumo_id INTEGER NOT NULL REFERENCES insumos(id),
  cantidad_consumida REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS pedidos_proveedor (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
  fecha TEXT NOT NULL DEFAULT (datetime('now')),
  estado TEXT NOT NULL DEFAULT 'enviado'
);

CREATE TABLE IF NOT EXISTS items_pedido (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pedido_id INTEGER NOT NULL REFERENCES pedidos_proveedor(id),
  insumo_id INTEGER NOT NULL REFERENCES insumos(id),
  cantidad REAL NOT NULL
);

-- ==========================================================
-- Cuentas, items, pagos (con soporte para pago dividido)
-- ==========================================================
CREATE TABLE IF NOT EXISTS cuentas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  grupo_id INTEGER NOT NULL REFERENCES grupos_mesa(id),
  estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'cerrada')),
  fecha_apertura TEXT NOT NULL DEFAULT (datetime('now')),
  fecha_cierre TEXT
);

-- Subcuenta: una persona dentro de la mesa (ej. "Juan", "Ana").
-- No es obligatoria: los items sin subcuenta_id quedan en la cuenta general.
CREATE TABLE IF NOT EXISTS subcuentas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id),
  nombre TEXT NOT NULL,
  fecha_creacion TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS items_cuenta (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id),
  subcuenta_id INTEGER REFERENCES subcuentas(id),
  plato_id INTEGER NOT NULL REFERENCES platos(id),
  tamano TEXT,
  cantidad INTEGER NOT NULL DEFAULT 1,
  precio_unitario REAL NOT NULL,
  notas TEXT,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'pagado', 'anulado'))
);

CREATE TABLE IF NOT EXISTS ajustes_precio (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES items_cuenta(id),
  precio_anterior REAL NOT NULL,
  precio_nuevo REAL NOT NULL,
  motivo TEXT NOT NULL,
  fecha TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pagos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id),
  monto_total REAL NOT NULL,
  metodo_pago TEXT NOT NULL, -- 'efectivo', 'tarjeta', o 'mixto' si se combinó
  estado TEXT NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'anulada')),
  fecha TEXT NOT NULL DEFAULT (datetime('now')),
  numero_factura TEXT NOT NULL UNIQUE
);

-- Desglose de un pago cuando se combina más de un método (ej. mitad efectivo, mitad tarjeta)
CREATE TABLE IF NOT EXISTS pagos_metodos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pago_id INTEGER NOT NULL REFERENCES pagos(id),
  metodo_pago TEXT NOT NULL,
  monto REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS pagos_items (
  pago_id INTEGER NOT NULL REFERENCES pagos(id),
  item_id INTEGER NOT NULL REFERENCES items_cuenta(id),
  PRIMARY KEY (pago_id, item_id)
);

-- Historial de reabastecimientos de inventario: queda guardado con fecha para
-- poder buscarlo después, y se intenta avisar por correo al administrador.
CREATE TABLE IF NOT EXISTS rellenos_stock (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  insumo_id INTEGER REFERENCES insumos(id),
  nombre_insumo TEXT NOT NULL,
  habia REAL NOT NULL,
  se_agrego REAL NOT NULL,
  ahora REAL NOT NULL,
  fecha TEXT NOT NULL DEFAULT (datetime('now')),
  correo_enviado INTEGER NOT NULL DEFAULT 0,
  correo_error TEXT
);

-- ==========================================================
-- Anulación total de facturas (borrado lógico, con autorización)
-- ==========================================================

-- Insumos que se pierden porque el plato ya se había preparado cuando se anuló la factura
CREATE TABLE IF NOT EXISTS mermas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  insumo_id INTEGER NOT NULL REFERENCES insumos(id),
  cantidad REAL NOT NULL,
  motivo TEXT,
  fecha TEXT NOT NULL DEFAULT (datetime('now')),
  anulacion_id INTEGER REFERENCES historial_anulaciones(id)
);

-- Auditoría: toda anulación total queda registrada aquí, sin excepción,
-- incluyendo quién la pidió, quién la autorizó y por qué.
CREATE TABLE IF NOT EXISTS historial_anulaciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pago_id INTEGER NOT NULL REFERENCES pagos(id),
  numero_factura TEXT NOT NULL,
  monto_original REAL NOT NULL,
  solicitado_por TEXT NOT NULL,
  autorizado_por TEXT NOT NULL,
  fecha_anulacion TEXT NOT NULL DEFAULT (datetime('now')),
  motivo TEXT NOT NULL,
  ya_se_preparo INTEGER NOT NULL DEFAULT 0
);

-- Auditoría: cuando una mesa se queda "atascada" por un error del sistema y el
-- administrador la fuerza a liberar, queda registrado aquí sin excepción.
CREATE TABLE IF NOT EXISTS historial_liberaciones_mesa (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  punto_id INTEGER NOT NULL REFERENCES puntos_servicio(id),
  etiqueta TEXT NOT NULL,
  estado_anterior TEXT NOT NULL,
  cuenta_afectada_id INTEGER,
  autorizado_por TEXT NOT NULL,
  motivo TEXT NOT NULL,
  fecha TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ==========================================================
-- Reportes automáticos por correo
-- ==========================================================
CREATE TABLE IF NOT EXISTS configuracion_reportes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  dia_semana TEXT NOT NULL, -- lunes, martes, ... domingo
  hora TEXT NOT NULL,       -- 'HH:MM' 24h
  activo INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS destinatarios_reporte (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  config_id INTEGER NOT NULL REFERENCES configuracion_reportes(id),
  email TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reportes_enviados (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  config_id INTEGER REFERENCES configuracion_reportes(id),
  fecha TEXT NOT NULL DEFAULT (datetime('now')),
  destinatarios TEXT NOT NULL,
  asunto TEXT NOT NULL,
  contenido_html TEXT NOT NULL,
  exito INTEGER NOT NULL DEFAULT 1,
  error TEXT
);
