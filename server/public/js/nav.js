function alternarMenu() {
  document.querySelector('.nav').classList.toggle('menu-abierto');
}

fetch('/api/auth/me').then((r) => r.ok ? r.json() : null).then((user) => {
  if (!user) return;
  localStorage.setItem('duvly_ultimo_rol', user.rol);
  if (user.rol === 'mesero') {
    document.querySelectorAll('.nav a').forEach((a) => {
      if (!['/', '/cuenta.html', '/facturas.html', '/contingencia.html'].includes(a.getAttribute('href'))) a.remove();
    });
  }
  if (user.rol === 'dueno') {
    document.documentElement.dataset.tema = 'dueno';
    document.querySelectorAll('.marca').forEach((e) => { e.textContent = 'Duvly · Panel del dueño'; });
    if (!document.querySelector('link[href="/css/dueno.css"]')) {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/css/dueno.css';
      document.head.appendChild(css);
    }
    document.querySelectorAll('.nav a').forEach((a) => {
      if (a.id === 'volver') {
        a.href = '/restaurantes.html';
        a.textContent = 'Restaurantes';
      } else if (['/', '/cuenta.html', '/facturas.html', '/reportes.html', '/inventario.html', '/informe-inventario.html', '/contingencia.html'].includes(a.getAttribute('href'))) {
        a.remove();
      }
    });
  }
  const nav = document.querySelector('.nav');
  if (nav) {
    if (user.rol === 'dueno') {
      const enlaces = [...nav.querySelectorAll('a[href="/restaurantes.html"], a[href="/reporte-dueno.html"]')];
      const reportes = enlaces.find(a => a.classList.contains('activo')) || enlaces[0] || document.createElement('a');
      enlaces.filter(a => a !== reportes).forEach(a => a.remove());
      reportes.href = '/restaurantes.html';
      reportes.textContent = 'Reportes';
      if (['/restaurantes.html','/reporte-dueno.html'].includes(location.pathname)) {
        reportes.classList.add('activo');
        reportes.setAttribute('aria-current','page');
      }
      if (!enlaces.includes(reportes)) nav.prepend(reportes);
    }
    if (['administrador', 'mesero'].includes(user.rol)) {
      const abiertas = document.createElement('a');
      abiertas.href = '/cuentas-abiertas.html';
      abiertas.textContent = 'Cuentas abiertas';
      if (location.pathname === abiertas.getAttribute('href')) {
        abiertas.classList.add('activo');
        abiertas.setAttribute('aria-current', 'page');
      }
      const principal = nav.querySelector('a[href="/"]');
      if (principal) principal.before(abiertas);
      else nav.prepend(abiertas);
    }
    const cuenta = document.createElement('a');
    cuenta.href = '/mi-cuenta.html';
    cuenta.textContent = 'Mi cuenta';
    nav.appendChild(cuenta);
    if (user.rol === 'dueno' || (user.rol === 'administrador' && window.DUVLY_RESTAURANTE?.soloAdministradores !== true)) {
      const admin = document.createElement('a');
      admin.href = '/usuarios.html';
      admin.textContent = 'Usuarios';
      nav.appendChild(admin);
    }
    const button = document.createElement('button');
    button.className = 'nav-salir';
    button.textContent = 'Salir';
    button.type = 'button';
    button.addEventListener('click', async () => {
      if ('indexedDB' in window) {
        try {
          if (!window.DuvlyContingencia) {
            await new Promise((ok, fail) => {
              const script = document.createElement('script');
              script.src = '/js/contingencia-db.js';
              script.onload = ok;
              script.onerror = fail;
              document.head.appendChild(script);
            });
          }
          await window.DuvlyContingencia.cerrarTurno();
        } catch {
          alert('No se pudo cerrar el turno offline. Reintentá con conexión.');
          return;
        }
      }
      await fetch('/api/auth/logout', { method: 'POST' });
      localStorage.removeItem('duvly_ultimo_rol');
      location.replace('/login.html');
    });
    nav.appendChild(button);
  }
}).catch(() => {});
