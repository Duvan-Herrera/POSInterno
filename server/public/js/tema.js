(() => {
  const cfg = window.DUVLY_RESTAURANTE || { nombre: 'Rancho del Marisco', tema: 'marino' };
  if (cfg.inventario === false) document.documentElement.dataset.inventario = 'no';
  const opciones = {
    real: cfg,
    rancho: { nombre: 'Rancho del Marisco', tema: 'marino' },
    aqui_es: { nombre: 'Bar y Restaurante Aquí Es', tema: 'naranja' },
    cancha: { nombre: 'SportBar La Cancha', tema: 'deportivo' },
  };
  const permitirVistaPrevia = window.DUVLY_VISTA_PREVIA_HABILITADA === true || window.DUVLY_MODO_DESARROLLO === true;
  const seleccion = permitirVistaPrevia ? sessionStorage.getItem('duvly_vista_previa') : null;
  const vista = (seleccion && opciones[seleccion]) || cfg;
  const vistaDueno = document.documentElement.dataset.panelDueno === 'true' ||
    localStorage.getItem('duvly_ultimo_rol') === 'dueno';
  document.documentElement.dataset.tema = vistaDueno ? 'dueno' : (seleccion && permitirVistaPrevia ? vista.tema : cfg.tema);
  document.title = document.title.replaceAll('Rancho del Marisco', vistaDueno ? cfg.nombre : vista.nombre);
  const actualizar = () => {
    document.querySelectorAll('.marca').forEach((e) => {
      e.textContent = e.textContent.replaceAll('Rancho del Marisco', vistaDueno ? cfg.nombre : vista.nombre);
    });
    if (!permitirVistaPrevia || vistaDueno || !document.body || document.getElementById('duvly-selector-preview')) return;
    const panel = document.createElement('aside');
    panel.id = 'duvly-selector-preview';
    panel.setAttribute('aria-label', 'Vista previa de colores');
    panel.className = 'duvly-demo-preview';
    const abrir = document.createElement('button');
    abrir.type = 'button';
    abrir.className = 'duvly-demo-abrir';
    abrir.textContent = '🎨 Ver estilos';
    abrir.setAttribute('aria-expanded', 'false');
    const contenido = document.createElement('div');
    contenido.className = 'duvly-demo-contenido';
    contenido.hidden = true;
    abrir.addEventListener('click', () => {
      contenido.hidden = !contenido.hidden;
      abrir.setAttribute('aria-expanded', String(!contenido.hidden));
    });
    const titulo = document.createElement('div');
    titulo.textContent = '🎨 Vista previa de diseño';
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
    aviso.textContent = `Solo cambia el diseño. Todos los datos y operaciones siguen en ${cfg.nombre}.`; 
    aviso.style.cssText = 'font-size:11px;opacity:.9;margin-top:7px;line-height:1.35';
    contenido.append(titulo, selector, aviso);
    panel.append(abrir, contenido);
    document.body.appendChild(panel);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', actualizar);
  else actualizar();
})();
