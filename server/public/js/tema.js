(() => {
  const cfg = window.DUVLY_RESTAURANTE || { nombre: 'Rancho del Marisco', tema: 'marino' };
  const opciones = {
    real: cfg,
    rancho: { nombre: 'Rancho del Marisco', tema: 'marino' },
    aqui_es: { nombre: 'Bar y Restaurante Aquí Es', tema: 'naranja' },
    cancha: { nombre: 'SportBar La Cancha', tema: 'deportivo' },
  };
  const permitirVistaPrevia = window.DUVLY_MODO_DESARROLLO === true;
  const seleccion = permitirVistaPrevia ? sessionStorage.getItem('duvly_vista_previa') : null;
  const vista = (seleccion && opciones[seleccion]) || cfg;
  const vistaDueno = document.documentElement.dataset.panelDueno === 'true' ||
    localStorage.getItem('duvly_ultimo_rol') === 'dueno';
  document.documentElement.dataset.tema = seleccion && permitirVistaPrevia ? vista.tema : (vistaDueno ? 'dueno' : cfg.tema);
  document.title = document.title.replaceAll('Rancho del Marisco', vista.nombre);
  const actualizar = () => {
    document.querySelectorAll('.marca').forEach((e) => {
      e.textContent = e.textContent.replaceAll('Rancho del Marisco', vista.nombre);
    });
    if (!permitirVistaPrevia || !document.body || document.getElementById('duvly-selector-preview')) return;
    const panel = document.createElement('aside');
    panel.id = 'duvly-selector-preview';
    panel.setAttribute('aria-label', 'Vista previa de colores');
    panel.style.cssText = 'position:fixed;bottom:14px;left:14px;z-index:2500;padding:12px;background:#172336;color:white;border:2px solid #7d91ae;border-radius:12px;box-shadow:0 6px 26px #0005;font:14px system-ui,sans-serif;max-width:min(330px,calc(100vw - 28px))';
    const titulo = document.createElement('div');
    titulo.textContent = '🎨 Vista previa · Solo desarrollo';
    titulo.style.cssText = 'font-weight:700;margin-bottom:7px';
    const selector = document.createElement('select');
    selector.style.cssText = 'width:100%;padding:8px;border-radius:7px;background:white;color:#16263d;border:0;font:inherit';
    for (const [valor, opcion] of Object.entries(opciones)) {
      const item = document.createElement('option');
      item.value = valor;
      item.textContent = valor === 'real' ? `Real: ${cfg.nombre}` : opcion.nombre;
      item.selected = (seleccion || 'real') === valor;
      selector.appendChild(item);
    }
    selector.addEventListener('change', () => {
      if (selector.value === 'real') sessionStorage.removeItem('duvly_vista_previa');
      else sessionStorage.setItem('duvly_vista_previa', selector.value);
      location.reload();
    });
    const aviso = document.createElement('div');
    aviso.textContent = 'Solo cambia la apariencia; los datos siguen en el restaurante real.';
    aviso.style.cssText = 'font-size:11px;opacity:.9;margin-top:7px;line-height:1.35';
    panel.append(titulo, selector, aviso);
    document.body.appendChild(panel);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', actualizar);
  else actualizar();
})();
