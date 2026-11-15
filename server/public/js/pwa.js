if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/sw.js').catch(err => console.warn('No se pudo preparar el modo offline', err));
}

if (['/', '/index.html'].includes(location.pathname)) {
  const script = document.createElement('script');
  script.src = '/js/contingencia-db.js';
  script.onload = () => {
    const sincronizar = () => window.DuvlyContingencia.sincronizar().catch(() => {});
    window.addEventListener('online', sincronizar);
    window.addEventListener('focus', sincronizar);
    sincronizar();
  };
  document.head.appendChild(script);
}
