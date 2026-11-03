// ===== PROYECTOS: costo de insumos por trabajo, ganancia, clientes y catálogo de herrajes/eléctricos =====
// Un proyecto tiene varios muebles (pestañas tipo hojas de Excel). Por mueble, costo (sin IVA) =
//   Polyboard (tableros+cantos) + herrajes + eléctricos + estructuras metálicas
//   + días × tarifa (construcción e instalación) + transporte.
// Ganancia = costo de cada rubro × su % (global del proyecto). Total = (costo + ganancia) + IVA.
// Proyecto = suma de sus muebles. Fórmula: costos.totalesMueble / sumarTotales.
// Precios del catálogo, tarifa e IVA quedan congelados en cada proyecto (ver routes/proyectos.js).

let proSub = 'proyectos';                          // sub-pestaña activa
let proCatalogo = { herraje: [], electrico: [] };  // catálogo de insumos cargado
let proClientes = [];                              // clientes cargados
let proLista = [];                                 // proyectos de la lista
let proEditId = null;                              // proyecto abierto (null = nuevo)
let proMuebles = [];                               // muebles del proyecto abierto, cada uno con sus líneas (items)
let proTab = 0;                                    // pestaña visible: índice del mueble, o -1 = Resumen
let proTarifa = 25;                                // tarifa por día del proyecto abierto
let proIva = 15;                                   // IVA % del proyecto abierto
let proPct = {};                                   // % de ganancia por rubro del proyecto abierto
let proPrecioFinal = null;                         // precio final negociado (con IVA) del proyecto abierto; null = no hay
let proCot = { numero: null, fecha: null, tiempo_entrega: '', condiciones: '' }; // cotización del proyecto abierto
let proArchivos = [];                              // archivos del despiece del proyecto abierto (se suben al momento)
let proQc = { checks: {}, notas: '' };             // control de calidad del despiece (uno por proyecto)
let proRegistro = null;                            // registro del proyecto abierto (cobrado, notas, fotos; se guarda al momento)
let proCfg = { tarifa_dia: 25, iva_pct: 15, ganancia_pct: {} }; // Proyectos → Ajustes (para proyectos nuevos)
let proSucio = false;                              // cambios sin guardar en el editor

const PRO_NOMBRE = { herraje: 'herraje', electrico: 'accesorio eléctrico' };
const PRO_PLURAL = { herraje: 'herrajes', electrico: 'accesorios eléctricos' };
// Rubros de costo, en el orden del editor (mismas claves que config.RUBROS).
const PRO_RUBROS = [
  ['polyboard', 'Tableros y cantos'], ['herrajes', 'Herrajes'], ['electricos', 'Accesorios eléctricos'],
  ['estructuras', 'Estructuras metálicas'], ['construccion', 'Mano de obra construcción'],
  ['instalacion', 'Mano de obra instalación'], ['transporte', 'Transporte'],
];

// ---- Utilidades ----
const proNum = (v) => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
const proR2 = (x) => Math.round(x * 100) / 100;
const proEl = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
};
const proOpt = (val, txt, sel) => { const o = proEl('option', null, txt); o.value = val; if (sel) o.selected = true; return o; };
// '2026-10-03' -> '03/10/2026' sin pasar por Date (evita que la zona horaria cambie el día).
function proFecha(iso) {
  if (!iso) return '—';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return d + '/' + m + '/' + y;
}
function proHoy() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
// Dinero con signo menos tipográfico para pérdidas: −$50.17
const proMoneda = (v) => (Number(v) < 0 ? '−' + fmtMoneda(-Number(v)) : fmtMoneda(v));
// Cantidad legible: 3, 2.5, 0.75
const proCant = (n) => String(Math.round(proNum(n) * 1000) / 1000);
function proMiniFoto(foto) {
  if (!foto) return proEl('span', 'pro-foto-mini', '—');
  const img = proEl('img', 'pro-foto-mini');
  img.alt = ''; img.loading = 'lazy';
  img.addEventListener('error', () => img.replaceWith(proEl('span', 'pro-foto-mini', '—'))); // archivo borrado
  img.src = '/img/insumos/' + foto;
  return img;
}
function proBotonMini(txt, cls, titulo, fn) {
  const b = proEl('button', 'mini ' + cls, txt);
  b.type = 'button'; if (titulo) b.title = titulo;
  b.addEventListener('click', fn);
  return b;
}
// Reduce la foto en el navegador (máx `max` px, JPEG) para que pese poco (reducirFoto está en common.js).
const proReducirFoto = (file, max = 400) => reducirFoto(file, max);
// ---- Editor de texto (Quill, licencia BSD-3): se carga solo cuando se necesita ----
let proQuillCarga = null;
function proCargarQuill() {
  if (!proQuillCarga) {
    proQuillCarga = new Promise((resolve, reject) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/vendor/quill/quill.snow.css';
      document.head.appendChild(css);
      const js = document.createElement('script'); js.src = '/vendor/quill/quill.js';
      js.onload = () => resolve(window.Quill);
      js.onerror = () => { proQuillCarga = null; reject(new Error('No se pudo cargar el editor de texto')); };
      document.head.appendChild(js);
    });
  }
  return proQuillCarga;
}
const PRO_QUILL_BARRA = [[{ header: [1, 2, 3, false] }], ['bold', 'italic', 'underline'], [{ color: [] }],
  [{ list: 'ordered' }, { list: 'bullet' }], [{ align: [] }], ['clean']];
// Crea un editor dentro de `caja` (se vacía: Quill pone su barra junto al editor) con el HTML dado.
// alCambiar(html) en cada cambio del usuario; '' si queda vacío.
function proEditor(Quill, caja, html, placeholder, alCambiar) {
  caja.textContent = '';
  const el = proEl('div'); caja.appendChild(el);
  const q = new Quill(el, { theme: 'snow', modules: { toolbar: PRO_QUILL_BARRA }, placeholder });
  if (html) q.setContents(q.clipboard.convert({ html }), 'silent');
  q.on('text-change', (d, viejo, origen) => { if (origen === 'user') alCambiar(q.getText().trim() ? q.root.innerHTML : ''); });
  return q;
}

async function proCargarCatalogo() {
  const todos = await API.insumos();
  const lista = Array.isArray(todos) ? todos : [];
  proCatalogo = { herraje: lista.filter((i) => i.tipo === 'herraje'), electrico: lista.filter((i) => i.tipo === 'electrico') };
}
async function proCargarClientes() {
  const r = await API.clientes();
  proClientes = Array.isArray(r) ? r : [];
}
const proNormCfg = (c) => ({ ...c, tarifa_dia: Number(c.tarifa_dia), iva_pct: Number(c.iva_pct), ganancia_pct: c.ganancia_pct || {} });
async function proCargarCfg() {
  const c = await API.config();
  if (c && !c.error) proCfg = proNormCfg(c);
  return proCfg;
}

// ---- Sub-navegación ----
function proVerSub(sub) {
  proSub = sub;
  const vista = (sub === 'herrajes' || sub === 'electricos') ? 'catalogo' : sub;
  ['proyectos', 'registro', 'clientes', 'catalogo', 'ajustes'].forEach((v) => g('sub-pro-' + v + '-view').classList.toggle('hide', v !== vista));
  ['proyectos', 'registro', 'clientes', 'herrajes', 'electricos', 'ajustes'].forEach((s) => g('sub-pro-' + s).classList.toggle('active', s === sub));
  if (sub === 'proyectos') { proCargarLista(); proRefrescarAjustes(); }
  if (sub === 'registro') rtCargar();
  if (sub === 'clientes') cliCargar();
  if (sub === 'herrajes') insIniciar('herraje');
  if (sub === 'electricos') insIniciar('electrico');
  if (sub === 'ajustes') proAjCargar();
}
['proyectos', 'registro', 'clientes', 'herrajes', 'electricos', 'ajustes'].forEach((s) => g('sub-pro-' + s).addEventListener('click', () => proVerSub(s)));
function iniciarProyectos() { proVerSub(proSub); }

// =====================================================================
// CATÁLOGO (herrajes / eléctricos): misma vista, cambia el tipo
// =====================================================================
let insTipo = 'herraje';
let insEditId = null;
let insFotoNueva = null;   // data URL de la foto elegida (se sube al guardar)
let insFotoQuitar = false; // quitar la foto actual al guardar

