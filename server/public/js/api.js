const API = '/api';

async function revisarRespuesta(res) {
  if (res.status === 401) {
    window.location.assign('/login.html');
    throw Object.assign(new Error('Debes iniciar sesión'), { estadoHTTP: 401 });
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw Object.assign(new Error(data.error || 'Error de red'), { estadoHTTP: res.status });
  }
  return res.json();
}

async function apiGet(ruta) {
  const res = await fetch(`${API}${ruta}`, { signal: AbortSignal.timeout(8000) });
  return revisarRespuesta(res);
}

async function apiPost(ruta, cuerpo) {
  const res = await fetch(`${API}${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo || {}),
  });
  return revisarRespuesta(res);
}

async function apiPut(ruta, cuerpo) {
  const res = await fetch(`${API}${ruta}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo || {}),
  });
  return revisarRespuesta(res);
}

async function apiDelete(ruta) {
  const res = await fetch(`${API}${ruta}`, { method: 'DELETE' });
  return revisarRespuesta(res);
}

function formatoMoneda(valor) {
  return new Intl.NumberFormat('es-CR', { maximumFractionDigits: 0 }).format(valor);
}
