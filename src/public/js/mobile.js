// Vista móvil (taller). Secciones de la barra inferior:
//   Ingreso  — sobra nueva, libre o en una sesión de ingreso (lote con contador de etiquetas)
//   Uso      — Registrar uso: buscar sobras y marcarlas utilizadas / reservadas (o liberarlas)
//   Sobras   — inventario (sin utilizadas: editar, borrar, etiquetas) y utilizadas (reactivar)
//   Tableros — registrar, editar y borrar tableros completos
//   Más      — órdenes de corte (ver, confirmar, cancelar), resumen del inventario y proyectos (consulta + cotización)
// Optimización, muebles, materiales, marcas y la edición de proyectos quedan en la versión de escritorio.
const g = (id) => document.getElementById(id);

// Elemento con clase y texto (siempre textContent: nunca se inserta HTML).
function el(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
}
function boton(txt, cls, fn) { const b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', fn); return b; }
function vacio(cont, txt) { cont.textContent = ''; cont.appendChild(el('p', 'muted', txt)); }
function segmento(ids, activo) { ids.forEach((id) => g(id).classList.toggle('active', id === activo)); }
const medida = (x) => Math.round(x.largo) + '×' + Math.round(x.ancho);
const util = (s) => (s.por_refilar ? ' (útil ' + Math.round(s.largo_util) + '×' + Math.round(s.ancho_util) + ')' : '');
const dinero = (n) => (n != null ? fmtMoneda(n) : null);
const fmtArea = (m2) => (m2 > 0 && m2 < 0.01 ? '<0.01 m²' : m2.toFixed(2) + ' m²');
const r2 = (x) => Math.round(x * 100) / 100;

// Preferencias del celular (sección, modo, sesión abierta, último material). Si el navegador no deja
// guardar (modo privado), simplemente no se recuerdan.
function recordar(k, v) {
  try { if (v == null) localStorage.removeItem('sobras-m-' + k); else localStorage.setItem('sobras-m-' + k, String(v)); } catch (e) { /* sin almacenamiento */ }
}
function recordado(k) { try { return localStorage.getItem('sobras-m-' + k); } catch (e) { return null; } }

// Sesión vencida: cualquier 401 de la API lleva al login. Sin red: aviso en vez de quedarse colgado.
const fetchOriginal = window.fetch.bind(window);
window.fetch = async (...args) => {
  const r = await fetchOriginal(...args);
  if (r.status === 401) location.href = '/login';
  return r;
};
window.addEventListener('unhandledrejection', () => toast('Sin conexión con el servidor. Revisa el internet e inténtalo de nuevo.'));

// ===== Navegación =====
const VISTAS = ['reg', 'uso', 'inv', 'tab', 'mas'];
function ver(v) {
  recordar('vista', v);
  VISTAS.forEach((x) => {
    g('sec-' + x).classList.toggle('hide', x !== v);
    g('nav-' + x).classList.toggle('active', x === v);
  });
  if (v !== 'reg' && editSobra) resetSobraForm(); // salir de la sección cancela la edición
  window.scrollTo(0, 0);
  if (v === 'reg') aplicarModo();
  if (v === 'uso') cargarUso();
  if (v === 'inv') verSubInv(subInv);
  if (v === 'tab') cargarTableros();
  if (v === 'mas') verMas(subMas);
}
VISTAS.forEach((x) => g('nav-' + x).addEventListener('click', () => ver(x)));
g('salir').addEventListener('click', () => API.logout());
// Al buscar, "Intro" cierra el teclado.
['uso-buscar', 'f-buscar', 'uti-buscar', 't-buscar', 'pro-buscar'].forEach((id) =>
  g(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); }));

// ===== Materiales =====
function llenarConMateriales(sel, primera) {
  const actual = sel.value;
  sel.textContent = '';
  if (primera) sel.appendChild(new Option(primera, ''));
  (window.MATERIALES || []).forEach((m) => sel.appendChild(new Option(m.nombre, m.id)));
  sel.value = actual;
  if (sel.selectedIndex < 0) sel.selectedIndex = 0;
}
async function refrescarMateriales() {
  await llenarSelectMaterial(g('material'), g('material').value || recordado('material'));
  ['f-material', 'uso-material'].forEach((id) => llenarConMateriales(g(id), 'Todos'));
  llenarConMateriales(g('t-material'));
  actualizarVetaHint();
}
function actualizarVetaHint() {
  const mat = materialPorId(g('material').value);
  g('veta-hint').classList.toggle('hide', !(mat && mat.tiene_veta));
}
g('material').addEventListener('change', () => { recordar('material', g('material').value); actualizarVetaHint(); });

// ===== INGRESO (libre / sesión) =====
initRefilado(g);
let modo = recordado('modo') === 'sesion' ? 'sesion' : 'libre';
let sesionActiva = null;
let editSobra = null; // sobra que se está editando
let volverA = 'reg';  // sección a la que se vuelve al terminar la edición

// Editar es un formulario aparte: sin el selector de modo ni la sesión.
// En modo sesión el formulario aparece solo con una sesión abierta.
function aplicarModo() {
  const enSesion = modo === 'sesion', editando = !!editSobra;
  segmento(['modo-libre', 'modo-sesion'], enSesion ? 'modo-sesion' : 'modo-libre');
  g('reg-modos').classList.toggle('hide', editando);
  g('card-sesion').classList.toggle('hide', editando || !enSesion);
  g('card-registro').classList.toggle('hide', !editando && enSesion && !sesionActiva);
  g('card-ses-tablas').classList.toggle('hide', editando || !enSesion || !sesionActiva);
  if (!editando) g('guardar').textContent = enSesion ? 'Agregar a la sesión' : 'Guardar sobra';
  if (enSesion && !editando) { if (sesionActiva) renderSesionActiva(); else mostrarSesiones(); }
}
g('modo-libre').addEventListener('click', () => { modo = 'libre'; recordar('modo', modo); aplicarModo(); });
g('modo-sesion').addEventListener('click', () => { modo = 'sesion'; recordar('modo', modo); aplicarModo(); });

