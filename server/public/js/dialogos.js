// Reemplaza alert(), confirm() y prompt() del navegador por un modal propio,
// con el mismo estilo café/coral del resto de la app. Se usa con await:
//   await avisar('mensaje');
//   const ok = await confirmarAccion('¿Seguro?');
//   const texto = await pedirTexto('Escribe algo:', 'valor inicial');

function crearModalDialogoSiNoExiste() {
  if (document.getElementById('modal-dialogo-generico')) return;

  const div = document.createElement('div');
  div.id = 'modal-dialogo-generico';
  div.className = 'modal-fondo';
  div.style.display = 'none';
  div.innerHTML = `
    <div class="modal">
      <p id="dialogo-mensaje" style="font-size:16px; margin-top:0; white-space:pre-line;"></p>
      <input type="text" id="dialogo-input" style="width:100%; margin-bottom:10px; display:none;">
      <div style="display:flex; gap:8px; margin-top:10px;">
        <button class="boton" id="dialogo-boton-si">Aceptar</button>
        <button class="boton secundario" id="dialogo-boton-no" style="display:none;">Cancelar</button>
      </div>
    </div>`;
  document.body.appendChild(div);

  document.getElementById('dialogo-boton-si').onclick = () => {
    const input = document.getElementById('dialogo-input');
    const valor = input.style.display !== 'none' ? input.value : true;
    cerrarModalDialogo();
    if (window._resolverDialogo) window._resolverDialogo(valor);
  };
  document.getElementById('dialogo-boton-no').onclick = () => {
    const input = document.getElementById('dialogo-input');
    const valor = input.style.display !== 'none' ? null : false;
    cerrarModalDialogo();
    if (window._resolverDialogo) window._resolverDialogo(valor);
  };
}

function cerrarModalDialogo() {
  document.getElementById('modal-dialogo-generico').style.display = 'none';
}

function avisar(mensaje) {
  crearModalDialogoSiNoExiste();
  return new Promise((resolve) => {
    window._resolverDialogo = () => resolve();
    document.getElementById('dialogo-mensaje').textContent = mensaje;
    document.getElementById('dialogo-input').style.display = 'none';
    document.getElementById('dialogo-boton-si').textContent = 'Aceptar';
    document.getElementById('dialogo-boton-no').style.display = 'none';
    document.getElementById('modal-dialogo-generico').style.display = 'flex';
  });
}

function confirmarAccion(mensaje, textoSi, textoNo) {
  crearModalDialogoSiNoExiste();
  return new Promise((resolve) => {
    window._resolverDialogo = (valor) => resolve(Boolean(valor));
    document.getElementById('dialogo-mensaje').textContent = mensaje;
    document.getElementById('dialogo-input').style.display = 'none';
    document.getElementById('dialogo-boton-si').textContent = textoSi || 'Sí';
    document.getElementById('dialogo-boton-no').style.display = '';
    document.getElementById('dialogo-boton-no').textContent = textoNo || 'Cancelar';
    document.getElementById('modal-dialogo-generico').style.display = 'flex';
  });
}

function pedirTexto(mensaje, valorInicial) {
  crearModalDialogoSiNoExiste();
  return new Promise((resolve) => {
    window._resolverDialogo = (valor) => resolve(valor);
    document.getElementById('dialogo-mensaje').textContent = mensaje;
    const input = document.getElementById('dialogo-input');
    input.style.display = '';
    input.value = valorInicial || '';
    document.getElementById('dialogo-boton-si').textContent = 'Aceptar';
    document.getElementById('dialogo-boton-no').style.display = '';
    document.getElementById('dialogo-boton-no').textContent = 'Cancelar';
    document.getElementById('modal-dialogo-generico').style.display = 'flex';
    setTimeout(() => input.focus(), 50);
  });
}
