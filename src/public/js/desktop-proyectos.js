// ===== PROYECTOS: costo de insumos por trabajo, ganancia, clientes y catálogo de herrajes/eléctricos =====
// Costo (sin IVA) = Polyboard (tableros+cantos) + herrajes + eléctricos + estructuras metálicas
//                 + días × tarifa (construcción e instalación) + transporte.
// Ganancia = costo de cada rubro × su %. Total = (costo + ganancia) + IVA. Fórmula: costos.totalesProyecto.
// Precios del catálogo, tarifa e IVA quedan congelados en cada proyecto (ver routes/proyectos.js).

let proSub = 'proyectos';                          // sub-pestaña activa
let proCatalogo = { herraje: [], electrico: [] };  // catálogo de insumos cargado
let proClientes = [];                              // clientes cargados
let proLista = [];                                 // proyectos de la lista
let proEditId = null;                              // proyecto abierto (null = nuevo)
let proItems = [];                                 // líneas del proyecto abierto
let proTarifa = 25;                                // tarifa por día del proyecto abierto
let proIva = 15;                                   // IVA % del proyecto abierto
let proPct = {};                                   // % de ganancia por rubro del proyecto abierto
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
// Reduce la foto en el navegador (máx 400 px, JPEG) para que pese poco.
function proReducirFoto(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('No se pudo leer el archivo'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen'));
      img.onload = () => {
        const k = Math.min(1, 400 / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); // fondo blanco para PNG transparentes
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        resolve(cv.toDataURL('image/jpeg', 0.85));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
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
async function proCargarCfg() {
  const c = await API.config();
  if (c && !c.error) proCfg = { tarifa_dia: Number(c.tarifa_dia), iva_pct: Number(c.iva_pct), ganancia_pct: c.ganancia_pct || {} };
  return proCfg;
}

// ---- Sub-navegación ----
function proVerSub(sub) {
  proSub = sub;
  const vista = (sub === 'herrajes' || sub === 'electricos') ? 'catalogo' : sub;
  ['proyectos', 'clientes', 'catalogo', 'ajustes'].forEach((v) => g('sub-pro-' + v + '-view').classList.toggle('hide', v !== vista));
  ['proyectos', 'clientes', 'herrajes', 'electricos', 'ajustes'].forEach((s) => g('sub-pro-' + s).classList.toggle('active', s === sub));
  if (sub === 'proyectos') { proCargarLista(); proRefrescarAjustes(); }
  if (sub === 'clientes') cliCargar();
  if (sub === 'herrajes') insIniciar('herraje');
  if (sub === 'electricos') insIniciar('electrico');
  if (sub === 'ajustes') proAjCargar();
}
['proyectos', 'clientes', 'herrajes', 'electricos', 'ajustes'].forEach((s) => g('sub-pro-' + s).addEventListener('click', () => proVerSub(s)));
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
    tr.append(proEl('td', null, proFecha(p.fecha)), proEl('td', null, p.nombre),
      proEl('td', 'pro-num', fmtMoneda(p.totales.ganancia)), proEl('td', 'pro-num', fmtMoneda(p.totales.total)), tdB);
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
// PROYECTOS: lista + editor de costos
// =====================================================================
async function proCargarLista() {
  const r = await API.proyectos();
  proLista = Array.isArray(r) ? r : [];
  proRenderLista();
}
function proRenderLista() {
  const q = g('pro-buscar').value.trim().toLowerCase();
  const lista = proLista.filter((p) => !q || (p.nombre + ' ' + p.cliente_nombre).toLowerCase().includes(q));
  const tb = g('pro-lista'); tb.textContent = '';
  if (!lista.length) {
    const tr = proEl('tr'); const td = proEl('td', 'muted', q ? 'Nada coincide con la búsqueda.' : 'Aún no hay proyectos. Crea el primero con «+ Nuevo proyecto».');
    td.colSpan = 7; tr.appendChild(td); tb.appendChild(tr);
    g('pro-lista-pie').textContent = ''; return;
  }
  lista.forEach((p) => {
    const tr = proEl('tr', p.id === proEditId ? 'pro-sel' : null);
    const tdN = proEl('td', 'pro-clic', p.nombre);
    tdN.addEventListener('click', () => proAbrir(p.id));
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
    tr.append(proEl('td', null, proFecha(p.fecha)), tdN, proEl('td', null, p.cliente_nombre),
      proEl('td', 'pro-num', fmtMoneda(p.totales.costo)), proEl('td', 'pro-num', fmtMoneda(p.totales.ganancia)),
      proEl('td', 'pro-num', fmtMoneda(p.totales.total)), tdB);
    tb.appendChild(tr);
  });
  const suma = (k) => fmtMoneda(proR2(lista.reduce((a, p) => a + p.totales[k], 0)));
  g('pro-lista-pie').textContent = lista.length + ' proyecto(s) · costo ' + suma('costo') + ' · ganancia ' + suma('ganancia') +
    ' · total con IVA ' + suma('total');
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
  proEditId = null; proItems = []; proTarifa = proCfg.tarifa_dia; proIva = proCfg.iva_pct;
  proPct = Object.fromEntries(PRO_RUBROS.map(([k]) => [k, proCfg.ganancia_pct[k] != null ? Number(proCfg.ganancia_pct[k]) : 30]));
  proPctAInputs();
  g('pro-poly-iva').checked = true;
  g('pro-est-iva').checked = true;
  g('pro-nombre').value = '';
  g('pro-fecha').value = proHoy();
  proLlenarClientes(clienteId || '');
  g('pro-notas').value = '';
  g('pro-polyboard').value = '';
  g('pro-dias-cons').value = 0.5;
  g('pro-dias-inst').value = 0;
  g('pro-transporte').value = '';
  g('pro-titulo').textContent = 'Nuevo proyecto';
  g('pro-guardar').textContent = 'Guardar proyecto';
  g('pro-actualizar-precios').classList.add('hide');
  proRenderItems(); proRecalcular();
  proSucio = false;
  proMostrarEditor();
  proRenderLista();
  g('pro-nombre').focus({ preventScroll: true });
}
async function proAbrir(id) {
  // Ya abierto: solo mostrarlo (recargarlo descartaría los cambios sin guardar).
  if (proEditId === id && !g('pro-editor').classList.contains('hide')) { proMostrarEditor(); return; }
  if (!proPuedeDescartar()) return;
  await proPrepararEditor();
  const p = await API.proyecto(id);
  if (!p || p.error) { toast((p && p.error) || 'No se pudo abrir el proyecto'); return; }
  proCargarEnEditor(p);
  proMostrarEditor();
}
function proCargarEnEditor(p) {
  proEditId = p.id;
  proTarifa = Number(p.tarifa_dia);
  proIva = Number(p.iva_pct);
  proPct = Object.fromEntries(PRO_RUBROS.map(([k]) => [k, Number((p.ganancia_pct || {})[k]) || 0]));
  proPctAInputs();
  g('pro-poly-iva').checked = !!p.polyboard_con_iva;
  g('pro-est-iva').checked = !!p.estructuras_con_iva;
  g('pro-nombre').value = p.nombre;
  g('pro-fecha').value = p.fecha;
  proLlenarClientes(p.cliente_id);
  g('pro-notas').value = p.notas || '';
  g('pro-polyboard').value = Number(p.costo_polyboard) || '';
  g('pro-dias-cons').value = Number(p.dias_construccion);
  g('pro-dias-inst').value = Number(p.dias_instalacion);
  g('pro-transporte').value = Number(p.transporte) || '';
  proItems = p.items.map((it) => ({
    id: it.id, tipo: it.tipo, insumo_id: it.insumo_id, descripcion: it.descripcion, marca: it.marca,
    unidad: it.unidad, cantidad: Number(it.cantidad), precio_unit: Number(it.precio_unit),
    precio_catalogo: it.precio_catalogo != null ? Number(it.precio_catalogo) : null, foto: it.foto,
  }));
  g('pro-titulo').textContent = 'Editar proyecto — ' + p.cliente_nombre;
  g('pro-guardar').textContent = 'Guardar cambios';
  g('pro-actualizar-precios').classList.remove('hide');
  proRenderItems(); proRecalcular();
  proSucio = false;
  proRenderLista();
}
function proCerrarEditor() {
  proEditId = null; proItems = []; proSucio = false;
  g('pro-editor').classList.add('hide');
  proRenderLista();
}

// ---- Líneas del proyecto ----
function proFilaVacia(tb, cols, txt) {
  const tr = proEl('tr'); const td = proEl('td', 'muted', txt); td.colSpan = cols; tr.appendChild(td); tb.appendChild(tr);
}
function proInputNum(valor, cls, min, step, alCambiar) {
  const inp = proEl('input', cls);
  inp.type = 'number'; inp.min = min; inp.step = step; inp.value = valor;
  inp.addEventListener('input', () => alCambiar(inp.value));
  return inp;
}
function proQuitar(it) {
  proItems = proItems.filter((x) => x !== it);
  proSucio = true;
  proRenderItems(); proRecalcular();
}
function proRenderItems() {
  ['herraje', 'electrico'].forEach((tipo) => {
    const tb = g('pro-' + tipo + 's'); tb.textContent = '';
    const lineas = proItems.filter((it) => it.tipo === tipo);
    if (!lineas.length) { proFilaVacia(tb, 6, 'Sin ' + PRO_PLURAL[tipo] + '.'); return; }
    lineas.forEach((it) => {
      const tr = proEl('tr');
      const tdF = proEl('td'); tdF.appendChild(proMiniFoto(it.foto));
      const tdD = proEl('td');
      tdD.appendChild(proEl('div', null, it.descripcion));
      if (it.marca) tdD.appendChild(proEl('div', 'muted', it.marca));
      // Avisos: el precio del catálogo cambió, o el insumo ya no está en el catálogo.
      if (it.id && !it.insumo_id) tdD.appendChild(proEl('div', 'pro-aviso', 'Ya no está en el catálogo'));
      else if (it.id && it.precio_catalogo != null && Math.abs(it.precio_catalogo - it.precio_unit) > 0.0001) {
        tdD.appendChild(proEl('div', 'pro-aviso', 'Catálogo hoy: ' + fmtMoneda(it.precio_catalogo)));
      }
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
  const est = proItems.filter((it) => it.tipo === 'estructura');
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
  const precio = Number(ins.precio);
  // Si ya está en el proyecto con el mismo precio, se suma la cantidad.
  const igual = proItems.find((it) => it.tipo === tipo && it.insumo_id === ins.id && Math.abs(it.precio_unit - precio) < 0.0001);
  if (igual) igual.cantidad = Math.round((igual.cantidad + cant) * 1000) / 1000;
  else {
    proItems.push({ id: null, tipo, insumo_id: ins.id, descripcion: ins.nombre, marca: ins.marca, unidad: ins.unidad,
      cantidad: cant, precio_unit: precio, precio_catalogo: precio, foto: ins.foto });
  }
  g('pro-add-' + tipo).value = '';
  g('pro-add-' + tipo + '-cant').value = '1';
  proSucio = true;
  proRenderItems(); proRecalcular();
}
['herraje', 'electrico'].forEach((tipo) => g('pro-add-' + tipo + '-btn').addEventListener('click', () => proAgregar(tipo)));
g('pro-add-estructura').addEventListener('click', () => {
  proItems.push({ id: null, tipo: 'estructura', insumo_id: null, descripcion: '', cantidad: 1, precio_unit: 0 });
  proSucio = true;
  proRenderItems(); proRecalcular();
  const descs = g('pro-estructuras').querySelectorAll('input.pro-est-desc');
  if (descs.length) descs[descs.length - 1].focus();
});

// ---- Ganancia por rubro: la tabla se arma una vez; proRecalcular actualiza costos y ganancias ----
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

// ---- Totales (misma fórmula que costos.js → totalesProyecto) ----
const proSinIva = (v, conIva) => (conIva ? proNum(v) / (1 + proIva / 100) : proNum(v));
function proTotales() {
  const suma = (tipo) => proItems.filter((it) => it.tipo === tipo).reduce((a, it) => a + proNum(it.cantidad) * proNum(it.precio_unit), 0);
  const costos = {
    polyboard: proSinIva(g('pro-polyboard').value, g('pro-poly-iva').checked),
    herrajes: suma('herraje'),
    electricos: suma('electrico'),
    estructuras: proSinIva(suma('estructura'), g('pro-est-iva').checked),
    construccion: proNum(g('pro-dias-cons').value) * proTarifa,
    instalacion: proNum(g('pro-dias-inst').value) * proTarifa,
    transporte: proNum(g('pro-transporte').value),
  };
  Object.keys(costos).forEach((k) => { costos[k] = proR2(costos[k]); });
  const ganancias = {};
  PRO_RUBROS.forEach(([k]) => { ganancias[k] = proR2(costos[k] * proNum(proPct[k]) / 100); });
  const sumar = (o) => proR2(Object.values(o).reduce((a, b) => a + b, 0));
  const costo = sumar(costos), ganancia = sumar(ganancias);
  const subtotal = proR2(costo + ganancia);
  const iva = proR2(subtotal * proIva / 100);
  return {
    costos, ganancias, costo, ganancia, subtotal, iva, total: proR2(subtotal + iva),
    margen_pct: subtotal > 0 ? proR2(ganancia / subtotal * 100) : 0,
    mano_obra: proR2(costos.construccion + costos.instalacion),
  };
}
function proRecalcular() {
  const t = proTotales();
  PRO_RUBROS.forEach(([k]) => {
    g('pro-gc-' + k).textContent = fmtMoneda(t.costos[k]);
    g('pro-gg-' + k).textContent = fmtMoneda(t.ganancias[k]);
  });
  const tb = g('pro-resumen'); tb.textContent = '';
  [['Costo total (sin IVA)', t.costo], ['Ganancia', t.ganancia], ['Subtotal (sin IVA)', t.subtotal], ['IVA ' + proCant(proIva) + '%', t.iva]]
    .forEach(([k, v]) => { const tr = proEl('tr'); tr.append(proEl('td', null, k), proEl('td', 'pro-num', fmtMoneda(v))); tb.appendChild(tr); });
  g('pro-total').textContent = fmtMoneda(t.total);
  const ind = g('pro-indicadores'); ind.textContent = '';
  [['Ganancia real (% del precio s/IVA)', proCant(t.margen_pct) + '%'], ['Mano de obra (trabajadores)', fmtMoneda(t.mano_obra)],
    ['Ganancia de la empresa', fmtMoneda(t.ganancia)]]
    .forEach(([k, v]) => { const d = proEl('div'); d.append(proEl('span', null, k), proEl('b', null, v)); ind.appendChild(d); });
  // Valores con IVA: mostrar a cuánto quedan sin IVA.
  g('pro-poly-hint').textContent = g('pro-poly-iva').checked ? '= ' + fmtMoneda(t.costos.polyboard) + ' sin IVA' : 'Valor sin IVA';
  const hayEst = proItems.some((it) => it.tipo === 'estructura');
  g('pro-est-hint').textContent = !hayEst ? '' : (g('pro-est-iva').checked ? 'Total: ' + fmtMoneda(t.costos.estructuras) + ' sin IVA' : 'Precios sin IVA');
  const dc = proNum(g('pro-dias-cons').value), di = proNum(g('pro-dias-inst').value);
  g('pro-mo-cons').textContent = proCant(dc) + ' día(s) × ' + fmtMoneda(proTarifa) + ' = ' + fmtMoneda(t.costos.construccion);
  g('pro-mo-inst').textContent = proCant(di) + ' día(s) × ' + fmtMoneda(proTarifa) + ' = ' + fmtMoneda(t.costos.instalacion);
  // Aviso si el catálogo, la tarifa o el IVA cambiaron desde que se armó el proyecto.
  const avisos = [];
  const cambiados = proItems.filter((it) => it.id && it.precio_catalogo != null && Math.abs(it.precio_catalogo - it.precio_unit) > 0.0001).length;
  if (cambiados) avisos.push(cambiados + ' precio(s) del catálogo cambiaron desde que se armó este proyecto.');
  if (proEditId && Math.abs(proTarifa - proCfg.tarifa_dia) > 0.0001) {
    avisos.push('Este proyecto usa ' + fmtMoneda(proTarifa) + '/día; en Ajustes la tarifa es ' + fmtMoneda(proCfg.tarifa_dia) + '/día.');
  }
  if (proEditId && Math.abs(proIva - proCfg.iva_pct) > 0.0001) {
    avisos.push('Este proyecto usa IVA ' + proCant(proIva) + '%; en Ajustes es ' + proCant(proCfg.iva_pct) + '%.');
  }
  g('pro-aviso-precios').textContent = avisos.join(' ');
  g('pro-aviso-precios').classList.toggle('hide', !avisos.length);
}
['pro-polyboard', 'pro-dias-cons', 'pro-dias-inst', 'pro-transporte'].forEach((id) => g(id).addEventListener('input', proRecalcular));
['pro-nombre', 'pro-fecha', 'pro-cliente', 'pro-notas', 'pro-polyboard', 'pro-dias-cons', 'pro-dias-inst', 'pro-transporte']
  .forEach((id) => g(id).addEventListener('input', () => { proSucio = true; }));
['pro-poly-iva', 'pro-est-iva'].forEach((id) => g(id).addEventListener('change', () => { proSucio = true; proRecalcular(); }));

// ---- Guardar / cerrar / actualizar precios ----
async function proGuardar() {
  const nombre = g('pro-nombre').value.trim();
  if (!nombre) { toast('Falta el nombre del proyecto'); g('pro-nombre').focus(); return null; }
  const clienteId = parseInt(g('pro-cliente').value, 10);
  if (!clienteId) { toast('Elige un cliente (o créalo con «+ Nuevo cliente»)'); return null; }
  const dc = proNum(g('pro-dias-cons').value), di = proNum(g('pro-dias-inst').value);
  if (dc < 0.5 || !Number.isInteger(dc * 2)) { toast('Construcción: mínimo medio día, en pasos de 0.5'); return null; }
  if (di < 0 || !Number.isInteger(di * 2)) { toast('Instalación: en pasos de medio día (0, 0.5, 1…)'); return null; }
  for (const it of proItems) {
    if (!(proNum(it.cantidad) > 0)) { toast('Hay una línea con cantidad 0: corrígela o quítala'); return null; }
    if (it.tipo === 'estructura' && !String(it.descripcion || '').trim()) { toast('Falta la descripción de una estructura metálica'); return null; }
  }
  const body = {
    cliente_id: clienteId, nombre, fecha: g('pro-fecha').value || null, notas: g('pro-notas').value,
    costo_polyboard: proNum(g('pro-polyboard').value), dias_construccion: dc, dias_instalacion: di,
    transporte: proNum(g('pro-transporte').value),
    polyboard_con_iva: g('pro-poly-iva').checked,
    estructuras_con_iva: g('pro-est-iva').checked,
    ganancia_pct: Object.fromEntries(PRO_RUBROS.map(([k]) => [k, proNum(proPct[k])])),
    items: proItems.map((it) => ({
      id: it.id || null, tipo: it.tipo, insumo_id: it.insumo_id || null, cantidad: proNum(it.cantidad),
      descripcion: it.tipo === 'estructura' ? it.descripcion.trim() : null,
      precio_unit: it.tipo === 'estructura' ? proNum(it.precio_unit) : null,
    })),
  };
  const r = proEditId ? await API.editarProyecto(proEditId, body) : await API.crearProyecto(body);
  if (!r || r.error) { toast('Error: ' + ((r && r.error) || 'sin respuesta del servidor')); return null; }
  return r;
}
g('pro-guardar').addEventListener('click', async () => {
  const nuevo = !proEditId;
  const r = await proGuardar();
  if (!r) return;
  proCargarEnEditor(r);
  toast(nuevo ? 'Proyecto guardado ✓' : 'Cambios guardados ✓');
  proCargarLista();
});
g('pro-cerrar').addEventListener('click', () => { if (proPuedeDescartar()) proCerrarEditor(); });
window.addEventListener('beforeunload', (e) => { if (proSucio) { e.preventDefault(); e.returnValue = ''; } });
g('pro-nuevo').addEventListener('click', () => proNuevo());
g('pro-actualizar-precios').addEventListener('click', async () => {
  if (!proEditId) return;
  if (!confirm('Se guardarán los cambios y el proyecto tomará los precios actuales del catálogo, la tarifa por día y el IVA de Ajustes. Tus % de ganancia no cambian. ¿Continuar?')) return;
  const r = await proGuardar();
  if (!r) return;
  const r2 = await API.actualizarPreciosProyecto(proEditId);
  if (!r2 || r2.error) { toast('Error: ' + ((r2 && r2.error) || 'sin respuesta del servidor')); return; }
  await proCargarCfg();
  proCargarEnEditor(r2);
  toast('Precios actualizados ✓');
  proCargarLista();
});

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

// =====================================================================
// AJUSTES de Proyectos: tarifa, IVA y % de ganancia que se copian a cada proyecto nuevo
// =====================================================================
async function proAjGuardar(cambios, msg) {
  const r = await API.guardarConfig(cambios);
  if (!r || r.error) { toast('No se pudo guardar: ' + ((r && r.error) || 'sin respuesta del servidor')); return false; }
  proCfg = { tarifa_dia: Number(r.tarifa_dia), iva_pct: Number(r.iva_pct), ganancia_pct: r.ganancia_pct || {} };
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
async function proAjCargar() {
  await proCargarCfg();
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
