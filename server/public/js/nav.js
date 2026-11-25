// Navegación lateral compartida por los cinco locales.
// Los permisos reales siguen aplicándose en el servidor y el filtrado por rol continúa debajo.
let duvlyCerrarMenu = () => {};
function alternarMenu() {
  const nav = document.querySelector('.barra-superior .nav');
  if (!nav) return;
  const mostrar = !nav.classList.contains('menu-abierto');
  nav.classList.toggle('menu-abierto', mostrar);
  nav.setAttribute('aria-hidden', String(!mostrar));
  nav.inert = !mostrar;
  const boton = document.querySelector('.barra-superior .menu-toggle');
  boton?.setAttribute('aria-expanded', String(mostrar));
  boton?.setAttribute('aria-label', mostrar ? 'Cerrar menú' : 'Abrir menú');
  document.getElementById('duvly-fondo-menu')?.classList.toggle('visible', mostrar);
  document.body.classList.toggle('duvly-menu-visible', mostrar);
  if (mostrar) nav.querySelector('.duvly-cerrar-menu')?.focus();
  else boton?.focus();
}

document.addEventListener('DOMContentLoaded', () => {
  const barra = document.querySelector('.barra-superior');
  const nav = barra?.querySelector('.nav');
  if (!nav) return;
  nav.id = 'duvly-menu-lateral';
  nav.classList.add('duvly-menu-derecho');
  nav.setAttribute('aria-label', 'Navegación principal');
  nav.setAttribute('aria-hidden', 'true');
  nav.inert = true;
  const boton = barra.querySelector('.menu-toggle') || document.createElement('button');
  boton.type = 'button';
  boton.classList.add('menu-toggle');
  boton.textContent = '☰';
  boton.title = 'Abrir menú';
  boton.removeAttribute('onclick');
  boton.setAttribute('aria-controls', nav.id);
  boton.setAttribute('aria-expanded', 'false');
  boton.setAttribute('aria-label', 'Abrir menú');
  if (!boton.parentNode) nav.before(boton);
  boton.addEventListener('click', alternarMenu);
  const cabecera = document.createElement('div');
  cabecera.className = 'duvly-menu-cabecera';
  const titulo = document.createElement('strong');
  titulo.textContent = 'Menú principal';
  const cerrar = document.createElement('button');
  cerrar.type = 'button';
  cerrar.className = 'duvly-cerrar-menu';
  cerrar.textContent = '×';
  cerrar.setAttribute('aria-label', 'Cerrar menú');
  cerrar.addEventListener('click', () => { if (nav.classList.contains('menu-abierto')) alternarMenu(); });
  cabecera.append(titulo, cerrar);
  nav.prepend(cabecera);
  const fondo = document.createElement('button');
  fondo.type = 'button';
  fondo.id = 'duvly-fondo-menu';
  fondo.setAttribute('aria-label', 'Cerrar menú de navegación');
  fondo.tabIndex = -1;
  fondo.addEventListener('click', () => { if (nav.classList.contains('menu-abierto')) alternarMenu(); });
  document.body.appendChild(fondo);
  document.addEventListener('keydown', (event) => {
    if (!nav.classList.contains('menu-abierto')) return;
    if (event.key === 'Escape') { event.preventDefault(); alternarMenu(); return; }
    if (event.key !== 'Tab') return;
    const focos = Array.from(nav.querySelectorAll('a[href], button:not([disabled])'));
    if (!focos.length) return;
    const primero = focos[0], ultimo = focos[focos.length - 1];
    if (event.shiftKey && document.activeElement === primero) { event.preventDefault(); ultimo.focus(); }
    else if (!event.shiftKey && document.activeElement === ultimo) { event.preventDefault(); primero.focus(); }
  });
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a[href]')) {
      nav.classList.remove('menu-abierto');
      nav.inert = true;
      nav.setAttribute('aria-hidden', 'true');
      boton.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('duvly-menu-visible');
      fondo.classList.remove('visible');
    }
  });
});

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
      try {
        const respuesta = await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
        if (!respuesta.ok) throw new Error('El servidor no pudo cerrar la sesión.');
        localStorage.removeItem('duvly_ultimo_rol');
        location.replace('/login.html');
      } catch {
        alert('No se pudo cerrar la sesión en el servidor. Revisá la conexión y volvé a intentarlo.');
      }
    });
    nav.appendChild(button);
  }
}).catch(() => {});
