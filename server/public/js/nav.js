// Duvly Fase 59: menú lateral izquierdo persistente, rutas visibles según rol.
// La autorización real de cada página y de las API debe seguir validándose en el servidor.
(function () {
  const menus = {
    dueno: [
      ['Restaurantes', '/restaurantes.html', 'building-2'],
      ['Reportes de locales', '/reporte-dueno.html', 'chart-no-axes-column'],
      ['Gastos del local', '/gastos.html', 'receipt-text'],
      ['Mi cuenta', '/mi-cuenta.html', 'user-round'],
      ['Usuarios', '/usuarios.html', 'users']
    ],
    administrador: [
      ['Cuentas abiertas', '/cuentas-abiertas.html', 'clipboard-list'],
      ['Mesas', '/', 'layout-grid'],
      ['Facturas', '/facturas.html', 'receipt-text'],
      ['Inventario', '/inventario.html', 'package'],
      ['Informe de inventario', '/informe-inventario.html', 'chart-no-axes-column'],
      ['Reportes', '/reportes.html', 'chart-column'],
      ['Gastos y proveedores', '/gastos.html', 'receipt-text'],
      ['Cocina', '/cocina.html', 'chef-hat'],
      ['Mi cuenta', '/mi-cuenta.html', 'user-round'],
      ['Usuarios', '/usuarios.html', 'users']
    ],
    mesero: [
      ['Cuentas abiertas', '/cuentas-abiertas.html', 'clipboard-list'],
      ['Mesas', '/', 'layout-grid'],
      ['Facturas', '/facturas.html', 'receipt-text'],
      ['Cocina', '/cocina.html', 'chef-hat'],
      ['Mi cuenta', '/mi-cuenta.html', 'user-round']
    ]
  };
  const cls = document.documentElement.classList;
  let nav, toggle, closeButton, brand;
  const key = 'duvly_barra_izquierda_cerrada';
  function collapsedPreference() {
    try { return localStorage.getItem(key) === 'si'; } catch (_) { return false; }
  }
  function setCollapsed(collapsed, remember = true) {
    cls.toggle('duvly-sidebar-cerrado', collapsed);
    cls.toggle('duvly-sidebar-abierto', !collapsed);
    if (remember) { try { localStorage.setItem(key, collapsed ? 'si' : 'no'); } catch (_) {} }
    if (nav) { nav.classList.toggle('menu-abierto', !collapsed); nav.inert = collapsed; nav.setAttribute('aria-hidden', String(collapsed)); }
    if (toggle) { toggle.setAttribute('aria-expanded', String(!collapsed)); toggle.setAttribute('aria-label', collapsed ? 'Abrir menú lateral' : 'Cerrar menú lateral'); toggle.title = collapsed ? 'Abrir menú lateral' : 'Cerrar menú lateral'; toggle.textContent = collapsed ? '☰' : '‹'; }
    if (closeButton) closeButton.setAttribute('aria-label', 'Cerrar menú lateral');
  }
  // Compatibilidad con botones de páginas antiguas.
  window.alternarMenu = () => setCollapsed(!cls.contains('duvly-sidebar-cerrado'));
  function icon(name) {
    const symbols = { 'building-2':'▦', 'chart-no-axes-column':'▥', 'chart-column':'▥', 'user-round':'◯', 'users':'♙', 'clipboard-list':'☷', 'layout-grid':'▦', 'receipt-text':'▤', 'package':'⬡', 'chef-hat':'♨' };
    const span = document.createElement('span'); span.className = 'duvly-nav-icon';span.setAttribute('aria-hidden','true');span.textContent = symbols[name] || '•';return span;
  }
  async function cerrarSesion() {
    if ('indexedDB' in window) {
      try {
        if (!window.DuvlyContingencia) await new Promise((ok, fail) => {
          const script = document.createElement('script'); script.src = '/js/contingencia-db.js';
          script.onload = ok; script.onerror = fail; document.head.appendChild(script);
        });
        await window.DuvlyContingencia.cerrarTurno();
      } catch (_) { alert('No se pudo cerrar el turno offline. Reintentá con conexión.'); return; }
    }
    try {
      const r = await fetch('/api/auth/logout', { method:'POST', credentials:'same-origin' });
      if (!r.ok) throw new Error('Error al cerrar sesión');
      localStorage.removeItem('duvly_ultimo_rol'); location.replace('/login.html');
    } catch (_) { alert('No se pudo cerrar la sesión en el servidor. Revisá la conexión.'); }
  }
  function elementosParaRol(user) {
    const rol = user?.rol;
    if (!menus[rol]) return [];
    const soda = !!window.DUVLY_RESTAURANTE?.soloAdministradores;
    return menus[rol].filter(([nombre]) => {
      if (soda && ['Inventario','Informe de inventario'].includes(nombre)) return false;
      if (soda && rol === 'administrador' && nombre === 'Usuarios') return false;
      return true;
    });
  }
  function construirEnlaces(user) {
    nav.replaceChildren();
    const cab = document.createElement('div'); cab.className = 'duvly-menu-cabecera';
    const texto = document.createElement('strong');texto.textContent = 'Menú principal';
    closeButton = document.createElement('button');closeButton.type='button';closeButton.className='duvly-cerrar-menu';closeButton.textContent='×';
    closeButton.addEventListener('click', () => setCollapsed(true));
    cab.append(texto,closeButton);nav.append(cab);
    const rutaActual=location.pathname === '/index.html' ? '/' : location.pathname;
    for (const [nombre, href, icono] of elementosParaRol(user)) {
      const a=document.createElement('a');a.href=href;
      a.append(icon(icono),document.createTextNode(nombre));
      if (href === rutaActual || (user.rol==='dueno' && href==='/restaurantes.html' && rutaActual==='/')) {
        a.classList.add('activo');a.setAttribute('aria-current','page');
      }
      nav.append(a);
    }
    const cerrar=document.createElement('button');cerrar.type='button';cerrar.className='nav-salir';
    cerrar.textContent='Cerrar sesión';cerrar.addEventListener('click',cerrarSesion);
    nav.append(cerrar);
    setCollapsed(collapsedPreference(),false);
  }
  document.addEventListener('DOMContentLoaded', async () => {
    const barra=document.querySelector('.barra-superior');nav=barra?.querySelector('.nav');
    if (!barra || !nav) return;
    nav.id='duvly-menu-lateral';nav.className='nav duvly-menu-izquierdo';
    nav.setAttribute('aria-label','Navegación principal');nav.replaceChildren();
    brand=barra.querySelector('.marca');
    toggle=barra.querySelector('.menu-toggle') || document.createElement('button');
    toggle.type='button';toggle.className='menu-toggle';toggle.removeAttribute('onclick');
    toggle.setAttribute('aria-controls',nav.id);
    // El título del local queda en la derecha del encabezado.
    if (brand) {brand.classList.add('duvly-marca-derecha');barra.append(brand);}
    if (toggle.parentNode !== barra) barra.prepend(toggle);else barra.prepend(toggle);
    toggle.addEventListener('click', () => setCollapsed(!cls.contains('duvly-sidebar-cerrado')));
    setCollapsed(collapsedPreference(),false);
    try {
      const respuesta = await fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'});
      if (!respuesta.ok) return;
      const user=await respuesta.json();if (!user || !menus[user.rol]) return;
      localStorage.setItem('duvly_ultimo_rol',user.rol);
      if (user.rol==='dueno') {
        document.documentElement.dataset.tema='dueno';
        if (brand) brand.textContent='Duvly · Panel del dueño';
        if (!document.querySelector('link[href="/css/dueno.css"]')) {
          const hoja=document.createElement('link');hoja.rel='stylesheet';hoja.href='/css/dueno.css';document.head.append(hoja);
        }
      }
      construirEnlaces(user);
    } catch (_) { /* Sin permisos asumidos cuando no se puede verificar sesión. */ }
  });
})();