function insTitulos() {
  const n = PRO_NOMBRE[insTipo];
  g('ins-titulo').textContent = (insEditId ? 'Editar ' : 'Nuevo ') + n;
  g('ins-guardar').textContent = insEditId ? 'Guardar cambios' : 'Agregar ' + n;
  g('ins-cancelar').classList.toggle('hide', !insEditId);
  g('ins-lista-tit').textContent = insTipo === 'herraje' ? 'Herrajes' : 'Accesorios eléctricos';
  g('ins-nombre').placeholder = insTipo === 'herraje' ? 'Ej: Bisagra cierre lento 35mm' : 'Ej: Cinta LED 12V, Transformador';
}
function insMostrarFoto(src) {
  const img = g('ins-foto-prev');
  img.classList.toggle('hide', !src);
  if (src) img.src = src; else img.removeAttribute('src');
  g('ins-foto-quitar').classList.toggle('hide', !src);
}
// El catálogo guarda precios SIN IVA: si el precio escrito incluye IVA, se divide para (1 + IVA de Ajustes).
const insSinIva = (v) => Math.round(v / (1 + proCfg.iva_pct / 100) * 10000) / 10000;
function insHint() {
  const v = parseFloat(g('ins-precio').value);
  const conIva = g('ins-con-iva').checked;
  let txt;
  if (!(v >= 0)) txt = conIva ? 'Escribe el precio de la factura (con IVA).' : 'Escribe el precio sin IVA.';
  else if (conIva) txt = 'Se guardará ' + fmtMoneda(insSinIva(v)) + ' sin IVA (IVA ' + proCant(proCfg.iva_pct) + '%).';
  else txt = 'Se guardará ' + fmtMoneda(v) + ' sin IVA.';
  g('ins-precio-hint').textContent = txt;
}
function insReset() {
  insEditId = null; insFotoNueva = null; insFotoQuitar = false;
  ['ins-nombre', 'ins-marca', 'ins-precio'].forEach((id) => { g(id).value = ''; });
  g('ins-unidad').value = 'unidad';
  g('ins-con-iva').checked = true; // lo normal: se escribe lo que dice la factura
  g('ins-foto-input').value = '';
  insMostrarFoto(null);
  insTitulos(); insHint();
}
async function insIniciar(tipo) {
  if (tipo !== insTipo) { insTipo = tipo; g('ins-buscar').value = ''; insReset(); }
  insTitulos();
  await proCargarCfg();
  insHint();
  await insCargar();
}
async function insCargar() {
  await proCargarCatalogo();
  const dl = g('ins-marcas'); dl.textContent = '';
  [...new Set(proCatalogo[insTipo].map((i) => i.marca).filter(Boolean))].sort()
    .forEach((m) => { const o = document.createElement('option'); o.value = m; dl.appendChild(o); });
  insRender();
}
function insRender() {
  const q = g('ins-buscar').value.trim().toLowerCase();
  const lista = proCatalogo[insTipo].filter((i) => !q || (i.nombre + ' ' + (i.marca || '')).toLowerCase().includes(q));
  const tb = g('ins-lista'); tb.textContent = '';
  if (!lista.length) {
    const tr = proEl('tr'); const td = proEl('td', 'muted', q ? 'Nada coincide con la búsqueda.' : 'Aún no hay ' + PRO_PLURAL[insTipo] + '. Agrega el primero.');
    td.colSpan = 7; tr.appendChild(td); tb.appendChild(tr); return;
  }
  lista.forEach((i) => {
    const tr = proEl('tr');
    const tdF = proEl('td'); tdF.appendChild(proMiniFoto(i.foto));
    const tdN = proEl('td', null, i.nombre);
    const tdM = proEl('td', null, i.marca || '—');
    const tdU = proEl('td', null, i.unidad);
    const tdP = proEl('td', 'pro-num', fmtMoneda(i.precio));
    const tdA = proEl('td', 'muted', fmtFecha(i.updated_at));
    const tdB = proEl('td', 'pro-acc');
    tdB.append(
      proBotonMini('✎', 'ghost', 'Editar', () => insEditar(i)),
      proBotonMini('×', 'danger', 'Borrar', async () => {
        if (!confirm('¿Borrar «' + i.nombre + '» del catálogo? Los proyectos que ya lo usan no cambian.')) return;
        const r = await API.borrarInsumo(i.id);
        if (r && r.error) { toast(r.error); return; }
        if (insEditId === i.id) insReset();
        insCargar();
      }));
    tr.append(tdF, tdN, tdM, tdU, tdP, tdA, tdB); tb.appendChild(tr);
  });
}
function insEditar(i) {
  insEditId = i.id; insFotoNueva = null; insFotoQuitar = false;
  g('ins-nombre').value = i.nombre;
  g('ins-marca').value = i.marca || '';
  const sel = g('ins-unidad');
  if (![...sel.options].some((o) => o.value === i.unidad)) sel.appendChild(proOpt(i.unidad, i.unidad));
  sel.value = i.unidad;
  g('ins-precio').value = Number(i.precio);
  g('ins-con-iva').checked = false; // el precio guardado ya está sin IVA
  g('ins-foto-input').value = '';
  insMostrarFoto(i.foto ? '/img/insumos/' + i.foto : null);
  insTitulos(); insHint();
  window.scrollTo(0, 0);
}
g('ins-buscar').addEventListener('input', insRender);
g('ins-precio').addEventListener('input', insHint);
g('ins-con-iva').addEventListener('change', insHint);
g('ins-cancelar').addEventListener('click', insReset);
g('ins-foto-input').addEventListener('change', async (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  try { insFotoNueva = await proReducirFoto(file); } catch (e) { toast(e.message); ev.target.value = ''; return; }
  insFotoQuitar = false;
  insMostrarFoto(insFotoNueva);
});
g('ins-foto-quitar').addEventListener('click', () => {
  insFotoNueva = null; insFotoQuitar = true;
  g('ins-foto-input').value = '';
  insMostrarFoto(null);
});
g('ins-guardar').addEventListener('click', async () => {
  const nombre = g('ins-nombre').value.trim();
  if (!nombre) { toast('Falta el nombre'); return; }
  const precioTxt = g('ins-precio').value;
  if (precioTxt === '' || !(parseFloat(precioTxt) >= 0)) { toast('Falta el precio de referencia'); return; }
  const precio = g('ins-con-iva').checked ? insSinIva(parseFloat(precioTxt)) : parseFloat(precioTxt);
  const body = { tipo: insTipo, nombre, marca: g('ins-marca').value.trim() || null, unidad: g('ins-unidad').value, precio };
  const editando = insEditId;
  const r = editando ? await API.editarInsumo(editando, body) : await API.crearInsumo(body);
  if (!r || r.error) { toast('Error: ' + ((r && r.error) || 'sin respuesta del servidor')); return; }
  let errFoto = null;
  if (insFotoNueva) {
    const f = await API.subirFotoInsumo(r.id, insFotoNueva);
    if (f && f.error) errFoto = f.error;
  } else if (insFotoQuitar && editando) {
    await API.quitarFotoInsumo(r.id);
  }
  toast(errFoto ? 'Guardado, pero la foto falló: ' + errFoto : (editando ? 'Cambios guardados ✓' : 'Agregado al catálogo ✓'));
  insReset();
  insCargar();
});

// =====================================================================
// CLIENTES: ficha + historial de trabajos
// =====================================================================
let cliEditId = null;
let cliSelId = null; // cliente cuyo historial se muestra

async function cliCargar() {
  await proCargarClientes();
  cliRender();
  if (cliSelId && proClientes.some((c) => c.id === cliSelId)) cliMostrarDetalle(cliSelId);
  else { cliSelId = null; g('cli-detalle').classList.add('hide'); }
}
function cliRender() {
  const q = g('cli-buscar').value.trim().toLowerCase();
  const lista = proClientes.filter((c) => !q || (c.nombre + ' ' + (c.telefono || '')).toLowerCase().includes(q));
  const tb = g('cli-lista'); tb.textContent = '';
  if (!lista.length) {
    const tr = proEl('tr'); const td = proEl('td', 'muted', q ? 'Nada coincide con la búsqueda.' : 'Aún no hay clientes. Crea el primero.');
    td.colSpan = 6; tr.appendChild(td); tb.appendChild(tr); return;
  }
  lista.forEach((c) => {
    const tr = proEl('tr', c.id === cliSelId ? 'pro-sel' : null);
    const tdN = proEl('td', 'pro-clic', c.nombre);
    tdN.addEventListener('click', () => cliMostrarDetalle(c.id));
    const tdT = proEl('td', null, c.telefono || '—');
    const tdJ = proEl('td', 'pro-num', String(c.trabajos));
    const tdG = proEl('td', 'pro-num', fmtMoneda(c.ganancia));
    const tdS = proEl('td', 'pro-num', fmtMoneda(c.total));
    const tdB = proEl('td', 'pro-acc');
    tdB.append(
      proBotonMini('✎', 'ghost', 'Editar', () => cliEditar(c)),
      proBotonMini('×', 'danger', 'Borrar', async () => {
        if (c.trabajos > 0) { toast('No se puede borrar: tiene ' + c.trabajos + ' trabajo(s) registrados.'); return; }
        if (!confirm('¿Borrar el cliente «' + c.nombre + '»?')) return;
        const r = await API.borrarCliente(c.id);
        if (r && r.error) { toast(r.error); return; }
        if (cliEditId === c.id) cliReset();
        cliCargar();
      }));
    tr.append(tdN, tdT, tdJ, tdG, tdS, tdB); tb.appendChild(tr);
  });
}
async function cliMostrarDetalle(id) {
  cliSelId = id;
  cliRender();
  const c = await API.cliente(id);
  if (!c || c.error) { toast((c && c.error) || 'No se pudo cargar el cliente'); return; }
  g('cli-detalle').classList.remove('hide');
  g('cli-detalle-tit').textContent = c.nombre + ' — ' + c.proyectos.length + ' trabajo(s)';
  const datos = g('cli-detalle-datos'); datos.textContent = '';
  [['Teléfono', c.telefono], ['Dirección', c.direccion], ['Datos de facturación', c.facturacion], ['Notas', c.notas]]
    .filter(([, v]) => v)
    .forEach(([k, v]) => { const d = proEl('div', 'cli-dato'); d.append(proEl('b', null, k), proEl('div', null, v)); datos.appendChild(d); });
  const tb = g('cli-trabajos'); tb.textContent = '';
  if (!c.proyectos.length) {
    const tr = proEl('tr'); const td = proEl('td', 'muted', 'Aún no tiene trabajos.'); td.colSpan = 5; tr.appendChild(td); tb.appendChild(tr);
  }
  c.proyectos.forEach((p) => {
    const tr = proEl('tr');
    const tdB = proEl('td', 'pro-acc');
    tdB.appendChild(proBotonMini('Abrir', 'ghost', null, () => proAbrir(p.id)));
    tr.append(proEl('td', null, proFecha(p.fecha)), proEl('td', null, p.nombre + (proNMuebles(p) ? ' · ' + proNMuebles(p) : '')),
      proEl('td', 'pro-num' + (p.totales.final.ganancia < 0 ? ' pro-negativo' : ''), proMoneda(p.totales.final.ganancia)),
      proEl('td', 'pro-num', fmtMoneda(p.totales.final.total)), tdB);
    tb.appendChild(tr);
  });
}
function cliEditar(c) {
  cliEditId = c.id;
  g('cli-nombre').value = c.nombre;
  g('cli-telefono').value = c.telefono || '';
  g('cli-direccion').value = c.direccion || '';
  g('cli-facturacion').value = c.facturacion || '';
  g('cli-notas').value = c.notas || '';
  g('cli-titulo').textContent = 'Editar cliente';
  g('cli-guardar').textContent = 'Guardar cambios';
  g('cli-cancelar').classList.remove('hide');
  window.scrollTo(0, 0);
}
function cliReset() {
  cliEditId = null;
  ['cli-nombre', 'cli-telefono', 'cli-direccion', 'cli-facturacion', 'cli-notas'].forEach((id) => { g(id).value = ''; });
  g('cli-titulo').textContent = 'Nuevo cliente';
  g('cli-guardar').textContent = 'Agregar cliente';
  g('cli-cancelar').classList.add('hide');
}
const cliLeer = (pref) => ({
  nombre: g(pref + '-nombre').value.trim(),
  telefono: g(pref + '-telefono').value,
  direccion: g(pref + '-direccion').value,
  facturacion: g(pref + '-facturacion').value,
  notas: g(pref + '-notas') ? g(pref + '-notas').value : null,
});
g('cli-buscar').addEventListener('input', cliRender);
g('cli-cancelar').addEventListener('click', cliReset);
g('cli-guardar').addEventListener('click', async () => {
  const body = cliLeer('cli');
  if (!body.nombre) { toast('Falta el nombre del cliente'); return; }
  const editando = cliEditId;
  const r = editando ? await API.editarCliente(editando, body) : await API.crearCliente(body);
  if (!r || r.error) { toast('Error: ' + ((r && r.error) || 'sin respuesta del servidor')); return; }
  toast(editando ? 'Cliente actualizado ✓' : 'Cliente agregado ✓');
  cliReset();
  cliCargar();
});
g('cli-nuevo-trabajo').addEventListener('click', () => { if (cliSelId) proNuevo(cliSelId); });

