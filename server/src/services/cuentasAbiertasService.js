const { db } = require('../db');

// Una fila por cuenta, aun si varias comparten una mesa. Las colecciones
// independientes evitan duplicar ítems o saldos al unir mesas y personas.
async function listarCuentasAbiertas() {
  return db.all(`
    SELECT c.id, c.fecha_apertura,
      COALESCE((SELECT json_agg(json_build_object('mesa', p.etiqueta, 'zona', z.nombre) ORDER BY p.id)
        FROM grupo_puntos g JOIN puntos_servicio p ON p.id = g.punto_id
        LEFT JOIN zonas z ON z.id = p.zona_id WHERE g.grupo_id = c.grupo_id), '[]'::json) AS mesas,
      COALESCE((SELECT json_agg(json_build_object('id', s.id, 'nombre', s.nombre) ORDER BY s.id)
        FROM subcuentas s WHERE s.cuenta_id = c.id), '[]'::json) AS personas,
      COALESCE((SELECT json_agg(json_build_object('id', i.id, 'subcuenta_id', i.subcuenta_id,
        'plato', p.nombre, 'tamano', i.tamano, 'cantidad', i.cantidad,
        'precio_unitario', i.precio_unitario, 'estado', i.estado, 'notas', i.notas) ORDER BY i.id)
        FROM items_cuenta i JOIN platos p ON p.id = i.plato_id WHERE i.cuenta_id = c.id), '[]'::json) AS items
    FROM cuentas c WHERE c.estado = 'abierta' ORDER BY c.fecha_apertura DESC, c.id DESC
  `);
}
module.exports = { listarCuentasAbiertas };