function limpiarForm() {
  ['largo', 'ancho', 'nota_estado', 'ubicacion'].forEach((i) => (g(i).value = ''));
  g('cantidad').value = 1;
  [...g('estado').options].slice(3).forEach((o) => o.remove()); // quita un estado agregado al editar
  g('estado').value = 'disponible';
  g('por_refilar').checked = false; g('refilado-box').classList.add('hide');
  LADOS_REFIL.forEach((id) => (g(id).value = 0)); sincronizarRefilado(g);
}
function resetSobraForm() {
  editSobra = null;
  limpiarForm();
  const m = recordado('material');
  if (m && materialPorId(m)) g('material').value = m;
  actualizarVetaHint();
  g('s-titulo').textContent = 'Nueva sobra';
  g('s-cancelar').classList.add('hide');
}
// Estado de la sobra en el selector (si es uno que el formulario no ofrece, ej. utilizada, se agrega).
function ponerEstado(v) {
  const sel = g('estado');
  if (![...sel.options].some((o) => o.value === v)) sel.appendChild(new Option(v.charAt(0).toUpperCase() + v.slice(1), v));
  sel.value = v;
}
async function editarSobra(id, desde) {
  const s = await API.sobra(id);
  if (!s || s.error) { toast('Error: ' + ((s && s.error) || 'no se pudo cargar la sobra')); return; }
  editSobra = s; volverA = desde;
  ver('reg');
  limpiarForm();
  await llenarSelectMaterial(g('material'), s.material_id);
  g('largo').value = Math.round(s.largo);
  g('ancho').value = Math.round(s.ancho);
  g('cantidad').value = s.cantidad;
  ponerEstado(s.estado);
  g('por_refilar').checked = !!s.por_refilar;
  g('refilado-box').classList.toggle('hide', !s.por_refilar);
  LADOS_REFIL.forEach((lado) => (g(lado).value = s[lado] || 0));
  sincronizarRefilado(g);
  g('nota_estado').value = s.nota_estado || '';
  g('ubicacion').value = s.ubicacion || '';
  actualizarVetaHint();
  g('s-titulo').textContent = 'Editar sobra ' + s.codigo;
  g('guardar').textContent = 'Guardar cambios';
  g('s-cancelar').classList.remove('hide');
}
async function terminarEdicion() {
  const destino = volverA;
  resetSobraForm();
  if (destino !== 'reg') { ver(destino); return; }
  if (modo === 'sesion' && sesionActiva) await recargarSesion();
  aplicarModo();
}
g('s-cancelar').addEventListener('click', terminarEdicion);

g('guardar').addEventListener('click', async () => {
  const btn = g('guardar');
  if (btn.disabled) return; // evita guardar dos veces con un doble toque
  const s = leerFormSobra(g);
  const err = validarSobra(s);
  if (err) { toast(err); return; }
  btn.disabled = true;
  try {
    if (editSobra) {
      const r = await API.editar(editSobra.id, s);
      if (!r || r.error) { toast('Error: ' + ((r && r.error) || 'sin respuesta del servidor')); return; }
      toast(r.codigo + ' actualizada ✓');
      await terminarEdicion();
      return;
    }
    if (modo === 'sesion') {
      if (!sesionActiva) { toast('Abre o inicia una sesión primero'); return; }
      s.sesion_id = sesionActiva.id;
    }
    const r = await API.crear(s);
    if (!r || r.error) { toast('Error: ' + ((r && r.error) || 'sin respuesta del servidor')); return; }
    limpiarForm();
    if (modo === 'sesion') await avisarIngresoSesion(r.codigo);
    else toast(r.codigo + ' guardada ✓');
    g('largo').focus();
  } finally {
    btn.disabled = false;
  }
});

