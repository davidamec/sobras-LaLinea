// Configuración global de la app, cacheada en memoria.
// Claves: kerf_mm (ancho de sierra), recorte_activo (bool), recorte_max (nº sobras candidatas).
const db = require('./db');

// Rubros de costo de un proyecto (pestaña Proyectos), cada uno con su % de ganancia.
const RUBROS = ['polyboard', 'herrajes', 'electricos', 'estructuras', 'construccion', 'instalacion', 'transporte'];
const gananciaDefecto = () => Object.fromEntries(RUBROS.map((k) => [k, 30]));
// Textos de la cotización (Proyectos → Ajustes → Cotizaciones): clave → largo máximo.
// cot_condiciones es HTML del editor (se limpia en routes/config.js); cot_logo se cambia solo subiendo la imagen.
const TEXTOS = {
  cot_empresa_nombre: 120, cot_empresa_ruc: 40, cot_empresa_direccion: 300, cot_empresa_telefono: 80,
  cot_empresa_correo: 120, cot_tiempo_entrega: 200, cot_condiciones: 20000, cot_logo: 200,
};

// Puntos del control de calidad del despiece, uno por proyecto (Proyectos → Ajustes): [{ id, texto }] en orden.
const qcDefecto = () => [
  { id: 'formas', texto: 'Revisión de formas principales' },
  { id: 'prioridades', texto: 'Revisión de prioridades en armado' },
  { id: 'medidas', texto: 'Revisión de medidas principales' },
  { id: 'fondos', texto: 'Revisión de fondos y voladizos' },
  { id: 'puertas', texto: 'Revisión de distancias en cajones y puertas' },
  { id: 'filos', texto: 'Revisión de filos' },
  { id: 'colores', texto: 'Revisión de colores de material y colores de cantos' },
];

const cache = { kerf_mm: 4, recorte_activo: false, recorte_max: 60, timeout_s: 30,
  etiquetas_por_hoja: 36, etiqueta_ancho_mm: 40, etiqueta_alto_mm: 30, hoja_orientacion: 'vertical', hoja_tamano: 'A4',
  estrategia_opt: 'compacto', tarifa_dia: 25, iva_pct: 15, ganancia_pct: gananciaDefecto(),
  ...Object.fromEntries(Object.keys(TEXTOS).map((k) => [k, ''])), qc_items: qcDefecto() };

// Carga la config desde la base al arrancar (y tras cada cambio).
async function load() {
  try {
    const { rows } = await db.query('SELECT clave, valor FROM config');
    for (const r of rows) {
      if (r.clave === 'kerf_mm') { const n = Number(r.valor); if (n >= 0) cache.kerf_mm = n; }
      else if (r.clave === 'recorte_activo') cache.recorte_activo = (r.valor === 'true');
      else if (r.clave === 'recorte_max') { const n = parseInt(r.valor, 10); if (n >= 1) cache.recorte_max = n; }
      else if (r.clave === 'timeout_s') { const n = Number(r.valor); if (n >= 1) cache.timeout_s = n; }
      else if (r.clave === 'etiquetas_por_hoja') { const n = parseInt(r.valor, 10); if (n >= 1) cache.etiquetas_por_hoja = n; }
      else if (r.clave === 'etiqueta_ancho_mm') { const n = Number(r.valor); if (n >= 1) cache.etiqueta_ancho_mm = n; }
      else if (r.clave === 'etiqueta_alto_mm') { const n = Number(r.valor); if (n >= 1) cache.etiqueta_alto_mm = n; }
      else if (r.clave === 'hoja_orientacion') { if (r.valor === 'horizontal' || r.valor === 'vertical') cache.hoja_orientacion = r.valor; }
      else if (r.clave === 'hoja_tamano') { if (r.valor === 'A4' || r.valor === 'A5') cache.hoja_tamano = r.valor; }
      else if (r.clave === 'estrategia_opt') { if (r.valor === 'compacto' || r.valor === 'expandido' || r.valor === 'mixto') cache.estrategia_opt = r.valor; }
      else if (r.clave === 'tarifa_dia') { const n = Number(r.valor); if (n >= 0) cache.tarifa_dia = n; }
      else if (r.clave === 'iva_pct') { const n = Number(r.valor); if (n >= 0 && n <= 100) cache.iva_pct = n; }
      else if (TEXTOS[r.clave] != null) cache[r.clave] = r.valor;
      else if (r.clave === 'qc_items') {
        try {
          const a = JSON.parse(r.valor);
          if (Array.isArray(a)) cache.qc_items = a.filter((x) => x && x.id && x.texto).map((x) => ({ id: String(x.id), texto: String(x.texto) }));
        } catch (e) { /* JSON inválido: se queda el valor por defecto */ }
      }
      else if (r.clave === 'ganancia_pct') {
        try {
          const o = JSON.parse(r.valor);
          const g = gananciaDefecto();
          RUBROS.forEach((k) => { const n = Number(o[k]); if (n >= 0) g[k] = n; });
          cache.ganancia_pct = g;
        } catch (e) { /* JSON inválido: se queda el valor por defecto */ }
      }
    }
  } catch (e) {
    // La tabla puede no existir aún (antes de migrar): se usan los valores por defecto.
  }
  return { ...cache };
}

