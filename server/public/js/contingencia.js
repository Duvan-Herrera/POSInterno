(() => {
  const d = window.DuvlyContingencia;
  const el = id => document.getElementById(id);
  const mensaje = texto => { el('mensaje').textContent = texto; };
  let turno, guardando = false, sincronizando = false;
  const moneda = new Intl.NumberFormat('es-CR', { maximumFractionDigits: 0 });
  function buscar() {
    const filtro = el('buscar').value.trim().toLocaleLowerCase('es');
    const elementos = (turno?.productos || []).filter(p =>
      (p.nombre + ' ' + p.categoria).toLocaleLowerCase('es').includes(filtro));
    el('producto').replaceChildren(...elementos.map(p =>
      new Option(p.nombre + ' · ₡' + moneda.format(p.precio), p.id)));
  }
  async function pintar() {
    turno = await d.estado();
    el('pedido').hidden = !turno;
    let identidad = turno?.contexto;
    if (!turno) {
      mensaje('No hay un turno offline vigente. Abrí el POS con internet y prepará una mesa. Los pendientes se conservan para su usuario original.');
      try { identidad = await d.contexto(); } catch {}
    } else {
      const mesaActual = el('mesa').value || new URLSearchParams(location.search).get('mesa');
      el('mesa').replaceChildren(...Object.values(turno.mesas).map(m => new Option(m.etiqueta, m.id)));
      if (turno.mesas[mesaActual]) el('mesa').value = mesaActual;
      buscar();
    }
    el('sincronizar').hidden = !identidad;
    const lista = (await d.listar()).filter(o => d.coincide(o, identidad));
    el('lista').replaceChildren(...lista.map(o => {
      const li = document.createElement('li');
      li.textContent = o.mesa + ' · ' + o.cantidad + ' × ' + o.nombre + ' · ' +
        (o.estado === 'revision' ? 'Requiere revisión: ' + o.motivo : 'Pendiente de sincronizar');
      if (o.estado === 'revision') {
        const retirar = document.createElement('button');
        retirar.type = 'button';
        retirar.textContent = 'Marcar como revisado';
        retirar.onclick = async () => {
          if (!confirm('Esto retira el pendiente de esta tablet. El pedido no se enviará. ¿Ya revisaste qué hacer con él?')) return;
          try { await d.descartarConflicto(o.id); await pintar(); }
          catch (err) { mensaje('No se pudo cerrar el conflicto: ' + err.message); }
        };
        li.appendChild(retirar);
      }
      return li;
    }));
    if (!lista.length) el('lista').textContent = 'No hay pedidos pendientes.';
  }
  async function sincronizar(mostrar = false) {
    if (sincronizando) return;
    sincronizando = true;
    el('sincronizar').disabled = true;
    try {
      const n = await d.sincronizar();
      await pintar();
      const identidad = turno?.contexto || await d.contexto();
      const faltan = (await d.listar()).filter(o => d.coincide(o, identidad) && o.estado === 'pendiente').length;
      if (n || mostrar) mensaje(n + ' enviado(s). ' + (faltan ? faltan + ' todavía pendiente(s); mantené el POS abierto y verificá la conexión.' : 'Revisá la lista por si hay algún conflicto.'));
    } catch (err) {
      if (mostrar) mensaje('No se pudo sincronizar. Los pedidos siguen en la tablet. ' + err.message);
    } finally { sincronizando = false; el('sincronizar').disabled = false; }
  }
  el('buscar').oninput = buscar;
  el('sincronizar').onclick = () => sincronizar(true);
  el('pedido').onsubmit = async e => {
    e.preventDefault();
    if (guardando) return;
    guardando = true;
    el('guardar').disabled = true;
    try {
      const mesa = turno?.mesas[el('mesa').value];
      const producto = turno?.productos.find(p => p.id === Number(el('producto').value));
      if (!mesa || !producto) throw new Error('Elegí una mesa y un producto.');
      await d.crear(mesa, producto, Number(el('cantidad').value));
      await pintar();
      mensaje('Pedido guardado en esta tablet.');
      sincronizar();
    } catch (err) { mensaje('No se guardó el pedido: ' + err.message); }
    finally { guardando = false; el('guardar').disabled = false; }
  };
  window.addEventListener('online', () => sincronizar());
  window.addEventListener('focus', () => sincronizar());
  pintar().then(() => sincronizar()).catch(() => mensaje('No se pudo abrir el almacenamiento de esta tablet.'));
})();