// ---- Sesiones de ingreso ----
async function mostrarSesiones() {
  g('sesion-sin').classList.remove('hide');
  g('sesion-activa-box').classList.add('hide');
  const cont = g('sesion-lista');
  const lista = await API.sesiones();
  if (!Array.isArray(lista) || !lista.length) { vacio(cont, 'Sin sesiones aún.'); return; }
  cont.textContent = '';
  lista.slice(0, 30).forEach((s) => {
    const nombre = (s.nombre || 'Sesión ' + s.id) + ' · ' + fmtFecha(s.created_at);
    const top = el('div', 'm-fila');
    top.append(el('b', null, nombre), el('span', 'badge ' + (s.estado === 'abierta' ? 'disponible' : 'bloqueada'), s.estado));
    const acc = el('div', 'm-acciones');
    acc.append(
      boton(s.estado === 'abierta' ? 'Abrir' : 'Reabrir', 'mini', () => abrirSesion(s.id, s.estado)),
      boton('🏷️ Etiquetas', 'ghost mini', () => imprimirSesion(s)),
      boton('Borrar', 'danger mini', async () => {
        if (!confirm('¿Borrar la sesión «' + nombre + '»? Sus sobras se quedan en el inventario.')) return;
        await API.borrarSesion(s.id);
        mostrarSesiones();
      }));
    const item = el('div', 'm-item');
    item.append(top, el('div', 'm-meta', s.etiquetas + ' etiqueta(s) · ' + s.tablas + ' tabla(s)'), acc);
    cont.appendChild(item);
  });
}
function imprimirSesion(s) {
  if (!s.etiquetas) { toast('La sesión no tiene etiquetas aún'); return; }
  window.open('/etiquetas?tipo=sobras&sesion=' + s.id, '_blank');
}
function usarSesion(s) { sesionActiva = s; recordar('sesion', s.id); aplicarModo(); }
g('sesion-nueva').addEventListener('click', async () => {
  const s = await API.crearSesion(null);
  if (!s || s.error) { toast('Error: ' + ((s && s.error) || 'sin respuesta del servidor')); return; }
  usarSesion(s);
  g('largo').focus();
});
async function abrirSesion(id, estado) {
  if (estado === 'cerrada') await API.reabrirSesion(id);
  const s = await API.sesion(id);
  if (!s || s.error) { toast('Error: ' + ((s && s.error) || 'no se pudo abrir la sesión')); return; }
  usarSesion(s);
}
function salirDeSesion() { sesionActiva = null; recordar('sesion', null); aplicarModo(); }
g('sesion-imprimir').addEventListener('click', () => { if (sesionActiva) imprimirSesion(sesionActiva); });
g('sesion-cerrar').addEventListener('click', async () => {
  if (!sesionActiva) return;
  await API.cerrarSesion(sesionActiva.id);
  toast('Sesión cerrada');
  salirDeSesion();
});
g('sesion-volver').addEventListener('click', salirDeSesion);

function renderSesionActiva() {
  const s = sesionActiva;
  g('sesion-sin').classList.add('hide');
  g('sesion-activa-box').classList.remove('hide');
  g('sesion-titulo').textContent = (s.nombre || 'Sesión ' + s.id) + ' · ' + fmtFecha(s.created_at);
  const c = g('sesion-contador'); c.textContent = '';
  const avance = s.en_hoja === 0 && s.etiquetas > 0 ? ' · hoja al tope ✓' : ' · faltan ' + s.faltan + ' para la hoja ' + (s.hojas_completas + 1);
  const hoja = (s.hoja_tamano || 'A4') + ' ' + (s.hoja_orientacion === 'horizontal' ? 'horizontal' : 'vertical') + ' · ' + s.etiquetas_por_hoja + '/hoja';
  c.append(el('b', null, s.etiquetas + ' etiqueta(s)'), ' · ' + s.hojas_completas + ' hoja(s) completa(s)' + avance,
    el('br'), el('span', 'muted', 'Hoja: ' + hoja + ' (se cambia en Ajustes, en la computadora)'));
  renderTablasSesion();
}
function renderTablasSesion() {
  const cont = g('sesion-tablas');
  const sobras = sesionActiva.sobras || [];
  if (!sobras.length) { vacio(cont, 'Aún no ingresas tablas.'); return; }
  cont.textContent = '';
  [...sobras].reverse().forEach((s) => {
    const top = el('div', 'm-fila');
    top.append(el('span', 'm-med', medida(s) + ' mm ×' + s.cantidad), el('span', 'm-cod', s.codigo));
    const acc = el('div', 'm-acciones');
    acc.append(
      boton('✎ Editar', 'ghost mini', () => editarSobra(s.id, 'reg')),
      boton('Borrar', 'danger mini', async () => {
        if (!confirm('¿Borrar ' + s.codigo + ' (' + medida(s) + ' mm)?')) return;
        await API.borrar(s.id);
        recargarSesion();
      }));
    const item = el('div', 'm-item');
    item.append(top, el('div', 'm-meta', s.material_nombre + (s.estado !== 'disponible' ? ' · ' + s.estado : '')), acc);
    cont.appendChild(item);
  });
}
async function recargarSesion() {
  if (!sesionActiva) return;
  const s = await API.sesion(sesionActiva.id);
  if (!s || s.error) { salirDeSesion(); return; }
  sesionActiva = s;
  renderSesionActiva();
}
async function avisarIngresoSesion(codigo) {
  const prev = sesionActiva.hojas_completas;
  await recargarSesion();
  if (!sesionActiva) return;
  if (sesionActiva.hojas_completas > prev) toast('🏷️ ¡Hoja ' + sesionActiva.hojas_completas + ' completa! (' + codigo + ')');
  else toast(codigo + ' ingresada ✓ · faltan ' + sesionActiva.faltan + ' para la hoja ' + (sesionActiva.hojas_completas + 1));
}

