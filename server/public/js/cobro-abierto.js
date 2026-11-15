(() => {
  const el = id => document.getElementById(id);
  const modal = el('cobro-abierto'), campos = el('cobro-campos'), filas = el('cobro-metodos');
  const error = el('cobro-error');
  const moneda = new Intl.NumberFormat('es-CR',{style:'currency',currency:'CRC',maximumFractionDigits:2});
  let cobro = null, procesando = false;
  function agregar(monto) {
    const fila = document.createElement('div');
    fila.className = 'cobro-metodo';
    fila.innerHTML = '<label>Método<select><option value="efectivo">Efectivo</option><option value="tarjeta">Tarjeta</option><option value="sinpe">SINPE Móvil</option></select></label>' +
      '<label>Monto<input type="number" min="0.01" step="0.01" inputmode="decimal"></label>' +
      '<button type="button" class="boton secundario pequeno">Quitar método</button>';
    fila.querySelector('input').value = monto ?? '';
    fila.querySelector('button').onclick = () => { if (filas.childElementCount > 1) fila.remove(); };
    filas.append(fila);
  }
  window.abrirCobroAbierto = (cuenta,items,recargar,origen) => {
    if (procesando || cobro) return;
    const total = items.reduce((s,i)=>s + Number(i.precio_unitario)*i.cantidad,0);
    cobro = {cuenta,items,total,recargar,origen,pendiente:null};
    el('cobro-titulo').textContent = 'Cobrar cuenta #' + cuenta.id + ' · ' + cuenta.mesas.map(m=>m.mesa).join(' / ');
    el('cobro-total').textContent = 'Total seleccionado: ' + moneda.format(total);
    el('cobro-detalle').replaceChildren(...items.map(i=>{
      const li = document.createElement('li');
      const persona = cuenta.personas.find(p=>p.id===i.subcuenta_id)?.nombre || 'Cuenta general';
      li.textContent = persona + ' · ' + i.cantidad + ' × ' + rotulo(i.plato) +
        (i.tamano ? ' (' + rotulo(i.tamano) + ')' : '') + ' · ' + moneda.format(Number(i.precio_unitario)*i.cantidad);
      return li;
    }));
    filas.replaceChildren();
    error.textContent = '';
    agregar(Number(total.toFixed(2)));
    modal.style.display = 'flex';
    filas.querySelector('select').focus();
  };
  function cerrar() {
    if (procesando) return;
    const origen = cobro?.origen;
    cobro = null;
    modal.style.display = 'none';
    origen?.focus();
  }
  el('cobro-cancelar').onclick = cerrar;
  el('cobro-otro').onclick = () => agregar();
  modal.addEventListener('keydown', e => { if (e.key === 'Escape') cerrar(); });
  el('cobro-confirmar').onclick = async () => {
    if (!cobro || procesando) return;
    const actual = cobro;
    const metodos = Array.from(filas.children, f=>({
      metodo_pago:f.querySelector('select').value,monto:Number(f.querySelector('input').value)
    }));
    const suma = metodos.reduce((s,m)=>s + m.monto,0);
    if (metodos.some(m=>!Number.isFinite(m.monto)||m.monto<=0) || Math.abs(suma-actual.total)>0.005) {
      error.textContent = 'Ingresá montos positivos que sumen el total seleccionado.';
      return;
    }
    const item_ids = actual.items.map(i=>i.id).sort((a,b)=>a-b);
    const llave = 'duvly-pago-pendiente-' + actual.cuenta.id;
    const firma = JSON.stringify({items:item_ids,
      metodos:[...metodos].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))});
    error.textContent = '';
    procesando = true;
    campos.disabled = true;
    let resultado;
    try {
      let previo = actual.pendiente;
      try { previo = JSON.parse(sessionStorage.getItem(llave) || 'null') || previo; } catch {}
      const pendiente = previo?.firma === firma ? previo : {firma,id:crypto.randomUUID()};
      actual.pendiente = pendiente;
      try { sessionStorage.setItem(llave,JSON.stringify(pendiente)); } catch {}
      const offline = window.DuvlyContingencia;
      if (offline?.hayPedidos && await offline.hayPedidos(actual.cuenta.id, actual.cuenta.fecha_apertura)) {
        throw new Error('Antes de cobrar, sincronizá o revisá los pedidos guardados en esta tablet.');
      }
      if (offline?.guardarCobro) await offline.guardarCobro(actual.cuenta.id, pendiente.id, item_ids);
      resultado = await apiPost('/cuentas/' + actual.cuenta.id + '/pagar',{item_ids,metodos,operacion_id:pendiente.id});
      if (offline?.guardarCobro) await offline.guardarCobro(actual.cuenta.id, pendiente.id, item_ids, resultado).catch(() => {});
      try { sessionStorage.removeItem(llave); } catch {}
    } catch (err) {
      error.textContent = err.message + ' Si el cobro no se confirmó, reintentá con la misma selección y montos.';
      return;
    } finally {
      procesando = false;
      campos.disabled = false;
    }
    cerrar();
    await actual.recargar();
    await avisar('Factura ' + resultado.numeroFactura + ' generada por ' + moneda.format(resultado.montoTotal) + '.');
  };
})();
