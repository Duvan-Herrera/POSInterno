const API = '/api';

async function apiGet(ruta) {
  const res = await fetch(`${API}${ruta}`);
  if (!res.ok) throw new Error((await res.json()).error || 'Error de red');
  return res.json();
}

async function apiPost(ruta, cuerpo) {
  const res = await fetch(`${API}${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo || {}),
  });
  if (!res.ok) throw new Error((await res.json()).error || 'Error de red');
  return res.json();
}

async function apiPut(ruta, cuerpo) {
  const res = await fetch(`${API}${ruta}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo || {}),
  });
  if (!res.ok) throw new Error((await res.json()).error || 'Error de red');
  return res.json();
}

async function apiDelete(ruta) {
  const res = await fetch(`${API}${ruta}`, { method: 'DELETE' });
  if (!res.ok) throw new Error((await res.json()).error || 'Error de red');
  return res.json();
}

function formatoMoneda(valor) {
  return new Intl.NumberFormat('es-CR', { maximumFractionDigits: 0 }).format(valor);
}