// ===== REGISTRAR USO =====
let usoLista = []; // sobras no utilizadas
const USO_MAX = 40; // tarjetas que se muestran a la vez
async function cargarUso() {
  const lista = await API.listar();
  usoLista = Array.isArray(lista) ? lista.filter((s) => s.estado !== 'utilizada') : [];
  renderUso();
}
function renderUso() {
  const q = g('uso-buscar').value.trim(), mat = g('uso-material').value, est = g('uso-estado').value;
  const lista = usoLista.filter((s) => (!mat || String(s.material_id) === mat) && (!est || s.estado === est) && usoCoincide(s, q));
  const cont = g('uso-lista');
  if (!lista.length) {
    vacio(cont, q ? 'Ninguna sobra coincide con la búsqueda.' : 'No hay sobras.');
    g('uso-pie').textContent = ''; return;
  }
  cont.textContent = '';
  lista.slice(0, USO_MAX).forEach((s) => cont.appendChild(itemUso(s)));
  g('uso-pie').textContent = lista.length > USO_MAX
    ? 'Mostrando ' + USO_MAX + ' de ' + lista.length + ': escribe más para afinar la búsqueda.' : lista.length + ' sobra(s).';
}
function itemUso(s) {
  const top = el('div', 'm-fila');
  top.append(el('span', 'm-cod', s.codigo), el('span', 'badge ' + s.estado, s.estado));
  const acc = el('div', 'm-acciones');
  // Si hay varias piezas iguales, se elige cuántas cambian de estado.
  let cant = null;
  if (s.cantidad > 1) {
    cant = el('input', 'uso-cant');
    cant.type = 'number'; cant.inputMode = 'numeric'; cant.min = '1'; cant.max = String(s.cantidad); cant.value = '1';
    cant.setAttribute('aria-label', 'Piezas de ' + s.codigo);
    const piezas = el('span', 'm-piezas'); piezas.append(cant, ' de ' + s.cantidad);
    acc.appendChild(piezas);
  }
  const cambiar = async (estado) => {
    let n = s.cantidad;
    if (cant) {
      n = parseInt(cant.value, 10);
      if (!(n >= 1 && n <= s.cantidad)) { toast('Elige entre 1 y ' + s.cantidad + ' piezas'); return; }
    }
    if (await registrarUso(s, estado, n)) cargarUso();
  };
  if (s.estado === 'reservada') acc.appendChild(boton('Liberar', 'ghost', () => cambiar('disponible')));
  else if (s.estado === 'disponible') acc.appendChild(boton('Reservar', 'ghost', () => cambiar('reservada')));
  acc.appendChild(boton('✓ Utilizada', null, () => cambiar('utilizada')));
  const item = el('div', 'm-item');
  item.append(top, el('div', 'm-med', medida(s) + ' mm' + util(s) + (s.cantidad > 1 ? ' ×' + s.cantidad : '')),
    el('div', 'm-meta', [s.material_nombre, s.ubicacion, s.nota_estado].filter(Boolean).join(' · ')), acc);
  return item;
}
let usoTimer;
g('uso-buscar').addEventListener('input', () => { clearTimeout(usoTimer); usoTimer = setTimeout(renderUso, 150); });
['uso-material', 'uso-estado'].forEach((id) => g(id).addEventListener('change', renderUso));

// ===== SOBRAS: inventario y utilizadas =====
const POR_PAGINA = 30;
const inv = { lista: [], visibles: [], n: POR_PAGINA };
const uti = { lista: [], n: POR_PAGINA };
let subInv = 'inv';
function verSubInv(s) {
  subInv = s;
  segmento(['inv-ver-inv', 'inv-ver-uti'], 'inv-ver-' + s);
  g('card-inv').classList.toggle('hide', s !== 'inv');
  g('card-uti').classList.toggle('hide', s !== 'uti');
  if (s === 'inv') cargarInv(); else cargarUti();
}
g('inv-ver-inv').addEventListener('click', () => verSubInv('inv'));
g('inv-ver-uti').addEventListener('click', () => verSubInv('uti'));

// Lista con "Mostrar más" (de POR_PAGINA en POR_PAGINA).
function paginar(cont, btnMas, lista, pag, item, txtVacio) {
  btnMas.classList.toggle('hide', lista.length <= pag.n);
  if (!lista.length) { vacio(cont, txtVacio); return; }
  cont.textContent = '';
  lista.slice(0, pag.n).forEach((x) => cont.appendChild(item(x)));
  btnMas.textContent = 'Mostrar más (' + (lista.length - pag.n) + ' restantes)';
}

async function cargarInv() {
  const p = {};
  if (g('f-material').value) p.material_id = g('f-material').value;
  if (g('f-estado').value) p.estado = g('f-estado').value;
  const lista = await API.listar(p);
  // Las utilizadas no se listan aquí: tienen su propia pestaña.
  inv.lista = Array.isArray(lista) ? lista.filter((s) => s.estado !== 'utilizada') : [];
  inv.n = POR_PAGINA;
  renderInv();
}
function renderInv() {
  const q = g('f-buscar').value.trim();
  inv.visibles = inv.lista.filter((s) => usoCoincide(s, q));
  paginar(g('lista'), g('inv-mas'), inv.visibles, inv, itemSobra, q ? 'Ninguna sobra coincide con la búsqueda.' : 'Sin sobras.');
  const total = inv.visibles.reduce((a, s) => a + (Number(s.costo_total) || 0), 0);
  g('sob-total').textContent = inv.visibles.length ? inv.visibles.length + ' registro(s) · valor ' + fmtMoneda(r2(total)) : '';
}
function itemSobra(s) {
  const top = el('div', 'm-fila');
  top.append(el('span', 'm-med', medida(s) + ' mm ×' + s.cantidad + util(s)), el('span', 'badge ' + s.estado, s.estado));
  const acc = el('div', 'm-acciones');
  acc.append(
    boton('✎ Editar', 'ghost mini', () => editarSobra(s.id, 'inv')),
    boton('Borrar', 'danger mini', async () => {
      if (!confirm('¿Borrar ' + s.codigo + ' (' + medida(s) + ' mm)? No se puede deshacer.')) return;
      const r = await API.borrar(s.id);
      if (!r.ok) { toast('No se pudo borrar'); return; }
      toast(s.codigo + ' borrada');
      cargarInv();
    }));
  const item = el('div', 'm-item');
  item.append(top, el('div', 'm-meta', [s.codigo, s.material_nombre, dinero(s.costo_total), s.ubicacion, s.nota_estado].filter(Boolean).join(' · ')), acc);
  return item;
}
['f-material', 'f-estado'].forEach((id) => g(id).addEventListener('change', cargarInv));
let invTimer;
g('f-buscar').addEventListener('input', () => { clearTimeout(invTimer); invTimer = setTimeout(() => { inv.n = POR_PAGINA; renderInv(); }, 150); });
g('inv-mas').addEventListener('click', () => { inv.n += POR_PAGINA; renderInv(); });
g('et-ultimas').addEventListener('click', () => {
  const n = Math.max(1, parseInt(g('et-num').value || '20', 10));
  const ids = inv.visibles.slice(0, n).map((s) => s.id);
  if (!ids.length) { toast('No hay sobras para etiquetar'); return; }
  window.open('/etiquetas?tipo=sobras&ids=' + ids.join(','), '_blank');
});

