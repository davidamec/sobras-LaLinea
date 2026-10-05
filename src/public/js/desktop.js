const g = (id) => document.getElementById(id);

// Registro que se está editando en cada formulario (null = creando nuevo).
const editId = { mat: null, sob: null, tab: null, mar: null };

// ---- Navegación ----
const SECCIONES = ['opt', 'inv', 'mat', 'mar', 'mue', 'pro', 'aj'];
let subInv = 'sob'; // sub-pestaña activa dentro de Inventario
let subOpt = 'nuevo'; // sub-pestaña activa dentro de Cortes
function renderSubOpt() {
  g('sub-opt-nuevo-view').classList.toggle('hide', subOpt !== 'nuevo');
  g('sub-opt-colores-view').classList.toggle('hide', subOpt !== 'colores');
  g('sub-opt-ordenes-view').classList.toggle('hide', subOpt !== 'ordenes');
  g('sub-opt-nuevo').classList.toggle('active', subOpt === 'nuevo');
  g('sub-opt-colores').classList.toggle('active', subOpt === 'colores');
  g('sub-opt-ordenes').classList.toggle('active', subOpt === 'ordenes');
  if (subOpt === 'colores') { cargarOcMuebles(); actualizarOcKerf(); }
  if (subOpt === 'ordenes') cargarOrdenes();
}
g('sub-opt-nuevo').addEventListener('click', () => { subOpt = 'nuevo'; renderSubOpt(); });
g('sub-opt-colores').addEventListener('click', () => { subOpt = 'colores'; renderSubOpt(); });
g('sub-opt-ordenes').addEventListener('click', () => { subOpt = 'ordenes'; renderSubOpt(); });
function ver(s) {
  SECCIONES.forEach((x) => {
    g('sec-' + x).classList.toggle('hide', x !== s);
    g('tab-' + x).classList.toggle('active', x === s);
  });
  if (s === 'opt') { cargarMaterialesOpt(); cargarMueblesOpt(); subOpt = 'nuevo'; renderSubOpt(); }
  if (s === 'inv') verInv(subInv);
  if (s === 'mat') { llenarSelectMarca(g('m-marca'), g('m-marca').value); cargarMateriales(); }
  if (s === 'mar') cargarMarcas();
  if (s === 'mue') iniciarMuebles();
  if (s === 'pro') iniciarProyectos(); // desktop-proyectos.js
  if (s === 'aj') cargarAjustes();
}

// Sub-navegación dentro de Inventario: Sobras / Tableros / Costos.
function verInv(sub) {
  subInv = sub;
  ['sob', 'tab', 'res', 'uti', 'cos', 'area'].forEach((x) => {
    g('sec-' + x).classList.toggle('hide', x !== sub);
    g('sub-' + x).classList.toggle('active', x === sub);
  });
  if (sub === 'sob') { refrescarMateriales(); cargarInv(); aplicarModoIngreso(); }
  if (sub === 'tab') { refrescarMateriales(); cargarTableros(); }
  if (sub === 'res') { refrescarMateriales(); cargarSobrasReservadas(); }
  if (sub === 'uti') { refrescarMateriales(); cargarSobrasUtilizadas(); }
  if (sub === 'cos') cargarCostos();
  if (sub === 'area') cargarArea();
}
['sob', 'tab', 'res', 'uti', 'cos', 'area'].forEach((x) => g('sub-' + x).addEventListener('click', () => verInv(x)));

// Sub-navegación dentro de Muebles: Normales / Paramétricos
let subMue = 'normales';
function renderSubMue() {
  g('sub-mue-normales-view').classList.toggle('hide', subMue !== 'normales');
  g('sub-mue-parametricos-view').classList.toggle('hide', subMue !== 'parametricos');
  g('sub-mue-normales').classList.toggle('active', subMue === 'normales');
  g('sub-mue-parametricos').classList.toggle('active', subMue === 'parametricos');
  if (subMue === 'parametricos') cargarParLista();
}
g('sub-mue-normales').addEventListener('click', () => { subMue = 'normales'; renderSubMue(); });
g('sub-mue-parametricos').addEventListener('click', () => { subMue = 'parametricos'; renderSubMue(); });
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
    const t4 = document.createElement('td'); t4.style.whiteSpace = 'nowrap';
    const ed = document.createElement('button'); ed.className = 'mini ghost'; ed.textContent = '✎';
    ed.addEventListener('click', () => editarMaterialForm(m));
    const del = document.createElement('button'); del.className = 'mini danger'; del.textContent = '×';
    del.addEventListener('click', async () => {
      const r = await API.borrarMaterial(m.id);
      if (r.status === 409) { const j = await r.json(); toast(j.error); return; }
      cargarMateriales();
    });
    t4.append(ed, del);
    tr.append(t1, t2, t3, t4); tb.appendChild(tr);
  });
}
async function editarMaterialForm(m) {
  await llenarSelectMarca(g('m-marca'), m.marca_id || '');
  g('m-color').value = m.color || '';
  g('m-grosor').value = m.grosor;
  g('m-precio').value = m.precio_m2 != null ? m.precio_m2 : '';
  g('m-largo').value = m.largo != null ? Math.round(m.largo) : '';
  g('m-ancho').value = m.ancho != null ? Math.round(m.ancho) : '';
  g('m-veta').checked = !!m.tiene_veta;
  editId.mat = m.id;
  g('m-titulo').textContent = 'Editar material';
  g('m-guardar').textContent = 'Guardar cambios';
  g('m-cancelar').classList.remove('hide');
}
function resetMaterialForm() {
  editId.mat = null;
  ['m-color', 'm-precio', 'm-largo', 'm-ancho'].forEach((i) => (g(i).value = ''));
  g('m-veta').checked = false;
  if (g('m-marca').options.length) g('m-marca').selectedIndex = 0;
  g('m-titulo').textContent = 'Nuevo material';
  g('m-guardar').textContent = 'Agregar material';
  g('m-cancelar').classList.add('hide');
}
g('m-cancelar').addEventListener('click', resetMaterialForm);
g('m-guardar').addEventListener('click', async () => {
  const color = g('m-color').value.trim();
  if (!color) { toast('Falta el color'); return; }
  const body = {
    marca_id: g('m-marca').value ? parseInt(g('m-marca').value, 10) : null,
    color, grosor: parseInt(g('m-grosor').value, 10),
    precio_m2: g('m-precio').value === '' ? null : parseFloat(g('m-precio').value),
    largo: g('m-largo').value === '' ? null : parseFloat(g('m-largo').value),
    ancho: g('m-ancho').value === '' ? null : parseFloat(g('m-ancho').value),
    tiene_veta: g('m-veta').checked,
  };
  const r = editId.mat ? await API.editarMaterial(editId.mat, body) : await API.crearMaterial(body);
  if (r && r.error) { toast(r.error); return; }
  toast(editId.mat ? 'Material actualizado ✓' : 'Material agregado ✓');
  resetMaterialForm();
  cargarMateriales();
});

// ===== SOBRAS =====
initRefilado(g);
g('material').addEventListener('change', actualizarVetaHint);
async function editarSobraForm(s) {
  await llenarSelectMaterial(g('material'), s.material_id);
  g('largo').value = Math.round(s.largo);
  g('ancho').value = Math.round(s.ancho);
  g('cantidad').value = s.cantidad;
  g('estado').value = s.estado;
  g('por_refilar').checked = !!s.por_refilar;
  g('refilado-box').classList.toggle('hide', !s.por_refilar);
  g('refilar_izq').value = s.refilar_izq || 0;
  g('refilar_der').value = s.refilar_der || 0;
  g('refilar_sup').value = s.refilar_sup || 0;
  g('refilar_inf').value = s.refilar_inf || 0;
  sincronizarRefilado(g);
  g('nota_estado').value = s.nota_estado || '';
  g('ubicacion').value = s.ubicacion || '';
  actualizarVetaHint();
  editId.sob = s.id;
  g('s-titulo').textContent = 'Editar sobra';
  g('guardar').textContent = 'Guardar cambios';
  g('s-cancelar').classList.remove('hide');
  window.scrollTo(0, 0);
}
function resetSobraForm() {
  editId.sob = null;
  ['largo', 'ancho', 'nota_estado', 'ubicacion'].forEach((i) => (g(i).value = ''));
  g('cantidad').value = 1; g('estado').value = 'disponible';
  g('por_refilar').checked = false; g('refilado-box').classList.add('hide');
  LADOS_REFIL.forEach((id) => (g(id).value = 0)); sincronizarRefilado(g);
  g('s-titulo').textContent = 'Registrar sobra';
  g('guardar').textContent = 'Guardar sobra';
  g('s-cancelar').classList.add('hide');
}
g('s-cancelar').addEventListener('click', resetSobraForm);
g('guardar').addEventListener('click', async () => {
  const s = leerFormSobra(g);
  const err = validarSobra(s);
  if (err) { toast(err); return; }
  // Modo Sesión: la tabla se agrega a la sesión activa (no es edición).
  if (modoIngreso === 'sesion' && !editId.sob) {
    if (!sesionActiva) { toast('Inicia o abre una sesión primero'); return; }
    s.sesion_id = sesionActiva.id;
    const r = await API.crear(s);
    if (r && r.error) { toast('Error: ' + r.error); return; }
    resetSobraForm();
    await refrescarSesionActiva(true);
    g('largo').focus();
    return;
  }
  const r = editId.sob ? await API.editar(editId.sob, s) : await API.crear(s);
  if (r && r.error) { toast('Error: ' + r.error); return; }
  toast(editId.sob ? 'Sobra actualizada ✓' : 'Sobra guardada ✓');
  resetSobraForm();
  cargarInv();
});
g('f-material').addEventListener('change', cargarInv);
g('f-estado').addEventListener('change', cargarInv);
// Filtros avanzados de sobras: buscar con debounce al escribir
let fAvTimer;
['f-codigo', 'f-color'].forEach((id) => g(id).addEventListener('input', () => { clearTimeout(fAvTimer); fAvTimer = setTimeout(cargarInv, 300); }));
['f-largo-min', 'f-largo-max', 'f-ancho-min', 'f-ancho-max'].forEach((id) => g(id).addEventListener('change', cargarInv));

const invState = { list: [], page: 0, porPagina: 20 };

async function cargarInv(resetPage = true) {
  const p = {};
  if (g('f-material').value) p.material_id = g('f-material').value;
  if (g('f-estado').value) p.estado = g('f-estado').value;
  // Filtros avanzados
  const codigo = g('f-codigo').value.trim(); if (codigo) p.codigo = codigo;
  const color = g('f-color').value.trim(); if (color) p.color = color;
  const lmin = g('f-largo-min').value; if (lmin) p.largo_min = lmin;
  const lmax = g('f-largo-max').value; if (lmax) p.largo_max = lmax;
  const amin = g('f-ancho-min').value; if (amin) p.ancho_min = amin;
  const amax = g('f-ancho-max').value; if (amax) p.ancho_max = amax;
  // Las utilizadas no se listan aquí: tienen su propia pestaña (Inventario → Utilizadas).
  invState.list = (await API.listar(p)).filter((s) => s.estado !== 'utilizada');
  if (resetPage) invState.page = 0;
  renderInv();
}

function filaSobra(s) {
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
  const tdf = document.createElement('td'); tdf.textContent = fmtFecha(s.created_at);
  const td5 = document.createElement('td'); td5.style.whiteSpace = 'nowrap';
  const ed = document.createElement('button'); ed.className = 'mini ghost'; ed.textContent = '✎';
  ed.addEventListener('click', () => editarSobraForm(s));
  const del = document.createElement('button'); del.className = 'mini danger'; del.textContent = '×';
  del.addEventListener('click', async () => { await API.borrar(s.id); cargarInv(false); });
  td5.append(ed, del);
  tr.append(tdc, tdcod, td1, td2, td3, td4, tdf, td5);
  return tr;
}

function renderInv() {
  const list = invState.list;
  const tb = g('lista'); tb.textContent = '';
  g('sel-all').checked = false;
  if (!list.length) {
    tb.innerHTML = '<tr><td colspan="8" class="muted">Sin sobras.</td></tr>';
    g('sob-total').textContent = ''; g('sob-pag').textContent = ''; return;
  }
  // Valor total sobre TODO el inventario (no solo la página).
  let total = 0;
  list.forEach((s) => { if (s.costo_total != null) total += Number(s.costo_total); });

  const pp = invState.porPagina;
  const numPags = Math.ceil(list.length / pp);
  if (invState.page >= numPags) invState.page = numPags - 1;
  const ini = invState.page * pp;
  const pagina = list.slice(ini, ini + pp);
  pagina.forEach((s) => tb.appendChild(filaSobra(s)));

  g('sob-total').textContent = 'Valor total del inventario de sobras: ' + fmtMoneda(Math.round(total * 100) / 100);
  renderPag(numPags, list.length, ini, pagina.length);
}

function renderPag(numPags, totalItems, ini, count) {
  const cont = g('sob-pag'); cont.textContent = '';
  if (numPags <= 1) return;
  const prev = document.createElement('button'); prev.className = 'ghost mini'; prev.textContent = '‹ Anterior';
  prev.disabled = invState.page === 0;
  prev.addEventListener('click', () => { if (invState.page > 0) { invState.page--; renderInv(); } });
  const info = document.createElement('span'); info.className = 'muted';
  info.textContent = 'Página ' + (invState.page + 1) + ' de ' + numPags + ' · ' + (ini + 1) + '–' + (ini + count) + ' de ' + totalItems;
  const next = document.createElement('button'); next.className = 'ghost mini'; next.textContent = 'Siguiente ›';
  next.disabled = invState.page >= numPags - 1;
  next.addEventListener('click', () => { if (invState.page < numPags - 1) { invState.page++; renderInv(); } });
  cont.append(prev, info, next);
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
  abrirEtiquetas('sobras', invState.list.slice(0, n).map((s) => String(s.id)));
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
async function editarTableroForm(t) {
  await llenarSelectMaterial(g('t-material'), t.material_id);
  g('t-completa').checked = false;
  g('t-largo').readOnly = false; g('t-ancho').readOnly = false;
  g('t-largo').value = Math.round(t.largo);
  g('t-ancho').value = Math.round(t.ancho);
  g('t-cantidad').value = t.cantidad;
  g('t-estado').value = t.estado;
  g('t-ubicacion').value = t.ubicacion || '';
  g('t-notas').value = t.notas || '';
  editId.tab = t.id;
  g('t-titulo').textContent = 'Editar tablero';
  g('t-guardar').textContent = 'Guardar cambios';
  g('t-cancelar').classList.remove('hide');
  window.scrollTo(0, 0);
}
function resetTableroForm() {
  editId.tab = null;
  ['t-largo', 't-ancho', 't-ubicacion', 't-notas'].forEach((i) => (g(i).value = ''));
  g('t-cantidad').value = 1; g('t-estado').value = 'disponible';
  g('t-completa').checked = false; g('t-largo').readOnly = false; g('t-ancho').readOnly = false;
  g('t-titulo').textContent = 'Registrar tablero';
  g('t-guardar').textContent = 'Guardar tablero';
  g('t-cancelar').classList.add('hide');
}
g('t-cancelar').addEventListener('click', resetTableroForm);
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
  const r = editId.tab ? await API.editarTablero(editId.tab, body) : await API.crearTablero(body);
  if (r && r.error) { toast('Error: ' + r.error); return; }
  toast(editId.tab ? 'Tablero actualizado ✓' : 'Tablero guardado ✓');
  resetTableroForm();
  cargarTableros();
});
// Filtros avanzados de tableros: buscar con debounce
let tFAvTimer;
['t-f-codigo', 't-f-color'].forEach((id) => g(id).addEventListener('input', () => { clearTimeout(tFAvTimer); tFAvTimer = setTimeout(cargarTableros, 300); }));
['t-f-largo-min', 't-f-largo-max', 't-f-ancho-min', 't-f-ancho-max'].forEach((id) => g(id).addEventListener('change', cargarTableros));

async function cargarTableros() {
  const p = {};
  const codigo = g('t-f-codigo').value.trim(); if (codigo) p.codigo = codigo;
  const color = g('t-f-color').value.trim(); if (color) p.color = color;
  const lmin = g('t-f-largo-min').value; if (lmin) p.largo_min = lmin;
  const lmax = g('t-f-largo-max').value; if (lmax) p.largo_max = lmax;
  const amin = g('t-f-ancho-min').value; if (amin) p.ancho_min = amin;
  const amax = g('t-f-ancho-max').value; if (amax) p.ancho_max = amax;
  const list = await API.tableros(p);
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
    const marcaEstado = { bloqueada: ' 🔒', reservada: ' ⏳', utilizada: ' ✅' }[t.estado] || '';
    const td3 = document.createElement('td'); td3.textContent = '×' + t.cantidad + marcaEstado;
    if (marcaEstado) td3.title = t.estado;
    const td4 = document.createElement('td'); td4.textContent = fmtMoneda(t.costo_total);
    const td5 = document.createElement('td'); td5.style.whiteSpace = 'nowrap';
    const ed = document.createElement('button'); ed.className = 'mini ghost'; ed.textContent = '✎';
    ed.addEventListener('click', () => editarTableroForm(t));
    const del = document.createElement('button'); del.className = 'mini danger'; del.textContent = '×';
    del.addEventListener('click', async () => { await API.borrarTablero(t.id); cargarTableros(); });
    td5.append(ed, del);
    tr.append(tdc, tdcod, td1, td2, td3, td4, td5); tb.appendChild(tr);
  });
  g('tab-total').textContent = 'Valor total de tableros: ' + fmtMoneda(Math.round(total * 100) / 100);
}

// ===== OPTIMIZAR =====
async function cargarMaterialesOpt() {
  await llenarSelectMaterial(g('o-material'), g('o-material').value);
  contarStock();
  cargarTablerosOpt();
}
g('o-material').addEventListener('change', () => { contarStock(); cargarTablerosOpt(); });

