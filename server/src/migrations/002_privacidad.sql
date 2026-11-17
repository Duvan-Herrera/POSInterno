-- Las tablas de Duvly son privadas. El backend actual usa el dueño de las tablas.
CREATE TABLE IF NOT EXISTS public.limite_acceso (
  clave TEXT PRIMARY KEY,
  vence_en TIMESTAMPTZ NOT NULL,
  intentos INTEGER NOT NULL CHECK (intentos > 0)
);
CREATE INDEX IF NOT EXISTS limite_acceso_expiracion ON public.limite_acceso (vence_en);

DO $privacidad$
DECLARE
  tabla text;
  rol text;
  secuencia record;
  tablas text[] := ARRAY[
    'zonas', 'puntos_servicio', 'grupos_mesa', 'grupo_puntos', 'categorias',
    'platos', 'precios_plato', 'proveedores', 'insumos', 'receta_insumo',
    'pedidos_proveedor', 'items_pedido', 'cuentas', 'subcuentas', 'items_cuenta',
    'comandas_cocina', 'ajustes_precio', 'pagos', 'pagos_metodos', 'pagos_items', 'rellenos_stock',
    'consumos_internos', 'historial_anulaciones', 'mermas', 'historial_liberaciones_mesa', 'configuracion_reportes',
    'destinatarios_reporte', 'reportes_enviados', 'usuarios', 'sesiones', 'operaciones_pedido',
    'identidad_pedidos_offline', 'identidad_restaurante', 'catalogos_aplicados', 'limite_acceso'
  ];
BEGIN
  FOREACH tabla IN ARRAY tablas LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tabla);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', tabla);
    FOREACH rol IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = rol) THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', tabla, rol);
      END IF;
    END LOOP;
  END LOOP;
  FOR secuencia IN
    SELECT DISTINCT ns.nspname, c.relname FROM pg_class c
    JOIN pg_namespace ns ON ns.oid=c.relnamespace
    JOIN pg_depend d ON d.objid=c.oid AND d.classid='pg_class'::regclass AND d.refclassid='pg_class'::regclass
    JOIN pg_class t ON t.oid=d.refobjid
    JOIN pg_namespace nt ON nt.oid=t.relnamespace
    WHERE c.relkind='S' AND nt.nspname='public' AND t.relname::text=ANY(tablas)
      AND d.deptype IN ('a','i')
  LOOP
    EXECUTE format('REVOKE ALL ON SEQUENCE %I.%I FROM PUBLIC', secuencia.nspname, secuencia.relname);
    FOREACH rol IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = rol) THEN
        EXECUTE format('REVOKE ALL ON SEQUENCE %I.%I FROM %I', secuencia.nspname, secuencia.relname, rol);
      END IF;
    END LOOP;
  END LOOP;
END
$privacidad$;