async function cargarUti() {
  const lista = await API.listar({ estado: 'utilizada' });
  uti.lista = Array.isArray(lista) ? lista : [];
  uti.n = POR_PAGINA;
  renderUti();
}
function renderUti() {
  const q = g('uti-buscar').value.trim();
  const lista = uti.lista.filter((s) => usoCoincide(s, q));
  paginar(g('uti-lista'), g('uti-mas'), lista, uti, itemUti, q ? 'Ninguna sobra coincide con la búsqueda.' : 'No hay sobras utilizadas.');
}
function itemUti(s) {
  const top = el('div', 'm-fila');
  top.append(el('span', 'm-med', medida(s) + ' mm ×' + s.cantidad), el('span', 'badge utilizada', 'utilizada'));
  const acc = el('div', 'm-acciones');
  acc.appendChild(boton('Reactivar', 'ghost mini', async () => {
    if (!confirm('¿Reactivar ' + s.codigo + '? Volverá a estar disponible para los cortes.')) return;
    const r = await API.patchSobra(s.id, { estado: 'disponible' });
    if (!r || r.error) { toast('Error al reactivar'); return; }
    toast(s.codigo + ' reactivada ✓');
    cargarUti();
  }));
  const item = el('div', 'm-item');
  item.append(top, el('div', 'm-meta', [s.codigo, s.material_nombre, s.ubicacion].filter(Boolean).join(' · ')), acc);
  return item;
}
let utiTimer;
g('uti-buscar').addEventListener('input', () => { clearTimeout(utiTimer); utiTimer = setTimeout(() => { uti.n = POR_PAGINA; renderUti(); }, 150); });
g('uti-mas').addEventListener('click', () => { uti.n += POR_PAGINA; renderUti(); });

// ===== TABLEROS =====
let tabLista = [];
let editTablero = null;
// "Medida completa" rellena y bloquea la medida estándar del material (como en escritorio).
function aplicarCompleta() {
  const mat = materialPorId(g('t-material').value);
  const bloquear = (b) => { g('t-largo').readOnly = b; g('t-ancho').readOnly = b; };
  if (!g('t-completa').checked) { bloquear(false); return; }
  if (mat && mat.largo && mat.ancho) {
    g('t-largo').value = Math.round(mat.largo);
    g('t-ancho').value = Math.round(mat.ancho);
    bloquear(true);
  } else {
    toast('Ese material no tiene medida estándar definida');
    g('t-completa').checked = false;
    bloquear(false);
  }
}
g('t-completa').addEventListener('change', () => {
  if (!g('t-completa').checked) { g('t-largo').value = ''; g('t-ancho').value = ''; }
  aplicarCompleta();
});
g('t-material').addEventListener('change', () => { if (g('t-completa').checked) aplicarCompleta(); });

async function abrirFormTablero(t) {
  editTablero = t || null;
  g('t-completa').checked = false; aplicarCompleta();
  if (t) await llenarSelectMaterial(g('t-material'), t.material_id);
  g('t-largo').value = t ? Math.round(t.largo) : '';
  g('t-ancho').value = t ? Math.round(t.ancho) : '';
  g('t-cantidad').value = t ? t.cantidad : 1;
  g('t-estado').value = t ? t.estado : 'disponible';
  g('t-ubicacion').value = (t && t.ubicacion) || '';
  g('t-notas').value = (t && t.notas) || '';
  g('t-titulo').textContent = t ? 'Editar tablero ' + t.codigo : 'Registrar tablero';
  g('t-guardar').textContent = t ? 'Guardar cambios' : 'Guardar tablero';
  g('card-t-form').classList.remove('hide');
  g('t-nuevo').classList.add('hide');
  window.scrollTo(0, 0);
}
function cerrarFormTablero() {
  editTablero = null;
  g('card-t-form').classList.add('hide');
  g('t-nuevo').classList.remove('hide');
}
g('t-nuevo').addEventListener('click', () => abrirFormTablero(null));
g('t-cancelar').addEventListener('click', cerrarFormTablero);
g('t-guardar').addEventListener('click', async () => {
  const btn = g('t-guardar');
  if (btn.disabled) return;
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
  btn.disabled = true;
  try {
    const r = editTablero ? await API.editarTablero(editTablero.id, body) : await API.crearTablero(body);
    if (!r || r.error) { toast('Error: ' + ((r && r.error) || 'sin respuesta del servidor')); return; }
    toast(r.codigo + (editTablero ? ' actualizado ✓' : ' guardado ✓'));
    cerrarFormTablero();
    cargarTableros();
  } finally {
    btn.disabled = false;
  }
});