// =====================================================================
// PROYECTOS: lista + editor de costos (un proyecto = varios muebles, en pestañas)
// =====================================================================
async function proCargarLista() {
  const r = await API.proyectos();
  proLista = Array.isArray(r) ? r : [];
  proRenderLista();
}
const proNMuebles = (p) => (p.muebles && p.muebles.length > 1 ? p.muebles.length + ' muebles' : '');
function proRenderLista() {
  const q = g('pro-buscar').value.trim().toLowerCase();
  const lista = proLista.filter((p) => !q || (p.nombre + ' ' + p.cliente_nombre).toLowerCase().includes(q));
  const tb = g('pro-lista'); tb.textContent = '';
  if (!lista.length) {
    const tr = proEl('tr'); const td = proEl('td', 'muted', q ? 'Nada coincide con la búsqueda.' : 'Aún no hay proyectos. Crea el primero con «+ Nuevo proyecto».');
    td.colSpan = 8; tr.appendChild(td); tb.appendChild(tr);
    g('pro-lista-pie').textContent = ''; return;
  }
  lista.forEach((p) => {
    const tr = proEl('tr', p.id === proEditId ? 'pro-sel' : null);
    const tdN = proEl('td');
    const nom = proEl('span', 'pro-clic', p.nombre);
    nom.addEventListener('click', () => proAbrir(p.id));
    tdN.appendChild(nom);
    if (proNMuebles(p)) tdN.append(' ', proEl('span', 'muted', '· ' + proNMuebles(p)));
    if (p.qc && p.qc.hechos > 0) {
      const ok = p.qc.hechos >= p.qc.total;
      tdN.append(' ', proEl('span', ok ? 'pro-qc-ok' : 'pro-qc-parcial', ok ? '· ✓ despiece revisado' : '· control ' + p.qc.hechos + '/' + p.qc.total));
    }
    const tdB = proEl('td', 'pro-acc');
    tdB.append(
      proBotonMini('✎', 'ghost', 'Abrir', () => proAbrir(p.id)),
      proBotonMini('×', 'danger', 'Borrar', async () => {
        if (!confirm('¿Borrar el proyecto «' + p.nombre + '» de ' + p.cliente_nombre + '? No se puede deshacer.')) return;
        const r = await API.borrarProyecto(p.id);
        if (r && r.error) { toast(r.error); return; }
        if (proEditId === p.id) proCerrarEditor();
        toast('Proyecto borrado');
        proCargarLista();
      }));
    const f = p.totales.final; // con precio negociado, si lo hay
    const tdT = proEl('td', 'pro-num', fmtMoneda(f.total));
    if (f.negociado) { tdT.title = 'Precio final negociado (calculado: ' + fmtMoneda(p.totales.total) + ')'; tdT.appendChild(proEl('span', 'pro-tag', ' final')); }
    // Culminado y cobrado: se marca aquí mismo (fecha de hoy; se cambia en la hoja 📒 Registro o en Registro de trabajos).
    const tdC = proEl('td', 'pro-cobrado');
    const chk = proEl('input'); chk.type = 'checkbox'; chk.checked = !!p.cobrado_fecha;
    chk.title = p.cobrado_fecha ? 'Cobrado el ' + proFecha(p.cobrado_fecha) : 'Marcar como culminado y cobrado (hoy)';
    chk.setAttribute('aria-label', 'Culminado y cobrado: ' + p.nombre);
    chk.addEventListener('change', async () => {
      if (await RT.marcarCobrado(p, chk.checked)) proRegistroCambio(p); else chk.checked = !!p.cobrado_fecha;
    });
    tdC.appendChild(chk);
    if (p.cobrado_fecha) tdC.appendChild(proEl('span', 'pro-cobrado-f', proFecha(p.cobrado_fecha)));
    tr.append(proEl('td', null, proFecha(p.fecha)), tdN, proEl('td', null, p.cliente_nombre),
      proEl('td', 'pro-num', fmtMoneda(p.totales.costo)), proEl('td', 'pro-num' + (f.ganancia < 0 ? ' pro-negativo' : ''), proMoneda(f.ganancia)),
      tdT, tdC, tdB);
    tb.appendChild(tr);
  });
  const suma = (fn) => fmtMoneda(proR2(lista.reduce((a, p) => a + fn(p.totales), 0)));
  g('pro-lista-pie').textContent = lista.length + ' proyecto(s) · costo ' + suma((t) => t.costo) + ' · ganancia ' +
    suma((t) => t.final.ganancia) + ' · total con IVA ' + suma((t) => t.final.total);
}
g('pro-buscar').addEventListener('input', proRenderLista);

