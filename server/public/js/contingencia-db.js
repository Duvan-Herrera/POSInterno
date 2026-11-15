(() => {
  const VIGENCIA = 8 * 60 * 60 * 1000;
  let conexion;
  function abrir() {
    if (conexion) return conexion;
    conexion = new Promise((ok, error) => {
      const solicitud = indexedDB.open('duvly-pos-contingencia', 1);
      solicitud.onupgradeneeded = () => {
        solicitud.result.createObjectStore('datos');
        solicitud.result.createObjectStore('pedidos', { keyPath: 'id' });
      };
      solicitud.onerror = () => error(solicitud.error);
      solicitud.onsuccess = () => ok(solicitud.result);
    }).catch(err => { conexion = null; throw err; });
    return conexion;
  }
  async function ejecutar(tabla, modo, fn) {
    const db = await abrir();
    return new Promise((ok, error) => {
      const tx = db.transaction(tabla, modo);
      const req = fn(tx.objectStore(tabla));
      tx.oncomplete = () => ok(req.result);
      tx.onabort = () => error(tx.error || new Error('No se pudo guardar en esta tablet.'));
    });
  }
  const leer = clave => ejecutar('datos', 'readonly', s => s.get(clave));
  const guardar = (clave, valor) => ejecutar('datos', 'readwrite', s => s.put(valor, clave));
  const quitar = clave => ejecutar('datos', 'readwrite', s => s.delete(clave));
  const listar = () => ejecutar('pedidos', 'readonly', s => s.getAll());
  const poner = orden => ejecutar('pedidos', 'readwrite', s => s.put(orden));
  const borrar = id => ejecutar('pedidos', 'readwrite', s => s.delete(id));
  const coincide = (a, b) => a && b && a.base === b.base && a.usuario === b.usuario;

  async function contexto() {
    const res = await fetch('/api/offline-contexto', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw Object.assign(new Error('No se pudo validar la sesión para sincronizar.'), { estadoHTTP: res.status });
    return res.json();
  }
  async function estado() {
    const local = await leer('turno');
    if (!local || Date.now() >= local.hasta) return null;
    return local;
  }
  async function preparar(cuenta, platos, categorias = [], actual = null) {
    actual ||= await contexto();
    const anterior = await leer('turno');
    const mesas = anterior?.hasta > Date.now() && coincide(anterior?.contexto, actual) ? { ...anterior.mesas } : {};
    const previa = mesas[cuenta.id];
    const mismaCuenta = previa?.apertura === cuenta.fecha_apertura;
    const mesa = { id: cuenta.id, apertura: cuenta.fecha_apertura,
      etiqueta: cuenta.puntos.map(p => p.etiqueta).join(' + ') };
    // No guardar nombres de clientes, notas, sesiones ni información de pagos.
    const copia = {
      id: cuenta.id, fecha_apertura: cuenta.fecha_apertura,
      estado: mismaCuenta && previa.copia?.estado === 'cerrada' ? 'cerrada' : cuenta.estado,
      puntos: cuenta.puntos.map(p => ({ etiqueta: p.etiqueta })),
      subcuentas: (cuenta.subcuentas || []).map((p,i) => ({ id: p.id, nombre: 'Persona ' + (i + 1) })),
      items: (cuenta.items || []).map(i => ({
        id: i.id, subcuenta_id: i.subcuenta_id, estado: i.estado === 'pendiente' && mismaCuenta &&
          previa.copia?.items.some(v => v.id === i.id && v.estado === 'pagado') ? 'pagado' : i.estado, plato_nombre: i.plato_nombre,
        tamano: i.tamano, cantidad: i.cantidad, precio_unitario: i.precio_unitario,
      })),
      pagos: [], saldoPendiente: cuenta.saldoPendiente || 0,
    };
    mesas[mesa.id] = { ...mesa, copia, revisionCopia: 39 };
    await guardar('turno', {
      contexto: actual, hasta: Date.now() + VIGENCIA, mesas, categorias, platos,
      productos: platos.flatMap(p => p.precios.map(precio => ({
        id: precio.id, nombre: precio.tamano === 'único' ? p.nombre : p.nombre + ' (' + precio.tamano + ')',
        categoria: p.categoria_nombre, precio: precio.precio,
      }))),
    });
    return { ...mesa, contexto: actual };
  }
  async function crear(cuenta, producto, cantidad, subcuentaId = null) {
    const turno = await estado();
    if ((cuenta.contexto && !coincide(cuenta.contexto, turno?.contexto)) || !turno?.mesas[cuenta.id] || turno.mesas[cuenta.id].copia?.estado === 'cerrada' || turno.mesas[cuenta.id].apertura !== cuenta.apertura ||
        !Number.isSafeInteger(cantidad) || cantidad < 1 || cantidad > 1000) {
      throw new Error('La mesa no está preparada o la cantidad no es válida.');
    }
    if ((await copiaCuenta(cuenta.id))?.cuenta.estado === 'cerrada') {
      throw new Error('La cuenta ya se cerró.');
    }
    if (!turno.productos.some(p => p.id === producto.id && p.precio === producto.precio)) {
      throw new Error('Este producto cambió. Volvé a preparar la mesa con internet.');
    }
    const orden = { ...turno.contexto, id: crypto.randomUUID(), cuentaId: cuenta.id,
      apertura: cuenta.apertura, mesa: cuenta.etiqueta, nombre: producto.nombre,
      precioPlatoId: producto.id, precio: producto.precio, cantidad, subcuentaId,
      creado: Date.now(), estado: 'pendiente' };
    await poner(orden);
    return orden;
  }
  let envio;
  async function sincronizar() {
    if (!envio) envio = (async () => {
      const turno = await estado();
      const actual = await contexto();
      if (turno && !coincide(actual, turno.contexto)) {
        throw new Error('El usuario o la base cambiaron. No se envió ningún pedido.');
      }
      const lista = (await listar()).filter(o => coincide(o, actual) && o.estado === 'pendiente')
        .sort((a, b) => a.creado - b.creado);
      let sincronizados = 0;
      for (const orden of lista) {
        try {
          const res = await fetch('/api/cuentas/' + orden.cuentaId + '/pedidos-offline', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(orden),
            signal: AbortSignal.timeout(12000),
          });
          const respuesta = await res.json().catch(() => null);
          if (res.ok && respuesta?.id === orden.id) {
            await borrar(orden.id);
            sincronizados++;
          } else if ([400, 409].includes(res.status) && respuesta?.error) {
            await poner({ ...orden, estado: 'revision', motivo: respuesta.error });
          } else {
            break;
          }
        } catch { break; }
      }
      return sincronizados;
    })().finally(() => { envio = null; });
    return envio;
  }
  async function descartarConflicto(id) {
    const actual = await contexto();
    const orden = (await listar()).find(o => o.id === id);
    if (!coincide(orden, actual) || orden.estado !== 'revision') {
      throw new Error('Solo podés cerrar un conflicto de tu propio turno.');
    }
    await borrar(id);
  }
  async function hayPedidos(cuentaId, apertura) {
    const actual = await contexto();
    return (await listar()).some(o => coincide(o, actual) &&
      o.cuentaId === cuentaId && o.apertura === apertura);
  }
  // Guardar la intención antes de enviar. Si se pierde la respuesta, no
  // mostrar esos ítems como cobrables hasta volver a consultar al servidor.
  async function guardarCobro(cuentaId, operacion, itemIds, confirmado = null) {
    const clave = 'cobro:' + cuentaId + ':' + operacion;
    const turno = await estado();
    const mesa = turno?.mesas[cuentaId];
    if (!mesa?.copia) return;
    const anterior = await leer(clave);
    if (confirmado) {
      if (!anterior || !coincide(anterior.contexto, turno.contexto) ||
          anterior.apertura !== mesa.apertura) return;
    } else if (anterior && coincide(anterior.contexto, turno.contexto) && anterior.apertura === mesa.apertura) {
      return false;
    }
    await guardar(clave, {
      cuentaId: Number(cuentaId), contexto: turno.contexto, apertura: mesa.apertura, itemIds,
      confirmado: Boolean(confirmado), cerrada: Boolean(confirmado?.cuentaCerrada),
    });
    return true;
  }

  const limpiarCobroRechazado = (cuentaId, operacion) => quitar('cobro:' + cuentaId + ':' + operacion);
  async function copiaCuenta(id) {
    const turno = await estado();
    const mesa = turno?.mesas[id];
    // Una copia de la fase anterior pudo quedarse pendiente después de un cobro.
    // No se descartan pedidos de la cola; solo se exige refrescar esa vista.
    if (mesa?.revisionCopia !== 39 || !mesa.copia || !turno.categorias || !turno.platos) return null;
    const marcas = (await ejecutar('datos', 'readonly', s => s.getAll()))
      .filter(m => m?.cuentaId === Number(id) && coincide(m.contexto, turno.contexto) && m.apertura === mesa.apertura);
    const noCobrables = new Set(marcas.flatMap(m => m.itemIds));
    const pagados = new Set(marcas.filter(m => m.confirmado).flatMap(m => m.itemIds));
    const cuenta = {
      ...mesa.copia,
      estado: marcas.some(m => m.cerrada)
        ? 'cerrada' : mesa.copia.estado,
      items: mesa.copia.items.flatMap(item => {
        if (pagados.has(item.id) && item.estado === 'pendiente') return [{ ...item, estado: 'pagado' }];
        return noCobrables.has(item.id) && item.estado === 'pendiente' ? [] : [item];
      }),
      cobroPorVerificar: mesa.copia.items.some(i =>
        i.estado === 'pendiente' && noCobrables.has(i.id) && !pagados.has(i.id)),
    };
    cuenta.saldoPendiente = cuenta.items.filter(i => i.estado === 'pendiente')
      .reduce((total, i) => total + i.precio_unitario * i.cantidad, 0);
    return { cuenta, categorias: turno.categorias, platos: turno.platos };
  }
  window.DuvlyContingencia = { preparar, copiaCuenta, guardarCobro, limpiarCobroRechazado, estado, crear, sincronizar, contexto,
    listar, coincide, hayPedidos, descartarConflicto, cerrarTurno: () => quitar('turno') };
})();