async function cargarTableros() {
  const lista = await API.tableros();
  tabLista = Array.isArray(lista) ? lista : [];
  renderTableros();
}
function renderTableros() {
  const q = g('t-buscar').value.trim(), est = g('t-f-estado').value;
  // Por defecto, los utilizados no se listan (como las sobras).
  const lista = tabLista.filter((t) => (est ? t.estado === est : t.estado !== 'utilizada') && usoCoincide(t, q));
  const cont = g('t-lista');
  if (!lista.length) { vacio(cont, q ? 'Ningún tablero coincide con la búsqueda.' : 'Sin tableros.'); g('tab-total').textContent = ''; return; }
  cont.textContent = '';
  lista.forEach((t) => cont.appendChild(itemTablero(t)));
  const total = lista.reduce((a, t) => a + (Number(t.costo_total) || 0), 0);
  g('tab-total').textContent = lista.length + ' registro(s) · valor ' + fmtMoneda(r2(total));
}
function itemTablero(t) {
  const top = el('div', 'm-fila');
  top.append(el('span', 'm-med', medida(t) + ' mm ×' + t.cantidad), el('span', 'badge ' + t.estado, t.estado));
  const acc = el('div', 'm-acciones');
  acc.append(
    boton('✎ Editar', 'ghost mini', () => abrirFormTablero(t)),
    boton('Borrar', 'danger mini', async () => {
      if (!confirm('¿Borrar ' + t.codigo + ' (' + medida(t) + ' mm ×' + t.cantidad + ')? No se puede deshacer.')) return;
      const r = await API.borrarTablero(t.id);
      if (!r.ok) { toast('No se pudo borrar'); return; }
      toast(t.codigo + ' borrado');
      cargarTableros();
    }));
  const item = el('div', 'm-item');
  item.append(top, el('div', 'm-meta', [t.codigo, t.material_nombre, dinero(t.costo_total), t.ubicacion, t.notas].filter(Boolean).join(' · ')), acc);
  return item;
}
let tabTimer;
g('t-buscar').addEventListener('input', () => { clearTimeout(tabTimer); tabTimer = setTimeout(renderTableros, 150); });
g('t-f-estado').addEventListener('change', renderTableros);

// ===== MÁS: órdenes de corte, resumen, proyectos y registro de trabajos =====
const SUBS_MAS = ['ord', 'res', 'pro', 'rt'];
let subMas = SUBS_MAS.includes(recordado('mas')) ? recordado('mas') : 'ord';
function verMas(s) {
  subMas = s; recordar('mas', s);
  segmento(SUBS_MAS.map((x) => 'mas-ver-' + x), 'mas-ver-' + s);
  SUBS_MAS.forEach((x) => g('card-' + x).classList.toggle('hide', s !== x));
  if (s === 'ord') cargarOrdenes();
  if (s === 'res') cargarResumen();
  if (s === 'pro') cargarProyectos();
  if (s === 'rt') cargarRegistro();
}
SUBS_MAS.forEach((s) => g('mas-ver-' + s).addEventListener('click', () => verMas(s)));

// ---- Órdenes de corte: ver (vista imprimible), confirmar el corte o cancelar ----
async function cargarOrdenes() {
  const cont = g('ord-lista');
  vacio(cont, 'Cargando…');
  const ords = await API.ordenes();
  if (!Array.isArray(ords)) { vacio(cont, 'Error al cargar las órdenes'); return; }
  const f = g('ord-filtro').value;
  const lista = ords.filter((o) => !f || o.estado === f);
  if (!lista.length) { vacio(cont, f ? 'No hay órdenes pendientes.' : 'No hay órdenes guardadas.'); return; }
  cont.textContent = '';
  lista.slice(0, 50).forEach((o) => {
    const top = el('div', 'm-fila');
    const hecha = o.estado === 'completado';
    top.append(el('b', null, 'Orden N°' + o.id + ' · ' + fmtFecha(o.created_at)),
      el('span', hecha ? 'est-ok' : 'est-pend', hecha ? '✓ Completada' : '⏳ Pendiente'));
    const acc = el('div', 'm-acciones');
    acc.appendChild(boton('🖨️ Ver orden', 'ghost mini', () => window.open('/api/ordenes/' + o.id + '/imprimir', '_blank')));
    if (o.estado === 'pendiente') {
      acc.append(
        boton('✓ Confirmar corte', 'mini', () => mostrarChecklist(o.id, cargarOrdenes)),
        boton('✕ Cancelar', 'danger mini', async () => {
          if (!confirm('¿Cancelar la orden N°' + o.id + '? Las sobras y tableros reservados volverán a estar disponibles.')) return;
          const r = await API.cancelarOrden(o.id);
          if (r && r.ok) { toast('Orden cancelada'); cargarOrdenes(); } else toast((r && r.error) || 'Error al cancelar');
        }));
    }
    const item = el('div', 'm-item');
    item.append(top, el('div', 'm-meta', [o.nombre_material, 'aprovechamiento ' + o.aprovechamiento_pct + '%',
      o.sobras_usadas + ' sobra(s)/tablero(s)'].join(' · ')), acc);
    cont.appendChild(item);
  });
}
g('ord-filtro').addEventListener('change', cargarOrdenes);

