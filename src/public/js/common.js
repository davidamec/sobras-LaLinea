// Helpers compartidos (CSP-safe: sin inline). API bajo /api.
window.API = {
  // ---- Materiales (catálogo) ----
  async materiales() { const r = await fetch('/api/materiales'); return r.json(); },
  async crearMaterial(m) {
    const r = await fetch('/api/materiales', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) });
    return r.json();
  },
  async editarMaterial(id, m) {
    const r = await fetch('/api/materiales/' + id, { method: 'PUT',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) });
    return r.json();
  },
  async borrarMaterial(id) { return fetch('/api/materiales/' + id, { method: 'DELETE' }); },

  // ---- Marcas ----
  async marcas() { const r = await fetch('/api/marcas'); return r.json(); },
  async crearMarca(m) {
    const r = await fetch('/api/marcas', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) });
    return r.json();
  },
  async editarMarca(id, m) {
    const r = await fetch('/api/marcas/' + id, { method: 'PUT',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) });
    return r.json();
  },
  async borrarMarca(id) { return fetch('/api/marcas/' + id, { method: 'DELETE' }); },
  async crearPrecioMarca(id, p) {
    const r = await fetch('/api/marcas/' + id + '/precios', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
    return r.json();
  },
  async borrarPrecioMarca(pid) { return fetch('/api/marcas/precios/' + pid, { method: 'DELETE' }); },

  // ---- Sobras ----
  async listar(params = {}) {
    const q = new URLSearchParams(params).toString();
    const r = await fetch('/api/sobras' + (q ? ('?' + q) : '')); return r.json();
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
  async patchSobra(id, campos) {
    const r = await fetch('/api/sobras/' + id, { method: 'PATCH',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(campos) });
    return r.json();
  },
  async borrar(id) { return fetch('/api/sobras/' + id, { method: 'DELETE' }); },
  async sobra(id) { const r = await fetch('/api/sobras/' + id); return r.json(); },
  // Registrar uso: estado 'utilizada' | 'reservada' | 'disponible'; cantidad = piezas (si la sobra tiene varias).
  async usoSobra(id, estado, cantidad) {
    const r = await fetch('/api/sobras/' + id + '/uso', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado, cantidad }) });
    return r.json();
  },

  // ---- Tableros completos ----
  async tableros(params = {}) {
    const q = new URLSearchParams(params).toString();
    const r = await fetch('/api/tableros' + (q ? ('?' + q) : '')); return r.json();
  },
  async crearTablero(t) {
    const r = await fetch('/api/tableros', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(t) });
    return r.json();
  },
  async editarTablero(id, t) {
    const r = await fetch('/api/tableros/' + id, { method: 'PUT',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(t) });
    return r.json();
  },
  async borrarTablero(id) { return fetch('/api/tableros/' + id, { method: 'DELETE' }); },

  // ---- Optimizar ----
  async optimizar(body, signal) {
    const r = await fetch('/api/optimizar', { method: 'POST', signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return r.json();
  },
  async optimizarColores(body) {
    const r = await fetch('/api/optimizar/colores', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return r.json();
  },
  // ---- Muebles (proyectos: despiece reutilizable) ----
  async muebles() { const r = await fetch('/api/muebles'); return r.json(); },
  async mueble(id) { const r = await fetch('/api/muebles/' + id); return r.json(); },
  async crearMueble(m) {
    const r = await fetch('/api/muebles', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) });
    return r.json();
  },
  async editarMueble(id, m) {
    const r = await fetch('/api/muebles/' + id, { method: 'PUT',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) });
    return r.json();
  },
  async borrarMueble(id) { return fetch('/api/muebles/' + id, { method: 'DELETE' }); },
  async subirFotoMueble(id, b64) {
    const r = await fetch('/api/muebles/' + id + '/foto', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ foto: b64 }) });
    return r.json();
  },

  // ---- Órdenes de corte ----
  async ordenes() { const r = await fetch('/api/ordenes'); return r.json(); },
  async orden(id) { const r = await fetch('/api/ordenes/' + id); return r.json(); },
  async guardarOrden(d) {
    const r = await fetch('/api/ordenes', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
    return r.json();
  },
  async guardarOrdenColores(d) {
    const r = await fetch('/api/ordenes/colores', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
    return r.json();
  },
  async confirmarOrden(id, sobras_confirmadas, tableros_confirmados) {
    const r = await fetch('/api/ordenes/' + id + '/confirmar', { method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sobras_confirmadas, tableros_confirmados: tableros_confirmados || [] }) });
    return r.json();
  },
  async cancelarOrden(id) {
    const r = await fetch('/api/ordenes/' + id + '/cancelar', { method: 'POST' });
    return r.json();
  },

  async importarMueble(archivo) {
    const r = await fetch('/api/muebles/importar', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ archivo }) });
    return r.json();
  },

  // ---- Sesiones de ingreso ----
  async sesiones() { const r = await fetch('/api/sesiones'); return r.json(); },
  async sesion(id) { const r = await fetch('/api/sesiones/' + id); return r.json(); },
  async crearSesion(nombre) {
    const r = await fetch('/api/sesiones', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre }) });
    return r.json();
  },
  async cerrarSesion(id) { const r = await fetch('/api/sesiones/' + id + '/cerrar', { method: 'POST' }); return r.json(); },
  async reabrirSesion(id) { const r = await fetch('/api/sesiones/' + id + '/reabrir', { method: 'POST' }); return r.json(); },
  async borrarSesion(id) { return fetch('/api/sesiones/' + id, { method: 'DELETE' }); },

  // ---- Configuración global (ancho de sierra, etc.) ----
  async config() { const r = await fetch('/api/config'); return r.json(); },
  async guardarConfig(c) {
    const r = await fetch('/api/config', { method: 'PUT',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) });
    return r.json();
  },

  async logout() { await fetch('/auth/logout', { method: 'POST' }); location.href = '/login'; },

  // ---- Muebles paramétricos ----
  async parametricos() { const r = await fetch('/api/parametricos'); return r.json(); },
  async parametrico(id) { const r = await fetch('/api/parametricos/' + id); return r.json(); },
  async crearParametrico(m) {
    const r = await fetch('/api/parametricos', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) });
    return r.json();
  },
  async editarParametrico(id, m) {
    const r = await fetch('/api/parametricos/' + id, { method: 'PUT',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(m) });
    return r.json();
  },
  async borrarParametrico(id) { return fetch('/api/parametricos/' + id, { method: 'DELETE' }); },
  async subirFotoParametrico(id, b64) {
    const r = await fetch('/api/parametricos/' + id + '/foto', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ foto: b64 }) });
    return r.json();
  },
  async evaluarParametrico(id, dims) { const r = await fetch('/api/parametricos/' + id + '/evaluar?' + new URLSearchParams(dims)); return r.json(); },

  // ---- Proyectos: clientes, catálogo de herrajes/eléctricos y costos por trabajo ----
  async clientes() { const r = await fetch('/api/clientes'); return r.json(); },
  async cliente(id) { const r = await fetch('/api/clientes/' + id); return r.json(); },
  async crearCliente(c) {
    const r = await fetch('/api/clientes', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) });
    return r.json();
  },
  async editarCliente(id, c) {
    const r = await fetch('/api/clientes/' + id, { method: 'PUT',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) });
    return r.json();
  },
  async borrarCliente(id) { const r = await fetch('/api/clientes/' + id, { method: 'DELETE' }); return r.json(); },

  async insumos(tipo) { const r = await fetch('/api/insumos' + (tipo ? ('?tipo=' + tipo) : '')); return r.json(); },
  async crearInsumo(i) {
    const r = await fetch('/api/insumos', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(i) });
    return r.json();
  },
  async editarInsumo(id, i) {
    const r = await fetch('/api/insumos/' + id, { method: 'PUT',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(i) });
    return r.json();
  },
  async borrarInsumo(id) { const r = await fetch('/api/insumos/' + id, { method: 'DELETE' }); return r.json(); },
  async subirFotoInsumo(id, b64) {
    const r = await fetch('/api/insumos/' + id + '/foto', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ foto: b64 }) });
    return r.json();
  },
  async quitarFotoInsumo(id) { const r = await fetch('/api/insumos/' + id + '/foto', { method: 'DELETE' }); return r.json(); },

  async proyectos(params = {}) {
    const q = new URLSearchParams(params).toString();
    const r = await fetch('/api/proyectos' + (q ? ('?' + q) : '')); return r.json();
  },
  async proyecto(id) { const r = await fetch('/api/proyectos/' + id); return r.json(); },
  async crearProyecto(p) {
    const r = await fetch('/api/proyectos', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
    return r.json();
  },
  async editarProyecto(id, p) {
    const r = await fetch('/api/proyectos/' + id, { method: 'PUT',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
    return r.json();
  },
  async borrarProyecto(id) { const r = await fetch('/api/proyectos/' + id, { method: 'DELETE' }); return r.json(); },
  async actualizarPreciosProyecto(id) {
    const r = await fetch('/api/proyectos/' + id + '/actualizar-precios', { method: 'POST' });
    return r.json();
  },
  // ---- Cotización ----
  async numeroCotizacion(id) { const r = await fetch('/api/proyectos/' + id + '/cotizacion/numero', { method: 'POST' }); return r.json(); },
  async subirFotoMuebleCot(mid, b64) {
    const r = await fetch('/api/proyectos/muebles/' + mid + '/foto', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ foto: b64 }) });
    return r.json();
  },
  async quitarFotoMuebleCot(mid) { const r = await fetch('/api/proyectos/muebles/' + mid + '/foto', { method: 'DELETE' }); return r.json(); },
  async subirLogo(b64) {
    const r = await fetch('/api/config/logo', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ logo: b64 }) });
    return r.json();
  },
  async quitarLogo() { const r = await fetch('/api/config/logo', { method: 'DELETE' }); return r.json(); },
  // ---- Archivos del despiece (control de calidad) ----
  async subirArchivoDespiece(pid, file) {
    const r = await fetch('/api/proyectos/' + pid + '/archivos?nombre=' + encodeURIComponent(file.name), { method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' }, body: file });
    return r.json();
  },
  async borrarArchivoDespiece(aid) { const r = await fetch('/api/proyectos/archivos/' + aid, { method: 'DELETE' }); return r.json(); },
  // ---- Registro de trabajos: culminado y cobrado, notas y fotos del trabajo realizado ----
  // datos: { cobrado_fecha: 'YYYY-MM-DD' | null } y/o { registro_notas }. La foto se ve en /api/proyectos/fotos/:id.
  async registroProyecto(id, datos) {
    const r = await fetch('/api/proyectos/' + id + '/registro', { method: 'PUT',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
    return r.json();
  },
  async subirFotoTrabajo(id, foto, mini) {
    const r = await fetch('/api/proyectos/' + id + '/fotos', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ foto, mini }) });
    return r.json();
  },
  async borrarFotoTrabajo(fid) { const r = await fetch('/api/proyectos/fotos/' + fid, { method: 'DELETE' }); return r.json(); },
};