// Pide confirmación si hay cambios sin guardar. true = se puede continuar.
function proPuedeDescartar() {
  return !proSucio || confirm('Hay cambios sin guardar en el proyecto abierto. ¿Descartarlos?');
}
// Catálogo, clientes y Ajustes vigentes para el editor.
async function proPrepararEditor() {
  await Promise.all([proCargarCatalogo(), proCargarClientes(), proCargarCfg()]);
  ['herraje', 'electrico'].forEach((tipo) => {
    const sel = g('pro-add-' + tipo); sel.textContent = '';
    const lista = proCatalogo[tipo];
    sel.appendChild(proOpt('', lista.length ? '— Elegir del catálogo —' : '— Catálogo vacío: agrega en la pestaña ' + (tipo === 'herraje' ? 'Herrajes' : 'Eléctricos') + ' —'));
    lista.forEach((i) => sel.appendChild(proOpt(i.id, i.nombre + (i.marca ? ' · ' + i.marca : '') + ' — ' + fmtMoneda(i.precio) + ' s/IVA / ' + i.unidad)));
  });
}
// Los Ajustes pudieron cambiar: un proyecto nuevo toma la tarifa y el IVA vigentes al guardarse;
// uno guardado conserva los suyos. Los % de ganancia del editor no se tocan (pueden estar editados).
async function proRefrescarAjustes() {
  await proCargarCfg();
  if (!proEditId) { proTarifa = proCfg.tarifa_dia; proIva = proCfg.iva_pct; }
  if (!g('pro-editor').classList.contains('hide')) proRecalcular();
}
function proLlenarClientes(selId) {
  const sel = g('pro-cliente'); sel.textContent = '';
  sel.appendChild(proOpt('', proClientes.length ? '— Elegir cliente —' : '— Crea un cliente con «+ Nuevo cliente» —'));
  proClientes.forEach((c) => sel.appendChild(proOpt(c.id, c.nombre, String(c.id) === String(selId))));
}
function proMostrarEditor() {
  if (proSub !== 'proyectos') proVerSub('proyectos');
  g('pro-editor').classList.remove('hide');
  g('pro-editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
async function proNuevo(clienteId) {
  if (!proPuedeDescartar()) return;
  await proPrepararEditor();
  proEditId = null; proTarifa = proCfg.tarifa_dia; proIva = proCfg.iva_pct;
  proPct = Object.fromEntries(PRO_RUBROS.map(([k]) => [k, proCfg.ganancia_pct[k] != null ? Number(proCfg.ganancia_pct[k]) : 30]));
  proPctAInputs();
  proMuebles = [proMuebleVacio('Mueble 1')];
  proPrecioFinal = null; g('pro-precio-final').value = '';
  proCot = { numero: null, fecha: null, tiempo_entrega: proCfg.cot_tiempo_entrega || '', condiciones: proCfg.cot_condiciones || '' };
  proArchivos = [];
  proQc = { checks: {}, notas: '' };
  proRegistro = null;
  g('pro-nombre').value = '';
  g('pro-fecha').value = proHoy();
  proLlenarClientes(clienteId || '');
  g('pro-notas').value = '';
  g('pro-titulo').textContent = 'Nuevo proyecto';
  g('pro-guardar').textContent = 'Guardar proyecto';
  g('pro-actualizar-precios').classList.add('hide');
  proIrA(0);
  proSucio = false;
  proMostrarEditor();
  proRenderLista();
  g('pro-nombre').focus({ preventScroll: true });
}
// tab: pestaña a mostrar (ver proIrA); por defecto la de proCargarEnEditor.
async function proAbrir(id, tab) {
  // Ya abierto: solo mostrarlo (recargarlo descartaría los cambios sin guardar).
  if (proEditId === id && !g('pro-editor').classList.contains('hide')) { if (tab != null) proIrA(tab); proMostrarEditor(); return; }
  if (!proPuedeDescartar()) return;
  await proPrepararEditor();
  const p = await API.proyecto(id);
  if (!p || p.error) { toast((p && p.error) || 'No se pudo abrir el proyecto'); return; }
  proCargarEnEditor(p, tab);
  proMostrarEditor();
}
// tab: pestaña a mostrar (índice de mueble o -1 = Resumen). Por defecto: Resumen si hay varios muebles.
function proCargarEnEditor(p, tab) {
  proEditId = p.id;
  proTarifa = Number(p.tarifa_dia);
  proIva = Number(p.iva_pct);
  proPct = Object.fromEntries(PRO_RUBROS.map(([k]) => [k, Number((p.ganancia_pct || {})[k]) || 0]));
  proPctAInputs();
  proPrecioFinal = p.precio_final != null ? Number(p.precio_final) : null;
  g('pro-precio-final').value = proPrecioFinal != null ? proPrecioFinal : '';
  // Cotización: sin textos propios aún, se proponen los de Ajustes.
  proCot = { numero: p.cot_numero, fecha: p.cot_fecha,
    tiempo_entrega: p.cot_tiempo_entrega != null ? p.cot_tiempo_entrega : (proCfg.cot_tiempo_entrega || ''),
    condiciones: p.cot_condiciones != null ? p.cot_condiciones : (proCfg.cot_condiciones || '') };
  g('pro-nombre').value = p.nombre;
  g('pro-fecha').value = p.fecha;
  proLlenarClientes(p.cliente_id);
  g('pro-notas').value = p.notas || '';
  proMuebles = p.muebles.map((m) => ({
    id: m.id, nombre: m.nombre, costo_polyboard: Number(m.costo_polyboard),
    polyboard_con_iva: !!m.polyboard_con_iva, estructuras_con_iva: !!m.estructuras_con_iva,
    dias_construccion: Number(m.dias_construccion), dias_instalacion: Number(m.dias_instalacion), transporte: Number(m.transporte),
    cot_descripcion: m.cot_descripcion || '', cot_precio: m.cot_precio != null ? Number(m.cot_precio) : null,
    cot_foto: m.cot_foto || null, cot_foto_nueva: null, cot_foto_quitar: false,
    items: p.items.filter((it) => it.mueble_id === m.id).map((it) => ({
      id: it.id, tipo: it.tipo, insumo_id: it.insumo_id, descripcion: it.descripcion, marca: it.marca,
      unidad: it.unidad, cantidad: Number(it.cantidad), precio_unit: Number(it.precio_unit),
      precio_catalogo: it.precio_catalogo != null ? Number(it.precio_catalogo) : null, foto: it.foto,
    })),
  }));
  proArchivos = p.archivos || [];
  proQc = { checks: { ...(p.qc_checks || {}) }, notas: p.qc_notas || '' };
  proRegistro = { id: p.id, nombre: p.nombre, cliente_nombre: p.cliente_nombre, totales: p.totales,
    cobrado_fecha: p.cobrado_fecha, registro_notas: p.registro_notas, fotos: p.fotos || [] };
  g('pro-titulo').textContent = 'Editar proyecto — ' + p.cliente_nombre;
  g('pro-guardar').textContent = 'Guardar cambios';
  g('pro-actualizar-precios').classList.remove('hide');
  const t = tab != null ? tab : (proMuebles.length > 1 ? -1 : 0);
  proIrA(Math.min(t, proMuebles.length - 1));
  proSucio = false;
  proRenderLista();
}
function proCerrarEditor() {
  proEditId = null; proMuebles = []; proTab = 0; proSucio = false;
  g('pro-editor').classList.add('hide');
  proRenderLista();
}

// ---- Pestañas de muebles (como hojas de Excel) ----
function proMuebleVacio(nombre) {
  return { id: null, nombre, costo_polyboard: 0, polyboard_con_iva: true, estructuras_con_iva: true,
    dias_construccion: 0.5, dias_instalacion: 0, transporte: 0,
    cot_descripcion: '', cot_precio: null, cot_foto: null, cot_foto_nueva: null, cot_foto_quitar: false, items: [] };
}
const proMueble = () => proMuebles[proTab];
function proRenderHojas() {
  const bar = g('pro-hojas'); bar.textContent = '';
  const hoja = (txt, idx, cls) => {
    const b = proEl('button', 'pro-hoja' + (idx === proTab ? ' active' : '') + (cls ? ' ' + cls : ''), txt);
    b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(idx === proTab));
    b.addEventListener('click', () => proIrA(idx));
    return b;
  };
  bar.appendChild(hoja('📊 Resumen', -1, 'pro-hoja-res'));
  bar.appendChild(hoja('📄 Cotización', -2, 'pro-hoja-res'));
  const qc = proQcAvance();
  bar.appendChild(hoja('✅ Control ' + qc.hechos + '/' + qc.total, -3, 'pro-hoja-res' + (qc.total && qc.hechos >= qc.total ? ' pro-hoja-ok' : '')));
  const cobrado = proRegistro && proRegistro.cobrado_fecha;
  bar.appendChild(hoja('📒 Registro' + (cobrado ? ' ✓' : ''), -4, 'pro-hoja-res' + (cobrado ? ' pro-hoja-ok' : '')));
  proMuebles.forEach((m, i) => bar.appendChild(hoja(m.nombre.trim() || 'Mueble ' + (i + 1), i)));
  const mas = proEl('button', 'pro-hoja pro-hoja-mas', '+ Mueble');
  mas.type = 'button'; mas.title = 'Agregar otro mueble al proyecto';
  mas.addEventListener('click', proNuevoMueble);
  bar.appendChild(mas);
}
// Muestra una pestaña: índice de mueble, -1 = Resumen, -2 = Cotización, -3 = Control de calidad, -4 = Registro.
function proIrA(idx) {
  proTab = idx;
  g('pro-vista-resumen').classList.toggle('hide', idx !== -1);
  g('pro-vista-cot').classList.toggle('hide', idx !== -2);
  g('pro-vista-qc').classList.toggle('hide', idx !== -3);
  g('pro-vista-reg').classList.toggle('hide', idx !== -4);
  g('pro-vista-mueble').classList.toggle('hide', idx < 0);
  if (idx >= 0) proCargarMuebleEnVista();
  if (idx === -2) proRenderCot();
  if (idx === -3) proRenderQc();
  if (idx === -4) proRenderRegistro();
  proRenderHojas();
  proRecalcular();
}
// Pasa los datos del mueble actual a los campos de su pestaña.
function proCargarMuebleEnVista() {
  const m = proMueble();
  g('pro-m-nombre').value = m.nombre;
  g('pro-polyboard').value = m.costo_polyboard || '';
  g('pro-poly-iva').checked = m.polyboard_con_iva;
  g('pro-est-iva').checked = m.estructuras_con_iva;
  g('pro-dias-cons').value = m.dias_construccion;
  g('pro-dias-inst').value = m.dias_instalacion;
  g('pro-transporte').value = m.transporte || '';
  proRenderItems();
}
function proNuevoMueble() {
  proMuebles.push(proMuebleVacio('Mueble ' + (proMuebles.length + 1)));
  proSucio = true;
  proIrA(proMuebles.length - 1);
  g('pro-m-nombre').focus(); g('pro-m-nombre').select();
}
// Duplicar: las líneas ya guardadas se copian con su precio congelado (copia_de).
g('pro-m-duplicar').addEventListener('click', () => {
  const m = proMueble();
  const copia = { ...m, id: null, nombre: m.nombre + ' (copia)', cot_foto: null, cot_foto_quitar: false,
    items: m.items.map((it) => ({ ...it, id: null, copia_de: it.id || it.copia_de || null })) };
  proMuebles.splice(proTab + 1, 0, copia);
  proSucio = true;
  proIrA(proTab + 1);
  toast('Mueble duplicado ✓');
});
g('pro-m-borrar').addEventListener('click', () => {
  if (proMuebles.length === 1) { toast('El proyecto necesita al menos un mueble'); return; }
  const m = proMueble();
  if (!confirm('¿Quitar el mueble «' + m.nombre + '» de este proyecto? Se borra al guardar.')) return;
  proMuebles.splice(proTab, 1);
  proSucio = true;
  proIrA(Math.min(proTab, proMuebles.length - 1));
});
g('pro-m-nombre').addEventListener('input', () => { proMueble().nombre = g('pro-m-nombre').value; proSucio = true; proRenderHojas(); });
// Campos del mueble → su objeto en proMuebles.
[['pro-polyboard', 'costo_polyboard'], ['pro-dias-cons', 'dias_construccion'], ['pro-dias-inst', 'dias_instalacion'],
  ['pro-transporte', 'transporte']].forEach(([id, campo]) => g(id).addEventListener('input', () => {
  proMueble()[campo] = proNum(g(id).value); proSucio = true; proRecalcular();
}));
[['pro-poly-iva', 'polyboard_con_iva'], ['pro-est-iva', 'estructuras_con_iva']].forEach(([id, campo]) => g(id).addEventListener('change', () => {
  proMueble()[campo] = g(id).checked; proSucio = true; proRecalcular();
}));
['pro-nombre', 'pro-fecha', 'pro-cliente', 'pro-notas'].forEach((id) => g(id).addEventListener('input', () => { proSucio = true; }));
g('pro-precio-final').addEventListener('input', () => {
  const v = g('pro-precio-final').value;
  proPrecioFinal = v === '' ? null : proNum(v);
  proSucio = true; proRecalcular();
});

// ---- Líneas del mueble actual ----
function proFilaVacia(tb, cols, txt) {
  const tr = proEl('tr'); const td = proEl('td', 'muted', txt); td.colSpan = cols; tr.appendChild(td); tb.appendChild(tr);
}
function proInputNum(valor, cls, min, step, alCambiar) {
  const inp = proEl('input', cls);
  inp.type = 'number'; inp.min = min; inp.step = step; inp.value = valor;
  inp.addEventListener('input', () => alCambiar(inp.value));
  return inp;
}
// Precio del catálogo distinto del congelado en la línea (solo líneas ya guardadas).
const proPrecioCambio = (it) => it.id && it.precio_catalogo != null && Math.abs(it.precio_catalogo - it.precio_unit) > 0.0001;
function proQuitar(it) {
  const m = proMueble();
  m.items = m.items.filter((x) => x !== it);
  proSucio = true;
  proRenderItems(); proRecalcular();
}
function proRenderItems() {
  const items = proMueble().items;
  ['herraje', 'electrico'].forEach((tipo) => {
    const tb = g('pro-' + tipo + 's'); tb.textContent = '';
    const lineas = items.filter((it) => it.tipo === tipo);
    if (!lineas.length) { proFilaVacia(tb, 6, 'Sin ' + PRO_PLURAL[tipo] + '.'); return; }
    lineas.forEach((it) => {
      const tr = proEl('tr');
      const tdF = proEl('td'); tdF.appendChild(proMiniFoto(it.foto));
      const tdD = proEl('td');
      tdD.appendChild(proEl('div', null, it.descripcion));
      if (it.marca) tdD.appendChild(proEl('div', 'muted', it.marca));
      // Avisos: el precio del catálogo cambió, o el insumo ya no está en el catálogo.
      if (it.id && !it.insumo_id) tdD.appendChild(proEl('div', 'pro-aviso', 'Ya no está en el catálogo'));
      else if (proPrecioCambio(it)) tdD.appendChild(proEl('div', 'pro-aviso', 'Catálogo hoy: ' + fmtMoneda(it.precio_catalogo)));
      const tdC = proEl('td', 'pro-nowrap');
      const tdS = proEl('td', 'pro-num', fmtMoneda(proR2(it.cantidad * it.precio_unit)));
      tdC.append(proInputNum(proCant(it.cantidad), 'pro-cant-linea', '0', 'any', (v) => {
        it.cantidad = proNum(v); proSucio = true;
        tdS.textContent = fmtMoneda(proR2(it.cantidad * it.precio_unit));
        proRecalcular();
      }), proEl('span', 'muted', ' ' + (it.unidad || '')));
      const tdP = proEl('td', 'pro-num', fmtMoneda(it.precio_unit));
      const tdX = proEl('td'); tdX.appendChild(proBotonMini('×', 'danger', 'Quitar', () => proQuitar(it)));
      tr.append(tdF, tdD, tdC, tdP, tdS, tdX); tb.appendChild(tr);
    });
  });
  const tb = g('pro-estructuras'); tb.textContent = '';
  const est = items.filter((it) => it.tipo === 'estructura');
  if (!est.length) proFilaVacia(tb, 5, 'Sin estructuras metálicas.');
  est.forEach((it) => {
    const tr = proEl('tr');
    const tdS = proEl('td', 'pro-num', fmtMoneda(proR2(it.cantidad * it.precio_unit)));
    const upd = () => { tdS.textContent = fmtMoneda(proR2(it.cantidad * it.precio_unit)); proSucio = true; proRecalcular(); };
    const desc = proEl('input', 'pro-est-desc');
    desc.value = it.descripcion || ''; desc.placeholder = 'Ej: Base de isla tubo 40x40';
    desc.addEventListener('input', () => { it.descripcion = desc.value; proSucio = true; });
    const tdD = proEl('td'); tdD.appendChild(desc);
    const tdC = proEl('td'); tdC.appendChild(proInputNum(proCant(it.cantidad), 'pro-cant-linea', '0', 'any', (v) => { it.cantidad = proNum(v); upd(); }));
    const tdP = proEl('td'); tdP.appendChild(proInputNum(it.precio_unit || '', 'pro-precio-linea', '0', '0.01', (v) => { it.precio_unit = proNum(v); upd(); }));
    const tdX = proEl('td'); tdX.appendChild(proBotonMini('×', 'danger', 'Quitar', () => proQuitar(it)));
    tr.append(tdD, tdC, tdP, tdS, tdX); tb.appendChild(tr);
  });
}
function proAgregar(tipo) {
  const id = g('pro-add-' + tipo).value;
  if (!id) { toast('Elige un ' + PRO_NOMBRE[tipo] + ' del catálogo'); return; }
  const ins = proCatalogo[tipo].find((i) => String(i.id) === id);
  if (!ins) return;
  const cant = proNum(g('pro-add-' + tipo + '-cant').value);
  if (!(cant > 0)) { toast('La cantidad debe ser mayor que 0'); return; }
  const items = proMueble().items;
  const precio = Number(ins.precio);
  // Si ya está en este mueble con el mismo precio, se suma la cantidad.
  const igual = items.find((it) => it.tipo === tipo && it.insumo_id === ins.id && Math.abs(it.precio_unit - precio) < 0.0001);
  if (igual) igual.cantidad = Math.round((igual.cantidad + cant) * 1000) / 1000;
  else {
    items.push({ id: null, tipo, insumo_id: ins.id, descripcion: ins.nombre, marca: ins.marca, unidad: ins.unidad,
      cantidad: cant, precio_unit: precio, precio_catalogo: precio, foto: ins.foto });
  }
  g('pro-add-' + tipo).value = '';
  g('pro-add-' + tipo + '-cant').value = '1';
  proSucio = true;
  proRenderItems(); proRecalcular();
}
['herraje', 'electrico'].forEach((tipo) => g('pro-add-' + tipo + '-btn').addEventListener('click', () => proAgregar(tipo)));
g('pro-add-estructura').addEventListener('click', () => {
  proMueble().items.push({ id: null, tipo: 'estructura', insumo_id: null, descripcion: '', cantidad: 1, precio_unit: 0 });
  proSucio = true;
  proRenderItems(); proRecalcular();
  const descs = g('pro-estructuras').querySelectorAll('input.pro-est-desc');
  if (descs.length) descs[descs.length - 1].focus();
});

// ---- Ganancia por rubro (global del proyecto): la tabla se arma una vez; proRecalcular actualiza los valores ----
PRO_RUBROS.forEach(([k, txt]) => {
  const inp = proEl('input', 'pro-cant-linea');
  inp.type = 'number'; inp.min = '0'; inp.step = '1'; inp.id = 'pro-pct-' + k;
  inp.setAttribute('aria-label', '% de ganancia de ' + txt);
  inp.addEventListener('input', () => { proPct[k] = proNum(inp.value); proSucio = true; proRecalcular(); });
  const tdP = proEl('td', 'pro-nowrap'); tdP.append(inp, proEl('span', 'muted', ' %'));
  const tdC = proEl('td', 'pro-num'); tdC.id = 'pro-gc-' + k;
  const tdG = proEl('td', 'pro-num'); tdG.id = 'pro-gg-' + k;
  const tr = proEl('tr'); tr.append(proEl('td', null, txt), tdC, tdP, tdG);
  g('pro-ganancia').appendChild(tr);
});
function proPctAInputs() { PRO_RUBROS.forEach(([k]) => { g('pro-pct-' + k).value = proNum(proPct[k]); }); }
g('pro-pct-todos-btn').addEventListener('click', () => {
  const v = proNum(g('pro-pct-todos').value);
  if (v < 0) { toast('El % no puede ser negativo'); return; }
  PRO_RUBROS.forEach(([k]) => { proPct[k] = v; });
  proPctAInputs(); proSucio = true; proRecalcular();
});

// ---- Totales (misma fórmula que costos.js → totalesMueble / sumarTotales) ----
const proSinIva = (v, conIva) => (conIva ? proNum(v) / (1 + proIva / 100) : proNum(v));
const proSumarObj = (o) => proR2(Object.values(o).reduce((a, b) => a + b, 0));
function proIndicadores(t) {
  return { ...t, margen_pct: t.subtotal > 0 ? proR2(t.ganancia / t.subtotal * 100) : 0,
    mano_obra: proR2(t.costos.construccion + t.costos.instalacion) };
}
function proTotalesMueble(m) {
  const suma = (tipo) => m.items.filter((it) => it.tipo === tipo).reduce((a, it) => a + proNum(it.cantidad) * proNum(it.precio_unit), 0);
  const costos = {
    polyboard: proSinIva(m.costo_polyboard, m.polyboard_con_iva),
    herrajes: suma('herraje'),
    electricos: suma('electrico'),
    estructuras: proSinIva(suma('estructura'), m.estructuras_con_iva),
    construccion: proNum(m.dias_construccion) * proTarifa,
    instalacion: proNum(m.dias_instalacion) * proTarifa,
    transporte: proNum(m.transporte),
  };
  Object.keys(costos).forEach((k) => { costos[k] = proR2(costos[k]); });
  const ganancias = {};
  PRO_RUBROS.forEach(([k]) => { ganancias[k] = proR2(costos[k] * proNum(proPct[k]) / 100); });
  const costo = proSumarObj(costos), ganancia = proSumarObj(ganancias);
  const subtotal = proR2(costo + ganancia);
  const iva = proR2(subtotal * proIva / 100);
  return proIndicadores({ costos, ganancias, costo, ganancia, subtotal, iva, total: proR2(subtotal + iva) });
}
function proSumarTotales(lista) {
  const t = { costos: {}, ganancias: {}, costo: 0, ganancia: 0, subtotal: 0, iva: 0, total: 0 };
  PRO_RUBROS.forEach(([k]) => { t.costos[k] = 0; t.ganancias[k] = 0; });
  lista.forEach((m) => {
    PRO_RUBROS.forEach(([k]) => { t.costos[k] += m.costos[k]; t.ganancias[k] += m.ganancias[k]; });
    ['costo', 'ganancia', 'subtotal', 'iva', 'total'].forEach((k) => { t[k] += m[k]; });
  });
  PRO_RUBROS.forEach(([k]) => { t.costos[k] = proR2(t.costos[k]); t.ganancias[k] = proR2(t.ganancias[k]); });
  ['costo', 'ganancia', 'subtotal', 'iva', 'total'].forEach((k) => { t[k] = proR2(t[k]); });
  return proIndicadores(t);
}
// Precio final negociado (con IVA): se le quita el IVA y la diferencia de subtotal va a la ganancia
// (misma fórmula que costos.conPrecioFinal).
function proConPrecioFinal(t) {
  if (proPrecioFinal == null) return { total: t.total, subtotal: t.subtotal, iva: t.iva, ganancia: t.ganancia, ajuste: 0, margen_pct: t.margen_pct, negociado: false };
  const total = proR2(proPrecioFinal);
  const subtotal = proR2(total / (1 + proIva / 100));
  const ganancia = proR2(subtotal - t.costo);
  return { total, subtotal, iva: proR2(total - subtotal), ganancia, ajuste: proR2(ganancia - t.ganancia),
    margen_pct: subtotal > 0 ? proR2(ganancia / subtotal * 100) : 0, negociado: true };
}
const proSigno = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + fmtMoneda(Math.abs(v));
function proRecalcular() {
  const tm = proMuebles.map(proTotalesMueble);
  const t = proSumarTotales(tm);
  const f = proConPrecioFinal(t);
  // Pestaña Resumen: totales por mueble y ganancia por rubro de todo el proyecto.
  const tbm = g('pro-res-muebles'); tbm.textContent = '';
  proMuebles.forEach((m, i) => {
    const tr = proEl('tr');
    const nom = proEl('span', 'pro-clic', m.nombre.trim() || 'Mueble ' + (i + 1));
    nom.addEventListener('click', () => proIrA(i));
    const tdN = proEl('td'); tdN.appendChild(nom);
    tr.append(tdN, proEl('td', 'pro-num', fmtMoneda(tm[i].costo)), proEl('td', 'pro-num', fmtMoneda(tm[i].ganancia)),
      proEl('td', 'pro-num', fmtMoneda(tm[i].total)));
    tbm.appendChild(tr);
  });
  const trT = proEl('tr', 'pro-fila-total');
  trT.append(proEl('td', null, 'PROYECTO'), proEl('td', 'pro-num', fmtMoneda(t.costo)), proEl('td', 'pro-num', fmtMoneda(t.ganancia)),
    proEl('td', 'pro-num', fmtMoneda(t.total)));
  tbm.appendChild(trT);
  PRO_RUBROS.forEach(([k]) => {
    g('pro-gc-' + k).textContent = fmtMoneda(t.costos[k]);
    g('pro-gg-' + k).textContent = fmtMoneda(t.ganancias[k]);
  });
  // Panel derecho: siempre el proyecto completo.
  const tb = g('pro-resumen'); tb.textContent = '';
  [['Costo total (sin IVA)', t.costo], ['Ganancia', t.ganancia], ['Subtotal (sin IVA)', t.subtotal], ['IVA ' + proCant(proIva) + '%', t.iva]]
    .forEach(([k, v]) => { const tr = proEl('tr'); tr.append(proEl('td', null, k), proEl('td', 'pro-num', fmtMoneda(v))); tb.appendChild(tr); });
  g('pro-total').textContent = fmtMoneda(t.total);
  g('pro-total-tit').textContent = f.negociado ? 'TOTAL CALCULADO' : 'TOTAL CON IVA';
  // Precio final negociado: desglose de la diferencia (IVA + ajuste de ganancia).
  const caja = g('pro-final'); caja.textContent = '';
  caja.classList.toggle('hide', !f.negociado);
  if (f.negociado) {
    const fila = (k, v, cls) => { const d = proEl('div', cls); d.append(proEl('span', null, k), proEl('b', null, v)); caja.appendChild(d); };
    const dif = proR2(f.total - t.total);
    fila('Diferencia con el calculado', proSigno(dif));
    fila('· de eso es IVA', proSigno(proR2(f.iva - t.iva)), 'pro-final-sub');
    fila('· ajuste a la ganancia', proSigno(f.ajuste), 'pro-final-sub ' + (f.ajuste < 0 ? 'pro-negativo' : 'pro-positivo'));
    fila('Subtotal final (sin IVA)', fmtMoneda(f.subtotal));
    fila('IVA ' + proCant(proIva) + '%', fmtMoneda(f.iva));
    fila(f.ganancia < 0 ? 'PÉRDIDA' : 'GANANCIA FINAL', fmtMoneda(Math.abs(f.ganancia)), 'pro-final-gan ' + (f.ganancia < 0 ? 'pro-negativo' : 'pro-positivo'));
  }
  const ind = g('pro-indicadores'); ind.textContent = '';
  [['Ganancia real (% del precio s/IVA)', proCant(f.margen_pct) + '%'], ['Mano de obra (trabajadores)', fmtMoneda(t.mano_obra)],
    ['Ganancia de la empresa', proMoneda(f.ganancia)]]
    .forEach(([k, v]) => { const d = proEl('div'); d.append(proEl('span', null, k), proEl('b', null, v)); ind.appendChild(d); });
  const nota = g('pro-res-final');
  nota.classList.toggle('hide', !f.negociado);
  if (f.negociado) nota.textContent = 'Precio final negociado: ' + fmtMoneda(f.total) + ' con IVA (calculado ' + fmtMoneda(t.total) +
    ') · ajuste a la ganancia ' + proSigno(f.ajuste) + ' · ganancia final ' + proMoneda(f.ganancia) + '.';
  // Pestaña de un mueble: sus valores sin IVA, su mano de obra y su total.
  const enMueble = proTab >= 0 && proMueble();
  g('pro-este-mueble').classList.toggle('hide', !enMueble);
  if (enMueble) {
    const m = proMueble(), x = tm[proTab];
    g('pro-este-mueble').textContent = 'Este mueble (' + (m.nombre.trim() || 'sin nombre') + '): costo ' + fmtMoneda(x.costo) +
      ' · ganancia ' + fmtMoneda(x.ganancia) + ' · total c/IVA ' + fmtMoneda(x.total);
    g('pro-poly-hint').textContent = m.polyboard_con_iva ? '= ' + fmtMoneda(x.costos.polyboard) + ' sin IVA' : 'Valor sin IVA';
    const hayEst = m.items.some((it) => it.tipo === 'estructura');
    g('pro-est-hint').textContent = !hayEst ? '' : (m.estructuras_con_iva ? 'Total: ' + fmtMoneda(x.costos.estructuras) + ' sin IVA' : 'Precios sin IVA');
    g('pro-mo-cons').textContent = proCant(m.dias_construccion) + ' día(s) × ' + fmtMoneda(proTarifa) + ' = ' + fmtMoneda(x.costos.construccion);
    g('pro-mo-inst').textContent = proCant(m.dias_instalacion) + ' día(s) × ' + fmtMoneda(proTarifa) + ' = ' + fmtMoneda(x.costos.instalacion);
  }
  // Aviso si el catálogo, la tarifa o el IVA cambiaron desde que se armó el proyecto.
  const avisos = [];
  const cambiados = proMuebles.reduce((a, m) => a + m.items.filter(proPrecioCambio).length, 0);
  if (cambiados) avisos.push(cambiados + ' precio(s) del catálogo cambiaron desde que se armó este proyecto.');
  if (proEditId && Math.abs(proTarifa - proCfg.tarifa_dia) > 0.0001) {
    avisos.push('Este proyecto usa ' + fmtMoneda(proTarifa) + '/día; en Ajustes la tarifa es ' + fmtMoneda(proCfg.tarifa_dia) + '/día.');
  }
  if (proEditId && Math.abs(proIva - proCfg.iva_pct) > 0.0001) {
    avisos.push('Este proyecto usa IVA ' + proCant(proIva) + '%; en Ajustes es ' + proCant(proCfg.iva_pct) + '%.');
  }
  g('pro-aviso-precios').textContent = avisos.join(' ');
  g('pro-aviso-precios').classList.toggle('hide', !avisos.length);
  if (proTab === -2) proCotTotales(tm, t, f);
}

// ---- Guardar / cerrar / actualizar precios ----
// Si un mueble tiene un error, se muestra su pestaña.
function proErrorMueble(i, msg) { proIrA(i); toast('«' + (proMuebles[i].nombre.trim() || 'Mueble ' + (i + 1)) + '»: ' + msg); return null; }
async function proGuardar() {
  const nombre = g('pro-nombre').value.trim();
  if (!nombre) { toast('Falta el nombre del proyecto'); g('pro-nombre').focus(); return null; }
  const clienteId = parseInt(g('pro-cliente').value, 10);
  if (!clienteId) { toast('Elige un cliente (o créalo con «+ Nuevo cliente»)'); return null; }
  for (let i = 0; i < proMuebles.length; i++) {
    const m = proMuebles[i];
    if (!m.nombre.trim()) return proErrorMueble(i, 'falta el nombre del mueble');
    if (m.dias_construccion < 0.5 || !Number.isInteger(m.dias_construccion * 2)) return proErrorMueble(i, 'construcción: mínimo medio día, en pasos de 0.5');
    if (m.dias_instalacion < 0 || !Number.isInteger(m.dias_instalacion * 2)) return proErrorMueble(i, 'instalación: en pasos de medio día (0, 0.5, 1…)');
    for (const it of m.items) {
      if (!(proNum(it.cantidad) > 0)) return proErrorMueble(i, 'hay una línea con cantidad 0: corrígela o quítala');
      if (it.tipo === 'estructura' && !String(it.descripcion || '').trim()) return proErrorMueble(i, 'falta la descripción de una estructura metálica');
    }
  }
  const body = {
    cliente_id: clienteId, nombre, fecha: g('pro-fecha').value || null, notas: g('pro-notas').value,
    ganancia_pct: Object.fromEntries(PRO_RUBROS.map(([k]) => [k, proNum(proPct[k])])),
    precio_final: proPrecioFinal,
    cotizacion: { fecha: proCot.fecha || null, tiempo_entrega: proCot.tiempo_entrega || '', condiciones: proCot.condiciones || '' },
    qc: { checks: proQc.checks, notas: proQc.notas || null },
    muebles: proMuebles.map((m) => ({
      id: m.id || null, nombre: m.nombre.trim(), costo_polyboard: proNum(m.costo_polyboard),
      polyboard_con_iva: m.polyboard_con_iva, estructuras_con_iva: m.estructuras_con_iva,
      dias_construccion: m.dias_construccion, dias_instalacion: m.dias_instalacion, transporte: proNum(m.transporte),
      cot_descripcion: m.cot_descripcion || null, cot_precio: m.cot_precio,
      items: m.items.map((it) => ({
        id: it.id || null, copia_de: it.copia_de || null, tipo: it.tipo, insumo_id: it.insumo_id || null,
        cantidad: proNum(it.cantidad),
        descripcion: it.tipo === 'estructura' ? it.descripcion.trim() : null,
        precio_unit: it.tipo === 'estructura' ? proNum(it.precio_unit) : null,
      })),
    })),
  };
  const r = proEditId ? await API.editarProyecto(proEditId, body) : await API.crearProyecto(body);
  if (!r || r.error) { toast('Error: ' + ((r && r.error) || 'sin respuesta del servidor')); return null; }
  // Fotos de la cotización: se suben después de guardar (los muebles nuevos recién ahí tienen id).
  let fotos = false;
  for (let i = 0; i < proMuebles.length; i++) {
    const m = proMuebles[i], mid = r.muebles[i] && r.muebles[i].id;
    if (!mid) continue;
    if (m.cot_foto_nueva) {
      const f = await API.subirFotoMuebleCot(mid, m.cot_foto_nueva);
      if (f && f.error) alert('La foto de «' + m.nombre + '» no se pudo subir: ' + f.error);
      fotos = true;
    } else if (m.cot_foto_quitar) { await API.quitarFotoMuebleCot(mid); fotos = true; }
  }
  return fotos ? API.proyecto(r.id) : r;
}
g('pro-guardar').addEventListener('click', async () => {
  const nuevo = !proEditId;
  const tab = proTab;
  const r = await proGuardar();
  if (!r) return;
  proCargarEnEditor(r, tab); // se queda en la misma pestaña
  toast(nuevo ? 'Proyecto guardado ✓' : 'Cambios guardados ✓');
  proCargarLista();
});
g('pro-cerrar').addEventListener('click', () => { if (proPuedeDescartar()) proCerrarEditor(); });
window.addEventListener('beforeunload', (e) => { if (proSucio) { e.preventDefault(); e.returnValue = ''; } });
g('pro-nuevo').addEventListener('click', () => proNuevo());
g('pro-actualizar-precios').addEventListener('click', async () => {
  if (!proEditId) return;
  if (!confirm('Se guardarán los cambios y el proyecto tomará los precios actuales del catálogo, la tarifa por día y el IVA de Ajustes. Tus % de ganancia no cambian. ¿Continuar?')) return;
  const tab = proTab;
  const r = await proGuardar();
  if (!r) return;
  const r2 = await API.actualizarPreciosProyecto(proEditId);
  if (!r2 || r2.error) { toast('Error: ' + ((r2 && r2.error) || 'sin respuesta del servidor')); return; }
  await proCargarCfg();
  proCargarEnEditor(r2, tab);
  toast('Precios actualizados ✓');
  proCargarLista();
});

// ---- Pestaña 📄 Cotización: un bloque por mueble (foto + descripción + precio) y condiciones de pago ----
// Precios (con IVA) por mueble: sugerido = total del mueble o reparto del precio final negociado
// (misma fórmula que costos.preciosCotizacion); el precio escrito en la cotización manda.
function proPreciosCot(tm, t, f) {
  let acum = 0;
  const precios = proMuebles.map((m, i) => {
    let sugerido;
    if (i === proMuebles.length - 1) sugerido = proR2(f.total - acum);
    else { sugerido = t.total > 0 ? proR2(f.total * tm[i].total / t.total) : 0; acum += sugerido; }
    return { sugerido, precio: m.cot_precio != null ? proR2(m.cot_precio) : sugerido };
  });
  const total = proR2(precios.reduce((a, x) => a + x.precio, 0));
  const subtotal = proR2(total / (1 + proIva / 100));
  return { precios, total, subtotal, iva: proR2(total - subtotal) };
}
const proNumCot = (n) => 'N° ' + String(n).padStart(4, '0');
async function proRenderCot() {
  g('pro-cot-num').textContent = proCot.numero ? proNumCot(proCot.numero) : 'sin número';
  g('pro-cot-fecha').value = proCot.fecha || proHoy();
  g('pro-cot-entrega').value = proCot.tiempo_entrega || '';
  const cont = g('pro-cot-muebles'); cont.textContent = '';
  let Quill;
  try { Quill = await proCargarQuill(); } catch (e) { toast(e.message); return; }
  if (proTab !== -2) return; // cambió de pestaña mientras cargaba el editor
  cont.textContent = '';
  proMuebles.forEach((m, i) => {
    const nombre = m.nombre.trim() || 'Mueble ' + (i + 1);
    // Cabecera: nombre + precio con IVA (vacío = sugerido)
    const inp = proEl('input', 'pro-precio-linea');
    inp.type = 'number'; inp.min = '0'; inp.step = '0.01'; inp.id = 'pro-cot-precio-' + i; inp.placeholder = 'sugerido';
    inp.value = m.cot_precio != null ? m.cot_precio : '';
    inp.addEventListener('input', () => { m.cot_precio = inp.value === '' ? null : proNum(inp.value); proSucio = true; proRecalcular(); });
    const lbl = proEl('label', null, 'Precio (con IVA)'); lbl.htmlFor = inp.id;
    const sug = proEl('span', 'muted'); sug.id = 'pro-cot-sug-' + i;
    const usar = proBotonMini('Usar sugerido', 'ghost', 'Volver al precio sugerido', () => {
      m.cot_precio = null; inp.value = ''; proSucio = true; proRecalcular();
    });
    const precio = proEl('div', 'pro-cot-precio'); precio.append(lbl, inp, sug, usar);
    const cab = proEl('div', 'pro-cot-mcab'); cab.append(proEl('h4', null, (i + 1) + '. ' + nombre), precio);
    // Foto (se sube al guardar)
    const img = proEl('img'); img.alt = 'Foto de ' + nombre;
    const vacia = proEl('div', 'pro-cot-foto-vacia', 'Sin foto');
    const archivo = proEl('input'); archivo.type = 'file'; archivo.accept = 'image/*';
    archivo.setAttribute('aria-label', 'Foto de ' + nombre);
    const mostrar = () => {
      const src = m.cot_foto_nueva || (!m.cot_foto_quitar && m.cot_foto ? '/img/cotizaciones/' + m.cot_foto : null);
      img.classList.toggle('hide', !src); vacia.classList.toggle('hide', !!src); quitar.classList.toggle('hide', !src);
      if (src) img.src = src; else img.removeAttribute('src');
    };
    const quitar = proBotonMini('× Quitar foto', 'ghost', null, () => {
      m.cot_foto_nueva = null; m.cot_foto_quitar = !!m.cot_foto; archivo.value = ''; proSucio = true; mostrar();
    });
    archivo.addEventListener('change', async () => {
      const f = archivo.files[0];
      if (!f) return;
      try { m.cot_foto_nueva = await proReducirFoto(f, 1000); } catch (e) { toast(e.message); archivo.value = ''; return; }
      m.cot_foto_quitar = false; proSucio = true; mostrar();
    });
    const foto = proEl('div', 'pro-cot-foto'); foto.append(img, vacia, archivo, quitar);
    mostrar();
    const editor = proEl('div', 'pro-quill');
    const cuerpo = proEl('div', 'pro-cot-mcuerpo'); cuerpo.append(foto, editor);
    const caja = proEl('div', 'pro-cot-mueble'); caja.append(cab, cuerpo);
    cont.appendChild(caja);
    proEditor(Quill, editor, m.cot_descripcion, 'Descripción para el cliente: materiales, colores, medidas, acabados…',
      (html) => { m.cot_descripcion = html; proSucio = true; });
  });
  proEditor(Quill, g('pro-cot-cond'), proCot.condiciones, 'Ej: 60% de anticipo al aprobar y 40% contra entrega e instalación.',
    (html) => { proCot.condiciones = html; proSucio = true; });
  proRecalcular();
}
function proCotTotales(tm, t, f) {
  const k = proPreciosCot(tm, t, f);
  k.precios.forEach((x, i) => { const el = g('pro-cot-sug-' + i); if (el) el.textContent = 'Sugerido: ' + fmtMoneda(x.sugerido); });
  const box = g('pro-cot-totales'); box.textContent = '';
  [['Subtotal (sin IVA)', k.subtotal], ['IVA ' + proCant(proIva) + '%', k.iva], ['TOTAL de la cotización', k.total]].forEach(([a, b], i) => {
    const d = proEl('div', i === 2 ? 'pro-cot-total' : null); d.append(proEl('span', null, a), proEl('b', null, fmtMoneda(b))); box.appendChild(d);
  });
  const nota = f.negociado ? 'Los sugeridos reparten tu precio final negociado (' + fmtMoneda(f.total) + ').'
    : (Math.abs(k.total - t.total) > 0.004 ? 'Calculado: ' + fmtMoneda(t.total) + ' · diferencia ' + proSigno(proR2(k.total - t.total)) + '.' : '');
  if (nota) box.appendChild(proEl('p', 'muted', nota));
}
g('pro-cot-fecha').addEventListener('input', () => { proCot.fecha = g('pro-cot-fecha').value || null; proSucio = true; });
g('pro-cot-entrega').addEventListener('input', () => { proCot.tiempo_entrega = g('pro-cot-entrega').value; proSucio = true; });
g('pro-cot-imprimir').addEventListener('click', async () => {
  // La ventana se abre ya: si se abre después de esperar al servidor, el navegador la bloquea.
  const w = window.open('', '_blank');
  const r = await proGuardar(); // siempre se guarda primero: la cotización impresa usa lo guardado
  if (!r) { if (w) w.close(); return; }
  const n = await API.numeroCotizacion(r.id);
  if (!n || n.error) { if (w) w.close(); toast('Error: ' + ((n && n.error) || 'sin respuesta del servidor')); return; }
  r.cot_numero = n.cot_numero; r.cot_fecha = n.cot_fecha;
  proCargarEnEditor(r, -2);
  proCargarLista();
  const url = '/api/proyectos/' + r.id + '/cotizacion/imprimir';
  if (w) w.location.href = url; else window.location.href = url;
  toast('Cotización ' + proNumCot(n.cot_numero) + ' ✓');
});

// ---- Pestaña ✅ Control de calidad del despiece (uno por proyecto: todos los muebles juntos) ----
// Avance = puntos de la lista actual (Ajustes → Control de calidad) marcados en el proyecto.
function proQcAvance() {
  const puntos = proCfg.qc_items || [];
  return { hechos: puntos.filter((x) => proQc.checks[x.id]).length, total: puntos.length };
}
const proTamano = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
function proQcActualizarAvance() {
  const a = proQcAvance(), ok = a.total && a.hechos >= a.total;
  g('pro-qc-avance').textContent = ok ? '✓ Despiece revisado' : 'Avance: ' + a.hechos + ' / ' + a.total;
  g('pro-qc-avance').className = ok ? 'pro-qc-ok' : '';
  proRenderHojas();
}
// Archivos del despiece del proyecto (se suben y borran al momento, sin esperar a Guardar).
function proQcArchivos(cont) {
  cont.textContent = '';
  proArchivos.forEach((a) => {
    const fila = proEl('div', 'pro-qc-archivo');
    const enlace = proEl('a', null, '📄 ' + a.nombre);
    enlace.href = '/api/proyectos/archivos/' + a.id; enlace.setAttribute('download', a.nombre);
    fila.append(enlace, proEl('span', 'muted', proTamano(a.tamano) + ' · ' + fmtFecha(a.created_at)),
      proBotonMini('×', 'danger', 'Borrar archivo', async () => {
        if (!confirm('¿Borrar el archivo «' + a.nombre + '»? No se puede deshacer.')) return;
        const r = await API.borrarArchivoDespiece(a.id);
        if (r && r.error) { toast(r.error); return; }
        proArchivos = proArchivos.filter((x) => x !== a);
        proQcArchivos(cont);
      }));
    cont.appendChild(fila);
  });
  if (!proEditId) { cont.appendChild(proEl('p', 'muted', 'Guarda el proyecto para poder subir archivos.')); return; }
  if (!proArchivos.length) cont.appendChild(proEl('p', 'muted', 'Sin archivos aún.'));
  const inp = proEl('input'); inp.type = 'file'; inp.multiple = true; inp.id = 'pro-qc-archivo';
  const lbl = proEl('label', 'pro-qc-subir', '+ Subir archivo(s) del despiece'); lbl.htmlFor = inp.id;
  inp.addEventListener('change', async () => {
    const pid = proEditId;
    for (const f of [...inp.files]) {
      if (f.size > 10 * 1048576) { toast('«' + f.name + '» pesa más de 10 MB'); continue; }
      toast('Subiendo «' + f.name + '»…');
      const r = await API.subirArchivoDespiece(pid, f);
      if (!r || r.error) { toast('No se pudo subir «' + f.name + '»: ' + ((r && r.error) || 'sin respuesta del servidor')); continue; }
      if (proEditId === pid) proArchivos.push(r);
      toast('Archivo guardado ✓');
    }
    proQcArchivos(cont);
  });
  cont.append(inp, lbl);
}
function proRenderQc() {
  const cont = g('pro-qc-cuerpo'); cont.textContent = '';
  const puntos = proCfg.qc_items || [];
  const lista = proEl('div', 'pro-qc-lista');
  if (!puntos.length) lista.appendChild(proEl('p', 'muted', 'No hay puntos de revisión: agrégalos en Proyectos → Ajustes.'));
  puntos.forEach((x, i) => {
    const chk = proEl('input'); chk.type = 'checkbox'; chk.checked = !!proQc.checks[x.id];
    const fecha = proEl('span', 'muted pro-qc-fecha');
    const pintarFecha = () => { fecha.textContent = proQc.checks[x.id] ? 'revisado ' + proFecha(proQc.checks[x.id]) : ''; };
    chk.addEventListener('change', () => {
      if (chk.checked) proQc.checks[x.id] = proHoy(); else delete proQc.checks[x.id];
      proSucio = true; pintarFecha(); proQcActualizarAvance();
    });
    pintarFecha();
    const fila = proEl('label', 'lbl-chk pro-qc-punto');
    fila.append(chk, proEl('span', 'pro-qc-n', (i + 1) + '.'), proEl('span', null, x.texto), fecha);
    lista.appendChild(fila);
  });
  const notas = proEl('textarea'); notas.rows = 3; notas.id = 'pro-qc-notas'; notas.value = proQc.notas || '';
  notas.placeholder = 'Observaciones de la revisión (opcional): qué se corrigió, en qué mueble…';
  notas.addEventListener('input', () => { proQc.notas = notas.value; proSucio = true; });
  const lblNotas = proEl('label', null, 'Observaciones'); lblNotas.htmlFor = notas.id;
  const archivos = proEl('div', 'pro-qc-archivos');
  const muebles = proMuebles.map((m, i) => m.nombre.trim() || 'Mueble ' + (i + 1)).join(' · ');
  const caja = proEl('div', 'pro-qc-mueble');
  caja.append(proEl('p', 'muted pro-qc-incluye', 'Incluye: ' + muebles), lista, lblNotas, notas,
    proEl('h4', 'pro-qc-arch-tit', '📎 Archivos del despiece'), archivos);
  cont.appendChild(caja);
  proQcArchivos(archivos);
  proQcActualizarAvance();
}

// ---- Nuevo cliente sin salir del proyecto (modal) ----
g('pro-cliente-nuevo').addEventListener('click', () => {
  const overlay = proEl('div', 'modal-overlay');
  const box = proEl('div', 'modal-box');
  box.appendChild(proEl('h3', null, '👤 Nuevo cliente'));
  const campo = (id, txt, tag, ph) => {
    const l = proEl('label', null, txt); l.htmlFor = id;
    const i = proEl(tag); i.id = id; if (ph) i.placeholder = ph;
    if (tag === 'textarea') i.rows = 3;
    box.append(l, i);
    return i;
  };
  const nom = campo('pcm-nombre', 'Nombre', 'input', 'Ej: Sra. Pérez');
  campo('pcm-telefono', 'Teléfono', 'input', 'Opcional');
  campo('pcm-direccion', 'Dirección', 'input', 'Opcional');
  campo('pcm-facturacion', 'Datos de facturación', 'textarea', 'Texto libre: razón social, RUC/cédula, dirección, correo…');
  const acc = proEl('div', 'modal-acciones');
  const ok = proEl('button', null, 'Guardar cliente'); ok.type = 'button';
  const no = proEl('button', 'ghost', 'Cancelar'); no.type = 'button';
  acc.append(ok, no); box.appendChild(acc);
  overlay.appendChild(box); document.body.appendChild(overlay);
  nom.focus();
  const cerrar = () => overlay.remove();
  no.addEventListener('click', cerrar);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) cerrar(); });
  ok.addEventListener('click', async () => {
    const body = cliLeer('pcm');
    if (!body.nombre) { toast('Falta el nombre del cliente'); return; }
    const r = await API.crearCliente(body);
    if (!r || r.error) { toast('Error: ' + ((r && r.error) || 'sin respuesta del servidor')); return; }
    await proCargarClientes();
    proLlenarClientes(r.id);
    proSucio = true;
    toast('Cliente agregado ✓');
    cerrar();
  });
});