// ---- Resumen del inventario por material (valor y área; sin utilizadas) ----
async function cargarResumen() {
  const cont = g('res-lista');
  vacio(cont, 'Cargando…');
  const [sobrasTodas, tableros] = await Promise.all([API.listar(), API.tableros()]);
  if (!Array.isArray(sobrasTodas) || !Array.isArray(tableros)) { vacio(cont, 'Error al cargar el inventario'); return; }
  const map = {};
  const sumar = (x, k) => {
    const m = map[x.material_id] || (map[x.material_id] = { nombre: x.material_nombre, sob: 0, sobN: 0, sobA: 0, tab: 0, tabN: 0, tabA: 0 });
    m[k] += Number(x.costo_total) || 0;
    m[k + 'N'] += Number(x.cantidad) || 0;
    m[k + 'A'] += (Number(x.largo) * Number(x.ancho) * (Number(x.cantidad) || 0)) / 1e6;
  };
  sobrasTodas.filter((s) => s.estado !== 'utilizada').forEach((s) => sumar(s, 'sob'));
  tableros.filter((t) => t.estado !== 'utilizada').forEach((t) => sumar(t, 'tab'));
  const filas = Object.values(map).map((m) => ({ ...m, total: m.sob + m.tab, area: m.sobA + m.tabA }))
    .sort((a, b) => b.total - a.total || b.area - a.area);
  const tot = filas.reduce((a, m) => ({ sob: a.sob + m.sob, tab: a.tab + m.tab, sobA: a.sobA + m.sobA, tabA: a.tabA + m.tabA }),
    { sob: 0, tab: 0, sobA: 0, tabA: 0 });
  const caja = g('res-total'); caja.textContent = '';
  caja.append(el('b', null, 'Valor ' + fmtMoneda(r2(tot.sob + tot.tab)) + ' · ' + fmtArea(tot.sobA + tot.tabA)), el('br'),
    el('span', 'muted', 'Sobras ' + fmtMoneda(r2(tot.sob)) + ' (' + fmtArea(tot.sobA) + ') · Tableros ' + fmtMoneda(r2(tot.tab)) + ' (' + fmtArea(tot.tabA) + ')'));
  if (!filas.length) vacio(cont, 'Sin sobras ni tableros aún.');
  else {
    cont.textContent = '';
    filas.forEach((m) => {
      const top = el('div', 'm-fila');
      top.append(el('b', null, m.nombre), el('b', 'm-med', fmtMoneda(r2(m.total))));
      const item = el('div', 'm-item');
      item.appendChild(top);
      if (m.sobN) item.appendChild(el('div', 'm-meta', 'Sobras: ' + fmtMoneda(r2(m.sob)) + ' · ' + m.sobN + ' pieza(s) · ' + fmtArea(m.sobA)));
      if (m.tabN) item.appendChild(el('div', 'm-meta', 'Tableros: ' + fmtMoneda(r2(m.tab)) + ' · ' + m.tabN + ' unid. · ' + fmtArea(m.tabA)));
      cont.appendChild(item);
    });
  }
  const usadas = sobrasTodas.filter((s) => s.estado === 'utilizada');
  g('res-util').textContent = usadas.length ? '🔸 Ya utilizadas (no cuentan): ' + usadas.length + ' sobra(s) — ' +
    fmtMoneda(r2(usadas.reduce((a, s) => a + (Number(s.costo_total) || 0), 0))) : '';
}

// ---- Proyectos: solo consulta y la cotización para el cliente ----
let proLista = [];
const numCot = (n) => String(n).padStart(4, '0');
const fechaISO = (f) => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '');
async function cargarProyectos() {
  vacio(g('pro-lista'), 'Cargando…');
  const lista = await API.proyectos();
  if (!Array.isArray(lista)) { vacio(g('pro-lista'), 'Error al cargar los proyectos'); return; }
  proLista = lista;
  renderProyectos();
}
function renderProyectos() {
  const q = g('pro-buscar').value.trim().toLowerCase();
  const lista = proLista.filter((p) => !q || q.split(/\s+/).every((t) => (p.nombre + ' ' + p.cliente_nombre).toLowerCase().includes(t)));
  const cont = g('pro-lista');
  if (!lista.length) { vacio(cont, q ? 'Ningún proyecto coincide con la búsqueda.' : 'Sin proyectos aún.'); return; }
  cont.textContent = '';
  lista.forEach((p) => {
    const top = el('div', 'm-fila');
    top.append(el('b', null, p.nombre), el('b', 'm-med', fmtMoneda(p.totales.final.total)));
    const qc = p.qc && p.qc.hechos > 0 ? (p.qc.hechos >= p.qc.total ? '✓ despiece revisado' : 'control ' + p.qc.hechos + '/' + p.qc.total) : null;
    const acc = el('div', 'm-acciones');
    acc.append(boton(p.cot_numero ? '📄 Cotización N° ' + numCot(p.cot_numero) : '📄 Cotización', 'ghost mini', () => verCotizacion(p)),
      boton('📒 Registro' + (p.fotos.length ? ' (' + p.fotos.length + ' foto' + (p.fotos.length > 1 ? 's' : '') + ')' : ''), 'ghost mini', () => abrirRegistro(p)));
    const item = el('div', 'm-item');
    item.append(top, el('div', 'm-meta', [p.cliente_nombre, fechaISO(p.fecha), p.muebles.length + ' mueble(s)', qc].filter(Boolean).join(' · ')));
    if (p.cobrado_fecha) item.appendChild(el('div', 'm-meta est-ok', '✓ Culminado y cobrado el ' + fechaISO(p.cobrado_fecha)));
    item.appendChild(acc);
    cont.appendChild(item);
  });
}
// Igual que "Imprimir" en escritorio: la primera vez se asigna el número de cotización.
async function verCotizacion(p) {
  const url = '/api/proyectos/' + p.id + '/cotizacion/imprimir';
  if (p.cot_numero) { window.open(url, '_blank'); return; }
  if (!confirm('«' + p.nombre + '» aún no tiene número de cotización. Se le asignará el siguiente (igual que al imprimirla en la computadora). ¿Continuar?')) return;
  const w = window.open('', '_blank'); // se abre ya: si se abre después de esperar al servidor, el navegador la bloquea
  const n = await API.numeroCotizacion(p.id);
  if (!n || n.error) { if (w) w.close(); toast('Error: ' + ((n && n.error) || 'sin respuesta del servidor')); return; }
  p.cot_numero = n.cot_numero;
  renderProyectos();
  if (w) w.location.href = url; else location.href = url;
}
let proTimer;
g('pro-buscar').addEventListener('input', () => { clearTimeout(proTimer); proTimer = setTimeout(renderProyectos, 150); });

