// Helpers compartidos (CSP-safe: sin inline). API bajo /api.
window.API = {
  async listar(params = {}) {
    const q = new URLSearchParams(params).toString();
    const r = await fetch('/api/sobras' + (q ? ('?' + q) : ''));
    return r.json();
  },
  async crear(s) {
    const r = await fetch('/api/sobras', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) });
    return r.json();
  },
  async editar(id, s) {
    const r = await fetch('/api/sobras/' + id, { method: 'PUT',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) });
    return r.json();
  },
  async borrar(id) { return fetch('/api/sobras/' + id, { method: 'DELETE' }); },
  async colores() { const r = await fetch('/api/sobras/colores'); return r.json(); },
  async optimizar(body) {
    const r = await fetch('/api/optimizar', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return r.json();
  },
  async logout() { await fetch('/auth/logout', { method: 'POST' }); location.href = '/login'; },
  // Catálogo de colores
  async catalogoColores() { const r = await fetch('/api/colores'); return r.json(); },
  async crearColor(c) {
    const r = await fetch('/api/colores', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) });
    return r.json();
  },
  async borrarColor(id) { return fetch('/api/colores/' + id, { method: 'DELETE' }); },
};

// Rellena un <select> de color con el catálogo. Devuelve cuántos hay.
window.llenarSelectColor = async function (sel, valorActual) {
  const cat = await API.catalogoColores();
  sel.textContent = '';
  if (!cat.length) {
    const o = document.createElement('option'); o.value = '';
    o.textContent = '— crea un color primero —'; sel.appendChild(o);
    return 0;
  }
  cat.forEach((c) => {
    const o = document.createElement('option'); o.value = c.nombre; o.textContent = c.nombre;
    if (valorActual && c.nombre === valorActual) o.selected = true;
    sel.appendChild(o);
  });
  return cat.length;
};

window.toast = function (msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1800);
};

// Lee un formulario de sobra. g = función que devuelve el elemento por id.
window.leerFormSobra = function (g) {
  const refilar = g('por_refilar') && g('por_refilar').checked;
  const num = (id) => parseFloat((g(id) && g(id).value) || '0') || 0;
  const txt = (id) => (g(id) && g(id).value.trim()) || null;
  return {
    color: (g('color').value || '').trim(),
    grosor: parseInt(g('grosor').value, 10),
    largo: num('largo'), ancho: num('ancho'),
    cantidad: parseInt(g('cantidad').value || '1', 10),
    estado: g('estado').value,
    motivo: txt('motivo'),
    por_refilar: !!refilar,
    refilar_izq: refilar ? num('refilar_izq') : 0,
    refilar_der: refilar ? num('refilar_der') : 0,
    refilar_sup: refilar ? num('refilar_sup') : 0,
    refilar_inf: refilar ? num('refilar_inf') : 0,
    nota_estado: txt('nota_estado'),
    ubicacion: txt('ubicacion'),
  };
};

window.validarSobra = function (s) {
  if (!s.color) return 'Falta el color';
  if (!s.grosor) return 'Falta el grosor';
  if (!(s.largo > 0) || !(s.ancho > 0)) return 'Largo y ancho deben ser mayores a 0';
  return null;
};

// Dibuja el plan de corte (SVG sin innerHTML de script). cont = contenedor.
window.dibujarPlan = function (plan, cont) {
  cont.textContent = '';
  if (!plan.ok) {
    const d = document.createElement('div'); d.className = 'result-bad';
    d.textContent = plan.error; cont.appendChild(d); return;
  }
  const head = document.createElement('p'); head.className = 'result-ok';
  head.textContent = '✓ ' + plan.sobras_usadas.length + ' sobra(s) usada(s) · aprovechamiento ' +
    plan.aprovechamiento_pct + '%';
  cont.appendChild(head);

  const NS = 'http://www.w3.org/2000/svg';
  plan.sobras_usadas.forEach((sob) => {
    const piezas = plan.colocaciones.filter((c) => c.sobra_id === sob.sobra_id);
    const restos = plan.restos.filter((r) => r.sobra_id === sob.sobra_id);
    const W = 360, scale = W / sob.largo, H = sob.ancho * scale;
    const block = document.createElement('div'); block.className = 'plan-sobra';
    const cap = document.createElement('div'); cap.className = 'cap';
    cap.textContent = sob.sobra_id + ' · ' + Math.round(sob.largo) + '×' + Math.round(sob.ancho) + ' mm';
    block.appendChild(cap);

    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
    const rect = (cls, x, y, w, h) => {
      const r = document.createElementNS(NS, 'rect'); r.setAttribute('class', cls);
      r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', w); r.setAttribute('height', h);
      svg.appendChild(r);
    };
    const text = (x, y, s, sz) => {
      const t = document.createElementNS(NS, 'text'); t.setAttribute('x', x); t.setAttribute('y', y);
      t.setAttribute('font-size', sz || 11); t.textContent = s; svg.appendChild(t);
    };
    rect('panel', 0, 0, W, H);
    restos.forEach((r) => rect('resto', r.x * scale, r.y * scale, r.largo * scale, r.ancho * scale));
    piezas.forEach((p) => {
      const x = p.x * scale, y = p.y * scale, w = p.w * scale, h = p.h * scale;
      rect('pieza', x, y, w, h);
      text(x + 4, y + 15, p.pieza);
      const t2 = document.createElementNS(NS, 'text'); t2.setAttribute('x', x + 4); t2.setAttribute('y', y + 28);
      t2.setAttribute('font-size', 9); t2.setAttribute('fill', '#9aa3b2');
      t2.textContent = Math.round(p.w) + '×' + Math.round(p.h); svg.appendChild(t2);
    });
    block.appendChild(svg);
    cont.appendChild(block);
  });
};

// Registra el service worker (PWA).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
