const g = (id) => document.getElementById(id);

// ---- Navegación ----
const SECCIONES = ['opt', 'sob', 'tab', 'mat'];
function ver(s) {
  SECCIONES.forEach((x) => {
    g('sec-' + x).classList.toggle('hide', x !== s);
    g('tab-' + x).classList.toggle('active', x === s);
  });
  if (s === 'opt') cargarMaterialesOpt();
  if (s === 'sob') { refrescarMateriales(); cargarInv(); }
  if (s === 'tab') { refrescarMateriales(); cargarTableros(); }
  if (s === 'mat') cargarMateriales();
}
SECCIONES.forEach((x) => g('tab-' + x).addEventListener('click', () => ver(x)));
g('salir').addEventListener('click', () => API.logout());

// Rellena todos los selects de material (registro sobra, tablero, filtros).
async function refrescarMateriales() {
  await llenarSelectMaterial(g('material'), g('material').value);
  await llenarSelectMaterial(g('t-material'), g('t-material').value);
  const mats = window.MATERIALES || [];
  const fm = g('f-material'); fm.innerHTML = '<option value="">Todos</option>';
  mats.forEach((m) => { const o = document.createElement('option'); o.value = m.id; o.textContent = m.nombre; fm.appendChild(o); });
  actualizarVetaHint();
}
// Aviso "el largo es la veta" en el registro de sobra, según el material elegido.
function actualizarVetaHint() {
  const mat = materialPorId(g('material').value);
  g('veta-hint').classList.toggle('hide', !(mat && mat.tiene_veta));
}

// ===== MATERIAL (catálogo) =====
async function cargarMateriales() {
  const mats = await API.materiales();
  const tb = g('m-lista'); tb.textContent = '';
  if (!mats.length) { tb.innerHTML = '<tr><td colspan="4" class="muted">Aún no hay materiales. Crea el primero.</td></tr>'; return; }
  mats.forEach((m) => {
    const tr = document.createElement('tr');
    const t1 = document.createElement('td'); t1.textContent = m.nombre + (m.tiene_veta ? ' 🪵' : '');
    const t2 = document.createElement('td'); t2.textContent = m.precio_m2 != null ? ('$' + Number(m.precio_m2).toFixed(2)) : '—';
    const t3 = document.createElement('td'); t3.textContent = (m.largo && m.ancho) ? (Math.round(m.largo) + '×' + Math.round(m.ancho)) : '—';
    const t4 = document.createElement('td');
    const del = document.createElement('button'); del.className = 'mini danger'; del.textContent = '×';
    del.addEventListener('click', async () => {
      const r = await API.borrarMaterial(m.id);
      if (r.status === 409) { const j = await r.json(); toast(j.error); return; }
      cargarMateriales();
    });
    t4.appendChild(del);
    tr.append(t1, t2, t3, t4); tb.appendChild(tr);
  });
}
g('m-guardar').addEventListener('click', async () => {
  const marca = g('m-marca').value.trim();
  const color = g('m-color').value.trim();
  if (!color) { toast('Falta el color'); return; }
  const body = {
    marca, color, grosor: parseInt(g('m-grosor').value, 10),
    precio_m2: g('m-precio').value === '' ? null : parseFloat(g('m-precio').value),
    largo: g('m-largo').value === '' ? null : parseFloat(g('m-largo').value),
    ancho: g('m-ancho').value === '' ? null : parseFloat(g('m-ancho').value),
    tiene_veta: g('m-veta').checked,
  };
  const r = await API.crearMaterial(body);
  if (r && r.error) { toast(r.error); return; }
  toast('Material agregado ✓');
  ['m-marca', 'm-color', 'm-precio', 'm-largo', 'm-ancho'].forEach((i) => (g(i).value = ''));
  g('m-veta').checked = false;
  cargarMateriales();
});

// ===== SOBRAS =====
g('por_refilar').addEventListener('change', () => {
  g('refilado-box').classList.toggle('hide', !g('por_refilar').checked);
});
g('material').addEventListener('change', actualizarVetaHint);
g('guardar').addEventListener('click', async () => {
  const s = leerFormSobra(g);
  const err = validarSobra(s);
  if (err) { toast(err); return; }
  const r = await API.crear(s);
  if (r && r.error) { toast('Error: ' + r.error); return; }
  toast('Sobra guardada ✓');
  ['largo', 'ancho', 'nota_estado', 'ubicacion'].forEach((i) => (g(i).value = ''));
  cargarInv();
});
g('f-material').addEventListener('change', cargarInv);
g('f-estado').addEventListener('change', cargarInv);