// Carga el ancho de sierra global al iniciar (lo usan refilado, optimizador y lista de corte).
window.KERF_LISTO = (async () => {
  try { const c = await API.config(); if (c && c.kerf_mm != null) window.KERF_REFILADO = Number(c.kerf_mm); } catch (e) { /* usa default */ }
})();

window.toast = function (msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200);
};

window.fmtMoneda = function (n) {
  if (n == null) return '—';
  return '$' + Number(n).toFixed(2);
};

window.fmtFecha = function (d) {
  if (!d) return '—';
  const f = new Date(d);
  if (isNaN(f)) return '—';
  return String(f.getDate()).padStart(2, '0') + '/' +
    String(f.getMonth() + 1).padStart(2, '0') + '/' + f.getFullYear();
};

// Rellena un <select> de marcas. Devuelve cuántas hay.
window.MARCAS = [];
window.llenarSelectMarca = async function (sel, valorActual) {
  const marcas = await API.marcas();
  window.MARCAS = marcas;
  sel.textContent = '';
  const vacio = document.createElement('option');
  vacio.value = ''; vacio.textContent = marcas.length ? '— sin marca —' : '— crea una marca primero —';
  sel.appendChild(vacio);
  marcas.forEach((m) => {
    const o = document.createElement('option'); o.value = m.id; o.textContent = m.nombre;
    if (valorActual && String(m.id) === String(valorActual)) o.selected = true;
    sel.appendChild(o);
  });
  return marcas.length;
};

