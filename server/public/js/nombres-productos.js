(function (global) {
  const clave = valor => String(valor ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const categorias = {
    arroces: {
      pollo:'Arroz con pollo', camarones:'Arroz con camarones', cerdo:'Arroz con cerdo',
      cantones:'Arroz cantonés', 'mar y tierra':'Arroz mar y tierra',
      marinera:'Arroz a la marinera', 'camarones y pollo (mixto)':'Arroz mixto con camarones y pollo',
      'de la casa':'Arroz de la casa', 'con pulpo':'Arroz con pulpo',
    },
    pastas: {
      'salsa blanca con pollo':'Pasta con pollo en salsa blanca', 'salsa roja con pollo':'Pasta con pollo en salsa roja',
      'salsa blanca con camaron':'Pasta con camarón en salsa blanca', 'salsa roja con camaron':'Pasta con camarón en salsa roja',
      'salsa blanca con mariscos':'Pasta con mariscos en salsa blanca', 'salsa roja con mariscos':'Pasta con mariscos en salsa roja',
      'al ajillo mariscos':'Pasta con mariscos al ajillo', 'al ajillo en pollo':'Pasta con pollo al ajillo',
      'al ajillo en camaron':'Pasta con camarón al ajillo',
    },
    camarones: {
      empanizados:'Camarones empanizados', 'al ajillo':'Camarones al ajillo',
      'a la diabla':'Camarones a la diabla', 'salteado con vegetales':'Camarones salteados con vegetales',
    },
    tacos: {'maiz o harina':'Taco de maíz o harina', camaron:'Taco de camarón', chicharron:'Taco de chicharrón'},
    sopas: {'vuelve a la vida':'Sopa vuelve a la vida'},
    ceviche: {pescado:'Ceviche de pescado', costeno:'Ceviche costeño', camaron:'Ceviche de camarón',
      'vuelve a la vida':'Ceviche vuelve a la vida', chucheca:'Ceviche de chucheca', mixto:'Ceviche mixto'},
  };
  const minusculaInicial = valor => valor.charAt(0).toLowerCase() + valor.slice(1);

  function nombreSeleccionado(nombre, variante, categoria) {
    const base = String(nombre ?? '').trim();
    let opcion = String(variante ?? '').trim();
    if (clave(opcion) === 'unico') opcion = '';
    const tipo = clave(categoria);
    const nombreBase = clave(base);
    if (opcion && /^casado\s*\+\s*fresco natural$/.test(nombreBase))
      return 'Casado de ' + minusculaInicial(opcion) + ' + fresco natural';
    if (opcion && /^casado con giba o lengua\s*\+\s*fresco$/.test(nombreBase))
      return 'Casado de ' + minusculaInicial(opcion) + ' + fresco';
    const mapa = Object.hasOwn(categorias,tipo) ? categorias[tipo] : null;
    const completo = /^(casado|casados)$/.test(tipo) && !/^casado\b/.test(nombreBase) && base
      ? 'Casado de ' + minusculaInicial(base)
      : mapa && Object.hasOwn(mapa,nombreBase) ? mapa[nombreBase]
      : tipo === 'batidos' && base && !/^batido\b/.test(nombreBase) ? 'Batido de ' + minusculaInicial(base) : base;
    if (!opcion) return completo;
    if (tipo === 'pastas' && /^salsa (blanca|roja)$/.test(clave(opcion))) return completo + ' en ' + minusculaInicial(opcion);
    if (/^(camarones|pollo)$/.test(nombreBase) && /^con\b/.test(clave(opcion))) return completo + ' ' + minusculaInicial(opcion);
    if (tipo === 'batidos' && /^(agua|leche)$/.test(clave(opcion))) return completo + ' en ' + minusculaInicial(opcion);
    if (nombreBase === 'taco' && /^de (maiz|harina)$/.test(clave(opcion))) return completo + ' ' + minusculaInicial(opcion);
    return completo + ' (' + opcion + ')';
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { nombreSeleccionado };
  else global.nombreSeleccionado = nombreSeleccionado;
})(typeof globalThis !== 'undefined' ? globalThis : this);
