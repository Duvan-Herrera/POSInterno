-- Compatible con sesiones existentes: las antiguas conservan su vencimiento.
ALTER TABLE public.sesiones
  ADD COLUMN IF NOT EXISTS persistente BOOLEAN NOT NULL DEFAULT FALSE;