async function cargarInv() {
  const p = {};
  if (g('f-material').value) p.material_id = g('f-material').value;
  if (g('f-estado').value) p.estado = g('f-estado').value;
  const list = await API.listar(p);
  const tb = g('lista'); tb.textContent = '';
  if (!list.length) { tb.innerHTML = '<tr><td colspan="7" class="muted">Sin sobras.</td></tr>'; g('sob-total').textContent = ''; g('sel-all').checked = false; return; }
  let total = 0;
  list.forEach((s) => {
    if (s.costo_total != null) total += Number(s.costo_total);
    const tr = document.createElement('tr');
    const ref = s.por_refilar ? ' (útil ' + Math.round(s.largo_util) + '×' + Math.round(s.ancho_util) + ')' : '';
    const tdc = document.createElement('td');
    const chk = document.createElement('input'); chk.type = 'checkbox'; chk.style.width = 'auto'; chk.className = 'sel'; chk.value = s.id;
    tdc.appendChild(chk);
    const tdcod = document.createElement('td'); tdcod.textContent = s.codigo;
    const td1 = document.createElement('td'); td1.textContent = Math.round(s.largo) + '×' + Math.round(s.ancho) + ' ×' + s.cantidad + ref;
    const td2 = document.createElement('td'); td2.textContent = s.material_nombre;
    const td3 = document.createElement('td'); td3.textContent = fmtMoneda(s.costo_total);
    const td4 = document.createElement('td');
    const b = document.createElement('span'); b.className = 'badge ' + s.estado; b.textContent = s.estado; td4.appendChild(b);
    const td5 = document.createElement('td');
    const del = document.createElement('button'); del.className = 'mini danger'; del.textContent = '×';
    del.addEventListener('click', async () => { await API.borrar(s.id); cargarInv(); });
    td5.appendChild(del);
    tr.append(tdc, tdcod, td1, td2, td3, td4, td5); tb.appendChild(tr);
  });
  g('sob-total').textContent = 'Valor total del inventario de sobras: ' + fmtMoneda(Math.round(total * 100) / 100);
}

// ---- Selección / etiquetas ----
function idsSel(tbodyId) { return [...document.querySelectorAll('#' + tbodyId + ' input.sel:checked')].map((c) => c.value); }
function idsTodos(tbodyId) { return [...document.querySelectorAll('#' + tbodyId + ' input.sel')].map((c) => c.value); }
function abrirEtiquetas(tipo, ids) {
  if (!ids.length) { toast('No hay piezas para etiquetar'); return; }
  window.open('/etiquetas?tipo=' + tipo + '&ids=' + ids.join(','), '_blank');
}
g('sel-all').addEventListener('change', () => {
  document.querySelectorAll('#lista input.sel').forEach((c) => { c.checked = g('sel-all').checked; });
});
g('et-sel').addEventListener('click', () => abrirEtiquetas('sobras', idsSel('lista')));
g('et-ultimas').addEventListener('click', () => {
  const n = Math.max(1, parseInt(g('et-num').value || '20', 10));
  abrirEtiquetas('sobras', idsTodos('lista').slice(0, n));
});
g('t-sel-all').addEventListener('change', () => {
  document.querySelectorAll('#t-lista input.sel').forEach((c) => { c.checked = g('t-sel-all').checked; });
});
g('t-et-sel').addEventListener('click', () => abrirEtiquetas('tableros', idsSel('t-lista')));
g('t-et-ultimas').addEventListener('click', () => {
  const n = Math.max(1, parseInt(g('t-et-num').value || '20', 10));
  abrirEtiquetas('tableros', idsTodos('t-lista').slice(0, n));
});