// Rellena un <select> de material con el catálogo. Devuelve cuántos hay.
window.MATERIALES = [];
window.llenarSelectMaterial = async function (sel, valorActual) {
  const mats = await API.materiales();
  window.MATERIALES = mats;
  sel.textContent = '';
  if (!mats.length) {
    const o = document.createElement('option'); o.value = '';
    o.textContent = '— crea un material primero —'; sel.appendChild(o);
    return 0;
  }
  mats.forEach((m) => {
    const o = document.createElement('option'); o.value = m.id; o.textContent = m.nombre;
    if (valorActual && String(m.id) === String(valorActual)) o.selected = true;
    sel.appendChild(o);
  });
  return mats.length;
};

window.materialPorId = function (id) {
  return (window.MATERIALES || []).find((m) => String(m.id) === String(id)) || null;
};

// ===== Refilado (compartido escritorio/móvil) =====
// Mismo kerf que usa el backend (costos.js). Cada lado con valor > 0 cuenta un corte.
window.KERF_REFILADO = 4;
window.LADOS_REFIL = ['refilar_izq', 'refilar_der', 'refilar_sup', 'refilar_inf'];

// Medida útil en vivo. Pinta #rf-util si existe.
window.actualizarRefilUtil = function (g) {
  const el = g('rf-util');
  if (!el) return;
  const num = (id) => parseFloat(g(id).value) || 0;
  const k = window.KERF_REFILADO;
  const act = (id) => (num(id) > 0 ? num(id) + k : 0);
  const largo = num('largo'), ancho = num('ancho');
  if (!largo || !ancho) { el.textContent = 'Medida útil: pon largo y ancho arriba'; el.style.color = ''; return; }
  const utilL = largo - act('refilar_izq') - act('refilar_der');
  const utilA = ancho - act('refilar_sup') - act('refilar_inf');
  if (utilL <= 0 || utilA <= 0) {
    el.textContent = '⚠ El refilado deja medida ≤ 0 — revisa los valores';
    el.style.color = 'var(--blok)'; return;
  }
  el.textContent = 'Medida útil: ' + Math.round(utilL) + ' × ' + Math.round(utilA) +
    ' mm (de ' + Math.round(largo) + ' × ' + Math.round(ancho) + ', incluye sierra)';
  el.style.color = '';
};