// Tableros seleccionables para optimización (paso 3)
const tablerosSeleccionados = []; // ids de tableros marcados
async function cargarTablerosOpt() {
  const mid = g('o-material').value;
  const lista = g('o-tableros-lista');
  if (!mid) { lista.innerHTML = '<p class="muted">Selecciona un material para ver los tableros disponibles.</p>'; return; }
  const tableros = await API.tableros({ material_id: mid, estado: 'disponible' });
  if (!tableros.length) { lista.innerHTML = '<p class="muted">No hay tableros disponibles para este material. Se usarán hojas estándar.</p>'; return; }
  lista.textContent = '';
  tableros.forEach((t) => {
    const row = document.createElement('label');
    row.style.cssText = 'display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:4px;cursor:pointer;margin-bottom:2px';
    row.addEventListener('mouseenter', () => row.style.background = 'var(--card-2)');
    row.addEventListener('mouseleave', () => row.style.background = '');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.style.cssText = 'width:auto;flex-shrink:0';
    cb.checked = tablerosSeleccionados.includes(t.id);
    cb.addEventListener('change', () => {
      if (cb.checked) { if (!tablerosSeleccionados.includes(t.id)) tablerosSeleccionados.push(t.id); }
      else { const i = tablerosSeleccionados.indexOf(t.id); if (i >= 0) tablerosSeleccionados.splice(i, 1); }
    });
    const txt = document.createElement('span');
    txt.textContent = t.codigo + ' — ' + t.color + ' ' + t.largo + '×' + t.ancho + 'mm';
    row.append(cb, txt);
    lista.appendChild(row);
  });
}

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
// Si el material tiene veta, se muestra un aviso pero no se fuerza la rotación.
// Cada pieza decide individualmente si rota o no con su propio checkbox.
function aplicarVeta() {
  const mat = materialPorId(g('o-material').value);
  const veta = !!(mat && mat.tiene_veta);
  const hint = document.getElementById('o-veta-hint');
  if (hint) hint.style.display = veta ? '' : 'none';
}
function addPieza(n = '', l = '', a = '', cant = '1') {
  const tr = document.createElement('tr');
  const mk = (type, val, w) => { const td = document.createElement('td'); const i = document.createElement('input');
    i.type = type; i.value = val; if (w) i.style.width = w; td.appendChild(i); tr.appendChild(td); return i; };
  mk('text', n, '64px').placeholder = 'lateral';
  mk('number', l, '58px'); mk('number', a, '58px'); mk('number', cant, '46px');
  const tdc = document.createElement('td'); tdc.style.textAlign = 'center';
  const chk = document.createElement('input'); chk.type = 'checkbox'; chk.checked = true; chk.style.width = 'auto'; chk.title = 'Puede rotar';
  tdc.appendChild(chk); tr.appendChild(tdc);
  const tdx = document.createElement('td'); const x = document.createElement('button');
  x.className = 'mini danger'; x.textContent = '×'; x.addEventListener('click', () => tr.remove());
  tdx.appendChild(x); tr.appendChild(tdx);
  g('piezas').appendChild(tr);
  aplicarVeta();
}
g('add-pieza').addEventListener('click', () => addPieza());
function leerPiezasDe(tbodyId) {
  return [...document.querySelectorAll('#' + tbodyId + ' tr')].map((tr) => {
    const i = tr.querySelectorAll('input');
    return { nombre: i[0].value.trim() || 'pieza', largo: parseFloat(i[1].value),
      ancho: parseFloat(i[2].value), cantidad: parseInt(i[3].value || '1', 10), puede_rotar: i[4].checked };
  }).filter((p) => p.largo > 0 && p.ancho > 0);
}
function leerPiezas() { return leerPiezasDe('piezas'); }

// Color por material (consistente por su posición en el catálogo).
const PALETA_MAT = ['#60a5fa', '#34d399', '#f59e0b', '#f87171', '#a78bfa', '#22d3ee', '#fb7185', '#facc15', '#4ade80', '#94a3b8'];
const PALETA_CANTO = ['#fbbf24', '#34d399', '#f87171', '#60a5fa', '#a78bfa', '#fb7185', '#facc15', '#4ade80', '#22d3ee', '#94a3b8'];
function colorMaterial(id) {
  if (!id) return 'transparent';
  const arr = window.MATERIALES || [];
  const idx = arr.findIndex((m) => String(m.id) === String(id));
  return idx >= 0 ? PALETA_MAT[idx % PALETA_MAT.length] : '#94a3b8';
}
// Referencia de colores → materiales presentes en el editor.
// Fila editable de pieza de mueble. Usa las paletas muePaletaMats y muePaletaCantos
// en vez de inputs abiertos. Para cada canto muestra un dropdown con los cantos de la paleta.
function filaPiezaEditable(tbody, n = '', l = '', a = '', cant = '1', rota = true, cantos = [], materialId = null) {
  const tr = document.createElement('tr');
  const mkText = (val, w, cls) => { const td = document.createElement('td'); const i = document.createElement('input');
    i.type = 'text'; i.value = val; if (w) i.style.width = w; if (cls) i.className = cls; td.appendChild(i); tr.appendChild(td); return i; };
  const mkNum = (val, w, cls, stepper) => {
    const td = document.createElement('td'); const wrap = document.createElement('span'); wrap.className = 'numcell';
    const i = document.createElement('input'); i.type = 'number'; i.value = val; if (w) i.style.width = w; i.className = cls + ' sin-spin';
    wrap.appendChild(i);
    if (stepper) {
      const st = document.createElement('span'); st.className = 'stepper';
      const up = document.createElement('button'); up.type = 'button'; up.className = 'step'; up.textContent = '+';
      up.addEventListener('click', () => { i.value = (parseInt(i.value, 10) || 0) + 1; });
      const dn = document.createElement('button'); dn.type = 'button'; dn.className = 'step'; dn.textContent = '−';
      dn.addEventListener('click', () => { i.value = Math.max(1, (parseInt(i.value, 10) || 1) - 1); });
      st.append(up, dn); wrap.appendChild(st);
    }
    td.appendChild(wrap); tr.appendChild(td); return i;
  };
  const mkColorSel = (cls) => {
    const td = document.createElement('td'); const sel = document.createElement('select');
    sel.className = cls; sel.style.width = '120px'; sel.style.fontSize = '12px';
    const o0 = document.createElement('option'); o0.value = ''; o0.dataset.color = ''; o0.textContent = '—';
    sel.appendChild(o0);
    muePaletaMats.forEach((pm) => {
      const o = document.createElement('option'); o.value = pm.material_id;
      o.textContent = pm.nombre + ' ' + pm.grosor + 'mm';
      o.dataset.color = pm.color_hex;
      if (materialId && String(pm.material_id) === String(materialId)) o.selected = true;
      sel.appendChild(o);
    });
    const aplicarColorMat = (s) => { const o = s.options[s.selectedIndex]; s.style.backgroundColor = (o && o.dataset.color) ? o.dataset.color + '33' : ''; };
    sel.addEventListener('change', () => aplicarColorMat(sel));
    td.appendChild(sel); tr.appendChild(td);
    aplicarColorMat(sel);
    return sel;
  };
  const mkCantoSel = (lado, canto) => {
    const td = document.createElement('td'); td.style.padding = '2px 1px';
    const sel = document.createElement('select');
    sel.className = 'mp-canto'; sel.style.width = '110px'; sel.style.fontSize = '11px';
    sel.dataset.lado = lado;
    const o0 = document.createElement('option'); o0.value = ''; o0.dataset.mm = ''; o0.dataset.color = ''; o0.textContent = '—';
    sel.appendChild(o0);
    muePaletaCantos.forEach((pc, i) => {
      const o = document.createElement('option');
      o.value = pc.nombre + '|' + pc.mm;
      o.textContent = pc.nombre + ' ' + pc.mm + 'mm';
      o.dataset.mm = pc.mm;
      o.dataset.color = pc.color;
      if (canto && canto.filo === pc.nombre && Number(canto.mm) === pc.mm) o.selected = true;
      sel.appendChild(o);
    });
    const aplicarColorCanto = (s) => { const o = s.options[s.selectedIndex]; s.style.backgroundColor = (o && o.dataset.color) ? o.dataset.color + '44' : ''; };
    sel.addEventListener('change', () => aplicarColorCanto(sel));
    td.appendChild(sel); tr.appendChild(td);
    aplicarColorCanto(sel);
    return sel;
  };

  mkText(n, '120px', 'mp-nombre').placeholder = 'pieza';
  mkNum(l, '58px', 'mp-largo'); mkNum(a, '58px', 'mp-ancho'); mkNum(cant, '44px', 'mp-cant', true);

  // Material: dropdown desde la paleta del mueble con color de fondo.
  mkColorSel('mp-material');

  // Rota
  const tdc = document.createElement('td'); tdc.style.textAlign = 'center';
  const chk = document.createElement('input'); chk.type = 'checkbox'; chk.checked = rota !== false; chk.style.width = 'auto'; chk.className = 'mp-rota';
  tdc.appendChild(chk); tr.appendChild(tdc);

  // 4 cantos: dropdowns que referencian muePaletaCantos, orden: sup, inf, izq, der
  const sup = (cantos || []).find((x) => x.lado === 'superior');
  const inf = (cantos || []).find((x) => x.lado === 'inferior');
  const izq = (cantos || []).find((x) => x.lado === 'izquierda');
  const der = (cantos || []).find((x) => x.lado === 'derecha');
  mkCantoSel('superior', sup); mkCantoSel('inferior', inf);
  mkCantoSel('izquierda', izq); mkCantoSel('derecha', der);

  // Botón eliminar
  const tdx = document.createElement('td'); const x = document.createElement('button');
  x.type = 'button'; x.className = 'mini danger'; x.textContent = '×'; x.addEventListener('click', () => { tr.remove(); });
  tdx.appendChild(x); tr.appendChild(tdx);
  tbody.appendChild(tr);
  return tr;
}
// Lee las piezas del editor de muebles con el nuevo formato de dropdowns.
function leerPiezasMueble() {
  return [...document.querySelectorAll('#mue-piezas tr')].map((tr) => {
    const v = (sel) => { const e = tr.querySelector(sel); return e ? e.value.trim() : ''; };
    const cantos = [];
    tr.querySelectorAll('select.mp-canto').forEach((s) => {
      const val = s.value;
      if (!val) return;
      const [filo, mmStr] = val.split('|');
      if (filo) cantos.push({ lado: s.dataset.lado, filo, mm: parseFloat(mmStr) || 1 });
    });
    const selMat = tr.querySelector('select.mp-material');
    return {
      nombre: v('input.mp-nombre') || 'pieza',
      largo: parseFloat(v('input.mp-largo')), ancho: parseFloat(v('input.mp-ancho')),
      cantidad: parseInt(v('input.mp-cant') || '1', 10),
      puede_rotar: (tr.querySelector('input.mp-rota') || {}).checked !== false,
      material_id: (selMat && selMat.value) ? parseInt(selMat.value, 10) : null,
      cantos,
    };
  }).filter((p) => p.largo > 0 && p.ancho > 0);
}
g('btn-opt').addEventListener('click', async () => {
  const material_id = parseInt(g('o-material').value, 10);
  if (!material_id) { toast('Elige un material'); return; }
  window.CANTOS_OPT = {}; // nombre de pieza -> cantos, para dibujar los filos en el plan
  const deMuebles = [];
  mueblesCargados.forEach((c) => {
    const cantMueble = c.cantidad || 1;
    const nombreBase = c.nombre.replace(/ ×\d+$/, ''); // quitar " ×N" del nombre mostrado
    for (let copia = 1; copia <= cantMueble; copia++) {
      const sufijo = cantMueble > 1 ? ' ' + copia + '/' + cantMueble : '';
      c.piezas.forEach((p) => {
        const nombre = nombreBase + sufijo + '·' + p.nombre;
        deMuebles.push({ nombre, largo: p.largo, ancho: p.ancho,
          cantidad: p.cantidad, puede_rotar: p.puede_rotar !== false });
        if (p.cantos && p.cantos.length) window.CANTOS_OPT[nombre] = p.cantos;
      });
    }
  });
  const piezas = [...deMuebles, ...leerPiezas()];
  if (!piezas.length) { toast('Carga un mueble o añade piezas sueltas'); return; }

  // Progreso: barra animada + consola + botón cancelar.
  const cont = g('plan'); cont.innerHTML = '';
  const prog = document.createElement('div'); prog.className = 'opt-prog';
  const bar = document.createElement('div'); bar.className = 'bar'; bar.innerHTML = '<div class="bar-fill"></div>';
  const log = document.createElement('div'); log.className = 'opt-log';
  // Botón cancelar
  const btnCancel = document.createElement('button');
  btnCancel.textContent = '✕ Cancelar';
  btnCancel.className = 'ghost';
  btnCancel.style.cssText = 'margin-top:6px;font-size:12px';
  prog.append(bar, log, btnCancel); cont.appendChild(prog);
  const planDiv = document.createElement('div'); cont.appendChild(planDiv);

  let cancelado = false;
  const ctrl = new AbortController();
  btnCancel.addEventListener('click', () => { cancelado = true; ctrl.abort(); });

  const t0 = performance.now();
  const seg = () => ((performance.now() - t0) / 1000).toFixed(1);
  const linea = (msg, cls) => {
    const d = document.createElement('div'); if (cls) d.className = cls;
    d.textContent = seg() + 's · ' + msg; log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
  };
  const totalPiezas = piezas.reduce((a, p) => a + (p.cantidad || 1), 0);
  const mat = materialPorId(material_id);
  linea('Material: ' + (mat ? mat.nombre : material_id));
  linea(piezas.length + ' tipo(s) de pieza · ' + totalPiezas + ' pieza(s) en total');
  const estado = linea('optimizando…');
  const tick = setInterval(() => { estado.textContent = seg() + 's · optimizando…'; }, 150);

  let plan;
  try {
    const optParams = { material_id, piezas, kerf: window.KERF_REFILADO };
    if (tablerosSeleccionados.length) optParams.tableros_ids = tablerosSeleccionados;
    plan = await API.optimizar(optParams, ctrl.signal);
  } catch (e) {
    if (cancelado || e.name === 'AbortError') {
      clearInterval(tick); bar.remove(); btnCancel.remove();
      linea('cancelado por el usuario', 'err');
    } else {
      clearInterval(tick); bar.remove(); btnCancel.remove();
      linea('error de conexión', 'err');
    }
    return;
  }
  clearInterval(tick); bar.remove(); btnCancel.remove();
  if (plan.ok) {
    if (plan.motor) linea('Motor: ' + plan.motor);
    if (plan.candidatas != null) {
      linea('Sobras consideradas: ' + plan.candidatas + ' de ' + plan.sobras_totales +
        ' (' + plan.modo_seleccion + ')');
    }
    // Log de intentos iterativos
    if (plan.intentos && plan.intentos.length > 1) {
      plan.intentos.forEach((it) => {
        if (it.ok) {
          linea('  ' + it.etiqueta + ' → aprov ' + it.aprov + '% · usó ' + it.usadas + ' sobra(s)', 'ok');
        } else {
          linea('  ' + it.etiqueta + ' → ' + (it.motivo || 'falló'), 'muted');
        }
      });
      linea('  ✓ mejor: ' + plan.aprovechamiento_pct + '% con ' + plan.sobras_usadas.length + ' sobra(s)');
    }
    linea('✓ listo en ' + seg() + 's · ' + plan.sobras_usadas.length +
      ' sobra(s) usada(s) · aprovechamiento ' + plan.aprovechamiento_pct + '%', 'ok');
  } else {
    const matLabel = mat ? (mat.nombre || 'Material #' + material_id) + ' · ' + (mat.color || '') + ' · ' + (mat.grosor || '') + 'mm' : 'Material #' + material_id;
    linea('✗ ' + matLabel + ': ' + (plan.error || 'sin solución'), 'err');
  }
  dibujarPlan(plan, planDiv);
  // Guardar el plan actual para poder generar orden
  window.planActual = { plan, material_id, mat };
  if (plan.ok) {
    // Resumen de piezas a cortar y sobras resultantes
    const resumen = document.createElement('div');
    resumen.style.cssText = 'margin-top:12px;background:var(--card-2);border:1px solid var(--line);border-radius:var(--r-sm);padding:10px 14px;font-size:13px';
    let html = '<h4 style="margin:0 0 6px">📋 Resumen previo a la orden</h4>';
    // Piezas a cortar (entrada)
    const piezasUnicas = {};
    plan.colocaciones.forEach((c) => {
      const key = c.pieza + '|' + Math.round(c.w) + '×' + Math.round(c.h);
      piezasUnicas[key] = (piezasUnicas[key] || 0) + 1;
    });
    html += '<p style="margin:6px 0 4px;color:var(--muted)"><b>🔹 Piezas a cortar:</b></p><div style="margin-left:8px">';
    Object.entries(piezasUnicas).forEach(([key, n]) => {
      const [nombre, medidas] = key.split('|');
      html += '<div>• ' + nombre + ' — ' + medidas + ' mm ×' + n + '</div>';
    });
    html += '</div>';
    // Sobras resultantes (restos)
    if (plan.restos && plan.restos.length) {
      const restosUnicos = {};
      plan.restos.forEach((r) => {
        const key = Math.round(r.largo) + '×' + Math.round(r.ancho);
        restosUnicos[key] = (restosUnicos[key] || 0) + 1;
      });
      html += '<p style="margin:8px 0 4px;color:var(--muted)"><b>🔸 Sobras resultantes del corte:</b></p><div style="margin-left:8px">';
      Object.entries(restosUnicos).filter(([key]) => !key.startsWith('0×') && !key.endsWith('×0')).forEach(([key, n]) => {
        // Filtrar restos demasiado chicos (menos de 50mm en cualquier lado)
        const [l, a] = key.split('×').map(Number);
        if (l < 30 || a < 30) return;
        html += '<div>• ' + key + ' mm ×' + n + '</div>';
      });
      html += '</div>';
    }
    resumen.innerHTML = html;
    cont.appendChild(resumen);

    const btnGuardar = document.createElement('button');
    btnGuardar.textContent = '💾 Guardar orden de corte';
    btnGuardar.style.cssText = 'margin-top:8px;width:100%';
    btnGuardar.addEventListener('click', () => guardarOrdenCorte());
    cont.appendChild(btnGuardar);
  }
});

// ===== MARCAS =====
let marcaSel = null; // marca cuyos precios se muestran