function getKerf() { return cache.kerf_mm; }
function getRecorte() { return { activo: cache.recorte_activo, max: cache.recorte_max }; }
function getTimeoutMs() { return cache.timeout_s * 1000; }
function getEtiquetasPorHoja() { return cache.etiquetas_por_hoja; }
function getEtiquetaDims() { return { ancho: cache.etiqueta_ancho_mm, alto: cache.etiqueta_alto_mm, orientacion: cache.hoja_orientacion, tamano: cache.hoja_tamano }; }
function getEstrategiaOpt() { return cache.estrategia_opt; }
function getTarifaDia() { return cache.tarifa_dia; }
function getIvaPct() { return cache.iva_pct; }
function getGananciaPct() { return { ...cache.ganancia_pct }; }
function getQcItems() { return cache.qc_items.map((x) => ({ ...x })); }
function all() { return { ...cache, ganancia_pct: getGananciaPct(), qc_items: getQcItems() }; }

// Actualiza una o varias claves. updates = { kerf_mm?, recorte_activo?, recorte_max? }
async function set(updates) {
  const filas = [];
  if (updates.kerf_mm != null) filas.push(['kerf_mm', String(Number(updates.kerf_mm))]);
  if (updates.recorte_activo != null) filas.push(['recorte_activo', updates.recorte_activo ? 'true' : 'false']);
  if (updates.recorte_max != null) filas.push(['recorte_max', String(parseInt(updates.recorte_max, 10))]);
  if (updates.timeout_s != null) filas.push(['timeout_s', String(Number(updates.timeout_s))]);
  if (updates.etiquetas_por_hoja != null) filas.push(['etiquetas_por_hoja', String(parseInt(updates.etiquetas_por_hoja, 10))]);
  if (updates.etiqueta_ancho_mm != null) filas.push(['etiqueta_ancho_mm', String(Number(updates.etiqueta_ancho_mm))]);
  if (updates.etiqueta_alto_mm != null) filas.push(['etiqueta_alto_mm', String(Number(updates.etiqueta_alto_mm))]);
  if (updates.hoja_orientacion != null) filas.push(['hoja_orientacion', updates.hoja_orientacion === 'horizontal' ? 'horizontal' : 'vertical']);
  if (updates.hoja_tamano != null) filas.push(['hoja_tamano', updates.hoja_tamano === 'A5' ? 'A5' : 'A4']);
  if (updates.estrategia_opt != null) filas.push(['estrategia_opt', updates.estrategia_opt]);
  if (updates.tarifa_dia != null) filas.push(['tarifa_dia', String(Number(updates.tarifa_dia))]);
  if (updates.iva_pct != null) filas.push(['iva_pct', String(Number(updates.iva_pct))]);
  // Se puede mandar solo algunos rubros: se mezclan con los actuales.
  if (updates.ganancia_pct != null) filas.push(['ganancia_pct', JSON.stringify({ ...cache.ganancia_pct, ...updates.ganancia_pct })]);
  if (Array.isArray(updates.qc_items)) filas.push(['qc_items', JSON.stringify(updates.qc_items)]);
  for (const k of Object.keys(TEXTOS)) {
    if (typeof updates[k] === 'string') filas.push([k, updates[k].slice(0, TEXTOS[k])]);
  }
  for (const [k, v] of filas) {
    await db.query(
      `INSERT INTO config (clave, valor) VALUES ($1, $2)
       ON CONFLICT (clave) DO UPDATE SET valor = $2`, [k, v]);
  }
  await load();
  return all();
}

module.exports = { RUBROS, TEXTOS, load, getKerf, getRecorte, getTimeoutMs, getEtiquetasPorHoja, getEtiquetaDims, getEstrategiaOpt,
  getTarifaDia, getIvaPct, getGananciaPct, getQcItems, all, set };