// Pone el estado de los checkboxes/inputs según los valores actuales (para editar).
window.sincronizarRefilado = function (g) {
  window.LADOS_REFIL.forEach((id) => {
    const on = (parseFloat(g(id).value) || 0) > 0;
    const chk = g(id + '-on');
    if (chk) chk.checked = on;
    g(id).disabled = !on;
  });
  window.actualizarRefilUtil(g);
};

// Conecta toda la interacción del bloque de refilado. La llaman desktop.js y mobile.js.
window.initRefilado = function (g) {
  g('por_refilar').addEventListener('change', () => {
    g('refilado-box').classList.toggle('hide', !g('por_refilar').checked);
    if (g('por_refilar').checked) window.actualizarRefilUtil(g);
  });
  window.LADOS_REFIL.forEach((id) => {
    const chk = g(id + '-on');
    if (chk) chk.addEventListener('change', () => {
      if (chk.checked) { g(id).disabled = false; if (!((parseFloat(g(id).value) || 0) > 0)) g(id).value = 5; }
      else { g(id).value = 0; g(id).disabled = true; }
      window.actualizarRefilUtil(g);
    });
    g(id).addEventListener('input', () => window.actualizarRefilUtil(g));
  });
  ['largo', 'ancho'].forEach((id) => g(id).addEventListener('input', () => {
    if (g('por_refilar').checked) window.actualizarRefilUtil(g);
  }));
};

// Lee el formulario de una sobra. g = función que devuelve el elemento por id.
window.leerFormSobra = function (g) {
  const refilar = g('por_refilar') && g('por_refilar').checked;
  const num = (id) => parseFloat((g(id) && g(id).value) || '0') || 0;
  const txt = (id) => (g(id) && g(id).value.trim()) || null;
  return {
    material_id: parseInt(g('material').value, 10),
    largo: num('largo'), ancho: num('ancho'),
    cantidad: parseInt(g('cantidad').value || '1', 10),
    estado: g('estado').value,
    por_refilar: !!refilar,
    refilar_izq: refilar ? num('refilar_izq') : 0,
    refilar_der: refilar ? num('refilar_der') : 0,
    refilar_sup: refilar ? num('refilar_sup') : 0,
    refilar_inf: refilar ? num('refilar_inf') : 0,
    nota_estado: txt('nota_estado'),
    ubicacion: txt('ubicacion'),
  };
};

// ===== Fotos: se reducen en el navegador antes de subirlas (compartido escritorio/móvil) =====
// Carga un archivo de imagen (FileReader: la CSP no permite blob:). Devuelve el <img> ya cargado.
window.cargarImagen = function (file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('No se pudo leer el archivo'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen'));
      img.onload = () => resolve(img);
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
};
// JPEG de como máximo `max` px por lado (fondo blanco para PNG transparentes). Devuelve un data URL.
window.imagenAJpeg = function (img, max, calidad = 0.85) {
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', calidad);
};
window.reducirFoto = async function (file, max = 400, calidad = 0.85) {
  return imagenAJpeg(await cargarImagen(file), max, calidad);
};

window.validarSobra = function (s) {
  if (!s.material_id) return 'Elige un material';
  if (!(s.largo > 0) || !(s.ancho > 0)) return 'Largo y ancho deben ser mayores a 0';
  return null;
};

// ===== Registrar uso (compartido escritorio/móvil) =====
// Búsqueda de sobras (y tableros): cada palabra debe aparecer en código, material, color, medida o
// ubicación; "600x400" busca esa medida (en cualquier orden).
window.usoCoincide = function (s, q) {
  if (!q) return true;
  const L = Math.round(s.largo), A = Math.round(s.ancho);
  const med = q.replace(/\s+/g, '').match(/^(\d+)[x×*](\d+)$/i);
  if (med) { const a = +med[1], b = +med[2]; return (L === a && A === b) || (L === b && A === a); }
  const texto = [s.codigo, s.material_nombre, s.color, L + 'x' + A, s.ubicacion || ''].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).every((t) => texto.includes(t));
};
// Cambia el estado de n piezas de la sobra s ('utilizada' pide confirmación) y avisa con un toast.
// Devuelve true si se cambió.
window.registrarUso = async function (s, estado, n) {
  const desc = s.codigo + ' (' + Math.round(s.largo) + '×' + Math.round(s.ancho) +
    (s.cantidad > 1 ? ', ' + n + ' de ' + s.cantidad + ' piezas' : '') + ')';
  if (estado === 'utilizada' && !confirm('¿Marcar ' + desc + ' como utilizada? Dejará de estar disponible para los cortes ' +
    '(se puede reactivar en la lista de Utilizadas).')) return false;
  const r = await API.usoSobra(s.id, estado, n);
  if (!r || r.error) { toast('Error: ' + ((r && r.error) || 'sin respuesta del servidor')); return false; }
  const txt = { utilizada: 'utilizada', reservada: 'reservada', disponible: 'liberada (disponible)' }[estado];
  toast(desc + ' → ' + txt + ' ✓');
  return true;
};