// ---- Pestaña 📒 Registro del proyecto abierto: culminado y cobrado, notas y fotos (se guardan al momento) ----
function proRenderRegistro() {
  const cont = g('pro-reg-cuerpo'); cont.textContent = '';
  if (!proEditId || !proRegistro) {
    cont.appendChild(proEl('p', 'pro-aviso', 'Guarda el proyecto primero para registrar el cobro, las notas y las fotos del trabajo.'));
    return;
  }
  cont.appendChild(RT.tarjeta(proRegistro, { cabecera: false, alCambiar: proRegistroCambio }));
}
// El registro de un proyecto cambió (en la lista, en la hoja 📒 Registro o en Registro de trabajos): se copia a las
// demás vistas del mismo proyecto. Si cambió el cobro, se repintan la lista, las hojas y Registro de trabajos.
function proRegistroCambio(p, que = 'cobro') {
  const copiar = (x) => { x.cobrado_fecha = p.cobrado_fecha; x.registro_notas = p.registro_notas; x.fotos = (p.fotos || []).slice(); };
  [...proLista, ...rtLista].forEach((x) => { if (x.id === p.id && x !== p) copiar(x); });
  if (proRegistro && proRegistro.id === p.id && proRegistro !== p) { copiar(proRegistro); if (proTab === -4) proRenderRegistro(); }
  if (que !== 'cobro') return;
  proRenderHojas();
  proRenderLista();
  if (proSub === 'registro') rtRender();
}

