(() => {
  const d = window.DuvlyContingencia;
  const el = id => document.getElementById(id);
  const mensaje = texto => { el('mensaje').textContent = texto; };
  let sincronizando = false;
  async function pintar() {
    const turno = await d.estado();
    let identidad = turno?.contexto;
    if (!turno) {
      mensaje('Conectate para cargar una mesa. Los pedidos pendientes se conservan para su usuario original.');
      try { identidad = await d.contexto(); } catch {}
    }
    const mesas = (await Promise.all(Object.values(turno?.mesas || {}).map(async m =>
      (await d.copiaCuenta(m.id))?.cuenta.estado === 'abierta' ? m : null))).filter(Boolean);
    el('mesas-recientes').hidden = !mesas.length;
    el('mesas').replaceChildren(...mesas.map(m => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = '/cuenta.html?id=' + encodeURIComponent(m.id);
      a.textContent = m.etiqueta;
      li.appendChild(a);
      return li;
    }));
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
  async function sincronizar() {
    if (sincronizando) return;
    sincronizando = true;
    try {
      const n = await d.sincronizar();
      await pintar();
      if (n) mensaje(n + ' pedido(s) sincronizado(s).');
    } catch {} finally { sincronizando = false; }
  }
  window.addEventListener('online', sincronizar);
  window.addEventListener('focus', sincronizar);
  setInterval(() => { if (!document.hidden) sincronizar(); }, 15000);
  pintar().then(sincronizar).catch(() => mensaje('No se pudo abrir el almacenamiento de esta tablet.'));
})();