async function cargarMarcas() {
  const marcas = await API.marcas();
  const tb = g('mar-lista'); tb.textContent = '';
  if (!marcas.length) {
    tb.innerHTML = '<tr><td colspan="3" class="muted">Aún no hay marcas. Crea la primera.</td></tr>';
    g('mar-precios').classList.add('hide'); marcaSel = null; return;
  }
  marcas.forEach((m) => {
    const tr = document.createElement('tr');
    const t1 = document.createElement('td'); t1.textContent = m.nombre;
    const t2 = document.createElement('td');
    t2.textContent = m.precios.length ? (m.precios.length + ' lugar(es)') : '—';
    t2.style.cursor = 'pointer'; t2.style.textDecoration = 'underline';
    t2.addEventListener('click', () => mostrarPrecios(m));
    const t3 = document.createElement('td'); t3.style.whiteSpace = 'nowrap';
    const ed = document.createElement('button'); ed.className = 'mini ghost'; ed.textContent = '✎';
    ed.addEventListener('click', () => editarMarcaForm(m));
    const del = document.createElement('button'); del.className = 'mini danger'; del.textContent = '×';
    del.addEventListener('click', async () => {
      const r = await API.borrarMarca(m.id);
      if (r.status === 409) { const j = await r.json(); toast(j.error); return; }
      cargarMarcas();
    });
    t3.append(ed, del);
    tr.append(t1, t2, t3); tb.appendChild(tr);
  });
  // Refrescar panel de precios si hay una marca seleccionada.
  if (marcaSel) {
    const actual = marcas.find((x) => x.id === marcaSel.id);
    if (actual) mostrarPrecios(actual); else { g('mar-precios').classList.add('hide'); marcaSel = null; }
  }
}
function mostrarPrecios(m) {
  marcaSel = m;
  g('mar-precios').classList.remove('hide');
  g('mar-precios-tit').textContent = 'Precios de ' + m.nombre;
  const tb = g('mar-precios-lista'); tb.textContent = '';
  if (!m.precios.length) {
    tb.innerHTML = '<tr><td colspan="3" class="muted">Sin lugares aún.</td></tr>';
  } else {
    m.precios.forEach((p) => {
      const tr = document.createElement('tr');
      const t1 = document.createElement('td'); t1.textContent = p.lugar;
      const t2 = document.createElement('td'); t2.textContent = fmtMoneda(p.precio);
      const t3 = document.createElement('td');
      const del = document.createElement('button'); del.className = 'mini danger'; del.textContent = '×';
      del.addEventListener('click', async () => { await API.borrarPrecioMarca(p.id); cargarMarcas(); });
      t3.appendChild(del);
      tr.append(t1, t2, t3); tb.appendChild(tr);
    });
  }
}
function editarMarcaForm(m) {
  g('mar-nombre').value = m.nombre;
  g('mar-notas').value = m.notas || '';
  editId.mar = m.id;
  g('mar-titulo').textContent = 'Editar marca';
  g('mar-guardar').textContent = 'Guardar cambios';
  g('mar-cancelar').classList.remove('hide');
}
function resetMarcaForm() {
  editId.mar = null;
  g('mar-nombre').value = ''; g('mar-notas').value = '';
  g('mar-titulo').textContent = 'Nueva marca';
  g('mar-guardar').textContent = 'Agregar marca';
  g('mar-cancelar').classList.add('hide');
}
g('mar-cancelar').addEventListener('click', resetMarcaForm);
g('mar-guardar').addEventListener('click', async () => {
  const nombre = g('mar-nombre').value.trim();
  if (!nombre) { toast('Falta el nombre de la marca'); return; }
  const body = { nombre, notas: g('mar-notas').value.trim() || null };
  const r = editId.mar ? await API.editarMarca(editId.mar, body) : await API.crearMarca(body);
  if (r && r.error) { toast(r.error); return; }
  toast(editId.mar ? 'Marca actualizada ✓' : 'Marca agregada ✓');
  resetMarcaForm();
  cargarMarcas();
});
g('mp-guardar').addEventListener('click', async () => {
  if (!marcaSel) { toast('Selecciona una marca primero'); return; }
  const lugar = g('mp-lugar').value.trim();
  if (!lugar) { toast('Falta el lugar/proveedor'); return; }
  const precio = g('mp-precio').value === '' ? null : parseFloat(g('mp-precio').value);
  const r = await API.crearPrecioMarca(marcaSel.id, { lugar, precio });
  if (r && r.error) { toast(r.error); return; }
  g('mp-lugar').value = ''; g('mp-precio').value = '';
  cargarMarcas();
});

// ===== AJUSTES (parámetros globales) =====
function actualizarKerfNota() {
  const el = g('o-kerf-nota');
  if (el) el.textContent = 'Ancho de sierra: ' + window.KERF_REFILADO + ' mm · cámbialo en Ajustes';
}
async function cargarAjustes() {
  await (window.KERF_LISTO || Promise.resolve());
  g('cfg-kerf').value = window.KERF_REFILADO;
  try {
    const c = await API.config();
    g('cfg-recorte').checked = !!c.recorte_activo;
    g('cfg-recorte-max').value = c.recorte_max != null ? c.recorte_max : 60;
    g('cfg-recorte-box').classList.toggle('hide', !c.recorte_activo);
    g('cfg-timeout').value = c.timeout_s != null ? c.timeout_s : 30;
    g('cfg-estrategia').value = c.estrategia_opt || 'compacto';
    g('cfg-etiq-hoja').value = c.etiquetas_por_hoja != null ? c.etiquetas_por_hoja : 36;
    g('cfg-etiq-ancho').value = c.etiqueta_ancho_mm != null ? c.etiqueta_ancho_mm : 40;
    g('cfg-etiq-alto').value = c.etiqueta_alto_mm != null ? c.etiqueta_alto_mm : 30;
    g('cfg-orient').value = c.hoja_orientacion || 'vertical';
    g('cfg-tamano').value = c.hoja_tamano || 'A4';
  } catch (e) { /* sin conexión */ }
  renderPreviewHoja();
}

// Vista previa de la hoja A4: dibuja N etiquetas del tamaño dado para ver si entran.
function renderPreviewHoja() {
  const cont = g('preview-hoja'); if (!cont) return;
  const w = parseFloat(g('cfg-etiq-ancho').value) || 40;
  const h = parseFloat(g('cfg-etiq-alto').value) || 30;
  const n = Math.max(0, parseInt(g('cfg-etiq-hoja').value, 10) || 0);
  const horiz = g('cfg-orient').value === 'horizontal';
  const base = g('cfg-tamano').value === 'A5' ? [148, 210] : [210, 297];
  const A4W = horiz ? base[1] : base[0], A4H = horiz ? base[0] : base[1];
  const MARGEN = 6, GAP = 2, s = 300 / 297; // escala fija para que A5 se vea más pequeña que A4
  cont.textContent = '';
  const hoja = document.createElement('div');
  Object.assign(hoja.style, { position: 'relative', width: (A4W * s) + 'px', height: (A4H * s) + 'px',
    background: '#e9eaee', border: '2px solid #f87171', boxSizing: 'border-box', padding: (MARGEN * s) + 'px', overflow: 'visible' });
  const wrap = document.createElement('div');
  Object.assign(wrap.style, { display: 'flex', flexWrap: 'wrap', gap: (GAP * s) + 'px', alignContent: 'flex-start' });
  // Geometría para detectar las que se salen (en rojo).
  const usableW = A4W - 2 * MARGEN, usableH = A4H - 2 * MARGEN;
  const cols = Math.max(1, Math.floor((usableW + GAP) / (w + GAP)));
  const anchoNoCabe = w > usableW;
  let fueraN = 0;
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const fuera = anchoNoCabe || (row * (h + GAP) + h > usableH + 0.01);
    if (fuera) fueraN++;
    const lbl = document.createElement('div');
    Object.assign(lbl.style, { width: (w * s) + 'px', height: (h * s) + 'px',
      background: fuera ? '#fca5a5' : '#fff', border: '0.5px solid ' + (fuera ? '#dc2626' : '#333'),
      boxSizing: 'border-box', fontSize: '8px', color: fuera ? '#7f1d1d' : '#9aa3b2',
      display: 'flex', alignItems: 'center', justifyContent: 'center' });
    lbl.textContent = (i + 1);
    wrap.appendChild(lbl);
  }
  hoja.appendChild(wrap); cont.appendChild(hoja);
  const nota = document.createElement('p'); nota.className = 'muted'; nota.style.marginTop = '8px';
  nota.textContent = fueraN > 0 ? ('⚠ ' + fueraN + ' etiqueta(s) en rojo no entran en una hoja.') : '✓ Entran todas en una hoja.';
  nota.style.color = fueraN > 0 ? '#f87171' : '#34d399';
  cont.appendChild(nota);
}
['cfg-etiq-ancho', 'cfg-etiq-alto', 'cfg-etiq-hoja'].forEach((id) => {
  g(id).addEventListener('input', renderPreviewHoja);
});
g('cfg-orient').addEventListener('change', async () => {
  renderPreviewHoja();
  try { await API.guardarConfig({ hoja_orientacion: g('cfg-orient').value }); toast('Orientación: ' + g('cfg-orient').value + ' ✓'); } catch (e) {}
});
g('cfg-tamano').addEventListener('change', async () => {
  renderPreviewHoja();
  try { await API.guardarConfig({ hoja_tamano: g('cfg-tamano').value }); toast('Tamaño de hoja: ' + g('cfg-tamano').value + ' ✓'); } catch (e) {}
});
g('cfg-etiq-hoja').addEventListener('change', async () => {
  const v = parseInt(g('cfg-etiq-hoja').value, 10);
  if (!(v >= 1)) return;
  try { await API.guardarConfig({ etiquetas_por_hoja: v }); toast('Etiquetas por hoja: ' + v + ' ✓'); } catch (e) {}
});
g('cfg-etiq-ancho').addEventListener('change', async () => {
  const v = parseFloat(g('cfg-etiq-ancho').value);
  if (!(v >= 5)) return;
  try { await API.guardarConfig({ etiqueta_ancho_mm: v }); toast('Ancho de etiqueta: ' + v + ' mm ✓'); } catch (e) {}
});
g('cfg-etiq-alto').addEventListener('change', async () => {
  const v = parseFloat(g('cfg-etiq-alto').value);
  if (!(v >= 5)) return;
  try { await API.guardarConfig({ etiqueta_alto_mm: v }); toast('Alto de etiqueta: ' + v + ' mm ✓'); } catch (e) {}
});
g('cfg-timeout').addEventListener('change', async () => {
  const v = parseFloat(g('cfg-timeout').value);
  if (!(v >= 5)) { toast('Mínimo 5 s'); return; }
  try { await API.guardarConfig({ timeout_s: v }); toast('Tiempo máximo: ' + v + ' s ✓'); }
  catch (e) { toast('No se pudo guardar'); }
});
g('cfg-recorte').addEventListener('change', async () => {
  const activo = g('cfg-recorte').checked;
  g('cfg-recorte-box').classList.toggle('hide', !activo);
  try { await API.guardarConfig({ recorte_activo: activo }); toast('Recorte ' + (activo ? 'activado' : 'desactivado') + ' ✓'); }
  catch (e) { toast('No se pudo guardar'); }
});
g('cfg-recorte-max').addEventListener('change', async () => {
  const v = parseInt(g('cfg-recorte-max').value, 10);
  if (!(v >= 1)) { toast('Número inválido'); return; }
  try { await API.guardarConfig({ recorte_max: v }); toast('Máximo de candidatas: ' + v + ' ✓'); }
  catch (e) { toast('No se pudo guardar'); }
});
g('cfg-estrategia').addEventListener('change', async () => {
  const v = g('cfg-estrategia').value;
  try { await API.guardarConfig({ estrategia_opt: v }); toast('Estrategia: ' + v + ' ✓'); }
  catch (e) { toast('No se pudo guardar'); }
});
g('cfg-kerf').addEventListener('change', async () => {
  const v = parseFloat(g('cfg-kerf').value);
  if (!(v >= 0)) { toast('Ancho de sierra inválido'); return; }
  window.KERF_REFILADO = v;
  actualizarKerfNota();
  if (g('por_refilar').checked) actualizarRefilUtil(g);
  try { await API.guardarConfig({ kerf_mm: v }); toast('Ancho de sierra global: ' + v + ' mm ✓'); }
  catch (e) { toast('No se pudo guardar el ancho de sierra'); }
});
// Mostrar el valor global en la nota del optimizador al iniciar.
(async () => { await (window.KERF_LISTO || Promise.resolve()); actualizarKerfNota(); })();

// ===== MUEBLES =====
let muebleEditId = null;
  let mueFotoData = null; // foto del mueble en edición (base64 o nombre de archivo)
let parEditId = null; // mueble paramétrico en edición
  let parFotoData = null; // foto del paramétrico en edición
const mueblesCargados = []; // en el optimizador: [{ nombre, cantidad, piezas:[...] }]
// Paletas a nivel mueble (se guardan en mueble.datos)
let muePaletaMats = [];   // [{material_id, nombre, color_hex, grosor}]
let muePaletaCantos = []; // [{nombre, mm, color}]

// ==== GESTIÓN DE PALETAS DEL MUEBLE (modal desplegable) ====

// Toggle del panel desplegable (acordeón nativo <details>)
g('mue-acordeon').addEventListener('toggle', () => {
  if (g('mue-acordeon').open) cargarPaletaMatSel();
});

// Actualiza el texto del summary del acordeón con chips resumen
function renderChipsResumen() {
  const sum = g('mue-acordeon-chips'); if (!sum) return;
  sum.textContent = '';
  if (!muePaletaMats.length && !muePaletaCantos.length) { sum.textContent = '— sin configurar'; renderLeyenda(); return; }
  const parts = [];
  if (muePaletaMats.length) parts.push(muePaletaMats.length + ' material(es)');
  if (muePaletaCantos.length) parts.push(muePaletaCantos.length + ' canto(s)');
  sum.textContent = ' — ' + parts.join(', ');
  renderLeyenda();
}

// Dibuja los chips de materiales DENTRO del acordeón
function renderPaletaMats() {
  const cont = g('mue-paleta-mats'); cont.textContent = '';
  if (!muePaletaMats.length) { cont.innerHTML = '<span class="muted">Ninguno aún.</span>'; renderChipsResumen(); return; }
  muePaletaMats.forEach((pm, idx) => {
    const chip = document.createElement('span');
    chip.style.cssText = 'display:inline-flex;align-items:center;gap:6px;background:#1a1f2a;border:1px solid #2a2f3a;border-radius:6px;padding:4px 10px;margin:2px 4px 2px 0';
    const sw = document.createElement('span');
    sw.style.cssText = 'display:inline-block;width:14px;height:14px;border-radius:3px;background:' + pm.color_hex;
    chip.append(sw, document.createTextNode(pm.nombre + ' ' + pm.grosor + 'mm'));
    const x = document.createElement('button'); x.type = 'button'; x.className = 'mini danger'; x.textContent = '×';
    x.addEventListener('click', () => { muePaletaMats.splice(idx, 1); renderPaletaMats(); renderChipsResumen(); refrescarDropdownsPiezas(); });
    chip.appendChild(x); cont.appendChild(chip);
  });
  renderChipsResumen();
}

// Dibuja los chips de cantos DENTRO del acordeón
function renderPaletaCantos() {
  const cont = g('mue-paleta-cantos'); cont.textContent = '';
  if (!muePaletaCantos.length) { cont.innerHTML = '<span class="muted">Ninguno aún.</span>'; renderChipsResumen(); return; }
  muePaletaCantos.forEach((pc, idx) => {
    const chip = document.createElement('span');
    chip.style.cssText = 'display:inline-flex;align-items:center;gap:6px;background:#1a1f2a;border:1px solid ' + pc.color + ';border-radius:6px;padding:4px 10px;margin:2px 4px 2px 0';
    const sw = document.createElement('span');
    sw.style.cssText = 'display:inline-block;width:14px;height:14px;border-radius:3px;background:' + pc.color;
    chip.append(sw, document.createTextNode(pc.nombre + ' ' + pc.mm + 'mm'));
    const x = document.createElement('button'); x.type = 'button'; x.className = 'mini danger'; x.textContent = '×';
    x.addEventListener('click', () => { muePaletaCantos.splice(idx, 1); renderPaletaCantos(); renderChipsResumen(); refrescarDropdownsPiezas(); });
    chip.appendChild(x); cont.appendChild(chip);
  });
  renderChipsResumen();
}

// Recarga los dropdowns de todas las piezas ante cambios en la paleta
function refrescarDropdownsPiezas() {
  document.querySelectorAll('#mue-piezas select.mp-material').forEach((sel) => {
    const curVal = sel.value;
    sel.innerHTML = '<option value="">—</option>';
    muePaletaMats.forEach((pm) => {
      const o = document.createElement('option'); o.value = pm.material_id;
      o.textContent = pm.nombre + ' ' + pm.grosor + 'mm'; o.dataset.color = pm.color_hex;
      if (String(pm.material_id) === curVal) o.selected = true;
      sel.appendChild(o);
    });
    // Re-aplicar color de fondo despues de reconstruir
    const o = sel.options[sel.selectedIndex];
    sel.style.backgroundColor = (o && o.dataset.color) ? o.dataset.color + '33' : '';
  });
  document.querySelectorAll('#mue-piezas select.mp-canto').forEach((sel) => {
    const lado = sel.dataset.lado;
    const curVal = sel.value;
    sel.innerHTML = '<option value="">—</option>';
    muePaletaCantos.forEach((pc) => {
      const val = pc.nombre + '|' + pc.mm;
      const o = document.createElement('option'); o.value = val;
      o.textContent = pc.nombre + ' ' + pc.mm + 'mm'; o.dataset.mm = pc.mm; o.dataset.color = pc.color;
      if (val === curVal) o.selected = true;
      sel.appendChild(o);
    });
    // Re-aplicar color de fondo despues de reconstruir
    const o2 = sel.options[sel.selectedIndex];
    sel.style.backgroundColor = (o2 && o2.dataset.color) ? o2.dataset.color + '44' : '';
  });
}

// Carga el selector de materiales disponibles para añadir a la paleta.
function cargarPaletaMatSel() {
  const sel = g('mue-paleta-mat-sel');
  sel.innerHTML = '<option value="">— Añadir material al mueble —</option>';
  (window.MATERIALES || []).forEach((m) => {
    const o = document.createElement('option'); o.value = m.id;
    o.textContent = (m.marca || '') + ' ' + m.color + ' ' + m.grosor + 'mm';
    sel.appendChild(o);
  });
}

g('mue-paleta-mat-add').addEventListener('click', () => {
  const sel = g('mue-paleta-mat-sel'); const id = sel.value;
  if (!id) return;
  const m = (window.MATERIALES || []).find((x) => String(x.id) === String(id));
  if (!m) return;
  if (muePaletaMats.some((pm) => String(pm.material_id) === String(id))) { toast('Ese material ya está en la paleta'); return; }
  const idx = muePaletaMats.length;
  muePaletaMats.push({ material_id: Number(id), nombre: (m.marca || '') + ' ' + m.color, color_hex: PALETA_MAT[idx % PALETA_MAT.length], grosor: m.grosor });
  renderPaletaMats(); renderChipsResumen(); refrescarDropdownsPiezas();
  sel.value = '';
});