// =====================================================================
// REGISTRO DE TRABAJOS: lo cobrado en cada mes (con la ganancia) y, por trabajo, fecha de cobro, notas y fotos
// =====================================================================
let rtLista = [];                     // proyectos (con su registro)
let rtAnio = new Date().getFullYear();
let rtMes = null;                     // mes elegido (1–12) o null = todo el año
async function rtCargar() {
  const r = await API.proyectos();
  rtLista = Array.isArray(r) ? r : [];
  rtRender();
}
function rtRender() {
  const anios = RT.anios(rtLista);
  if (!anios.includes(rtAnio)) rtAnio = anios[0];
  const sel = g('rt-anio'); sel.textContent = '';
  anios.forEach((a) => sel.appendChild(proOpt(a, String(a), a === rtAnio)));
  const { meses, anual } = RT.resumen(rtLista, rtAnio);
  const ahora = new Date();
  const mesActual = ahora.getFullYear() === rtAnio ? ahora.getMonth() + 1 : 0;
  const fila = (x, tit, cls) => {
    const tr = proEl('tr', cls);
    const v = (txt) => (x.trabajos ? txt : '—');
    tr.append(proEl('td', null, tit), proEl('td', 'pro-num', v(String(x.trabajos))),
      ...['total', 'iva', 'subtotal', 'costo'].map((k) => proEl('td', 'pro-num', v(fmtMoneda(x[k])))),
      proEl('td', 'pro-num' + (x.ganancia < 0 ? ' pro-negativo' : ''), v(proMoneda(x.ganancia))),
      proEl('td', 'pro-num', v(proCant(x.margen) + '%')));
    return tr;
  };
  const tb = g('rt-meses'); tb.textContent = '';
  meses.forEach((x) => {
    const cls = [x.trabajos ? 'rt-mes-con' : 'rt-mes-vacio', x.mes === rtMes ? 'pro-sel' : '', x.mes === mesActual ? 'rt-mes-actual' : ''];
    const tr = fila(x, x.nombre + (x.mes === mesActual ? ' (este mes)' : ''), cls.filter(Boolean).join(' '));
    if (x.trabajos) {
      tr.title = rtMes === x.mes ? 'Ver todo el año' : 'Ver los trabajos de ' + x.nombre.toLowerCase();
      tr.addEventListener('click', () => { rtMes = rtMes === x.mes ? null : x.mes; rtRender(); });
    }
    tb.appendChild(tr);
  });
  const tf = g('rt-anual'); tf.textContent = '';
  tf.appendChild(fila(anual, 'Total ' + rtAnio, 'rt-total'));
  rtRenderLista();
}
function rtRenderLista() {
  const q = g('rt-buscar').value.trim().toLowerCase();
  const lista = RT.cobrados(rtLista, rtAnio, rtMes).filter((p) => !q || (p.nombre + ' ' + p.cliente_nombre).toLowerCase().includes(q));
  g('rt-lista-tit').textContent = rtMes ? 'Trabajos de ' + RT.MESES[rtMes - 1].toLowerCase() + ' ' + rtAnio : 'Trabajos realizados en ' + rtAnio;
  g('rt-todo').classList.toggle('hide', !rtMes);
  const cont = g('rt-lista'); cont.textContent = '';
  if (!lista.length) {
    cont.appendChild(proEl('p', 'muted', q ? 'Ningún trabajo coincide con la búsqueda.'
      : 'Aún no hay trabajos cobrados en ' + (rtMes ? 'este mes' : rtAnio) + '. Márcalos con la casilla «Cobrado» de la lista de proyectos.'));
    return;
  }
  const porMes = {};
  lista.forEach((p) => { const m = Number(p.cobrado_fecha.slice(5, 7)); porMes[m] = (porMes[m] || 0) + 1; });
  let mes = 0;
  lista.forEach((p) => {
    const m = Number(p.cobrado_fecha.slice(5, 7));
    if (m !== mes) { mes = m; cont.appendChild(proEl('h3', 'pro-sec rt-mes-tit', RT.MESES[m - 1] + ' ' + rtAnio + ' · ' + porMes[m] + ' trabajo(s)')); }
    cont.appendChild(RT.tarjeta(p, { abrir: () => proAbrir(p.id, -4), alCambiar: proRegistroCambio }));
  });
}
g('rt-anio').addEventListener('change', () => { rtAnio = Number(g('rt-anio').value); rtMes = null; rtRender(); });
g('rt-todo').addEventListener('click', () => { rtMes = null; rtRender(); });
g('rt-buscar').addEventListener('input', rtRenderLista);

