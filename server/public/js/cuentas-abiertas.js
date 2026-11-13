(() => {
  const lista = document.getElementById('lista-abiertas');
  const estado = document.getElementById('estado-abiertas');
  const buscar = document.getElementById('buscar-abiertas');
  const actualizar = document.getElementById('actualizar-abiertas');
  const moneda = new Intl.NumberFormat('es-CR', {style:'currency', currency:'CRC', maximumFractionDigits:2});
  const estados = {pendiente:'Pendiente', pagado:'Pagado', anulado:'Anulado'};
  let datos = [], puedeGestionar = false, disponible = false;
  const plegados = new Set();
  const nodo = (tag, texto, clase) => {
    const el = document.createElement(tag);
    if (texto != null) el.textContent = texto;
    if (clase) el.className = clase;
    return el;
  };
  const etiquetaMesa = m => m.zona ? m.mesa + ' · ' + m.zona : m.mesa;
  const normalizar = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const monto = i => Number(i.precio_unitario) * Number(i.cantidad);
  const pendiente = items => items.reduce((total,i) => total + (i.estado === 'pendiente' ? monto(i) : 0), 0);
  document.getElementById('local-abiertas').textContent =
    'Restaurante: ' + (window.DUVLY_RESTAURANTE?.nombre || 'instalación actual');
  function tarjeta(c) {
    const t = nodo('details', null, 'abiertas-tarjeta');
    t.dataset.cuentaId = String(c.id);
    t.open = !plegados.has(c.id);
    t.append(nodo('summary', 'Cuenta #' + c.id + ' — ' + (c.mesas.map(etiquetaMesa).join(' / ') || 'Sin mesa')));
    const meta = nodo('div', null, 'abiertas-meta');
    meta.append(nodo('p','Apertura: ' + c.fecha_apertura),
      nodo('strong','Saldo pendiente: ' + moneda.format(pendiente(c.items)), 'abiertas-monto'));
    t.append(meta);
    const checks = [];
    const grupos = new Map([[null, {nombre:'Cuenta general', items:[]}]]);
    for (const p of c.personas) grupos.set(p.id, {nombre:p.nombre, items:[]});
    for (const i of c.items) (grupos.get(i.subcuenta_id) || grupos.get(null)).items.push(i);
    for (const [id,g] of grupos) {
      if (id === null && g.items.length === 0 && grupos.size > 1) continue;
      const bloque = nodo('section',null,'abiertas-grupo');
      bloque.append(nodo('h2', g.nombre + (id === null ? '' : ' · Subcuenta #' + id)),
        nodo('p','Pendiente: ' + moneda.format(pendiente(g.items))));
      if (!g.items.length) bloque.append(nodo('p','Sin consumos registrados.'));
      else {
        const ul = nodo('ul');
        for (const i of g.items) {
          const li = nodo('li');
          const linea = i.cantidad + ' × ' + rotulo(i.plato) + (i.tamano ? ' (' + rotulo(i.tamano) + ')' : '') +
            ' · ' + moneda.format(monto(i)) + ' · ' + (estados[i.estado] || rotulo(i.estado));
          if (puedeGestionar && i.estado === 'pendiente' && Number.isSafeInteger(i.id)) {
            const etiqueta = nodo('label',null,'abiertas-check');
            const check = nodo('input');
            check.type = 'checkbox';
            checks.push({check,item:i});
            etiqueta.append(check,nodo('span',linea));
            li.append(etiqueta);
          } else li.textContent = linea;
          if (i.notas) li.append(nodo('div','Nota: ' + i.notas));
          ul.append(li);
        }
        bloque.append(ul);
      }
      t.append(bloque);
    }
    if (puedeGestionar) {
      const acciones = nodo('div', null, 'abiertas-acciones');
      const enlace = nodo('a','Abrir cuenta','boton pequeno');
      enlace.href = '/cuenta.html?' + new URLSearchParams({id:c.id});
      acciones.append(enlace);
      if (checks.length) {
        const todo = nodo('button','Seleccionar todo','boton secundario pequeno');
        const cobrar = nodo('button','Cobrar seleccionados','boton pequeno');
        todo.type = cobrar.type = 'button';
        todo.onclick = () => checks.forEach(({check}) => { check.checked = true; });
        cobrar.onclick = async () => {
          const items = checks.filter(({check}) => check.checked).map(({item}) => item);
          if (!items.length) { await avisar('Seleccioná al menos un consumo pendiente.'); return; }
          abrirCobroAbierto(c,items,cargar,cobrar);
        };
        acciones.append(todo,cobrar);
      }
      t.append(acciones);
    }
    return t;
  }
  function renderizar() {
    if (!disponible) return;
    for (const el of lista.querySelectorAll('details[data-cuenta-id]')) {
      const id = Number(el.dataset.cuentaId);
      if (el.open) plegados.delete(id);
      else plegados.add(id);
    }
    const filtro = normalizar(buscar.value).trim().replace(/^#/, '');
    const visibles = datos.filter(c => normalizar([c.id, ...c.mesas.map(etiquetaMesa),
      ...c.personas.map(p => p.nombre)].join(' ')).includes(filtro));
    lista.replaceChildren(...visibles.map(tarjeta));
    estado.textContent = visibles.length ? visibles.length + ' de ' + datos.length + ' cuentas abiertas.' :
      (datos.length ? 'No hay cuentas que coincidan con la búsqueda.' : 'No hay cuentas abiertas.');
  }
  async function cargar() {
    disponible = false;
    actualizar.disabled = true;
    estado.textContent = 'Cargando cuentas…';
    try {
      const r = await apiGet('/cuentas-abiertas');
      datos = r.cuentas;
      puedeGestionar = r.puedeGestionar;
      disponible = true;
      renderizar();
    } catch (err) {
      lista.replaceChildren();
      estado.textContent = 'No se pudieron cargar las cuentas. ' + err.message;
    } finally { actualizar.disabled = false; }
  }
  buscar.addEventListener('input', renderizar);
  actualizar.addEventListener('click', cargar);
  cargar();
})();