g('mue-canto-add').addEventListener('click', () => {
  const nombre = g('mue-canto-nombre').value.trim();
  if (!nombre) { toast('Falta el nombre del canto'); return; }
  const mm = parseFloat(g('mue-canto-mm').value) || 1;
  const color = g('mue-canto-color').value;
  if (muePaletaCantos.some((pc) => pc.nombre === nombre && pc.mm === mm)) { toast('Ese canto ya está en la paleta'); return; }
  muePaletaCantos.push({ nombre, mm, color });
  renderPaletaCantos(); renderChipsResumen(); refrescarDropdownsPiezas();
  g('mue-canto-nombre').value = ''; g('mue-canto-mm').value = '1'; g('mue-canto-color').value = '#ffffff';
});

// Leyenda SIEMPRE visible (fuera del acordeón)
function renderLeyenda() {
  const cont = g('mue-leyenda'); if (!cont) return;
  cont.innerHTML = '<span class="muted">Leyenda:</span> ';
  if (!muePaletaMats.length && !muePaletaCantos.length) {
    cont.innerHTML += '<span class="muted">— agrega materiales y cantos en ⚙️</span>';
    return;
  }
  muePaletaMats.forEach((pm) => {
    const sp = document.createElement('span');
    sp.style.cssText = 'display:inline-flex;align-items:center;gap:3px;margin-right:8px;font-size:12px';
    const sw = document.createElement('span');
    sw.style.cssText = 'display:inline-block;width:10px;height:10px;border-radius:2px;background:' + pm.color_hex;
    sp.append(sw, document.createTextNode(pm.nombre + ' ' + pm.grosor + 'mm'));
    cont.appendChild(sp);
  });
  if (muePaletaCantos.length) {
    const sep = document.createElement('span'); sep.textContent = '| '; sep.style.color = '#555'; sep.style.marginRight = '4px'; cont.appendChild(sep);
    muePaletaCantos.forEach((pc) => {
      const sp = document.createElement('span');
      sp.style.cssText = 'display:inline-flex;align-items:center;gap:3px;margin-right:8px;font-size:12px';
      const sw = document.createElement('span');
      sw.style.cssText = 'display:inline-block;width:10px;height:10px;border-radius:2px;background:' + pc.color;
      sp.append(sw, document.createTextNode(pc.nombre + ' ' + pc.mm + 'mm'));
      cont.appendChild(sp);
    });
  }
}

// ==== FIN PALETAS ====

// --- Cargador en el panel de Optimizar ---
async function cargarMueblesOpt() {
  const muebles = await API.muebles();
  window.MUEBLES = muebles;
  const sel = g('o-mueble'); sel.innerHTML = '';
  if (!muebles.length) {
    const o = document.createElement('option'); o.value = ''; o.textContent = '— crea muebles en la pestaña Muebles —'; sel.appendChild(o);
    return;
  }
  muebles.forEach((m) => { const o = document.createElement('option'); o.value = m.id; o.textContent = m.nombre + ' (' + m.piezas.length + ' pza)'; sel.appendChild(o); });
  // Muebles paramétricos en Cortes
  const list = await API.parametricos();
  window.PARAMETRICOS = list;
  const selPar = g('o-par-mueble');
  selPar.innerHTML = '<option value="">— Mueble paramétrico —</option>';
  list.forEach((m) => {
    const o = document.createElement('option'); o.value = m.id; o.textContent = '🧮 ' + m.nombre;
    // Guardar defaults para autocompletar
    const v = m.variables || {};
    o.dataset.defAncho = (v.ancho && v.ancho.defecto) || '';
    o.dataset.defFondo = (v.fondo && v.fondo.defecto) || '';
    o.dataset.defAlto = (v.alto && v.alto.defecto) || '';
    selPar.appendChild(o);
  });
}