// =====================================================================
// AJUSTES de Proyectos: tarifa, IVA y % de ganancia que se copian a cada proyecto nuevo
// =====================================================================
async function proAjGuardar(cambios, msg) {
  const r = await API.guardarConfig(cambios);
  if (!r || r.error) { toast('No se pudo guardar: ' + ((r && r.error) || 'sin respuesta del servidor')); return false; }
  proCfg = proNormCfg(r);
  toast(msg);
  return true;
}
PRO_RUBROS.forEach(([k, txt]) => {
  const inp = proEl('input', 'pro-cant-linea');
  inp.type = 'number'; inp.min = '0'; inp.step = '1'; inp.id = 'pro-aj-pct-' + k;
  inp.setAttribute('aria-label', '% de ganancia por defecto de ' + txt);
  inp.addEventListener('change', () => {
    const v = parseFloat(inp.value);
    if (!(v >= 0)) { toast('El % no puede ser negativo'); return; }
    proAjGuardar({ ganancia_pct: { [k]: v } }, txt + ': ' + proCant(v) + '% ✓');
  });
  const tdP = proEl('td', 'pro-nowrap'); tdP.append(inp, proEl('span', 'muted', ' %'));
  const tr = proEl('tr'); tr.append(proEl('td', null, txt), tdP);
  g('pro-aj-ganancia').appendChild(tr);
});
const PRO_AJ_TEXTOS = [['pro-aj-emp-nombre', 'cot_empresa_nombre', 'Nombre de la empresa'], ['pro-aj-emp-ruc', 'cot_empresa_ruc', 'RUC'],
  ['pro-aj-emp-dir', 'cot_empresa_direccion', 'Dirección'], ['pro-aj-emp-tel', 'cot_empresa_telefono', 'Teléfono'],
  ['pro-aj-emp-correo', 'cot_empresa_correo', 'Correo'], ['pro-aj-entrega', 'cot_tiempo_entrega', 'Tiempo de entrega']];
