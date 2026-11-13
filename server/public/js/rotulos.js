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
  const api = { rotulo, buscarTexto };
  if (typeof module === 'object') module.exports = api;
  else Object.assign(global,api);
})(globalThis);
