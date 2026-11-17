-- ==========================================================
-- Zonas y puntos de servicio (mesas de salón y puestos de barra)
-- ==========================================================
CREATE TABLE IF NOT EXISTS zonas (
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL
);

ALTER TABLE zonas ADD COLUMN IF NOT EXISTS plano JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS puntos_servicio (
  id SERIAL PRIMARY KEY,
  zona_id INTEGER NOT NULL REFERENCES zonas(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('mesa', 'barra')),
  etiqueta TEXT NOT NULL,
  capacidad INTEGER NOT NULL DEFAULT 4,
  estado TEXT NOT NULL DEFAULT 'libre' CHECK (estado IN ('libre', 'ocupada', 'reservada'))
);

-- Grupos de mesas unidas: una cuenta puede colgar de un grupo con 1 o varios puntos
CREATE TABLE IF NOT EXISTS grupos_mesa (
  id SERIAL PRIMARY KEY,
  fecha_creacion TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS'),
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
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL,
  orden INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS platos (
  id SERIAL PRIMARY KEY,
  categoria_id INTEGER NOT NULL REFERENCES categorias(id),
  nombre TEXT NOT NULL,
  descripcion TEXT,
  imagen TEXT,
  disponible INTEGER NOT NULL DEFAULT 1
);

-- Cada plato tiene uno o más precios. Si solo tiene un tamaño, tamano = 'único'.
-- Si tiene varios (boca/plato, boca/fuente, pequeña/grande, agua/leche), una fila por cada uno.
CREATE TABLE IF NOT EXISTS precios_plato (
  id SERIAL PRIMARY KEY,
  plato_id INTEGER NOT NULL REFERENCES platos(id),
  tamano TEXT NOT NULL DEFAULT 'único',
  precio REAL NOT NULL
);

ALTER TABLE precios_plato ADD COLUMN IF NOT EXISTS disponible INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS proveedores (
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL,
  contacto TEXT,
  telefono TEXT
);

CREATE TABLE IF NOT EXISTS insumos (
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL,
  unidad_medida TEXT NOT NULL, -- litro, unidad, caja, saco, botella, six-pack
  categoria TEXT NOT NULL,     -- cervezas, licores, gaseosas, otros
  proveedor_id INTEGER REFERENCES proveedores(id),
  stock_inicial REAL NOT NULL DEFAULT 0, -- se fija al crear o al rellenar, no cambia con las ventas
  stock_actual REAL NOT NULL DEFAULT 0,
  stock_minimo REAL NOT NULL DEFAULT 0,
  capacidad REAL,
  unidades_vendidas REAL NOT NULL DEFAULT 0 -- se resetea a 0 cada vez que se rellena stock
);

-- ALTER en vez de solo en el CREATE, para que se agregue sola en bases que ya existían
-- (como tu Supabase) sin tener que tocar nada a mano — se vuelve a correr cada arranque.
ALTER TABLE insumos ADD COLUMN IF NOT EXISTS consumo_interno REAL NOT NULL DEFAULT 0;

-- "Quitar" un producto con historial real (ventas, rellenos, etc.) no se puede borrar
-- de la base de datos sin perder ese historial — en vez de eso, se oculta con esto.
ALTER TABLE insumos ADD COLUMN IF NOT EXISTS activo INTEGER NOT NULL DEFAULT 1;

-- Receta: cuánto insumo consume un plato/trago cada vez que se vende
CREATE TABLE IF NOT EXISTS receta_insumo (
  id SERIAL PRIMARY KEY,
  plato_id INTEGER NOT NULL REFERENCES platos(id),
  insumo_id INTEGER NOT NULL REFERENCES insumos(id),
  cantidad_consumida REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS pedidos_proveedor (
  id SERIAL PRIMARY KEY,
  proveedor_id INTEGER NOT NULL REFERENCES proveedores(id),
  fecha TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS'),
  estado TEXT NOT NULL DEFAULT 'enviado'
);

CREATE TABLE IF NOT EXISTS items_pedido (
  id SERIAL PRIMARY KEY,
  pedido_id INTEGER NOT NULL REFERENCES pedidos_proveedor(id),
  insumo_id INTEGER NOT NULL REFERENCES insumos(id),
  cantidad REAL NOT NULL
);

-- ==========================================================
-- Cuentas, items, pagos (con soporte para pago dividido)
-- ==========================================================
CREATE TABLE IF NOT EXISTS cuentas (
  id SERIAL PRIMARY KEY,
  grupo_id INTEGER NOT NULL REFERENCES grupos_mesa(id),
  estado TEXT NOT NULL DEFAULT 'abierta' CHECK (estado IN ('abierta', 'cerrada')),
  fecha_apertura TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS'),
  fecha_cierre TEXT
);

-- Subcuenta: una persona dentro de la mesa (ej. "Juan", "Ana").
-- No es obligatoria: los items sin subcuenta_id quedan en la cuenta general.
CREATE TABLE IF NOT EXISTS subcuentas (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id),
  nombre TEXT NOT NULL,
  fecha_creacion TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS items_cuenta (
  id SERIAL PRIMARY KEY,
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
  id SERIAL PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES items_cuenta(id),
  precio_anterior REAL NOT NULL,
  precio_nuevo REAL NOT NULL,
  motivo TEXT NOT NULL,
  fecha TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS pagos (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES cuentas(id),
  monto_total REAL NOT NULL,
  metodo_pago TEXT NOT NULL, -- 'efectivo', 'tarjeta', 'sinpe', o 'mixto' si se combinó
  estado TEXT NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'anulada')),
  fecha TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS'),
  numero_factura TEXT NOT NULL UNIQUE
);

-- Una solicitud de cobro puede reenviarse tras un corte de red sin duplicar
-- facturas. Nulos permiten conservar el historial anterior a esta migración.
ALTER TABLE pagos ADD COLUMN IF NOT EXISTS operacion_id UUID;
ALTER TABLE pagos ADD COLUMN IF NOT EXISTS operacion_hash TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS pagos_operacion_id_unica
  ON pagos (operacion_id) WHERE operacion_id IS NOT NULL;

-- Desglose de un pago cuando se combina más de un método (ej. mitad efectivo, mitad tarjeta)
CREATE TABLE IF NOT EXISTS pagos_metodos (
  id SERIAL PRIMARY KEY,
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
  id SERIAL PRIMARY KEY,
  insumo_id INTEGER REFERENCES insumos(id),
  nombre_insumo TEXT NOT NULL,
  habia REAL NOT NULL,
  se_agrego REAL NOT NULL,
  ahora REAL NOT NULL,
  fecha TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS'),
  correo_enviado INTEGER NOT NULL DEFAULT 0,
  correo_error TEXT
);

-- Consumo interno (ej. el dueño se toma unas gaseosas): descuenta el inventario
-- de verdad, pero NUNCA cuenta como venta ni suma al contador de "vendidas".
CREATE TABLE IF NOT EXISTS consumos_internos (
  id SERIAL PRIMARY KEY,
  insumo_id INTEGER REFERENCES insumos(id),
  nombre_insumo TEXT NOT NULL,
  cantidad REAL NOT NULL,
  motivo TEXT,
  fecha TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS')
);

-- ==========================================================
-- Anulación total de facturas (borrado lógico, con autorización)
-- ==========================================================

-- Insumos que se pierden porque el plato ya se había preparado cuando se anuló la factura
CREATE TABLE IF NOT EXISTS historial_anulaciones (
  id SERIAL PRIMARY KEY,
  pago_id INTEGER NOT NULL REFERENCES pagos(id),
  numero_factura TEXT NOT NULL,
  monto_original REAL NOT NULL,
  solicitado_por TEXT NOT NULL,
  autorizado_por TEXT NOT NULL,
  fecha_anulacion TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS'),
  motivo TEXT NOT NULL,
  ya_se_preparo INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS mermas (
  id SERIAL PRIMARY KEY,
  insumo_id INTEGER NOT NULL REFERENCES insumos(id),
  cantidad REAL NOT NULL,
  motivo TEXT,
  fecha TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS'),
  anulacion_id INTEGER REFERENCES historial_anulaciones(id)
);

-- Auditoría: cuando una mesa se queda "atascada" por un error del sistema y el
-- administrador la fuerza a liberar, queda registrado aquí sin excepción.
CREATE TABLE IF NOT EXISTS historial_liberaciones_mesa (
  id SERIAL PRIMARY KEY,
  punto_id INTEGER NOT NULL REFERENCES puntos_servicio(id),
  etiqueta TEXT NOT NULL,
  estado_anterior TEXT NOT NULL,
  cuenta_afectada_id INTEGER,
  autorizado_por TEXT NOT NULL,
  motivo TEXT NOT NULL,
  fecha TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS')
);

-- ==========================================================
-- Reportes automáticos por correo
-- ==========================================================
CREATE TABLE IF NOT EXISTS configuracion_reportes (
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL,
  dia_semana TEXT NOT NULL, -- lunes, martes, ... domingo
  hora TEXT NOT NULL,       -- 'HH:MM' 24h
  activo INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS destinatarios_reporte (
  id SERIAL PRIMARY KEY,
  config_id INTEGER NOT NULL REFERENCES configuracion_reportes(id),
  email TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reportes_enviados (
  id SERIAL PRIMARY KEY,
  config_id INTEGER REFERENCES configuracion_reportes(id),
  fecha TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS'),
  destinatarios TEXT NOT NULL,
  asunto TEXT NOT NULL,
  contenido_html TEXT NOT NULL,
  exito INTEGER NOT NULL DEFAULT 1,
  error TEXT
);

-- ==========================================================
-- Corrige el DEFAULT de fecha en tablas que ya existían (como en Supabase) antes
-- de agregar AT TIME ZONE — sin esto, esas tablas seguirían guardando en UTC
-- aunque el CREATE TABLE de arriba ya esté corregido, porque CREATE TABLE
-- IF NOT EXISTS no toca nada si la tabla ya existe.
-- ==========================================================
ALTER TABLE grupos_mesa ALTER COLUMN fecha_creacion SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS');
ALTER TABLE cuentas ALTER COLUMN fecha_apertura SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS');
ALTER TABLE subcuentas ALTER COLUMN fecha_creacion SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS');
ALTER TABLE ajustes_precio ALTER COLUMN fecha SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS');
ALTER TABLE pagos ALTER COLUMN fecha SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS');
ALTER TABLE rellenos_stock ALTER COLUMN fecha SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS');
ALTER TABLE consumos_internos ALTER COLUMN fecha SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS');
ALTER TABLE historial_anulaciones ALTER COLUMN fecha_anulacion SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS');
ALTER TABLE mermas ALTER COLUMN fecha SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS');
ALTER TABLE historial_liberaciones_mesa ALTER COLUMN fecha SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS');
ALTER TABLE reportes_enviados ALTER COLUMN fecha SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD HH24:MI:SS');

-- Autenticación: no almacenar contraseñas ni tokens de sesión en texto claro.
CREATE TABLE IF NOT EXISTS usuarios (
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('mesero', 'administrador', 'dueno')),
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS eliminado BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS password_temporal BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS sesiones (
  token_hash TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  vence_en TIMESTAMPTZ NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sesiones_usuario ON sesiones(usuario_id);
CREATE INDEX IF NOT EXISTS idx_sesiones_vencimiento ON sesiones(vence_en);

-- Configuración de bar por base de datos. La dosis realmente usada queda en el ítem.
ALTER TABLE insumos ADD COLUMN IF NOT EXISTS bar_gestionado BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE insumos ADD COLUMN IF NOT EXISTS bar_por_trago BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE insumos ADD COLUMN IF NOT EXISTS bar_ml INTEGER;
ALTER TABLE insumos ADD COLUMN IF NOT EXISTS bar_rendimiento INTEGER;
ALTER TABLE precios_plato ADD COLUMN IF NOT EXISTS insumo_bar_id INTEGER REFERENCES insumos(id);
ALTER TABLE precios_plato ADD COLUMN IF NOT EXISTS modo_bar TEXT;
ALTER TABLE items_cuenta ADD COLUMN IF NOT EXISTS insumo_bar_id INTEGER REFERENCES insumos(id);
ALTER TABLE items_cuenta ADD COLUMN IF NOT EXISTS consumo_bar DOUBLE PRECISION;
-- La precisión doble evita acumular redondeos al descontar fracciones de botella.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='insumos'::regclass
              AND attname='stock_actual' AND atttypid='real'::regtype) THEN
    ALTER TABLE insumos ALTER COLUMN stock_actual TYPE DOUBLE PRECISION,
      ALTER COLUMN stock_inicial TYPE DOUBLE PRECISION,
      ALTER COLUMN unidades_vendidas TYPE DOUBLE PRECISION,
      ALTER COLUMN consumo_interno TYPE DOUBLE PRECISION;
  END IF;
END $$;

-- Recibo transaccional de sincronización. No depende de que la línea siga
-- en la cuenta, porque un mesero puede retirarla después de confirmarla.
CREATE TABLE IF NOT EXISTS operaciones_pedido (
  id UUID PRIMARY KEY,
  huella TEXT NOT NULL,
  item_id INTEGER NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS identidad_pedidos_offline (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  id UUID NOT NULL DEFAULT gen_random_uuid()
);
INSERT INTO identidad_pedidos_offline (singleton) VALUES (TRUE) ON CONFLICT DO NOTHING;

-- Solo el servidor del POS, como dueño de las tablas, accede a estos datos.
ALTER TABLE operaciones_pedido ENABLE ROW LEVEL SECURITY;
ALTER TABLE identidad_pedidos_offline ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.comandas_cocina (
  id SERIAL PRIMARY KEY,
  cuenta_id INTEGER NOT NULL REFERENCES public.cuentas(id),
  nombre_cuenta TEXT,
  mesas TEXT NOT NULL,
  lineas JSONB NOT NULL,
  creada_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.comandas_cocina ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.comandas_cocina FROM PUBLIC;
ALTER TABLE public.items_cuenta ADD COLUMN IF NOT EXISTS comanda_cocina_id INTEGER REFERENCES public.comandas_cocina(id);
CREATE INDEX IF NOT EXISTS comandas_cocina_creada_idx ON public.comandas_cocina(creada_en DESC, id DESC);
