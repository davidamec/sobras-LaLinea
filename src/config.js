// Configuración global de la app, cacheada en memoria.
// Claves: kerf_mm (ancho de sierra), recorte_activo (bool), recorte_max (nº sobras candidatas).
const db = require('./db');

const cache = { kerf_mm: 4, recorte_activo: false, recorte_max: 60, timeout_s: 30, etiquetas_por_hoja: 36 };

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
function all() { return { ...cache }; }

// Actualiza una o varias claves. updates = { kerf_mm?, recorte_activo?, recorte_max? }
async function set(updates) {
  const filas = [];
  if (updates.kerf_mm != null) filas.push(['kerf_mm', String(Number(updates.kerf_mm))]);
  if (updates.recorte_activo != null) filas.push(['recorte_activo', updates.recorte_activo ? 'true' : 'false']);
  if (updates.recorte_max != null) filas.push(['recorte_max', String(parseInt(updates.recorte_max, 10))]);
  if (updates.timeout_s != null) filas.push(['timeout_s', String(Number(updates.timeout_s))]);
  if (updates.etiquetas_por_hoja != null) filas.push(['etiquetas_por_hoja', String(parseInt(updates.etiquetas_por_hoja, 10))]);
  for (const [k, v] of filas) {
    await db.query(
      `INSERT INTO config (clave, valor) VALUES ($1, $2)
       ON CONFLICT (clave) DO UPDATE SET valor = $2`, [k, v]);
  }
  await load();
  return all();
}

module.exports = { load, getKerf, getRecorte, getTimeoutMs, getEtiquetasPorHoja, all, set };
