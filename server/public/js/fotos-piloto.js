(() => {
  const fotos = new Map([
    ['casados|lengua', 'casado-lengua'],
    ['bocas|chifrijo', 'chifrijo'],
    ['mariscos|pulpo al ajillo', 'pulpo-al-ajillo'],
    ['bocas|chicharron', 'chicharron-costilla'],
    ['bocas|costilla', 'chicharron-costilla'],
    ['bocas|fajitas pollo', 'fajitas-pollo'],
    ['bocas|fajitas de pollo', 'fajitas-pollo'],
    ['tacos|camaron', 'taco-camaron'],
    ['tacos|taco de camaron', 'taco-camaron'],
  ]);
  const normalizar = (texto) => String(texto ?? '').trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');

  function fotoPilotoMenu(codigo, plato) {
    if (codigo !== 'rancho') return '';
    const clave = normalizar(plato?.categoria_nombre) + '|' + normalizar(plato?.nombre);
    const foto = fotos.get(clave);
    return foto ? '/images/platos/rancho/' + foto + '.webp' : '';
  }

  if (typeof window !== 'undefined') window.fotoPilotoMenu = fotoPilotoMenu;
  if (typeof module !== 'undefined') module.exports = { fotoPilotoMenu };
})();
