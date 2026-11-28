-- Historial de pagos a proveedores por restaurante (cada local tiene su propia base).
CREATE TABLE IF NOT EXISTS gastos_proveedores (
 id BIGSERIAL PRIMARY KEY,
 proveedor TEXT NOT NULL CHECK (char_length(btrim(proveedor)) BETWEEN 2 AND 120),
 concepto TEXT NOT NULL CHECK (char_length(btrim(concepto)) BETWEEN 3 AND 250),
 monto_colones BIGINT NOT NULL CHECK (monto_colones > 0 AND monto_colones <= 100000000),
 metodo_pago TEXT NOT NULL CHECK (metodo_pago IN ('efectivo','sinpe','transferencia','tarjeta','otro')),
 referencia TEXT,
 registrado_por INTEGER NOT NULL REFERENCES usuarios(id),
 registrado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 anulado BOOLEAN NOT NULL DEFAULT FALSE,
 motivo_anulacion TEXT,
 anulado_por INTEGER REFERENCES usuarios(id),
 anulado_en TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_gastos_proveedores_fecha ON gastos_proveedores(registrado_en DESC, id DESC);
ALTER TABLE gastos_proveedores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE gastos_proveedores FROM PUBLIC;
