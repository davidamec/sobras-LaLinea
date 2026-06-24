const g = (id) => document.getElementById(id);
let COLORES = {};

function ver(s) {
  g('sec-opt').classList.toggle('hide', s !== 'opt');
  g('sec-inv').classList.toggle('hide', s !== 'inv');
  g('sec-col').classList.toggle('hide', s !== 'col');
  g('tab-opt').classList.toggle('active', s === 'opt');
  g('tab-inv').classList.toggle('active', s === 'inv');
  g('tab-col').classList.toggle('active', s === 'col');
  if (s === 'inv') { refrescarColores(); cargarInv(); }
  if (s === 'opt') cargarColoresOpt();
  if (s === 'col') cargarColores();
}
g('tab-opt').addEventListener('click', () => ver('opt'));
g('tab-inv').addEventListener('click', () => ver('inv'));
g('tab-col').addEventListener('click', () => ver('col'));
g('salir').addEventListener('click', () => API.logout());

g('estado').addEventListener('change', () => {
  g('motivo-wrap').classList.toggle('hide', g('estado').value === 'disponible');
});
g('por_refilar').addEventListener('change', () => {
  g('refilado-box').classList.toggle('hide', !g('por_refilar').checked);
});

// ---- Inventario ----
g('guardar').addEventListener('click', async () => {
  const s = leerFormSobra(g);
  const err = validarSobra(s);
  if (err) { toast(err); return; }
  const r = await API.crear(s);
  if (r && r.error) { toast('Error: ' + r.error); return; }
  toast('Sobra guardada ✓');
  ['largo', 'ancho', 'nota_estado', 'ubicacion'].forEach((i) => (g(i).value = ''));
  refrescarColores(); cargarInv();
});

// Llena el <select> de color del registro (catálogo) y el filtro f-color.
async function refrescarColores() {
  const n = await llenarSelectColor(g('color'), g('color').value);
  const cat = await API.catalogoColores();
  const fc = g('f-color'); fc.innerHTML = '<option value="">Todos</option>';
  cat.forEach((c) => {
    const o = document.createElement('option'); o.value = c.nombre; o.textContent = c.nombre; fc.appendChild(o);
  });
  return n;
}

async function cargarInv() {
  const p = {};
  if (g('f-color').value) p.color = g('f-color').value;
  if (g('f-estado').value) p.estado = g('f-estado').value;
  const list = await API.listar(p);
  const tb = g('lista'); tb.textContent = '';
  if (!list.length) { tb.innerHTML = '<tr><td colspan="4" class="muted">Sin sobras.</td></tr>'; return; }
  list.forEach((s) => {
    const tr = document.createElement('tr');
    const ref = s.por_refilar ? ' (útil ' + Math.round(s.largo_util) + '×' + Math.round(s.ancho_util) + ')' : '';
    const td1 = document.createElement('td'); td1.textContent = Math.round(s.largo) + '×' + Math.round(s.ancho) + ref;
    const td2 = document.createElement('td'); td2.textContent = s.color + ' · ' + s.grosor + 'mm · x' + s.cantidad;
    const td3 = document.createElement('td');
    const b = document.createElement('span'); b.className = 'badge ' + s.estado; b.textContent = s.estado; td3.appendChild(b);
    const td4 = document.createElement('td');
    const del = document.createElement('button'); del.className = 'mini danger'; del.textContent = '×';
    del.addEventListener('click', async () => { await API.borrar(s.id); cargarInv(); refrescarColores(); });
    td4.appendChild(del);
    tr.append(td1, td2, td3, td4); tb.appendChild(tr);
  });
}
g('f-color').addEventListener('change', cargarInv);
g('f-estado').addEventListener('change', cargarInv);

// ---- Optimizar ----
async function cargarColoresOpt() {
  COLORES = await API.colores();
  const oc = g('o-color'); oc.textContent = '';
  Object.keys(COLORES).forEach((c) => {
    const o = document.createElement('option'); o.value = c; o.textContent = c; oc.appendChild(o);
  });
  syncGrosores();
}
function syncGrosores() {
  const c = g('o-color').value;
  const og = g('o-grosor'); og.textContent = '';
  (COLORES[c] || []).forEach((gr) => {
    const o = document.createElement('option'); o.value = gr; o.textContent = gr + ' mm'; og.appendChild(o);
  });
  contarStock();
}
async function contarStock() {
  const c = g('o-color').value, gr = g('o-grosor').value;
  if (!c || !gr) { g('o-stock').textContent = ''; return; }
  const disp = await API.listar({ color: c, grosor: gr, estado: 'disponible' });
  g('o-stock').textContent = disp.length + ' sobra(s) disponible(s) de ' + c + ' ' + gr +
    'mm (reservadas/bloqueadas no se usan).';
}
g('o-color').addEventListener('change', syncGrosores);
g('o-grosor').addEventListener('change', contarStock);

