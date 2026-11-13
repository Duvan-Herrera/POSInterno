(function (global) {
  const especiales = Object.freeze({
    sinpe:'SINPE Móvil', mixto:'Mixto', dueno:'Dueño', miercoles:'Miércoles',
    sabado:'Sábado', unico:'Único'
  });
  function rotulo(valor) {
    const texto = String(valor ?? '').trim().replace(/_/g,' ');
    const clave = texto.toLocaleLowerCase('es-CR');
    return Object.hasOwn(especiales,clave) ? especiales[clave] :
      texto.charAt(0).toLocaleUpperCase('es-CR') + texto.slice(1);
  }
  function buscarTexto(valor) {
    return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-CR').trim();
  }
  function normalizarBusquedaMenu(valor) {
    return buscarTexto(valor).replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function coincideBusquedaMenu(nombre, consultaNormalizada) {
    const texto = normalizarBusquedaMenu(nombre);
    const conAlias = /\bbuchanans?\b/.test(texto)
      ? texto + ' ' + texto.replace(/\bbuchanans?\b/g, 'bucanas bocanas')
      : texto;
    return consultaNormalizada.split(' ').filter(p => p && p !== 'anos').every(p => conAlias.includes(p));
  }
  const api = { rotulo, buscarTexto, normalizarBusquedaMenu, coincideBusquedaMenu };
  if (typeof module === 'object') module.exports = api;
  else Object.assign(global,api);
})(globalThis);