// ---- Registro de un proyecto (culminado y cobrado, notas y fotos): panel a pantalla completa ----
// El botón "atrás" del celular cierra el panel (se agrega un paso al historial al abrirlo).
let panelRegistro = null;
function abrirRegistro(p) {
  if (panelRegistro) return;
  const panel = el('div', 'rt-panel');
  const cab = el('div', 'rt-panel-cab');
  cab.append(el('b', null, '📒 ' + p.nombre), boton('✕ Cerrar', 'ghost mini', () => history.back()));
  panel.append(cab, RT.tarjeta(p));
  document.body.appendChild(panel);
  panelRegistro = panel;
  history.pushState({ panel: 'registro' }, '');
}
window.addEventListener('popstate', () => {
  if (!panelRegistro) return;
  panelRegistro.remove(); panelRegistro = null;
  if (subMas === 'pro') renderProyectos();
  if (subMas === 'rt') renderRegistro();
});

// ---- Registro de trabajos: lo cobrado por mes (con la ganancia) y los trabajos de cada mes ----
let rtLista = [];
let rtAnio = new Date().getFullYear();
let rtMes = 0; // 0 = todo el año
async function cargarRegistro() {
  vacio(g('rt-lista'), 'Cargando…');
  const lista = await API.proyectos();
  rtLista = Array.isArray(lista) ? lista : [];
  renderRegistro();
}
function renderRegistro() {
  const anios = RT.anios(rtLista);
  if (!anios.includes(rtAnio)) rtAnio = anios[0];
  const selA = g('rt-anio'); selA.textContent = '';
  anios.forEach((a) => selA.appendChild(new Option(String(a), a, false, a === rtAnio)));
  const { meses, anual } = RT.resumen(rtLista, rtAnio);
  const selM = g('rt-mes'); selM.textContent = '';
  selM.appendChild(new Option('Todo el año', 0, false, !rtMes));
  meses.forEach((m) => selM.appendChild(new Option(m.nombre + (m.trabajos ? ' (' + m.trabajos + ')' : ''), m.mes, false, m.mes === rtMes)));
  const x = rtMes ? meses[rtMes - 1] : anual;
  const caja = g('rt-total'); caja.textContent = '';
  const gan = (v) => (v < 0 ? '−' + fmtMoneda(-v) : fmtMoneda(v));
  caja.append(el('b', null, 'Cobrado ' + fmtMoneda(x.total) + ' · ' + x.trabajos + ' trabajo(s)'), el('br'),
    el('span', 'muted', 'Ganancia ' + gan(x.ganancia) + ' (' + x.margen + '%) · IVA ' + fmtMoneda(x.iva) + ' · costo ' + fmtMoneda(x.costo)));
  // Todo el año: un renglón por mes con trabajos (tocar para verlos). Un mes: sus trabajos.
  const contM = g('rt-meses'); contM.textContent = '';
  const contL = g('rt-lista'); contL.textContent = '';
  if (!rtMes) {
    const conTrabajos = meses.filter((m) => m.trabajos).reverse();
    if (!conTrabajos.length) { vacio(contM, 'Aún no hay trabajos cobrados en ' + rtAnio + '.'); return; }
    conTrabajos.forEach((m) => {
      const top = el('div', 'm-fila');
      top.append(el('b', null, m.nombre), el('b', 'm-med', fmtMoneda(m.total)));
      const item = el('div', 'm-item rt-mes');
      item.append(top, el('div', 'm-meta', m.trabajos + ' trabajo(s) · ganancia ' + gan(m.ganancia) + ' · IVA ' + fmtMoneda(m.iva)));
      item.addEventListener('click', () => { rtMes = m.mes; renderRegistro(); window.scrollTo(0, 0); });
      contM.appendChild(item);
    });
    return;
  }
  const lista = RT.cobrados(rtLista, rtAnio, rtMes);
  if (!lista.length) { vacio(contL, 'No hay trabajos cobrados en ' + RT.MESES[rtMes - 1].toLowerCase() + '.'); return; }
  lista.forEach((p) => contL.appendChild(RT.tarjeta(p, { alCambiar: (x, que) => { if (que === 'cobro') renderRegistro(); } })));
}
g('rt-anio').addEventListener('change', () => { rtAnio = Number(g('rt-anio').value); rtMes = 0; renderRegistro(); });
g('rt-mes').addEventListener('change', () => { rtMes = Number(g('rt-mes').value); renderRegistro(); });

// ===== Inicio: vuelve a la sección (y la sesión de ingreso abierta) donde se quedó =====
(async () => {
  await refrescarMateriales();
  const sid = recordado('sesion');
  if (sid) {
    const s = await API.sesion(sid).catch(() => null);
    if (s && !s.error && s.estado === 'abierta') sesionActiva = s; else recordar('sesion', null);
  }
  const v = recordado('vista');
  ver(VISTAS.includes(v) ? v : 'reg');
})();