PRO_AJ_TEXTOS.forEach(([id, clave, txt]) => g(id).addEventListener('change', () => {
  proAjGuardar({ [clave]: g(id).value }, txt + ' guardado ✓');
}));
let proAjCond = ''; // condiciones de pago por defecto en edición
function proAjLogo() {
  const img = g('pro-aj-logo-prev');
  img.classList.toggle('hide', !proCfg.cot_logo);
  if (proCfg.cot_logo) img.src = '/img/empresa/' + proCfg.cot_logo; else img.removeAttribute('src');
  g('pro-aj-logo-quitar').classList.toggle('hide', !proCfg.cot_logo);
}
g('pro-aj-logo-input').addEventListener('change', async (ev) => {
  const f = ev.target.files[0];
  if (!f) return;
  let data;
  try { data = await proReducirFoto(f, 600); } catch (e) { toast(e.message); ev.target.value = ''; return; }
  const r = await API.subirLogo(data);
  ev.target.value = '';
  if (!r || r.error) { toast('No se pudo subir el logo: ' + ((r && r.error) || 'sin respuesta del servidor')); return; }
  proCfg = proNormCfg(r); proAjLogo(); toast('Logo guardado ✓');
});
g('pro-aj-logo-quitar').addEventListener('click', async () => {
  const r = await API.quitarLogo();
  if (r && !r.error) { proCfg = proNormCfg(r); proAjLogo(); toast('Logo quitado'); }
});
g('pro-aj-cond-guardar').addEventListener('click', () => proAjGuardar({ cot_condiciones: proAjCond }, 'Condiciones por defecto guardadas ✓'));
let proAjQc = []; // copia editable de la lista de puntos del control de calidad
function proAjQcRender() {
  const cont = g('pro-aj-qc-lista'); cont.textContent = '';
  if (!proAjQc.length) cont.appendChild(proEl('p', 'muted', 'Sin puntos de revisión.'));
  proAjQc.forEach((x, i) => {
    const inp = proEl('input'); inp.value = x.texto; inp.placeholder = 'Ej: Revisión de veta';
    inp.setAttribute('aria-label', 'Punto ' + (i + 1));
    inp.addEventListener('input', () => { x.texto = inp.value; });
    const mover = (d) => { const j = i + d; [proAjQc[i], proAjQc[j]] = [proAjQc[j], proAjQc[i]]; proAjQcRender(); };
    const sube = proBotonMini('↑', 'ghost', 'Subir', () => mover(-1)); sube.disabled = i === 0;
    const baja = proBotonMini('↓', 'ghost', 'Bajar', () => mover(1)); baja.disabled = i === proAjQc.length - 1;
    const quita = proBotonMini('×', 'danger', 'Quitar', () => { proAjQc.splice(i, 1); proAjQcRender(); });
    const fila = proEl('div', 'pro-aj-qc-fila'); fila.append(proEl('span', 'muted', (i + 1) + '.'), inp, sube, baja, quita);
    cont.appendChild(fila);
  });
}
g('pro-aj-qc-agregar').addEventListener('click', () => {
  proAjQc.push({ id: 'p' + Date.now().toString(36), texto: '' });
  proAjQcRender();
  const inps = g('pro-aj-qc-lista').querySelectorAll('input'); if (inps.length) inps[inps.length - 1].focus();
});
g('pro-aj-qc-guardar').addEventListener('click', async () => {
  if (proAjQc.some((x) => !x.texto.trim())) { toast('Hay un punto sin texto: escríbelo o quítalo'); return; }
  if (await proAjGuardar({ qc_items: proAjQc.map((x) => ({ id: x.id, texto: x.texto.trim() })) }, 'Lista de control guardada ✓')) {
    proAjQc = proCfg.qc_items.map((x) => ({ ...x })); proAjQcRender();
  }
});
async function proAjCargar() {
  await proCargarCfg();
  proAjQc = (proCfg.qc_items || []).map((x) => ({ ...x })); proAjQcRender();
  PRO_AJ_TEXTOS.forEach(([id, clave]) => { g(id).value = proCfg[clave] || ''; });
  proAjLogo();
  proAjCond = proCfg.cot_condiciones || '';
  proCargarQuill().then((Quill) => proEditor(Quill, g('pro-aj-cond'), proAjCond,
    'Ej: 60% de anticipo al aprobar y 40% contra entrega e instalación.', (html) => { proAjCond = html; }))
    .catch((e) => toast(e.message));
  g('pro-aj-tarifa').value = proCfg.tarifa_dia;
  g('pro-aj-iva').value = proCfg.iva_pct;
  PRO_RUBROS.forEach(([k]) => { g('pro-aj-pct-' + k).value = proNum(proCfg.ganancia_pct[k]); });
}
g('pro-aj-tarifa').addEventListener('change', () => {
  const v = parseFloat(g('pro-aj-tarifa').value);
  if (!(v >= 0)) { toast('La tarifa no puede ser negativa'); return; }
  proAjGuardar({ tarifa_dia: v }, 'Tarifa por día: ' + fmtMoneda(v) + ' ✓');
});
g('pro-aj-iva').addEventListener('change', () => {
  const v = parseFloat(g('pro-aj-iva').value);
  if (!(v >= 0 && v <= 100)) { toast('El IVA debe estar entre 0 y 100%'); return; }
  proAjGuardar({ iva_pct: v }, 'IVA: ' + proCant(v) + '% ✓');
});
g('pro-aj-todos-btn').addEventListener('click', async () => {
  const v = parseFloat(g('pro-aj-todos').value);
  if (!(v >= 0)) { toast('El % no puede ser negativo'); return; }
  if (await proAjGuardar({ ganancia_pct: Object.fromEntries(PRO_RUBROS.map(([k]) => [k, v])) }, 'Ganancia por defecto: ' + proCant(v) + '% en todos ✓')) proAjCargar();
});
