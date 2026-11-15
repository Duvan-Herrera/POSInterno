if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/sw.js').catch(err => console.warn('No se pudo preparar el modo offline', err));
}

if (['/', '/index.html'].includes(location.pathname)) {
  const script = document.createElement('script');
  script.src = '/js/contingencia-db.js';
  script.onload = () => {
    const sincronizar = async () => {
      const d = window.DuvlyContingencia;
      await d.sincronizar().catch(() => {});
      const turno = await d.estado().catch(() => null);
      const pendientes = turno ? (await d.listar().catch(() => [])).filter(o => d.coincide(o, turno.contexto)) : [];
      const espacio = document.getElementById('pedidos-en-cola');
      if (!espacio) return;
      if (!pendientes.length) return espacio.replaceChildren();
      const enlace = document.createElement('a');
      enlace.href = '/contingencia.html';
      enlace.textContent = pendientes.length + ' pedido(s) por sincronizar o revisar';
      espacio.replaceChildren(enlace);
    };
    window.addEventListener('online', sincronizar);
    window.addEventListener('focus', sincronizar);
    setInterval(() => { if (!document.hidden) sincronizar(); }, 15000);
    sincronizar();
  };
  document.head.appendChild(script);
}