// Autocompletar medidas al seleccionar mueble paramétrico
g('o-par-mueble').addEventListener('change', () => {
  const sel = g('o-par-mueble');
  const o = sel.options[sel.selectedIndex];
  if (o && o.dataset.defAncho) {
    g('o-par-ancho').value = o.dataset.defAncho;
    g('o-par-fondo').value = o.dataset.defFondo;
    g('o-par-alto').value = o.dataset.defAlto;
  } else {
    g('o-par-ancho').value = '';
    g('o-par-fondo').value = '';
    g('o-par-alto').value = '';
  }
});
function renderMueblesCargados() {
  const cont = g('muebles-cargados'); cont.textContent = '';
  if (!mueblesCargados.length) { cont.innerHTML = '<p class="muted">Carga muebles desde la lista de arriba para empezar.</p>'; return; }
  mueblesCargados.forEach((c, idx) => {
    const card = document.createElement('details'); card.className = 'mue-cargado'; card.open = mueblesCargados.length <= 2;

    // Boton eliminar fuera del summary (accesibilidad)
    const delBar = document.createElement('div');
    delBar.style.cssText = 'display:flex;justify-content:flex-end;margin-bottom:4px';
    const delCard = document.createElement('button'); delCard.className = 'ghost mini'; delCard.textContent = '✕ Eliminar';
    delCard.style.cssText = 'color:var(--warn)';
    delCard.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); mueblesCargados.splice(idx, 1); renderMueblesCargados(); });
    delBar.appendChild(delCard);
    card.appendChild(delBar);

    // Header del acordeón
    const summary = document.createElement('summary'); summary.className = 'mc-head';
    const t = document.createElement('span'); t.innerHTML = '<b>' + c.nombre + '</b> ×' + c.cantidad + ' — ' + c.piezas.length + ' pza';
    summary.appendChild(t); card.appendChild(summary);
    // Cuerpo: layout flex con foto a la izquierda y tabla a la derecha
    const body = document.createElement('div'); body.className = 'mc-body';
    const flexRow = document.createElement('div');
    flexRow.style.cssText = 'display:flex;gap:12px;align-items:flex-start';
    // Foto del mueble
    if (c.foto) {
      const fotoWrap = document.createElement('div');
      fotoWrap.style.cssText = 'flex-shrink:0;display:flex;align-items:center;min-height:60px';
      const img = document.createElement('img');
      img.src = '/img/muebles/' + c.foto;
      img.style.cssText = 'max-width:120px;max-height:90px;border-radius:6px;border:1px solid var(--line)';
      fotoWrap.appendChild(img);
      flexRow.appendChild(fotoWrap);
    }
    // Tabla de piezas
    const tablaWrap = document.createElement('div'); tablaWrap.style.cssText = 'flex:1;min-width:0';
    const table = document.createElement('table'); table.className = 'mc-table tbl-piezas';
    table.innerHTML = '<thead><tr><th>Pieza</th><th style="width:70px">Largo</th><th style="width:70px">Ancho</th><th style="width:60px">Cant</th><th style="width:50px">Rota</th></thead>';
    const tbody = document.createElement('tbody');
    c.piezas.forEach((p, pIdx) => {
      const cutL = p.largo || 0;
      const cutA = p.ancho || 0;
      const finalL = p.largo_final || cutL;
      const finalA = p.ancho_final || cutA;
      const tieneCanto = (p.cantos || []).length > 0;
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${p.nombre}${tieneCanto ? ' <span style="font-size:10px;color:var(--muted)">(canto: final ' + finalL + '×' + finalA + ')</span>' : ''}</td>
        <td><input type="number" value="${cutL}" data-mue-idx="${idx}" data-pieza-idx="${pIdx}" data-field="largo" min="1" class="sin-spin"></td>
        <td><input type="number" value="${cutA}" data-mue-idx="${idx}" data-pieza-idx="${pIdx}" data-field="ancho" min="1" class="sin-spin"></td>
        <td><input type="number" value="${p.cantidad}" data-mue-idx="${idx}" data-pieza-idx="${pIdx}" data-field="cantidad" min="1" class="sin-spin"></td>
        <td><input type="checkbox" ${p.puede_rotar ? 'checked' : ''} data-mue-idx="${idx}" data-pieza-idx="${pIdx}" data-field="puede_rotar" class="sin-spin"></td>
      `;
      tbody.appendChild(tr);
    });
    // Inputs: sincronizar cambios
    tbody.addEventListener('input', (e) => {
      const inp = e.target;
      const mi = parseInt(inp.dataset.mueIdx, 10);
      const pi = parseInt(inp.dataset.piezaIdx, 10);
      const field = inp.dataset.field;
      if (isNaN(mi) || isNaN(pi) || !field) return;
      const val = inp.type === 'checkbox' ? inp.checked : (field === 'cantidad' ? Math.max(1, parseInt(inp.value, 10) || 1) : parseFloat(inp.value) || 0);
      mueblesCargados[mi].piezas[pi][field] = val;
    });
    table.appendChild(tbody); tablaWrap.appendChild(table);
    // Info de corte vs final
    const info = document.createElement('div'); info.className = 'mc-info muted';
    info.style.cssText = 'font-size:11px;margin-top:4px';
    info.textContent = 'Las medidas mostradas ya incluyen el descuento de cantos. Al editar, el valor es la medida de corte.';
    tablaWrap.appendChild(info);
    // Para muebles paramétricos: botón de actualizar medidas
    if (c.paramId) {
      const updWrap = document.createElement('div');
      updWrap.style.cssText = 'margin:8px 0;padding:8px;background:var(--card-2);border-radius:var(--r-sm)';
      updWrap.innerHTML = `
        <b>🔄 Actualizar medidas</b>
        <div style="display:flex;gap:6px;margin-top:4px">
          <label style="flex:1;display:flex;flex-direction:column;font-size:10px;color:var(--muted);gap:2px">Ancho (frente)<input type="number" value="${c.paramAncho}" data-upd-f="ancho" class="par-upd-inp sin-spin"></label>
          <label style="flex:1;display:flex;flex-direction:column;font-size:10px;color:var(--muted);gap:2px">Fondo (prof.)<input type="number" value="${c.paramFondo}" data-upd-f="fondo" class="par-upd-inp sin-spin"></label>
          <label style="flex:1;display:flex;flex-direction:column;font-size:10px;color:var(--muted);gap:2px">Alto<input type="number" value="${c.paramAlto}" data-upd-f="alto" class="par-upd-inp sin-spin"></label>
          <button class="ghost mini" data-upd-idx="${idx}" style="align-self:flex-end">Actualizar</button>
        </div>
      `;
      body.appendChild(updWrap);
    }
    // Armar flex: foto + tabla
    flexRow.appendChild(tablaWrap);
    body.appendChild(flexRow);
    card.appendChild(body);
    // Evento para los botones de actualizar paramétrico (se agrega al card)
    card.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-upd-idx]');
      if (!btn) return;
      e.preventDefault(); e.stopPropagation();
      const mi = parseInt(btn.dataset.updIdx, 10);
      if (isNaN(mi) || !mueblesCargados[mi].paramId) return;
      const ancho = parseFloat(btn.parentElement.querySelector('[data-upd-f="ancho"]').value) || 0;
      const fondo = parseFloat(btn.parentElement.querySelector('[data-upd-f="fondo"]').value) || 0;
      const alto = parseFloat(btn.parentElement.querySelector('[data-upd-f="alto"]').value) || 0;
      if (!ancho || !fondo || !alto) { toast('Ingresa Ancho, Fondo y Alto'); return; }
      const r = await API.evaluarParametrico(mueblesCargados[mi].paramId, { ancho, fondo, alto });
      if (r.error) { toast(r.error); return; }
      const nombreMueble = r.nombre + ' (' + ancho + '×' + fondo + '×' + alto + ')';
      mueblesCargados[mi].nombre = '🧮 ' + nombreMueble;
      mueblesCargados[mi].paramAncho = ancho; mueblesCargados[mi].paramFondo = fondo; mueblesCargados[mi].paramAlto = alto;
      // Merge: conservar cantos y rotación que el usuario ya ajustó;
      // solo reemplazar largo/ancho con las nuevas medidas de la fórmula.
      const mapaViejas = new Map();
      (mueblesCargados[mi].piezas || []).forEach(p => {
        if (!mapaViejas.has(p.nombre)) mapaViejas.set(p.nombre, []);
        mapaViejas.get(p.nombre).push(p);
      });
      mueblesCargados[mi].piezas = (r.piezas || []).map((p) => {
        const cola = mapaViejas.get(p.nombre) || [];
        const vieja = cola.length ? cola.shift() : null;
        return {
          nombre: p.nombre,
          largo: p.largo, ancho: p.ancho,
          largo_final: p.largo, ancho_final: p.ancho,
          cantidad: vieja ? vieja.cantidad : p.cantidad,
          puede_rotar: vieja ? vieja.puede_rotar : p.puede_rotar,
          cantos: vieja ? vieja.cantos : (p.cantos || []),
        };
      });
      renderMueblesCargados();
      toast('Medidas actualizadas ✓ — cantos y configuración conservados');
    });
    cont.appendChild(card);
  });
}
g('o-mueble-add').addEventListener('click', () => {
  const id = g('o-mueble').value;
  if (!id) { toast('No hay muebles. Crea uno en la pestaña Muebles'); return; }
  const m = (window.MUEBLES || []).find((x) => String(x.id) === String(id));
  if (!m) return;
  const cant = Math.max(1, parseInt(g('o-mueble-cant').value || '1', 10));
  mueblesCargados.push({
    nombre: m.nombre + (cant > 1 ? ' ×' + cant : ''), cantidad: cant,
    foto: m.foto || null,
    piezas: m.piezas.map((p) => {
      const cut = cortePieza(p);
      return {
        nombre: p.nombre,
        largo: Math.round(cut.largo),
        ancho: Math.round(cut.ancho),
        largo_final: Number(p.largo),
        ancho_final: Number(p.ancho),
        cantidad: p.cantidad || 1,
        puede_rotar: p.puede_rotar,
        cantos: p.cantos || [],
      };
    }),
  });
  renderMueblesCargados();
});

// Cargar mueble paramétrico en Cortes
g('o-par-add').addEventListener('click', async () => {
  const id = g('o-par-mueble').value;
  if (!id) { toast('Selecciona un mueble paramétrico'); return; }
  const ancho = parseFloat(g('o-par-ancho').value) || 0;
  const fondo = parseFloat(g('o-par-fondo').value) || 0;
  const alto = parseFloat(g('o-par-alto').value) || 0;
  if (!ancho || !fondo || !alto) { toast('Ingresa Ancho, Fondo y Alto'); return; }
  const cant = Math.max(1, parseInt(g('o-par-cant').value || '1', 10));
  const r = await API.evaluarParametrico(id, { ancho, fondo, alto });
  if (r.error) { toast(r.error); return; }
  const nombreMueble = r.nombre + ' (' + ancho + '×' + fondo + '×' + alto + ')';
  const parM = (window.PARAMETRICOS || []).find(x => String(x.id) === String(id));
  mueblesCargados.push({
    nombre: '🧮 ' + nombreMueble + (cant > 1 ? ' ×' + cant : ''),
    cantidad: cant,
    paramId: id,
    foto: parM ? parM.foto : null,
    paramAncho: ancho, paramFondo: fondo, paramAlto: alto,
    piezas: r.piezas.map((p) => ({
      nombre: p.nombre,
      largo: p.largo,
      ancho: p.ancho,
      largo_final: p.largo,
      ancho_final: p.ancho,
      cantidad: p.cantidad || 1,
      puede_rotar: p.puede_rotar,
      cantos: p.cantos || [],
    })),
  });
  renderMueblesCargados();
  // Guardar cantos para el dibujo del SVG
  r.piezas.forEach((p) => {
    if (p.cantos && p.cantos.length) {
      window.CANTOS_OPT = window.CANTOS_OPT || {};
      window.CANTOS_OPT[nombreMueble + '·' + p.nombre] = p.cantos;
    }
  });
});

// Medida de CORTE de una pieza = medida final menos los filos.
// superior+inferior → restan del ANCHO, izquierda+derecha → restan del LARGO.
function cortePieza(p) {
  const cantos = p.cantos || [];
  const ra = cantos.filter((x) => x.lado === 'superior' || x.lado === 'inferior').reduce((a, x) => a + (Number(x.mm) || 0), 0);
  const rl = cantos.filter((x) => x.lado === 'izquierda' || x.lado === 'derecha').reduce((a, x) => a + (Number(x.mm) || 0), 0);
  return { largo: Math.round((Number(p.largo) - rl) * 10) / 10, ancho: Math.round((Number(p.ancho) - ra) * 10) / 10 };
}

// Importación por archivo (xlsx/csv) de Polyboard. El servidor lo parsea.
// Importación Polyboard: al seleccionar archivo, mostrar campos de variables
g('mue-import-file').addEventListener('change', () => {
  const f = g('mue-import-file').files[0];
  if (!f) return;
  // Mostrar campos de variables Ancho/Fondo/Alto
  g('mue-import-vars').classList.remove('hide');
  // Si no hay botón de importar, crearlo
  if (!g('mue-import-btn')) {
    const btn = document.createElement('button');
    btn.id = 'mue-import-btn'; btn.textContent = 'Importar con variables';
    btn.style.cssText = 'margin-top:8px';
    g('mue-import-vars').appendChild(btn);
    btn.addEventListener('click', () => procesarImportacion());
  }
  g('mue-import-prev').innerHTML = '<span class="muted">Archivo: ' + f.name + ' — Ingresa las medidas del mueble y presiona Importar</span>';
});

async function procesarImportacion() {
  const f = g('mue-import-file').files[0];
  if (!f) return;
  const ancho = parseInt(g('mue-import-ancho').value, 10) || 0;
  const fondo = parseInt(g('mue-import-fondo').value, 10) || 0;
  const alto = parseInt(g('mue-import-alto').value, 10) || 0;
  
  const prev = g('mue-import-prev');
  prev.innerHTML = '<span class="muted">Importando ' + f.name + '…</span>';
  const rd = new FileReader();
  rd.onload = async () => {
    const r = await API.importarMueble(rd.result);
    if (r && r.error) { prev.innerHTML = '<span class="corte-aviso">✗ ' + r.error + '</span>'; toast(r.error); return; }
    // Guardar variables Ancho/Fondo/Alto en los datos del mueble
    if (ancho || fondo || alto) {
      const datos = { ancho, fondo, alto };
      await API.editarMueble(r.id, { ...r, datos });
    }
    const n = r.piezas ? r.piezas.length : 0;
    let html = '<span style="color:#34d399">✓ Importado "' + r.nombre + '": ' + n + ' pieza(s)';
    if (ancho || fondo || alto) html += ' · Vars: ' + (ancho ? 'Ancho=' + ancho + ' ' : '') + (fondo ? 'Fondo=' + fondo + ' ' : '') + (alto ? 'Alto=' + alto : '');
    html += '</span>';
    if (r.faltan_mapear && r.faltan_mapear.length) {
      html += '<div class="corte-aviso" style="margin-top:6px">⚠ Materiales sin mapear (créalos en Material con ese nombre y grosor): ' + r.faltan_mapear.join(', ') + '</div>';
    }
    prev.innerHTML = html;
    toast('Mueble "' + r.nombre + '" importado ✓');
    g('mue-import-file').value = '';
    g('mue-import-vars').classList.add('hide');
    g('mue-import-ancho').value = ''; g('mue-import-fondo').value = ''; g('mue-import-alto').value = '';
    // Poblar paleta automáticamente con lo importado
    if (r.piezas) {
      const matUnicos = new Map();
      const cantoUnicos = new Map();
      r.piezas.forEach((p) => {
        if (p.material_id && (window.MATERIALES || []).length) {
          const m = window.MATERIALES.find((x) => x.id === p.material_id);
          if (m && !matUnicos.has(p.material_id)) {
            const idx = matUnicos.size;
            matUnicos.set(p.material_id, { material_id: p.material_id, nombre: (m.marca || '') + ' ' + m.color, color_hex: PALETA_MAT[idx % PALETA_MAT.length], grosor: m.grosor });
          }
        }
        if (p.cantos) p.cantos.forEach((c) => {
          if (c && c.filo && !cantoUnicos.has(c.filo + '|' + c.mm)) {
            const idx = cantoUnicos.size;
            cantoUnicos.set(c.filo + '|' + c.mm, { nombre: c.filo, mm: c.mm || 1, color: PALETA_CANTO[idx % PALETA_CANTO.length] });
          }
        });
      });
      if (matUnicos.size) muePaletaMats = [...matUnicos.values()];
      if (cantoUnicos.size) muePaletaCantos = [...cantoUnicos.values()];
      if (muePaletaMats.length || muePaletaCantos.length) {
        g('mue-acordeon').open = true;
        renderPaletaMats(); renderPaletaCantos();
      }
      renderChipsResumen();
    }
    cargarMuebles(); cargarMueblesOpt();
  };
  rd.onerror = () => { prev.innerHTML = '<span class="corte-aviso">No se pudo leer el archivo</span>'; };
  rd.readAsDataURL(f);
}

// --- Gestión de muebles (pestaña Muebles) ---
async function iniciarMuebles() {
  try { window.MATERIALES = await API.materiales(); } catch (e) { /* sin conexión */ }
  cargarPaletaMatSel();
  cargarMuebles();
  if (!muebleEditId) resetMuebleForm();
  renderSubMue();
}
async function cargarMuebles() {
  const muebles = await API.muebles();
  const tb = g('mue-lista'); tb.textContent = '';
  if (!muebles.length) { tb.innerHTML = '<tr><td colspan="5" class="muted">Aún no hay muebles. Crea el primero.</td></tr>'; return; }
  muebles.forEach((m) => {
    const tr = document.createElement('tr');
    // Miniatura
    const t0 = document.createElement('td');
    if (m.foto) {
      const img = document.createElement('img'); img.src = '/img/muebles/' + m.foto;
      img.style.cssText = 'max-width:96px;max-height:72px;border-radius:4px;display:block;margin:0 auto';
      t0.appendChild(img);
    }
    const t1 = document.createElement('td'); t1.textContent = m.nombre;
    const t2 = document.createElement('td'); t2.textContent = m.piezas.length + ' pza';
    // Variables del mueble
    const d = (m.datos && typeof m.datos === 'object') ? m.datos : {};
    const vars = [];
    if (d.ancho) vars.push('Ancho=' + d.ancho);
    if (d.fondo) vars.push('Fondo=' + d.fondo);
    if (d.alto) vars.push('Alto=' + d.alto);
    const tV = document.createElement('td'); tV.style.fontSize = '12px'; tV.textContent = vars.length ? vars.join(', ') : '—';
    const t3 = document.createElement('td'); t3.style.whiteSpace = 'nowrap';
    const ed = document.createElement('button'); ed.className = 'mini ghost'; ed.textContent = '✎';
    ed.addEventListener('click', () => editarMuebleForm(m));
    const par = document.createElement('button'); par.className = 'mini ghost'; par.textContent = '🧮'; par.title = 'Convertir a paramétrico';
    par.addEventListener('click', () => convertirAParametrico(m));
    const del = document.createElement('button'); del.className = 'mini danger'; del.textContent = '×';
    del.addEventListener('click', async () => { await API.borrarMueble(m.id); cargarMuebles(); cargarMueblesOpt(); });
    t3.append(ed, par, del); tr.append(t0, t1, t2, tV, t3); tb.appendChild(tr);
  });
}
function editarMuebleForm(m) {
  g('mue-nombre').value = m.nombre;
  g('mue-acordeon').open = false;
  // Foto
  mueFotoData = null; // resetear antes de cargar
  if (m.foto) {
    g('mue-foto-prev').src = '/img/muebles/' + m.foto;
    g('mue-foto-prev').style.display = 'inline';
    g('mue-foto-quitar').style.display = 'inline-block';
    mueFotoData = m.foto; // solo nombre, no data
  } else {
    g('mue-foto-prev').style.display = 'none';
    g('mue-foto-quitar').style.display = 'none';
    g('mue-foto-input').value = '';
  }
  const d = (m.datos && typeof m.datos === 'object') ? m.datos : {};
  muePaletaMats = d.materiales || [];
  muePaletaCantos = d.cantos || [];
  // Migrar cantos viejos (grupo:'ancho'/'largo') al nuevo formato (lado) si existen.
  // Orden viejo: ancho(0)→superior, ancho(1)→inferior, largo(0)→izquierda, largo(1)→derecha
  if (m.piezas) m.piezas.forEach((p) => {
    if (p.cantos) {
      let sup = 0, largo = 0;
      p.cantos.forEach((c) => {
        if (c.grupo === 'ancho') { c.lado = sup === 0 ? 'superior' : 'inferior'; sup++; delete c.grupo; }
        else if (c.grupo === 'largo') { c.lado = largo === 0 ? 'izquierda' : 'derecha'; largo++; delete c.grupo; }
      });
    }
  });
  // Si no hay paleta guardada, reconstruir desde las piezas (importados)
  if (!muePaletaMats.length && !muePaletaCantos.length && m.piezas && m.piezas.length) {
    const matUnicos = new Map(), cantoUnicos = new Map();
    m.piezas.forEach((p) => {
      if (p.material_id && (window.MATERIALES || []).length) {
        const mat = window.MATERIALES.find((x) => x.id === p.material_id);
        if (mat && !matUnicos.has(p.material_id)) {
          const idx = matUnicos.size;
          matUnicos.set(p.material_id, { material_id: p.material_id, nombre: (mat.marca || '') + ' ' + mat.color, color_hex: PALETA_MAT[idx % PALETA_MAT.length], grosor: mat.grosor });
        }
      }
      (p.cantos || []).forEach((c) => {
        if (c && c.filo && !cantoUnicos.has(c.filo + '|' + c.mm)) {
          const idx = cantoUnicos.size;
          cantoUnicos.set(c.filo + '|' + c.mm, { nombre: c.filo, mm: c.mm || 1, color: PALETA_CANTO[idx % PALETA_CANTO.length] });
        }
      });
    });
    if (matUnicos.size) muePaletaMats = [...matUnicos.values()];
    if (cantoUnicos.size) muePaletaCantos = [...cantoUnicos.values()];
  }
  renderPaletaMats(); renderPaletaCantos(); renderChipsResumen();
  const tb = g('mue-piezas'); tb.textContent = '';
  m.piezas.forEach((p) => filaPiezaEditable(tb, p.nombre, Math.round(p.largo), Math.round(p.ancho), p.cantidad, p.puede_rotar, p.cantos || [], p.material_id || null));
  muebleEditId = m.id;
  g('mue-titulo').textContent = 'Editar mueble';
  g('mue-guardar').textContent = 'Guardar cambios';
  g('mue-cancelar').classList.remove('hide');
  window.scrollTo(0, 0);
}
function resetMuebleForm() {
  muebleEditId = null;
  mueFotoData = null;
  g('mue-nombre').value = '';
  g('mue-acordeon').open = false;
  g('mue-foto-prev').style.display = 'none';
  g('mue-foto-quitar').style.display = 'none';
  g('mue-foto-input').value = '';
  muePaletaMats = []; muePaletaCantos = [];
  renderPaletaMats(); renderPaletaCantos(); renderChipsResumen();
  const tb = g('mue-piezas'); tb.textContent = ''; filaPiezaEditable(tb);
  g('mue-titulo').textContent = 'Nuevo mueble';
  g('mue-guardar').textContent = 'Guardar mueble';
  g('mue-cancelar').classList.add('hide');
}
g('mue-add-pieza').addEventListener('click', () => { filaPiezaEditable(g('mue-piezas')); });
g('mue-cancelar').addEventListener('click', resetMuebleForm);
g('mue-guardar').addEventListener('click', async () => {
  const nombre = g('mue-nombre').value.trim();
  if (!nombre) { toast('Falta el nombre del mueble'); return; }
  const piezas = leerPiezasMueble();
  if (!piezas.length) { toast('Añade al menos una pieza con medidas'); return; }
  const datos = { materiales: muePaletaMats, cantos: muePaletaCantos };
  const body = { nombre, piezas, datos };
  const r = muebleEditId ? await API.editarMueble(muebleEditId, body) : await API.crearMueble(body);
  if (!r) { toast('Error: sin respuesta del servidor'); return; }
  if (r && r.error) { toast('Error: ' + r.error); return; }
  // Subir foto si hay nueva (base64)
  if (mueFotoData && mueFotoData.startsWith('data:')) {
    try { await API.subirFotoMueble(r.id, mueFotoData); } catch (e) { /* ignorar error de foto */ }
  }
  toast(muebleEditId ? 'Mueble actualizado ✓' : 'Mueble guardado ✓');
  resetMuebleForm(); cargarMuebles(); cargarMueblesOpt();
});


// --- Foto del mueble ---
g('mue-foto-input').addEventListener('change', (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    g('mue-foto-prev').src = reader.result;
    g('mue-foto-prev').style.display = 'inline';
    g('mue-foto-quitar').style.display = 'inline-block';
    mueFotoData = reader.result;
  };
  reader.readAsDataURL(file);
});
g('mue-foto-quitar').addEventListener('click', () => {
  mueFotoData = null;
  g('mue-foto-prev').style.display = 'none';
  g('mue-foto-quitar').style.display = 'none';
  g('mue-foto-input').value = '';
});

// ===== COSTOS (resumen financiero) =====
const PALETA_COS = ['#60a5fa', '#34d399', '#f59e0b', '#f87171', '#a78bfa', '#22d3ee', '#fb7185', '#facc15', '#4ade80'];
const COLOR_OTROS = '#94a3b8';

async function cargarCostos() {
  const [sobrasRaw, tableros] = await Promise.all([API.listar(), API.tableros()]);
  // Excluir sobras utilizadas (ya fueron consumidas en cortes)
  const sobras = sobrasRaw.filter((s) => s.estado !== 'utilizada');
  const map = {};
  const acc = (id, nombre, campo, costo, piezas) => {
    if (!map[id]) map[id] = { id, nombre, sob: 0, sobN: 0, tab: 0, tabN: 0 };
    map[id][campo] += costo; map[id][campo + 'N'] += piezas;
  };
  sobras.forEach((s) => acc(s.material_id, s.material_nombre, 'sob', Number(s.costo_total) || 0, s.cantidad || 0));
  tableros.forEach((t) => acc(t.material_id, t.material_nombre, 'tab', Number(t.costo_total) || 0, t.cantidad || 0));
  const filas = Object.values(map).map((m) => ({ ...m, total: m.sob + m.tab })).sort((a, b) => b.total - a.total);

  const tb = g('cos-lista'); tb.textContent = '';
  if (!filas.length) {
    tb.innerHTML = '<tr><td colspan="4" class="muted">Sin sobras ni tableros aún.</td></tr>';
    g('cos-total').textContent = ''; g('cos-pie').textContent = ''; g('cos-leyenda').textContent = ''; return;
  }
  let gs = 0, gt = 0;
  filas.forEach((m, i) => {
    gs += m.sob; gt += m.tab;
    const tr = document.createElement('tr');
    const t1 = document.createElement('td');
    const dot = document.createElement('span');
    dot.style.cssText = 'display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;background:' + (i < PALETA_COS.length ? PALETA_COS[i] : COLOR_OTROS);
    t1.appendChild(dot); t1.appendChild(document.createTextNode(m.nombre));
    const t2 = document.createElement('td'); t2.textContent = fmtMoneda(m.sob) + (m.sobN ? ' (' + m.sobN + ')' : '');
    const t3 = document.createElement('td'); t3.textContent = fmtMoneda(m.tab) + (m.tabN ? ' (' + m.tabN + ')' : '');
    const t4 = document.createElement('td'); t4.textContent = fmtMoneda(m.total);
    tr.append(t1, t2, t3, t4); tb.appendChild(tr);
  });
  g('cos-total').textContent = 'Valor total: ' + fmtMoneda(Math.round((gs + gt) * 100) / 100) +
    ' · sobras ' + fmtMoneda(Math.round(gs * 100) / 100) + ' · tableros ' + fmtMoneda(Math.round(gt * 100) / 100);

  // Datos del pastel: top 9 + "Otros". Solo con valor > 0.
  const conValor = filas.filter((m) => m.total > 0);
  const datos = conValor.slice(0, 9).map((m, i) => ({ label: m.nombre, valor: m.total, color: PALETA_COS[i] }));
  const resto = conValor.slice(9).reduce((a, m) => a + m.total, 0);
  if (resto > 0) datos.push({ label: 'Otros', valor: resto, color: COLOR_OTROS });
  dibujarPastel(g('cos-pie'), g('cos-leyenda'), datos);

  // Pastel: distribución de sobras por material
  const sobFilas = filas.filter((m) => m.sob > 0).sort((a, b) => b.sob - a.sob);
  const datosSob = sobFilas.slice(0, 9).map((m, i) => ({ label: m.nombre, valor: m.sob, color: PALETA_COS[i] }));
  const restoSob = sobFilas.slice(9).reduce((a, m) => a + m.sob, 0);
  if (restoSob > 0) datosSob.push({ label: 'Otros', valor: restoSob, color: COLOR_OTROS });
  dibujarPastel(g('cos-pie-sob'), g('cos-leyenda-sob'), datosSob);

  // Pastel: distribución de tableros por material
  const tabFilas = filas.filter((m) => m.tab > 0).sort((a, b) => b.tab - a.tab);
  const datosTab = tabFilas.slice(0, 9).map((m, i) => ({ label: m.nombre, valor: m.tab, color: PALETA_COS[i] }));
  const resto2 = tabFilas.slice(9).reduce((a, m) => a + m.tab, 0);
  if (resto2 > 0) datosTab.push({ label: 'Otros', valor: resto2, color: COLOR_OTROS });
  dibujarPastel(g('cos-pie-tab'), g('cos-leyenda-tab'), datosTab);

  // Resumen de sobras ya utilizadas (consumidas en cortes)
  const utilizadas = sobrasRaw.filter((s) => s.estado === 'utilizada');
  const divUtil = g('cos-utilizadas');
  if (utilizadas.length) {
    const costoUtil = utilizadas.reduce((a, s) => a + (Number(s.costo_total) || 0), 0);
    divUtil.innerHTML = '<hr style="border-color:var(--line);margin:8px 0">' +
      '<b style="color:var(--warn)">🔸 Ya utilizadas:</b> ' + utilizadas.length + ' sobra(s) — ' +
      fmtMoneda(Math.round(costoUtil * 100) / 100);
  } else {
    divUtil.textContent = '';
  }
}

function dibujarPastel(cont, leyenda, datos) {
  cont.textContent = ''; leyenda.textContent = '';
  const total = datos.reduce((a, d) => a + d.valor, 0);
  if (!total) { cont.innerHTML = '<p class="muted">Sin valores con precio (define precio por m² en Material).</p>'; return; }
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 160 160'); svg.setAttribute('width', '180'); svg.setAttribute('height', '180');
  const cx = 80, cy = 80, r = 72;
  if (datos.length === 1) {
    const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', r); c.setAttribute('fill', datos[0].color);
    svg.appendChild(c);
  } else {
    let ang = -Math.PI / 2;
    datos.forEach((d) => {
      const frac = d.valor / total; const a2 = ang + frac * 2 * Math.PI;
      const x1 = cx + r * Math.cos(ang), y1 = cy + r * Math.sin(ang);
      const x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
      const large = (a2 - ang) > Math.PI ? 1 : 0;
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', `M${cx} ${cy} L${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`);
      path.setAttribute('fill', d.color); path.setAttribute('stroke', '#0f1115'); path.setAttribute('stroke-width', '1');
      svg.appendChild(path); ang = a2;
    });
  }
  cont.appendChild(svg);
  datos.forEach((d) => {
    const row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:3px 0';
    const sw = document.createElement('span'); sw.style.cssText = 'display:inline-block;width:12px;height:12px;border-radius:3px;background:' + d.color;
    const tx = document.createElement('span'); tx.textContent = d.label + ' — ' + fmtMoneda(d.valor) + ' (' + Math.round(d.valor / total * 100) + '%)';
    row.append(sw, tx); leyenda.appendChild(row);
  });
}

// ===== ÁREA (resumen de m² por material) =====

async function cargarArea() {
  const [sobrasRaw, tableros] = await Promise.all([API.listar(), API.tableros()]);
  // Excluir sobras utilizadas (ya fueron consumidas en cortes)
  const sobras = sobrasRaw.filter((s) => s.estado !== 'utilizada');
  const map = {};
  const acc = (id, nombre, campo, area, cant) => {
    if (!map[id]) map[id] = { id, nombre, sob: 0, sobC: 0, tab: 0, tabC: 0 };
    map[id][campo] += area;
    map[id][campo + 'C'] += cant;
  };
  sobras.forEach((s) => {
    const m2 = ((s.largo || 0) * (s.ancho || 0) * (s.cantidad || 0)) / 1_000_000;
    acc(s.material_id, s.material_nombre, 'sob', m2, s.cantidad || 0);
  });
  tableros.forEach((t) => {
    const m2 = ((t.largo || 0) * (t.ancho || 0) * (t.cantidad || 0)) / 1_000_000;
    acc(t.material_id, t.material_nombre, 'tab', m2, t.cantidad || 0);
  });
  const filas = Object.values(map).map((m) => ({ ...m, total: m.sob + m.tab })).sort((a, b) => b.total - a.total);

  const tb = g('area-lista'); tb.textContent = '';
  if (!filas.length) {
    tb.innerHTML = '<tr><td colspan="4" class="muted">Sin sobras ni tableros aún.</td></tr>';
    g('area-total').textContent = ''; g('area-pie').textContent = ''; g('area-leyenda').textContent = ''; return;
  }
  let gs = 0, gt = 0;
  filas.forEach((m, i) => {
    gs += m.sob; gt += m.tab;
    const tr = document.createElement('tr');
    const t1 = document.createElement('td');
    const dot = document.createElement('span');
    dot.style.cssText = 'display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;background:' + (i < PALETA_COS.length ? PALETA_COS[i] : COLOR_OTROS);
    t1.appendChild(dot); t1.appendChild(document.createTextNode(m.nombre));
    const t2 = document.createElement('td'); t2.textContent = fmtArea(m.sob) + (m.sobC ? ' (' + m.sobC + ' unid.)' : '');
    const t3 = document.createElement('td'); t3.textContent = fmtArea(m.tab) + (m.tabC ? ' (' + m.tabC + ' unid.)' : '');
    const t4 = document.createElement('td'); t4.textContent = fmtArea(m.total);
    tr.append(t1, t2, t3, t4); tb.appendChild(tr);
  });
  g('area-total').textContent = 'Área total: ' + fmtArea(gs + gt) +
    ' · sobras ' + fmtArea(gs) + ' · tableros ' + fmtArea(gt);

  // Pastel: top 9 + Otros
  const conValor = filas.filter((m) => m.total > 0);
  const datos = conValor.slice(0, 9).map((m, i) => ({ label: m.nombre, valor: m.total, color: PALETA_COS[i] }));
  const resto = conValor.slice(9).reduce((a, m) => a + m.total, 0);
  if (resto > 0) datos.push({ label: 'Otros', valor: resto, color: COLOR_OTROS });
  dibujarPastelArea(g('area-pie'), g('area-leyenda'), datos);

  // Pastel: distribución de sobras por material (área)
  const sobFilas = filas.filter((m) => m.sob > 0).sort((a, b) => b.sob - a.sob);
  const datosSob = sobFilas.slice(0, 9).map((m, i) => ({ label: m.nombre, valor: m.sob, color: PALETA_COS[i] }));
  const restoSob = sobFilas.slice(9).reduce((a, m) => a + m.sob, 0);
  if (restoSob > 0) datosSob.push({ label: 'Otros', valor: restoSob, color: COLOR_OTROS });
  dibujarPastelArea(g('area-pie-sob'), g('area-leyenda-sob'), datosSob);

  // Pastel: distribución de tableros por material (área)
  const tabFilas = filas.filter((m) => m.tab > 0).sort((a, b) => b.tab - a.tab);
  const datosTab = tabFilas.slice(0, 9).map((m, i) => ({ label: m.nombre, valor: m.tab, color: PALETA_COS[i] }));
  const resto2 = tabFilas.slice(9).reduce((a, m) => a + m.tab, 0);
  if (resto2 > 0) datosTab.push({ label: 'Otros', valor: resto2, color: COLOR_OTROS });
  dibujarPastelArea(g('area-pie-tab'), g('area-leyenda-tab'), datosTab);

  // Resumen de sobras ya utilizadas
  const utilizadas = sobrasRaw.filter((s) => s.estado === 'utilizada');
  const divUtil = g('area-utilizadas');
  if (utilizadas.length) {
    const areaUtil = utilizadas.reduce((a, s) => a + ((s.largo || 0) * (s.ancho || 0) * (s.cantidad || 0)), 0) / 1_000_000;
    divUtil.innerHTML = '<hr style="border-color:var(--line);margin:8px 0">' +
      '<b style="color:var(--warn)">🔸 Ya utilizadas:</b> ' + utilizadas.length + ' sobra(s) — ' +
      fmtArea(areaUtil);
  } else {
    divUtil.textContent = '';
  }
}

function fmtArea(m2) { return m2 < 0.01 ? '<0.01 m²' : m2.toFixed(2) + ' m²'; }

function dibujarPastelArea(cont, leyenda, datos) {
  cont.textContent = ''; leyenda.textContent = '';
  const total = datos.reduce((a, d) => a + d.valor, 0);
  if (!total) { cont.innerHTML = '<p class="muted">Sin área disponible.</p>'; return; }
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 160 160'); svg.setAttribute('width', '180'); svg.setAttribute('height', '180');
  const cx = 80, cy = 80, r = 72;
  if (datos.length === 1) {
    const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', r); c.setAttribute('fill', datos[0].color);
    svg.appendChild(c);
  } else {
    let ang = -Math.PI / 2;
    datos.forEach((d) => {
      const frac = d.valor / total; const a2 = ang + frac * 2 * Math.PI;
      const x1 = cx + r * Math.cos(ang), y1 = cy + r * Math.sin(ang);
      const x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
      const large = (a2 - ang) > Math.PI ? 1 : 0;
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', `M${cx} ${cy} L${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`);
      path.setAttribute('fill', d.color); path.setAttribute('stroke', '#0f1115'); path.setAttribute('stroke-width', '1');
      svg.appendChild(path); ang = a2;
    });
  }
  cont.appendChild(svg);
  datos.forEach((d) => {
    const row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:3px 0';
    const sw = document.createElement('span'); sw.style.cssText = 'display:inline-block;width:12px;height:12px;border-radius:3px;background:' + d.color;
    const tx = document.createElement('span'); tx.textContent = d.label + ' — ' + fmtArea(d.valor) + ' (' + Math.round(d.valor / total * 100) + '%)';
    row.append(sw, tx); leyenda.appendChild(row);
  });
}

// ===== SESIONES DE INGRESO =====
let modoIngreso = 'libre';
let sesionActiva = null;

function aplicarModoIngreso() {
  g('modo-libre').classList.toggle('active', modoIngreso === 'libre');
  g('modo-sesion').classList.toggle('active', modoIngreso === 'sesion');
  g('modo-uso').classList.toggle('active', modoIngreso === 'uso');
  g('card-inv').classList.toggle('hide', modoIngreso !== 'libre');
  g('card-sesion').classList.toggle('hide', modoIngreso !== 'sesion');
  // Registrar uso no necesita el formulario de registro: su panel ocupa todo el ancho.
  g('card-uso').classList.toggle('hide', modoIngreso !== 'uso');
  g('card-registro').classList.toggle('hide', modoIngreso === 'uso');
  g('sob-grid').classList.toggle('grid-uno', modoIngreso === 'uso');
  if (!editId.sob) g('guardar').textContent = modoIngreso === 'sesion' ? 'Agregar a sesión' : 'Guardar sobra';
  if (modoIngreso === 'sesion') { if (sesionActiva) renderSesionActiva(); else mostrarSesionesLista(); }
  if (modoIngreso === 'uso') cargarUso();
}
g('modo-libre').addEventListener('click', () => { modoIngreso = 'libre'; aplicarModoIngreso(); });
g('modo-sesion').addEventListener('click', () => { modoIngreso = 'sesion'; aplicarModoIngreso(); });
g('modo-uso').addEventListener('click', () => { modoIngreso = 'uso'; aplicarModoIngreso(); g('uso-buscar').focus(); });

// ===== REGISTRAR USO: buscar sobras y marcarlas como utilizadas o reservadas (o liberarlas) =====
let usoLista = []; // sobras no utilizadas
const USO_MAX = 50; // filas que se muestran a la vez
async function cargarUso() {
  if (!(window.MATERIALES || []).length) window.MATERIALES = await API.materiales();
  const sel = g('uso-material'), actual = sel.value;
  sel.innerHTML = '<option value="">Todos</option>';
  window.MATERIALES.forEach((m) => {
    const o = document.createElement('option'); o.value = m.id; o.textContent = m.nombre;
    if (String(m.id) === actual) o.selected = true;
    sel.appendChild(o);
  });
  usoLista = (await API.listar()).filter((s) => s.estado !== 'utilizada');
  renderUso();
}
// Cada palabra debe aparecer en código, material, color, medida o ubicación; "600x400" busca esa medida (en cualquier orden).
function usoCoincide(s, q) {
  if (!q) return true;
  const L = Math.round(s.largo), A = Math.round(s.ancho);
  const med = q.replace(/\s+/g, '').match(/^(\d+)[x×*](\d+)$/i);
  if (med) { const a = +med[1], b = +med[2]; return (L === a && A === b) || (L === b && A === a); }
  const texto = [s.codigo, s.material_nombre, s.color, L + 'x' + A, s.ubicacion || ''].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).every((t) => texto.includes(t));
}
function renderUso() {
  const q = g('uso-buscar').value.trim(), mat = g('uso-material').value, est = g('uso-estado').value;
  const lista = usoLista.filter((s) => (!mat || String(s.material_id) === mat) && (!est || s.estado === est) && usoCoincide(s, q));
  const tb = g('uso-lista'); tb.textContent = '';
  if (!lista.length) {
    tb.innerHTML = '<tr><td colspan="6" class="muted">' + (q ? 'Ninguna sobra coincide con la búsqueda.' : 'No hay sobras.') + '</td></tr>';
    g('uso-pie').textContent = ''; return;
  }
  lista.slice(0, USO_MAX).forEach((s) => tb.appendChild(filaUso(s)));
  g('uso-pie').textContent = lista.length > USO_MAX
    ? 'Mostrando ' + USO_MAX + ' de ' + lista.length + ': escribe más para afinar la búsqueda.' : lista.length + ' sobra(s).';
}
function filaUso(s) {
  const td = (txt, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; if (txt != null) c.textContent = txt; return c; };
  const ref = s.por_refilar ? ' (útil ' + Math.round(s.largo_util) + '×' + Math.round(s.ancho_util) + ')' : '';
  const tdE = td(); const b = document.createElement('span'); b.className = 'badge ' + s.estado; b.textContent = s.estado; tdE.appendChild(b);
  // Piezas: si hay varias iguales, se elige cuántas cambian de estado.
  const tdC = td();
  let cant = null;
  if (s.cantidad > 1) {
    cant = document.createElement('input'); cant.type = 'number'; cant.min = '1'; cant.max = String(s.cantidad); cant.value = '1';
    cant.className = 'uso-cant'; cant.setAttribute('aria-label', 'Piezas de ' + s.codigo);
    tdC.append(cant, document.createTextNode(' de ' + s.cantidad));
  } else tdC.textContent = '1';
  const tdB = td(null, 'uso-acciones');
  const boton = (txt, cls, estado) => {
    const x = document.createElement('button'); x.type = 'button'; x.className = 'mini' + (cls ? ' ' + cls : ''); x.textContent = txt;
    x.addEventListener('click', () => usoCambiar(s, estado, cant));
    return x;
  };
  if (s.estado === 'reservada') tdB.appendChild(boton('Liberar', 'ghost', 'disponible'));
  else if (s.estado === 'disponible') tdB.appendChild(boton('Reservar', 'ghost', 'reservada'));
  tdB.appendChild(boton('✓ Utilizada', '', 'utilizada'));
  const tr = document.createElement('tr');
  tr.append(td(s.codigo, 'uso-cod'), td(Math.round(s.largo) + '×' + Math.round(s.ancho) + ref), td(s.material_nombre), tdE, tdC, tdB);
  return tr;
}
const USO_TXT = { utilizada: 'utilizada', reservada: 'reservada', disponible: 'liberada (disponible)' };
async function usoCambiar(s, estado, cant) {
  let n = s.cantidad;
  if (cant) {
    n = parseInt(cant.value, 10);
    if (!(n >= 1 && n <= s.cantidad)) { toast('Elige entre 1 y ' + s.cantidad + ' piezas'); return; }
  }
  const desc = s.codigo + ' (' + Math.round(s.largo) + '×' + Math.round(s.ancho) + (s.cantidad > 1 ? ', ' + n + ' de ' + s.cantidad + ' piezas' : '') + ')';
  if (estado === 'utilizada' && !confirm('¿Marcar ' + desc + ' como utilizada? Dejará de estar disponible para los cortes (se puede reactivar en Inventario → Utilizadas).')) return;
  const r = await API.usoSobra(s.id, estado, n);
  if (!r || r.error) { toast('Error: ' + ((r && r.error) || 'sin respuesta del servidor')); return; }
  toast(desc + ' → ' + USO_TXT[estado] + ' ✓');
  await cargarUso();
  cargarInv(false);
}
g('uso-buscar').addEventListener('input', renderUso);
['uso-material', 'uso-estado'].forEach((id) => g(id).addEventListener('change', renderUso));

function mostrarSesionesLista() {
  g('sesion-sin').classList.remove('hide');
  g('sesion-activa-box').classList.add('hide');
  cargarSesiones();
}
async function cargarSesiones() {
  const lista = await API.sesiones();
  const tb = g('sesion-lista'); tb.textContent = '';
  if (!lista.length) { tb.innerHTML = '<tr><td colspan="4" class="muted">Sin sesiones aún.</td></tr>'; return; }
  lista.forEach((s) => {
    const tr = document.createElement('tr');
    const t1 = document.createElement('td'); t1.textContent = (s.nombre || 'Sesión ' + s.id) + ' · ' + fmtFecha(s.created_at);
    const t2 = document.createElement('td'); t2.textContent = s.etiquetas;
    const t3 = document.createElement('td');
    const b = document.createElement('span'); b.className = 'badge ' + (s.estado === 'abierta' ? 'disponible' : 'bloqueada'); b.textContent = s.estado; t3.appendChild(b);
    const t4 = document.createElement('td'); t4.style.whiteSpace = 'nowrap';
    const ab = document.createElement('button'); ab.className = 'mini ghost'; ab.textContent = s.estado === 'abierta' ? 'Abrir' : 'Reabrir';
    ab.addEventListener('click', () => abrirSesion(s.id, s.estado));
    const im = document.createElement('button'); im.className = 'mini ghost'; im.textContent = '🏷️'; im.title = 'Imprimir etiquetas';
    im.addEventListener('click', () => window.open('/etiquetas?tipo=sobras&sesion=' + s.id, '_blank'));
    const del = document.createElement('button'); del.className = 'mini danger'; del.textContent = '×';
    del.addEventListener('click', async () => { await API.borrarSesion(s.id); cargarSesiones(); });
    t4.append(ab, im, del); tr.append(t1, t2, t3, t4); tb.appendChild(tr);
  });
}
async function nuevaSesion() {
  const s = await API.crearSesion(null);
  if (s && s.error) { toast(s.error); return; }
  sesionActiva = s; renderSesionActiva();
}
g('sesion-nueva').addEventListener('click', nuevaSesion);
async function abrirSesion(id, estado) {
  if (estado === 'cerrada') await API.reabrirSesion(id);
  sesionActiva = await API.sesion(id);
  renderSesionActiva();
}
function renderSesionActiva() {
  g('sesion-sin').classList.add('hide');
  g('sesion-activa-box').classList.remove('hide');
  g('sesion-titulo').textContent = (sesionActiva.nombre || 'Sesión ' + sesionActiva.id) + ' · ' + fmtFecha(sesionActiva.created_at);
  renderContador(); renderTablasSesion();
}
function renderContador() {
  const s = sesionActiva;
  const hoja = (s.hoja_tamano || 'A4') + ' ' + (s.hoja_orientacion === 'horizontal' ? 'horizontal' : 'vertical') + ' · ' + s.etiquetas_por_hoja + '/hoja';
  let txt = '<b>' + s.etiquetas + ' etiqueta(s)</b> · ' + s.hojas_completas + ' hoja(s) completa(s)';
  if (s.en_hoja === 0 && s.etiquetas > 0) txt += ' · hoja al tope ✓';
  else txt += ' · faltan ' + s.faltan + ' para la hoja ' + (s.hojas_completas + 1);
  txt += '<br><span class="muted" style="font-size:12px">Hoja: ' + hoja + ' (cámbiala en Ajustes)</span>';
  g('sesion-contador').innerHTML = txt;
}
function renderTablasSesion() {
  const tb = g('sesion-tablas'); tb.textContent = '';
  const sobras = sesionActiva.sobras || [];
  if (!sobras.length) { tb.innerHTML = '<tr><td colspan="6" class="muted">Aún no ingresas tablas.</td></tr>'; return; }
  // Campo editable inline: al cambiar, guarda solo ese campo (PATCH) y refresca.
  const mkNum = (s, campo, val) => {
    const td = document.createElement('td');
    const i = document.createElement('input'); i.type = 'number'; i.className = 'ses-edit'; i.value = Math.round(val);
    i.addEventListener('change', async () => {
      const v = campo === 'cantidad' ? parseInt(i.value, 10) : parseFloat(i.value);
      if (!(v > 0)) { recargarSesion(); return; }
      const r = await API.patchSobra(s.id, { [campo]: v });
      if (r && r.error) toast(r.error);
      recargarSesion();
    });
    td.appendChild(i); return td;
  };
  [...sobras].reverse().forEach((s) => {
    const tr = document.createElement('tr');
    const tcod = document.createElement('td'); tcod.textContent = s.codigo;
    // Material editable: selector del catálogo (al cambiar, corrige el material del registro).
    const tmat = document.createElement('td');
    const selMat = document.createElement('select'); selMat.style.fontSize = '12px'; selMat.style.maxWidth = '180px';
    (window.MATERIALES || []).forEach((m) => {
      const o = document.createElement('option'); o.value = m.id; o.textContent = m.nombre;
      if (s.material_id && String(m.id) === String(s.material_id)) o.selected = true;
      selMat.appendChild(o);
    });
    if (!window.MATERIALES || !window.MATERIALES.length) selMat.innerHTML = '<option>' + s.material_nombre + '</option>';
    selMat.addEventListener('change', async () => {
      const r = await API.patchSobra(s.id, { material_id: parseInt(selMat.value, 10) });
      if (r && r.error) { toast(r.error); return; }
      recargarSesion();
    });
    tmat.appendChild(selMat);
    const tx = document.createElement('td');
    const del = document.createElement('button'); del.className = 'mini danger'; del.textContent = '×';
    del.addEventListener('click', async () => { await API.borrar(s.id); recargarSesion(); });
    tx.appendChild(del);
    tr.append(tcod, mkNum(s, 'largo', s.largo), mkNum(s, 'ancho', s.ancho), tmat, mkNum(s, 'cantidad', s.cantidad), tx);
    tb.appendChild(tr);
  });
}
async function recargarSesion() {
  if (!sesionActiva) return;
  sesionActiva = await API.sesion(sesionActiva.id);
  renderSesionActiva();
}
async function refrescarSesionActiva(detectarHoja) {
  if (!sesionActiva) return;
  const prev = sesionActiva.hojas_completas;
  await recargarSesion();
  if (detectarHoja && sesionActiva.hojas_completas > prev) {
    toast('🏷️ ¡Hoja ' + sesionActiva.hojas_completas + ' completa!');
  } else {
    toast('Tabla ingresada ✓ · faltan ' + sesionActiva.faltan + ' para la hoja ' + (sesionActiva.hojas_completas + 1));
  }
}
g('sesion-imprimir').addEventListener('click', () => {
  if (!sesionActiva || !sesionActiva.etiquetas) { toast('La sesión no tiene etiquetas aún'); return; }
  window.open('/etiquetas?tipo=sobras&sesion=' + sesionActiva.id, '_blank');
});
g('sesion-cerrar').addEventListener('click', async () => {
  if (!sesionActiva) return;
  await API.cerrarSesion(sesionActiva.id);
  toast('Sesión cerrada'); sesionActiva = null; mostrarSesionesLista();
});
g('sesion-volver').addEventListener('click', () => { sesionActiva = null; mostrarSesionesLista(); });

// init
resetMuebleForm();
resetParForm();
cargarMaterialesOpt();
cargarMueblesOpt();
addPieza();

// ===== ÓRDENES DE CORTE =====

async function guardarOrdenCorte() {
  const { plan, material_id, mat } = window.planActual || {};
  if (!plan || !plan.ok) return;

  const idsUsados = plan.sobras_usadas.map((s) => parseInt(String(s.sobra_id).replace(/^S/, ''), 10));
  const esTableros = plan.modo === 'tableros';
  const sobras_ids = esTableros ? [] : idsUsados;
  const tableros_ids = esTableros ? idsUsados : [];
  const datos = JSON.parse(JSON.stringify({
    plan: plan,
    sobras_ids: sobras_ids,
    tableros_ids: tableros_ids,
    piezas: plan.colocaciones.map((c) => ({ nombre: c.pieza, w: c.w, h: c.h, sobra_id: c.sobra_id })),
    cantos_piezas: window.CANTOS_OPT || {},
    muebles: mueblesCargados.map(m => ({
      nombre: m.nombre,
      foto: m.foto || null,
    })),
  }));

  try {
    const r = await API.guardarOrden({
      material_id,
      nombre_material: mat ? mat.nombre : '',
      aprovechamiento_pct: plan.aprovechamiento_pct,
      sobras_usadas: plan.sobras_usadas.length,
      sobras_ids,
      tableros_ids,
      datos,
    });
    if (r && r.ok) {
      toast('Orden de corte N°' + r.id + ' guardada ✓');
    } else {
      toast((r && r.error) || 'Error al guardar orden');
    }
  } catch (e) {
    toast('Error de conexión al guardar orden');
  }
}

async function cargarOrdenes() {
  const cont = g('ordenes-lista');
  cont.innerHTML = '<p class="muted">Cargando…</p>';
  try {
    const ords = await API.ordenes();
    if (!ords.length) { cont.innerHTML = '<p class="muted">No hay órdenes guardadas.</p>'; return; }
    let html = '<table><thead><tr><th>N°</th><th>Fecha</th><th>Material</th><th>Aprov.</th><th>Sobras</th><th>Estado</th><th></th></tr></thead><tbody>';
    ords.forEach((o) => {
      const fecha = new Date(o.created_at).toLocaleDateString('es-EC');
      const est = o.estado === 'completado' ? '<span class="est-ok">✓ Completado</span>' : '<span class="est-pend">⏳ Pendiente</span>';
      html += '<tr>' +
        '<td>' + o.id + '</td>' +
        '<td>' + fecha + '</td>' +
        '<td>' + o.nombre_material + '</td>' +
        '<td>' + o.aprovechamiento_pct + '%</td>' +
        '<td>' + o.sobras_usadas + '</td>' +
        '<td>' + est + '</td>' +
        '<td>' +
        '<button class="ghost mini ver-orden" data-id="' + o.id + '">Ver</button> ' +
        '<button class="ghost mini imprimir-orden" data-id="' + o.id + '">🖨️</button> ' +
        (o.estado === 'pendiente'
          ? '<button class="ghost mini confirmar-orden" data-id="' + o.id + '">✓ Confirmar</button> ' +
            '<button class="ghost mini danger cancelar-orden" data-id="' + o.id + '">✕</button>'
          : '') +
        '</td></tr>';
    });
    html += '</tbody></table>';
    cont.innerHTML = html;

    cont.querySelectorAll('.ver-orden').forEach((b) => b.addEventListener('click', () => verOrden(parseInt(b.dataset.id))));
    cont.querySelectorAll('.imprimir-orden').forEach((b) => b.addEventListener('click', () => {
      window.open('/api/ordenes/' + b.dataset.id + '/imprimir', '_blank');
    }));
    cont.querySelectorAll('.confirmar-orden').forEach((b) => b.addEventListener('click', () => mostrarChecklist(parseInt(b.dataset.id))));
    cont.querySelectorAll('.cancelar-orden').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('¿Cancelar esta orden? Las sobras volverán a disponibles.')) return;
      const r = await API.cancelarOrden(parseInt(b.dataset.id));
      if (r && r.ok) { toast('Orden cancelada'); cargarOrdenes(); }
      else toast((r && r.error) || 'Error al cancelar');
    }));
  } catch (e) { cont.innerHTML = '<p class="muted">Error al cargar órdenes</p>'; }
}

async function verOrden(id) {
  const orden = await API.orden(id);
  if (!orden || !orden.datos) return toast('No se puede mostrar esta orden');

  // Detectar si es multi-color o normal
  if (orden.datos.multi_color && orden.datos.planes) {
    verOrdenColores(orden);
    return;
  }

  if (!orden.datos.plan) return toast('No se puede mostrar esta orden');
  const plan = orden.datos.plan;
  // Cargar cantos guardados
  if (orden.datos.cantos_piezas) window.CANTOS_OPT = orden.datos.cantos_piezas;
  subOpt = 'nuevo'; renderSubOpt();
  const cont = g('plan'); cont.innerHTML = '';
  const planDiv = document.createElement('div'); cont.appendChild(planDiv);
  window.dibujarPlan(plan, planDiv);
  window.scrollTo(0, 0);
}

function verOrdenColores(orden) {
  subOpt = 'nuevo'; renderSubOpt();
  const cont = g('plan'); cont.innerHTML = '';

  const planes = orden.datos.planes || [];

  // Resumen combinado: tableros + piezas
  const resumenDiv = document.createElement('div');
  resumenDiv.className = 'box-res';
  let sobrasHtml = '';
  let piezasHtml = '';

  planes.forEach((pl, i) => {
    const plan = pl.plan || {};
    const colorLabel = pl.color || 'Color #' + (i + 1);
    const sobrasInfo = plan.sobras_info || {};

    // Tableros/sobras usadas
    (plan.sobras_usadas || []).forEach((su) => {
      const info = sobrasInfo[su.sobra_id] || {};
      const codigo = info.codigo || su.sobra_id;
      sobrasHtml += '<div><span class="chip-color">🎨 ' + colorLabel + '</span> • <b>' + codigo + '</b> — ' + Math.round(su.largo) + ' × ' + Math.round(su.ancho) + ' mm</div>';
    });

    // Piezas
    const piezasUnicas = {};
    (plan.colocaciones || []).forEach((c) => {
      const key = c.pieza + '|' + Math.round(c.w) + '×' + Math.round(c.h);
      piezasUnicas[key] = (piezasUnicas[key] || 0) + 1;
    });
    Object.keys(piezasUnicas).forEach((key) => {
      const parts = key.split('|');
      piezasHtml += '<div><span class="chip-color">🎨 ' + colorLabel + '</span> • ' + parts[0] + ' — ' + parts[1] + ' mm ×' + piezasUnicas[key] + '</div>';
    });
  });

  if (sobrasHtml || piezasHtml) {
    resumenDiv.innerHTML =
      (sobrasHtml ? '<h4>📦 Tableros / Sobras a usar</h4>' + sobrasHtml : '') +
      (piezasHtml ? '<h4>🔹 Piezas a cortar</h4>' + piezasHtml : '');
    cont.appendChild(resumenDiv);
  }

  // Planes SVG por color
  planes.forEach((pl, i) => {
    const colorDiv = document.createElement('div');
    colorDiv.className = 'color-bloque';
    const label = document.createElement('div');
    label.className = 'titulo';
    label.textContent = (pl.color || 'Color #' + (i + 1)) + ' · ' + (pl.grosor || '') + 'mm' +
      (pl.marca ? ' · ' + pl.marca : '');
    colorDiv.appendChild(label);
    if (pl.cantos_piezas) window.CANTOS_OPT = pl.cantos_piezas;
    const planDiv = document.createElement('div');
    window.dibujarPlan(pl.plan, planDiv);
    colorDiv.appendChild(planDiv);
    cont.appendChild(colorDiv);
  });

  // Restos al final
  let restosHtml = '';
  planes.forEach((pl, i) => {
    const plan = pl.plan || {};
    const colorLabel = pl.color || 'Color #' + (i + 1);
    const restosFiltrados = (plan.restos || []).filter((r) => Math.round(r.largo) >= 30 && Math.round(r.ancho) >= 30);
    const restosUnicos = {};
    restosFiltrados.forEach((r) => {
      const key = Math.round(r.largo) + '×' + Math.round(r.ancho);
      restosUnicos[key] = (restosUnicos[key] || 0) + 1;
    });
    Object.keys(restosUnicos).forEach((key) => {
      restosHtml += '<div><span class="chip-color">🎨 ' + colorLabel + '</span> • ' + key + ' mm ×' + restosUnicos[key] + '</div>';
    });
  });

  if (restosHtml) {
    const restosDiv = document.createElement('div');
    restosDiv.className = 'box-res abajo';
    restosDiv.innerHTML = '<h4>🔸 Sobras resultantes del corte</h4>' + restosHtml;
    cont.appendChild(restosDiv);
  }

  window.scrollTo(0, 0);
}

async function mostrarChecklist(ordenId) {
  const orden = await API.orden(ordenId);
  if (!orden) return toast('Orden no encontrada');
  const datos = orden.datos;

  // Normalizar a lista de planes: orden normal (datos.plan) o multi-color (datos.planes)
  let planes = [];
  if (datos && datos.multi_color && datos.planes) {
    planes = datos.planes.map((pl) => ({ plan: pl.plan, color: pl.color || '' }));
  } else if (datos && datos.plan) {
    planes = [{ plan: datos.plan, color: '' }];
  }
  planes = planes.filter((p) => p.plan && p.plan.sobras_usadas);
  if (!planes.length) return toast('Datos incompletos');

  let html = '<div class="modal-scroll">';
  planes.forEach((p) => {
    const plan = p.plan;
    const esTableros = plan.modo === 'tableros';
    const sobrasInfo = plan.sobras_info || {};
    if (p.color) html += '<div class="muted" style="margin:6px 0 2px"><b>🎨 ' + p.color + '</b></div>';
    plan.sobras_usadas.forEach((su) => {
      const info = sobrasInfo[su.sobra_id] || {};
      const codigo = info.codigo || su.sobra_id;
      const medida = Math.round(su.largo || 0) + ' × ' + Math.round(su.ancho || 0);
      html += '<label class="fila-chk">' +
        '<input type="checkbox" class="chk-sobra" data-tipo="' + (esTableros ? 'tablero' : 'sobra') + '"' +
        ' value="' + parseInt(String(su.sobra_id).replace(/^S/, ''), 10) + '" checked>' +
        (esTableros ? '🪵 ' : '') + '<b>' + codigo + '</b> — ' + medida + ' mm</label>';
    });
  });
  html += '</div>';
  html += '<div class="modal-acciones">' +
    '<button id="btn-confirmar-corte">Confirmar corte realizado</button>' +
    '<button id="btn-cancelar-chk" class="ghost">Cancelar</button></div>';

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const modal = document.createElement('div');
  modal.className = 'modal-box';
  modal.innerHTML = '<h3>✅ Confirmar corte — Orden N°' + ordenId + '</h3>' +
    '<p class="muted" style="margin-bottom:10px">Marca las sobras/tableros que <b>sí</b> se usaron en este corte:</p>' +
    html;
  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  document.getElementById('btn-confirmar-corte').addEventListener('click', async () => {
    const checks = [...document.querySelectorAll('.chk-sobra:checked')];
    if (!checks.length) { toast('Debes marcar al menos una sobra o tablero'); return; }
    const sobrasConf = checks.filter((c) => c.dataset.tipo !== 'tablero').map((c) => parseInt(c.value));
    const tablerosConf = checks.filter((c) => c.dataset.tipo === 'tablero').map((c) => parseInt(c.value));
    const r = await API.confirmarOrden(ordenId, sobrasConf, tablerosConf);
    if (r && r.ok) {
      toast('Corte confirmado ✓');
      overlay.remove();
      cargarOrdenes();
    } else {
      toast((r && r.error) || 'Error al confirmar');
    }
  });
  document.getElementById('btn-cancelar-chk').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
}

async function cargarSobrasUtilizadas() {
  const cont = g('uti-lista');
  cont.innerHTML = '<tr><td colspan="5" class="muted">Cargando…</td></tr>';
  try {
    const sobras = await API.listar({ estado: 'utilizada' });
    if (!sobras.length) { cont.innerHTML = '<tr><td colspan="5" class="muted">No hay sobras utilizadas.</td></tr>'; return; }
    cont.textContent = '';
    sobras.forEach((s) => {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td><b>' + (s.codigo || '') + '</b></td>' +
        '<td>' + (s.color || '') + ' ' + (s.grosor || '') + 'mm</td>' +
        '<td>' + Math.round(s.largo) + ' × ' + Math.round(s.ancho) + ' mm</td>' +
        '<td>' + s.estado + '</td>' +
        '<td><button class="ghost mini reactivar-sobra" data-id="' + s.id + '">Reactivar</button></td>';
      cont.appendChild(tr);
    });
    cont.querySelectorAll('.reactivar-sobra').forEach((b) => b.addEventListener('click', async () => {
      const r = await API.patchSobra(parseInt(b.dataset.id), { estado: 'disponible' });
      if (r && !r.error) { toast('Sobra reactivada ✓'); cargarSobrasUtilizadas(); }
      else toast('Error al reactivar');
    }));
  } catch (e) { cont.innerHTML = '<tr><td colspan="5" class="muted">Error al cargar</td></tr>'; }
}

async function cargarSobrasReservadas() {
  const cont = g('res-lista');
  cont.innerHTML = '<tr><td colspan="5" class="muted">Cargando…</td></tr>';
  try {
    const sobras = await API.listar({ estado: 'reservada' });
    if (!sobras.length) { cont.innerHTML = '<tr><td colspan="5" class="muted">No hay sobras reservadas.</td></tr>'; return; }
    cont.textContent = '';
    sobras.forEach((s) => {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td><b>' + (s.codigo || '') + '</b></td>' +
        '<td>' + (s.color || '') + ' ' + (s.grosor || '') + 'mm</td>' +
        '<td>' + Math.round(s.largo) + ' × ' + Math.round(s.ancho) + ' mm</td>' +
        '<td><span style="color:#f59e0b">⏳ ' + s.estado + '</span></td>' +
        '<td><button class="ghost mini liberar-sobra" data-id="' + s.id + '">Liberar</button></td>';
      cont.appendChild(tr);
    });
    cont.querySelectorAll('.liberar-sobra').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('¿Liberar esta sobra? Volverá a disponible.')) return;
      const r = await API.patchSobra(parseInt(b.dataset.id), { estado: 'disponible' });
      if (r && !r.error) { toast('Sobra liberada ✓'); cargarSobrasReservadas(); cargarInv(); }
      else toast('Error al liberar');
    }));
  } catch (e) { cont.innerHTML = '<tr><td colspan="5" class="muted">Error al cargar</td></tr>'; }
}

// ===== MUEBLES PARAMÉTRICOS =====

// Autocompletado: dropdown de variables al escribir en los inputs de fórmula
function setupFormulaInput(input) {
  let dd = null;
  let ddClicked = false;
  input.addEventListener('input', () => {
    const val = input.value;
    const cursorPos = input.selectionStart;
    // Buscar palabra incompleta antes del cursor
    const before = val.slice(0, cursorPos);
    const match = before.match(/(A|F|a|f)(ncho|ondo|lto)?$/i);
    if (dd) { dd.remove(); dd = null; }
    if (match) {
      const prefix = match[0].toLowerCase();
      const opts = ['Ancho', 'Fondo', 'Alto'].filter((v) => v.toLowerCase().startsWith(prefix));
      if (opts.length === 0) return;
      dd = document.createElement('div');
      dd.style.cssText = 'position:fixed;background:#1a1f2c;border:1px solid var(--line);border-radius:6px;padding:4px 0;z-index:999;font-size:13px;min-width:120px;box-shadow:0 4px 12px rgba(0,0,0,0.4);cursor:default';
      dd.className = 'par-dd';
      const rect = input.getBoundingClientRect();
      dd.style.left = rect.left + 'px';
      dd.style.top = (rect.bottom + 2) + 'px';
      dd.addEventListener('pointerdown', () => { ddClicked = true; });
      opts.forEach((o) => {
        const item = document.createElement('div');
        item.textContent = o;
        item.style.cssText = 'padding:4px 10px;cursor:pointer';
        item.addEventListener('mouseenter', () => item.style.background = 'var(--accent-soft)');
        item.addEventListener('mouseleave', () => item.style.background = '');
        item.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const start = before.slice(0, -match[0].length);
          const end = val.slice(cursorPos);
          input.value = start + o + end;
          input.focus();
          input.setSelectionRange(start.length + o.length, start.length + o.length);
          if (dd) { dd.remove(); dd = null; }
          input.dispatchEvent(new Event('input'));
        });
        dd.appendChild(item);
      });
      document.body.appendChild(dd);
    }
  });
  input.addEventListener('blur', () => {
    setTimeout(() => {
      if (ddClicked) { ddClicked = false; return; }
      if (dd) { dd.remove(); dd = null; }
    }, 200);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dd) { dd.remove(); dd = null; }
    if (e.key === 'Enter' && dd) {
      e.preventDefault();
      const first = dd.querySelector('div');
      if (first) first.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    }
  });
}

function addParPieza(nombre = '', formL = '', formA = '', cant = '1', rota = true, cantos = [], materialId = null) {
  const tbody = g('par-piezas');
  const tr = document.createElement('tr');
  // Guardar cantos y material_id en el tr para leerParPiezas
  tr.dataset.cantos = JSON.stringify(cantos);
  if (materialId != null) tr.dataset.materialId = materialId;
  // Nombre
  const tdN = document.createElement('td');
  const iN = document.createElement('input'); iN.type = 'text'; iN.value = nombre; iN.placeholder = 'lateral';
  tdN.appendChild(iN); tr.appendChild(tdN);
  // Fórmula largo
  const tdL = document.createElement('td');
  const iL = document.createElement('input'); iL.type = 'text'; iL.value = formL; iL.placeholder = 'Fondo+15 o 500';
  setupFormulaInput(iL);
  tdL.appendChild(iL); tr.appendChild(tdL);
  // Fórmula ancho
  const tdA = document.createElement('td');
  const iA = document.createElement('input'); iA.type = 'text'; iA.value = formA; iA.placeholder = 'Ancho-30 o 400';
  setupFormulaInput(iA);
  tdA.appendChild(iA); tr.appendChild(tdA);
  // Cantidad
  const tdC = document.createElement('td');
  const iC = document.createElement('input'); iC.type = 'number'; iC.value = cant; iC.min = '1';
  tdC.appendChild(iC); tr.appendChild(tdC);
  // Rota
  const tdR = document.createElement('td'); tdR.style.textAlign = 'center';
  const chk = document.createElement('input'); chk.type = 'checkbox'; chk.checked = rota; chk.style.width = 'auto';
  tdR.appendChild(chk); tr.appendChild(tdR);
  // Eliminar
  const tdX = document.createElement('td');
  const x = document.createElement('button'); x.type = 'button'; x.className = 'mini danger'; x.textContent = '×';
  x.addEventListener('click', () => tr.remove());
  tdX.appendChild(x); tr.appendChild(tdX);
  tbody.appendChild(tr);
}

function leerParPiezas() {
  return [...document.querySelectorAll('#par-piezas tr')].map((tr) => {
    const i = tr.querySelectorAll('input');
    const formulaL = i[1].value.trim();
    const formulaA = i[2].value.trim();
    const esFormula = (txt) => /[A-Za-z]/.test(txt);
    // Leer cantos del data attribute (vienen de conversión o edición)
    let cantos = [];
    try { if (tr.dataset.cantos) cantos = JSON.parse(tr.dataset.cantos); } catch (e) { /* ignorar */ }
    const p = {
      nombre: i[0].value.trim() || 'pieza',
      cantidad: parseInt(i[3].value || '1', 10),
      puede_rotar: i[4].checked,
      cantos,
      material_id: tr.dataset.materialId ? parseInt(tr.dataset.materialId, 10) : null,
    };
    if (esFormula(formulaL)) { p.formula_largo = formulaL; p.largo_fijo = null; }
    else { p.formula_largo = null; p.largo_fijo = parseFloat(formulaL) || 0; }
    if (esFormula(formulaA)) { p.formula_ancho = formulaA; p.ancho_fijo = null; }
    else { p.formula_ancho = null; p.ancho_fijo = parseFloat(formulaA) || 0; }
    return p;
  }).filter((p) => (p.formula_largo || p.largo_fijo > 0) && (p.formula_ancho || p.ancho_fijo > 0));
}

async function cargarParLista() {
  const tb = g('par-lista');
  try {
    const list = await API.parametricos();
    if (!list.length) { tb.innerHTML = '<tr><td colspan="3" class="muted">No hay muebles paramétricos.</td></tr>'; return; }
    tb.textContent = '';
    list.forEach((m) => {
      const tr = document.createElement('tr');
      let tdFoto = '<td></td>';
      if (m.foto) tdFoto = `<td><img src="/img/muebles/${m.foto}" style="max-width:96px;max-height:72px;border-radius:4px;display:block;margin:0 auto"></td>`;
      tr.innerHTML = `${tdFoto}<td>${m.nombre}</td><td>${m.piezas ? m.piezas.length : '—'} piezas</td><td>
        <button class="ghost mini edit-par" data-id="${m.id}">✏️</button>
        <button class="ghost mini danger del-par" data-id="${m.id}">×</button>
      </td>`;
      tb.appendChild(tr);
    });
    tb.querySelectorAll('.edit-par').forEach((b) => b.addEventListener('click', () => editarPar(parseInt(b.dataset.id))));
    tb.querySelectorAll('.del-par').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('¿Eliminar este mueble paramétrico?')) return;
      await API.borrarParametrico(parseInt(b.dataset.id));
      cargarParLista();
    }));
  } catch (e) { tb.innerHTML = '<tr><td colspan="3" class="muted">Error al cargar</td></tr>'; }
}

async function editarPar(id) {
  try {
    // Asegurar materiales cargados
    if (!window.MATERIALES || !window.MATERIALES.length) {
      try { window.MATERIALES = await API.materiales(); } catch (e) { /* sin conexion */ }
    }

    const m = await API.parametrico(id);
    if (!m) return;
    parEditId = m.id;
    // Foto
    parFotoData = null;
    if (m.foto) {
      g('par-foto-prev').src = '/img/muebles/' + m.foto;
      g('par-foto-prev').style.display = 'inline';
      g('par-foto-quitar').style.display = 'inline-block';
      parFotoData = m.foto;
    } else {
      g('par-foto-prev').style.display = 'none';
      g('par-foto-quitar').style.display = 'none';
      g('par-foto-input').value = '';
    }
    g('par-nombre').value = m.nombre;
    g('par-piezas').textContent = '';
    const vars = m.variables || {};
    g('par-prev-ancho').value = (vars.ancho || {}).defecto || 500;
    g('par-prev-fondo').value = (vars.fondo || {}).defecto || 400;
    g('par-prev-alto').value = (vars.alto || {}).defecto || 400;
    (m.piezas || []).forEach((p) => {
      addParPieza(p.nombre, p.formula_largo || (p.largo_fijo ? String(p.largo_fijo) : ''), p.formula_ancho || (p.ancho_fijo ? String(p.ancho_fijo) : ''), p.cantidad, p.puede_rotar, p.cantos || [], p.material_id || null);
    });
    g('par-guardar').textContent = 'Actualizar mueble paramétrico';
    g('par-cancelar').classList.remove('hide');
  } catch (e) { toast('Error al cargar mueble paramétrico'); }
}

function resetParForm() {
  parEditId = null;
  parFotoData = null;
  g('par-foto-prev').style.display = 'none';
  g('par-foto-quitar').style.display = 'none';
  g('par-foto-input').value = '';
  g('par-nombre').value = '';
  g('par-piezas').textContent = '';
  g('par-prev-result').textContent = '';
  g('par-guardar').textContent = 'Guardar mueble paramétrico';
  g('par-cancelar').classList.add('hide');
  addParPieza();
}

// Convierte un mueble normal a paramétrico: copia piezas con medidas fijas
function convertirAParametrico(m) {
  subMue = 'parametricos';
  renderSubMue();
  resetParForm();
  g('par-nombre').value = m.nombre + ' (param)';
  g('par-piezas').textContent = '';
  // Usar variables guardadas en datos del mueble normal como defaults
  const d = (m.datos && typeof m.datos === 'object') ? m.datos : {};
  g('par-prev-ancho').value = d.ancho || 800;
  g('par-prev-fondo').value = d.fondo || 500;
  g('par-prev-alto').value = d.alto || 600;
  (m.piezas || []).forEach((p) => {
    // Copiamos con medidas fijas + cantos + rota. El usuario luego reemplaza con fórmulas.
    addParPieza(p.nombre, String(Math.round(p.largo)), String(Math.round(p.ancho)), p.cantidad, p.puede_rotar, p.cantos || []);
  });
  toast('Mueble copiado a paramétrico. Cambia las medidas fijas por fórmulas y guarda.');
}

g('par-add-pieza').addEventListener('click', () => addParPieza());
g('par-cancelar').addEventListener('click', resetParForm);

// Paleta de cantos del mueble paramétrico actual (se puebla al cargar/convertir)
let parPaletaCantos = [];

function buildParPaletaCantos() {
  // Derivar paleta de los cantos definidos en las piezas del formulario
  const map = new Map();
  document.querySelectorAll('#par-piezas tr').forEach((tr) => {
    let cantos = [];
    try { if (tr.dataset.cantos) cantos = JSON.parse(tr.dataset.cantos); } catch (e) {}
    cantos.forEach((c) => {
      if (c.filo) map.set(c.filo + '|' + (c.mm || 1), { nombre: c.filo, mm: c.mm || 1 });
    });
  });
  parPaletaCantos = [...map.values()].map((c, i) => ({ ...c, color: PALETA_CANTO[i % PALETA_CANTO.length] }));
}

g('par-prev-btn').addEventListener('click', () => {
  const ancho = parseFloat(g('par-prev-ancho').value) || 0;
  const fondo = parseFloat(g('par-prev-fondo').value) || 0;
  const alto = parseFloat(g('par-prev-alto').value) || 0;
  if (!ancho || !fondo || !alto) { g('par-prev-result').innerHTML = '<span class="muted">Ingresa Ancho, Fondo y Alto.</span>'; g('tbl-par-prev').classList.add('hide'); return; }
  const vars = { Ancho: ancho, Fondo: fondo, Alto: alto };
  const piezas = leerParPiezas();
  if (!piezas.length) { g('par-prev-result').innerHTML = '<span class="muted">Añade al menos una pieza.</span>'; g('tbl-par-prev').classList.add('hide'); return; }

  buildParPaletaCantos();
  // Guardar cantos editados previamente
  const cantosPrevios = leerCantosPreview();

  const tbody = g('tbl-par-prev-body');
  tbody.textContent = '';
  const lados = ['superior', 'inferior', 'izquierda', 'derecha'];

  piezas.forEach((p, idx) => {
    let largo, anchoMed;
    if (p.formula_largo) {
      try { largo = evaluarLocal(p.formula_largo, vars); } catch (e) { largo = '⚠'; }
    } else { largo = Math.round(p.largo_fijo || 0); }
    if (p.formula_ancho) {
      try { anchoMed = evaluarLocal(p.formula_ancho, vars); } catch (e) { anchoMed = '⚠'; }
    } else { anchoMed = Math.round(p.ancho_fijo || 0); }

    const prev = cantosPrevios[idx] || {};
    const tr = document.createElement('tr');

    // Nombre
    const tn = document.createElement('td'); tn.style.fontSize = '12px'; tn.textContent = p.nombre;
    tr.appendChild(tn);

    // Medida (solo lectura)
    const tm = document.createElement('td'); tm.style.fontSize = '12px'; tm.style.whiteSpace = 'nowrap';
    tm.textContent = largo + ' × ' + anchoMed + ' mm';
    tr.appendChild(tm);

    // Material (selector de color)
    const tmat = document.createElement('td');
    const selMat = document.createElement('select');
    selMat.style.cssText = 'width:120px;font-size:11px';
    selMat.dataset.idx = idx; selMat.className = 'par-mat';
    const oMat0 = document.createElement('option'); oMat0.value = ''; oMat0.textContent = '—';
    oMat0.dataset.color = '';
    selMat.appendChild(oMat0);
    (window.MATERIALES || []).forEach((m) => {
      const om = document.createElement('option');
      om.value = m.id;
      om.textContent = (m.nombre_marca || '') + ' ' + m.color + ' ' + m.grosor + 'mm';
      om.dataset.color = m.color_hex || '';
      if (String(m.id) === String(p.material_id)) om.selected = true;
      selMat.appendChild(om);
    });
    selMat.addEventListener('change', () => {
      const o = selMat.options[selMat.selectedIndex];
      selMat.style.backgroundColor = (o && o.dataset.color) ? o.dataset.color + '33' : '';
    });
    tmat.appendChild(selMat); tr.appendChild(tmat);
    // Aplicar color inicial
    const oMatSel = selMat.options[selMat.selectedIndex];
    if (oMatSel && oMatSel.dataset.color) selMat.style.backgroundColor = oMatSel.dataset.color + '33';

    // Cantos: dropdowns con colores, igual que en muebles normales
    lados.forEach((lado) => {
      const orig = (p.cantos || []).find((c) => c.lado === lado);
      const pre = prev[lado];
      const cantoElegido = pre || orig || null;

      const td = document.createElement('td'); td.style.padding = '2px 1px';
      const sel = document.createElement('select');
      sel.style.cssText = 'width:110px;font-size:11px';
      sel.dataset.idx = idx; sel.dataset.lado = lado; sel.className = 'par-canto';
      const o0 = document.createElement('option'); o0.value = ''; o0.textContent = '—';
      o0.dataset.mm = ''; o0.dataset.color = '';
      sel.appendChild(o0);
      parPaletaCantos.forEach((pc) => {
        const o = document.createElement('option');
        o.value = pc.nombre + '|' + pc.mm;
        o.textContent = pc.nombre + ' ' + pc.mm + 'mm';
        o.dataset.mm = pc.mm;
        o.dataset.color = pc.color;
        if (cantoElegido && cantoElegido.filo === pc.nombre && Number(cantoElegido.mm) === pc.mm) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', () => {
        const o = sel.options[sel.selectedIndex];
        sel.style.backgroundColor = (o && o.dataset.color) ? o.dataset.color + '44' : '';
      });
      td.appendChild(sel); tr.appendChild(td);
      setTimeout(() => { const o = sel.options[sel.selectedIndex]; if (o && o.dataset.color) sel.style.backgroundColor = o.dataset.color + '44'; }, 0);
    });

    // Cantidad (con steppers)
    const tq = document.createElement('td');
    const wrapQ = document.createElement('span'); wrapQ.className = 'numcell';
    const iq = document.createElement('input');
    iq.type = 'number'; iq.min = '1'; iq.dataset.idx = idx; iq.className = 'par-prev-cant sin-spin';
    iq.style.cssText = 'width:44px'; iq.value = p.cantidad || 1;
    wrapQ.appendChild(iq);
    const st = document.createElement('span'); st.className = 'stepper';
    const up = document.createElement('button'); up.type = 'button'; up.className = 'step'; up.textContent = '+';
    up.addEventListener('click', () => { iq.value = (parseInt(iq.value, 10) || 0) + 1; });
    const dn = document.createElement('button'); dn.type = 'button'; dn.className = 'step'; dn.textContent = '−';
    dn.addEventListener('click', () => { iq.value = Math.max(1, (parseInt(iq.value, 10) || 1) - 1); });
    st.append(up, dn); wrapQ.appendChild(st);
    tq.appendChild(wrapQ); tr.appendChild(tq);

    // Rota
    const trt = document.createElement('td'); trt.style.textAlign = 'center';
    const chkR = document.createElement('input'); chkR.type = 'checkbox';
    chkR.style.cssText = 'width:auto';
    chkR.dataset.idx = idx; chkR.className = 'par-prev-rota';
    chkR.checked = p.puede_rotar !== false;
    trt.appendChild(chkR); tr.appendChild(trt);

    tbody.appendChild(tr);
  });
  g('par-prev-result').textContent = '';
  g('tbl-par-prev').classList.remove('hide');
});

// Leer cantos desde la tabla de preview (dropdowns)
function leerCantosPreview() {
  const out = {};
  document.querySelectorAll('.par-canto').forEach((sel) => {
    if (!sel.value) return;
    const idx = parseInt(sel.dataset.idx);
    const lado = sel.dataset.lado;
    const [filo, mm] = sel.value.split('|');
    if (!filo) return;
    if (!out[idx]) out[idx] = {};
    out[idx][lado] = { filo, mm: parseFloat(mm) || 1 };
  });
  return out;
}

// Armar piezas desde la preview (con cantos, cantidad, rota y material actualizados)
function leerPiezasPreview(piezasForm) {
  const cantosPrev = leerCantosPreview();
  return piezasForm.map((p, idx) => {
    const elCant = document.querySelector('.par-prev-cant[data-idx="' + idx + '"]');
    const elRota = document.querySelector('.par-prev-rota[data-idx="' + idx + '"]');
    const elMat = document.querySelector('.par-mat[data-idx="' + idx + '"]');
    const c = cantosPrev[idx] || {};
    const cantos = [];
    ['superior', 'inferior', 'izquierda', 'derecha'].forEach((lado) => {
      if (c[lado]) cantos.push({ lado, filo: c[lado].filo, mm: c[lado].mm });
    });
    // Si no hay cantos en preview, mantener los originales de la pieza
    const cantosFinal = cantos.length ? cantos : (p.cantos || []);
    return {
      ...p,
      cantidad: elCant ? parseInt(elCant.value || '1', 10) : (p.cantidad || 1),
      puede_rotar: elRota ? elRota.checked : p.puede_rotar,
      material_id: elMat && elMat.value ? parseInt(elMat.value, 10) : (p.material_id || null),
      cantos: cantosFinal,
    };
  });
}

function evaluarLocal(formula, vars) {
  let expr = formula.trim();
  // Reemplazar variables (case insensitive) por sus valores numéricos
  expr = expr.replace(/\bAncho\b/gi, vars.Ancho);
  expr = expr.replace(/\bFondo\b/gi, vars.Fondo);
  expr = expr.replace(/\bAlto\b/gi, vars.Alto);
  // Eliminar espacios sobrantes y verificar que solo queden números y operadores
  expr = expr.replace(/\s+/g, '');
  if (!/^[\d+\-*/().]+$/.test(expr)) throw new Error('fórmula inválida: ' + expr);
  const res = Function('"use strict"; return (' + expr + ')')();
  return Math.round(Math.max(0, Number(res) || 0));
}

// --- Foto del paramétrico ---
g('par-foto-input').addEventListener('change', (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    g('par-foto-prev').src = reader.result;
    g('par-foto-prev').style.display = 'inline';
    g('par-foto-quitar').style.display = 'inline-block';
    parFotoData = reader.result;
  };
  reader.readAsDataURL(file);
});
g('par-foto-quitar').addEventListener('click', () => {
  parFotoData = null;
  g('par-foto-prev').style.display = 'none';
  g('par-foto-quitar').style.display = 'none';
  g('par-foto-input').value = '';
});

g('par-guardar').addEventListener('click', async () => {
  const nombre = g('par-nombre').value.trim();
  if (!nombre) { toast('Ingresa un nombre'); return; }
  const piezasForm = leerParPiezas();
  if (!piezasForm.length) { toast('Añade al menos una pieza'); return; }
  // Si la vista previa está visible, usar cantos/rota/cantidad editados ahí
  const tienePreview = !g('tbl-par-prev').classList.contains('hide');
  const piezas = tienePreview ? leerPiezasPreview(piezasForm) : piezasForm;
  const vars = {
    ancho: { defecto: parseFloat(g('par-prev-ancho').value) || 500, min: 100, max: 3000 },
    fondo: { defecto: parseFloat(g('par-prev-fondo').value) || 400, min: 100, max: 3000 },
    alto: { defecto: parseFloat(g('par-prev-alto').value) || 400, min: 100, max: 3000 },
  };
  const body = { nombre, variables: vars, piezas, datos: null };
  const r = parEditId ? await API.editarParametrico(parEditId, body) : await API.crearParametrico(body);
  if (r && r.error) { toast(r.error); return; }
  // Subir foto si hay nueva
  if (parFotoData && parFotoData.startsWith('data:')) {
    try { await API.subirFotoParametrico(r.id, parFotoData); } catch (e) { /* ignorar */ }
  }
  toast(parEditId ? 'Mueble paramétrico actualizado ✓' : 'Mueble paramétrico guardado ✓');
  resetParForm(); cargarParLista();
});