// ===== Confirmar una orden de corte (compartido escritorio/móvil) =====
// Modal con las sobras/tableros de la orden (normal: datos.plan; multi-color: datos.planes[]): se marcan
// las que SÍ se usaron y pasan a utilizadas. alConfirmar() se llama después de confirmar.
window.mostrarChecklist = async function (ordenId, alConfirmar) {
  const orden = await API.orden(ordenId);
  if (!orden || orden.error) { toast('Orden no encontrada'); return; }
  const datos = orden.datos;
  let planes = [];
  if (datos && datos.multi_color && datos.planes) planes = datos.planes.map((pl) => ({ plan: pl.plan, color: pl.color || '' }));
  else if (datos && datos.plan) planes = [{ plan: datos.plan, color: '' }];
  planes = planes.filter((p) => p.plan && p.plan.sobras_usadas);
  if (!planes.length) { toast('Datos incompletos'); return; }

  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const lista = el('div', 'modal-scroll');
  planes.forEach((p) => {
    const esTableros = p.plan.modo === 'tableros';
    const info = p.plan.sobras_info || {};
    if (p.color) { const d = el('div', 'muted'); d.style.margin = '6px 0 2px'; d.appendChild(el('b', null, '🎨 ' + p.color)); lista.appendChild(d); }
    p.plan.sobras_usadas.forEach((su) => {
      const chk = el('input', 'chk-sobra'); chk.type = 'checkbox'; chk.checked = true;
      chk.dataset.tipo = esTableros ? 'tablero' : 'sobra';
      chk.value = parseInt(String(su.sobra_id).replace(/^S/, ''), 10);
      const lab = el('label', 'fila-chk');
      lab.append(chk, esTableros ? '🪵 ' : '', el('b', null, String((info[su.sobra_id] || {}).codigo || su.sobra_id)),
        ' — ' + Math.round(su.largo || 0) + ' × ' + Math.round(su.ancho || 0) + ' mm');
      lista.appendChild(lab);
    });
  });
  const ayuda = el('p', 'muted'); ayuda.style.marginBottom = '10px';
  ayuda.append('Marca las sobras/tableros que ', el('b', null, 'sí'), ' se usaron en este corte:');
  const ok = el('button', null, 'Confirmar corte realizado'); ok.type = 'button'; ok.id = 'btn-confirmar-corte';
  const no = el('button', 'ghost', 'Cancelar'); no.type = 'button'; no.id = 'btn-cancelar-chk';
  const acciones = el('div', 'modal-acciones'); acciones.append(ok, no);
  const modal = el('div', 'modal-box');
  modal.append(el('h3', null, '✅ Confirmar corte — Orden N°' + ordenId), ayuda, lista, acciones);
  const overlay = el('div', 'modal-overlay'); overlay.appendChild(modal);
  document.body.appendChild(overlay);

  ok.addEventListener('click', async () => {
    const checks = [...lista.querySelectorAll('.chk-sobra:checked')];
    if (!checks.length) { toast('Debes marcar al menos una sobra o tablero'); return; }
    const sobrasConf = checks.filter((c) => c.dataset.tipo !== 'tablero').map((c) => parseInt(c.value, 10));
    const tablerosConf = checks.filter((c) => c.dataset.tipo === 'tablero').map((c) => parseInt(c.value, 10));
    const r = await API.confirmarOrden(ordenId, sobrasConf, tablerosConf);
    if (r && r.ok) {
      toast('Corte confirmado ✓');
      overlay.remove();
      if (alConfirmar) alConfirmar();
    } else {
      toast((r && r.error) || 'Error al confirmar');
    }
  });
  no.addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
};