// ===== TABLEROS =====
// Por defecto las medidas son personalizadas (vacías). La casilla "medida
// completa" las rellena con la estándar del material y las bloquea.
function aplicarCompleta() {
  const mat = materialPorId(g('t-material').value);
  if (g('t-completa').checked) {
    if (mat && mat.largo && mat.ancho) {
      g('t-largo').value = Math.round(mat.largo);
      g('t-ancho').value = Math.round(mat.ancho);
      g('t-largo').readOnly = true; g('t-ancho').readOnly = true;
    } else {
      toast('Ese material no tiene medida estándar definida');
      g('t-completa').checked = false;
      g('t-largo').readOnly = false; g('t-ancho').readOnly = false;
    }
  } else {
    g('t-largo').readOnly = false; g('t-ancho').readOnly = false;
  }
}
g('t-completa').addEventListener('change', () => {
  if (!g('t-completa').checked) { g('t-largo').value = ''; g('t-ancho').value = ''; }
  aplicarCompleta();
});
g('t-material').addEventListener('change', () => { if (g('t-completa').checked) aplicarCompleta(); });
g('t-guardar').addEventListener('click', async () => {
  const material_id = parseInt(g('t-material').value, 10);
  if (!material_id) { toast('Elige un material'); return; }
  const largo = parseFloat(g('t-largo').value), ancho = parseFloat(g('t-ancho').value);
  if (!(largo > 0) || !(ancho > 0)) { toast('Pon el largo y ancho (o marca "medida completa")'); return; }
  const body = {
    material_id, largo, ancho,
    cantidad: parseInt(g('t-cantidad').value || '1', 10),
    estado: g('t-estado').value,
    ubicacion: g('t-ubicacion').value.trim() || null,
    notas: g('t-notas').value.trim() || null,
  };
  const r = await API.crearTablero(body);
  if (r && r.error) { toast('Error: ' + r.error); return; }
  toast('Tablero guardado ✓');
  ['t-ubicacion', 't-notas'].forEach((i) => (g(i).value = ''));
  cargarTableros();
});
async function cargarTableros() {
  const list = await API.tableros();
  const tb = g('t-lista'); tb.textContent = '';
  if (!list.length) { tb.innerHTML = '<tr><td colspan="7" class="muted">Sin tableros.</td></tr>'; g('tab-total').textContent = ''; g('t-sel-all').checked = false; return; }
  let total = 0;
  list.forEach((t) => {
    if (t.costo_total != null) total += Number(t.costo_total);
    const tr = document.createElement('tr');
    const tdc = document.createElement('td');
    const chk = document.createElement('input'); chk.type = 'checkbox'; chk.style.width = 'auto'; chk.className = 'sel'; chk.value = t.id;
    tdc.appendChild(chk);
    const tdcod = document.createElement('td'); tdcod.textContent = t.codigo;
    const td1 = document.createElement('td'); td1.textContent = Math.round(t.largo) + '×' + Math.round(t.ancho);
    const td2 = document.createElement('td'); td2.textContent = t.material_nombre;
    const td3 = document.createElement('td'); td3.textContent = '×' + t.cantidad + (t.estado === 'bloqueada' ? ' 🔒' : '');
    const td4 = document.createElement('td'); td4.textContent = fmtMoneda(t.costo_total);
    const td5 = document.createElement('td');
    const del = document.createElement('button'); del.className = 'mini danger'; del.textContent = '×';
    del.addEventListener('click', async () => { await API.borrarTablero(t.id); cargarTableros(); });
    td5.appendChild(del);
    tr.append(tdc, tdcod, td1, td2, td3, td4, td5); tb.appendChild(tr);
  });
  g('tab-total').textContent = 'Valor total de tableros: ' + fmtMoneda(Math.round(total * 100) / 100);
}

// ===== OPTIMIZAR =====
async function cargarMaterialesOpt() {
  await llenarSelectMaterial(g('o-material'), g('o-material').value);
  contarStock();
}
g('o-material').addEventListener('change', contarStock);
async function contarStock() {
  const id = g('o-material').value;
  aplicarVeta();
  if (!id) { g('o-stock').textContent = ''; return; }
  const disp = await API.listar({ material_id: id, estado: 'disponible' });
  const mat = materialPorId(id);
  let txt = disp.length + ' sobra(s) disponible(s) de ' + (mat ? mat.nombre : '') + '.';
  if (mat && mat.tiene_veta) txt += ' 🪵 Tiene veta: las piezas no rotan.';
  g('o-stock').textContent = txt;
}
// Si el material tiene veta, desactiva y desmarca la casilla "Rota" de cada pieza.
function aplicarVeta() {
  const mat = materialPorId(g('o-material').value);
  const veta = !!(mat && mat.tiene_veta);
  document.querySelectorAll('#piezas tr').forEach((tr) => {
    const chk = tr.querySelectorAll('input')[4];
    if (!chk) return;
    if (veta) { chk.checked = false; chk.disabled = true; } else { chk.disabled = false; }
  });
}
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
  aplicarVeta();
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
  const material_id = parseInt(g('o-material').value, 10);
  if (!material_id) { toast('Elige un material'); return; }
  const piezas = leerPiezas();
  if (!piezas.length) { toast('Añade al menos una pieza con medidas'); return; }
  g('plan').innerHTML = '<p class="muted">Calculando…</p>';
  const plan = await API.optimizar({ material_id, piezas, kerf: parseFloat(g('kerf').value || '4') });
  dibujarPlan(plan, g('plan'));
});

// init
cargarMaterialesOpt();
addPieza('lateral', 800, 250, '2'); addPieza('tapa', 600, 250, '1');
addPieza('base', 600, 250, '1'); addPieza('balda', 570, 250, '3');