function addPieza(n = '', l = '', a = '', cant = '1') {
  const tr = document.createElement('tr');
  const mk = (type, val, w) => { const td = document.createElement('td'); const i = document.createElement('input');
    i.type = type; i.value = val; if (w) i.style.width = w; td.appendChild(i); tr.appendChild(td); return i; };
  mk('text', n, '64px').placeholder = 'lateral';
  mk('number', l, '58px'); mk('number', a, '58px'); mk('number', cant, '46px');
  const tdc = document.createElement('td'); tdc.style.textAlign = 'center';
  const chk = document.createElement('input'); chk.type = 'checkbox'; chk.checked = true; chk.style.width = 'auto';
  tdc.appendChild(chk); tr.appendChild(tdc);
  const tdx = document.createElement('td'); const x = document.createElement('button');
  x.className = 'mini danger'; x.textContent = '×'; x.addEventListener('click', () => tr.remove());
  tdx.appendChild(x); tr.appendChild(tdx);
  g('piezas').appendChild(tr);
}
g('add-pieza').addEventListener('click', () => addPieza());

function leerPiezas() {
  return [...document.querySelectorAll('#piezas tr')].map((tr) => {
    const i = tr.querySelectorAll('input');
    return { nombre: i[0].value.trim() || 'pieza', largo: parseFloat(i[1].value),
      ancho: parseFloat(i[2].value), cantidad: parseInt(i[3].value || '1', 10), puede_rotar: i[4].checked };
  }).filter((p) => p.largo > 0 && p.ancho > 0);
}

g('btn-opt').addEventListener('click', async () => {
  const piezas = leerPiezas();
  if (!piezas.length) { toast('Añade al menos una pieza con medidas'); return; }
  const body = { color: g('o-color').value, grosor: parseInt(g('o-grosor').value, 10),
    piezas, kerf: parseFloat(g('kerf').value || '4') };
  g('plan').innerHTML = '<p class="muted">Calculando…</p>';
  const plan = await API.optimizar(body);
  dibujarPlan(plan, g('plan'));
});

// ---- Colores (catálogo) ----
async function cargarColores() {
  const cat = await API.catalogoColores();
  const tb = g('c-lista'); tb.textContent = '';
  if (!cat.length) { tb.innerHTML = '<tr><td colspan="3" class="muted">Aún no hay colores. Crea el primero.</td></tr>'; return; }
  cat.forEach((c) => {
    const tr = document.createElement('tr');
    const t1 = document.createElement('td'); t1.textContent = c.nombre;
    const t2 = document.createElement('td'); t2.textContent = (c.costo != null && c.costo !== '') ? ('$' + c.costo) : '—';
    const t3 = document.createElement('td');
    const del = document.createElement('button'); del.className = 'mini danger'; del.textContent = '×';
    del.addEventListener('click', async () => {
      const r = await API.borrarColor(c.id);
      if (r.status === 409) { const j = await r.json(); toast(j.error); return; }
      cargarColores(); refrescarColores();
    });
    t3.appendChild(del);
    tr.append(t1, t2, t3); tb.appendChild(tr);
  });
}
g('c-guardar').addEventListener('click', async () => {
  const nombre = g('c-nombre').value.trim();
  if (!nombre) { toast('Escribe el nombre del color'); return; }
  const costoRaw = g('c-costo').value;
  const body = { nombre, costo: costoRaw === '' ? null : parseFloat(costoRaw) };
  const r = await API.crearColor(body);
  if (r && r.error) { toast(r.error); return; }
  toast('Color agregado ✓');
  g('c-nombre').value = ''; g('c-costo').value = '';
  cargarColores(); refrescarColores();
});

// init
refrescarColores();
cargarColoresOpt();
addPieza('lateral', 800, 250, '2'); addPieza('tapa', 600, 250, '1');
addPieza('base', 600, 250, '1'); addPieza('balda', 570, 250, '3');