// Abrevia el nombre del filo (última palabra, máx 6 letras): "PVC Plomo" -> "Plomo".
function abreviarFilo(f) {
  const s = String(f || '').trim(); const parts = s.split(/\s+/);
  return (parts.length > 1 ? parts[parts.length - 1] : s).slice(0, 6);
}
// Dibuja marcas de canto en los bordes de una pieza colocada en el plan.
function dibujarCantosPieza(svg, p, x, y, w, h, light) {
  const NS = 'http://www.w3.org/2000/svg';
  const mapa = window.CANTOS_OPT || {};
  const cantos = mapa[p.pieza] || mapa[String(p.pieza).replace(/-\d+$/, '')];
  if (!cantos || !cantos.length) return;
  // Detectar rotación: si h>w, la pieza se rotó 90° (su largo va por el eje Y del SVG)
  const rotada = h > w;
  const marcas = [];
  cantos.forEach((c) => {
    if (rotada) {
      if (c.lado === 'superior') marcas.push({edge:'T', filo:c.filo});
      else if (c.lado === 'inferior') marcas.push({edge:'B', filo:c.filo});
      else if (c.lado === 'izquierda') marcas.push({edge:'L', filo:c.filo});
      else if (c.lado === 'derecha') marcas.push({edge:'R', filo:c.filo});
    } else {
      if (c.lado === 'superior') marcas.push({edge:'L', filo:c.filo});
      else if (c.lado === 'inferior') marcas.push({edge:'R', filo:c.filo});
      else if (c.lado === 'izquierda') marcas.push({edge:'T', filo:c.filo});
      else if (c.lado === 'derecha') marcas.push({edge:'B', filo:c.filo});
    }
  });
  marcas.forEach(({edge, filo}) => {
    // Un solo color para todos los cantos
    const color = light ? '#4b5563' : '#d4a017';
    const fs = light ? 10 : 7;
    const sw = light ? 3 : 2.5;
    const ln = document.createElementNS(NS, 'line'); ln.setAttribute('stroke', color); ln.setAttribute('stroke-width', sw);
    let x1, y1, x2, y2, tx, ty, anchor = 'middle', rot = null;
    if (edge === 'T') { x1 = x; y1 = y + 1.3; x2 = x + w; y2 = y1; tx = x + w / 2; ty = y + (light ? 20 : 13); }
    else if (edge === 'B') { x1 = x; y1 = y + h - 1.3; x2 = x + w; y2 = y1; tx = x + w / 2; ty = y + h - (light ? 8 : 7); }
    else if (edge === 'L') { x1 = x + 1.3; y1 = y; x2 = x1; y2 = y + h; tx = x + (light ? 10 : 8); ty = y + h / 2; rot = 90; }
    else { x1 = x + w - 1.3; y1 = y; x2 = x1; y2 = y + h; tx = x + w - (light ? 10 : 8); ty = y + h / 2; rot = 90; }
    ln.setAttribute('x1', x1); ln.setAttribute('y1', y1); ln.setAttribute('x2', x2); ln.setAttribute('y2', y2);
    svg.appendChild(ln);
    const t = document.createElementNS(NS, 'text');
    if (rot) { t.setAttribute('transform', 'rotate(' + rot + ' ' + tx + ' ' + ty + ')'); }
    t.setAttribute('x', tx); t.setAttribute('y', ty);
    t.setAttribute('font-size', fs); t.setAttribute('fill', color); t.setAttribute('text-anchor', anchor);
    t.textContent = filo; svg.appendChild(t);
  });
}
// Dibuja el plan de corte (SVG). cont = contenedor.
window.dibujarPlan = function (plan, cont, opts) {
  opts = opts || {};
  var light = !!opts.light;
  cont.textContent = '';
  if (!plan.ok) {
    const d = document.createElement('div'); d.className = 'result-bad';
    d.textContent = plan.error; cont.appendChild(d); return;
  }
  const head = document.createElement('p'); head.className = 'result-ok';
  head.textContent = '✓ ' + plan.sobras_usadas.length + (plan.modo === 'tableros' ? ' tablero(s)' : ' sobra(s)') + ' usado(s) · aprovechamiento ' +
    plan.aprovechamiento_pct + '%';
  cont.appendChild(head);

  const NS = 'http://www.w3.org/2000/svg';
  plan.sobras_usadas.forEach((sob) => {
    const piezas = plan.colocaciones.filter((c) => c.sobra_id === sob.sobra_id);
    const restos = plan.restos.filter((r) => r.sobra_id === sob.sobra_id);
    const MAX_W = light ? 720 : 480;
    const maxDim = Math.max(sob.largo, sob.ancho);
    const scale = MAX_W / maxDim;
    const W = Math.round(sob.largo * scale);
    const H = Math.round(sob.ancho * scale);
    const block = document.createElement('div'); block.className = 'plan-sobra';
    const cap = document.createElement('div'); cap.className = 'cap';
    cap.textContent = sob.sobra_id + ' · ' + Math.round(sob.largo) + '×' + Math.round(sob.ancho) + ' mm';
    block.appendChild(cap);

    // Info previa de la sobra (refilado, notas, medida útil)
    const info = plan.sobras_info && plan.sobras_info[sob.sobra_id];
    if (info) {
      const infoDiv = document.createElement('div');
      infoDiv.style.cssText = 'font-size:12px;margin:4px 0 8px;color:' + (light ? '#374151' : '#b0b8c4') + ';line-height:1.6';
      let html = '';
      if (info.por_refilar) {
        html += '📦 <b>' + (info.codigo || sob.sobra_id) + '</b>' +
          ' — Medida original: ' + Math.round(info.largo_bruto) + ' × ' + Math.round(info.ancho_bruto) + ' mm';
        const refs = [];
        if (info.refilar_sup > 0) refs.push('Pasar sierra por lado superior (' + Math.round(info.largo_bruto) + ' mm) a ' + info.refilar_sup + ' mm');
        if (info.refilar_inf > 0) refs.push('Pasar sierra por lado inferior (' + Math.round(info.largo_bruto) + ' mm) a ' + info.refilar_inf + ' mm');
        if (info.refilar_izq > 0) refs.push('Pasar sierra por lado izquierdo (' + Math.round(info.ancho_bruto) + ' mm) a ' + info.refilar_izq + ' mm');
        if (info.refilar_der > 0) refs.push('Pasar sierra por lado derecho (' + Math.round(info.ancho_bruto) + ' mm) a ' + info.refilar_der + ' mm');
        if (refs.length > 0) {
          html += '<br>⚠ <b>Refilado necesario:</b><br>' +
            refs.map((r) => '&nbsp;&nbsp;• ' + r).join('<br>');
        }
        if (info.nota_estado) html += '<br>📝 <b>Nota:</b> ' + info.nota_estado;
        html += '<br>✅ <b>Medida útil para corte:</b> ' + Math.round(info.largo_util) + ' × ' + Math.round(info.ancho_util) + ' mm';
      } else {
        html += '📦 <b>' + (info.codigo || sob.sobra_id) + '</b>' +
          ' — Medida útil: ' + Math.round(info.largo_util) + ' × ' + Math.round(info.ancho_util) + ' mm';
        if (info.nota_estado) html += ' · 📝 ' + info.nota_estado;
      }
      infoDiv.innerHTML = html;
      block.appendChild(infoDiv);
    }

    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
    if (light) svg.classList.add('svg-light');
    const rect = (cls, x, y, w, h) => {
      const r = document.createElementNS(NS, 'rect'); r.setAttribute('class', cls);
      if (light) {
        if (cls === 'panel') { r.setAttribute('fill', '#f8f9fa'); r.setAttribute('stroke', '#d1d5db'); }
        else if (cls === 'pieza') { r.setAttribute('fill', '#dbeafe'); r.setAttribute('stroke', '#3b82f6'); }
        else if (cls === 'resto') { r.setAttribute('fill', '#f3f4f6'); r.setAttribute('stroke', '#d1d5db'); }
      }
      r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', w); r.setAttribute('height', h);
      svg.appendChild(r);
    };
    const text = (x, y, s, sz) => {
      const t = document.createElementNS(NS, 'text'); t.setAttribute('x', x); t.setAttribute('y', y);
      t.setAttribute('font-size', sz || 11); t.textContent = s; svg.appendChild(t);
    };
    rect('panel', 0, 0, W, H);
    restos.forEach((r) => {
      const rx = r.x * scale, ry = r.y * scale, rw = r.largo * scale, rh = r.ancho * scale;
      rect('resto', rx, ry, rw, rh);
      // Solo en versión imprimible: medida del sobrante dentro del dibujo
      // (también en tiras angostas: el texto va a lo largo de la tira)
      if (light && Math.round(r.largo) >= 10 && Math.round(r.ancho) >= 10 && Math.min(rw, rh) >= 10 && Math.max(rw, rh) >= 50) {
        const cx = rx + rw / 2, cy = ry + rh / 2;
        const t = document.createElementNS(NS, 'text');
        t.setAttribute('x', cx); t.setAttribute('y', cy + 4);
        t.setAttribute('font-size', Math.min(rw, rh) < 18 ? 10 : 12);
        t.setAttribute('text-anchor', 'middle');
        t.setAttribute('fill', '#6b7280'); t.setAttribute('font-style', 'italic');
        if (rh > rw) t.setAttribute('transform', 'rotate(90 ' + cx + ' ' + cy + ')');
        t.textContent = '♻ ' + Math.round(r.largo) + '×' + Math.round(r.ancho);
        svg.appendChild(t);
      }
    });
    piezas.forEach((p) => {
      const x = p.x * scale, y = p.y * scale, w = p.w * scale, h = p.h * scale;
      rect('pieza', x, y, w, h);
      // Nombre + medida centrados (rotados si la pieza está rotada)
      const cx = x + w / 2, cy = y + h / 2;
      var disp = p.pieza.indexOf('·') !== -1 ? p.pieza.split('·').slice(1).join('·') : p.pieza;
      const maxCh = Math.max(4, Math.floor(w / (light ? 3 : 5.5)));
      disp = disp.length > maxCh ? (disp.slice(0, maxCh - 1) + '…') : disp;
      const rotada = h > w;
      // Grupo para rotar los textos si la pieza está rotada
      const g = document.createElementNS(NS, 'g');
      if (rotada) { g.setAttribute('transform', 'rotate(90 ' + cx + ' ' + cy + ')'); }
      svg.appendChild(g);
      const tn = document.createElementNS(NS, 'text'); tn.setAttribute('x', cx); tn.setAttribute('y', cy - (light ? 4 : 2));
      tn.setAttribute('font-size', light ? 16 : 10); tn.setAttribute('text-anchor', 'middle');
      tn.setAttribute('fill', light ? '#1a1a1a' : '#e6e8ec');
      tn.textContent = disp; g.appendChild(tn);
      const t2 = document.createElementNS(NS, 'text'); t2.setAttribute('x', cx); t2.setAttribute('y', cy + (light ? 14 : 9));
      t2.setAttribute('font-size', light ? 14 : 9); t2.setAttribute('text-anchor', 'middle');
      t2.setAttribute('fill', light ? '#4b5563' : '#9aa3b2');
      t2.textContent = Math.round(p.w) + '×' + Math.round(p.h); g.appendChild(t2);
      dibujarCantosPieza(svg, p, x, y, w, h, light);
    });

    // Líneas de corte numeradas (secuencia guillotina).
    const seq = plan.secuencia && plan.secuencia[sob.sobra_id];
    if (seq) {
      seq.cortes.forEach((c) => {
        const ln = document.createElementNS(NS, 'line');
        ln.setAttribute('class', c.tipo === 'al_hilo' ? 'corte-hilo' : 'corte-transv');
        ln.setAttribute('x1', c.seg.x1 * scale); ln.setAttribute('y1', c.seg.y1 * scale);
        ln.setAttribute('x2', c.seg.x2 * scale); ln.setAttribute('y2', c.seg.y2 * scale);
        svg.appendChild(ln);
        const mx = (c.seg.x1 + c.seg.x2) / 2 * scale, my = (c.seg.y1 + c.seg.y2) / 2 * scale;
        const bola = document.createElementNS(NS, 'circle');
        bola.setAttribute('class', 'corte-bola'); bola.setAttribute('cx', mx); bola.setAttribute('cy', my); bola.setAttribute('r', 8);
        svg.appendChild(bola);
        const num = document.createElementNS(NS, 'text');
        num.setAttribute('class', 'corte-num'); num.setAttribute('x', mx); num.setAttribute('y', my + 3.5);
        num.setAttribute('font-size', 10); num.setAttribute('text-anchor', 'middle'); num.textContent = c.n;
        svg.appendChild(num);
      });
    }
    block.appendChild(svg);

    // Solo en versión imprimible: a qué mueble pertenece cada pieza del dibujo
    if (light) {
      const deMueble = {};
      piezas.forEach((p) => {
        const s = String(p.pieza), i = s.indexOf('·');
        if (i > 0) deMueble[s.slice(i + 1) + '|' + s.slice(0, i)] = true;
      });
      const keys = Object.keys(deMueble);
      if (keys.length) {
        const md = document.createElement('div');
        md.className = 'pieza-mueble';
        md.innerHTML = keys.map((k) => {
          const [pieza, mueble] = k.split('|');
          return '🔹 <b>' + pieza + '</b> → ' + mueble;
        }).join('<br>');
        block.appendChild(md);
      }
    }

    // Lista de pasos de este tablero.
    if (seq && seq.cortes.length) {
      const panel = document.createElement('div'); panel.className = 'cortes-panel';
      const ol = document.createElement('ol');
      seq.cortes.forEach((c) => {
        const li = document.createElement('li');
        const chip = c.tipo === 'al_hilo' ? '<span class="chip-hilo">al hilo</span>' : '<span class="chip-transv">transversal</span>';
        // Piezas que quedan listas con este corte (nombre corto, sin prefijo de mueble)
        var libres = (c.piezas || []).map(function (p) {
          return String(p).indexOf('·') !== -1 ? String(p).split('·').slice(1).join('·') : p;
        });
        li.innerHTML = chip + ' · ' + c.herramienta + ' a <b>' + c.cota + ' mm</b>' +
          (c.recorta === 'desperdicio' ? ' <span class="muted">(desperdicio)</span>' : '') +
          (libres.length ? ' <span class="corte-libera">→ ✂ ' + libres.join(', ') + '</span>' : '');
        if (c.avisos && c.avisos.length) {
          const av = document.createElement('div'); av.className = 'corte-aviso'; av.textContent = '⚠ ' + c.avisos.join(' · ');
          li.appendChild(av);
        }
        ol.appendChild(li);
      });
      panel.appendChild(ol);
      block.appendChild(panel);
    }
    cont.appendChild(block);
  });

  // Resumen de reglajes para todo el trabajo.
  if (plan.reglajes && (plan.reglajes.guia.length || plan.reglajes.tope.length)) {
    const r = document.createElement('div'); r.className = 'reglajes';
    const fmt = (arr) => arr.map((x) => x.cota + ' mm ×' + x.veces).join(' · ');
    let html = '<b>Reglajes de guía</b> (pon la guía y ripea todas): ' + (fmt(plan.reglajes.guia) || '—');
    html += '<br><b>Topes transversales</b> (por largo): ' + (fmt(plan.reglajes.tope) || '—');
    r.innerHTML = html;
    cont.appendChild(r);
  }
};

// Registra el service worker (PWA).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
