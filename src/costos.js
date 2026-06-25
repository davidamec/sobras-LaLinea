// Motor de costos por metro cuadrado.
// El usuario define el precio por m² de cada material; el costo de cualquier
// pieza = área (m²) × precio_m². Área m² = (largo_mm × ancho_mm) / 1.000.000.
const db = require('./db');
const config = require('./config');

// Mapa { material_id: fila_material } para resolver precios y nombres.
async function mapaMateriales() {
  const { rows } = await db.query('SELECT * FROM materiales');
  const m = {};
  for (const r of rows) m[r.id] = r;
  return m;
}

// Nombre legible del material.
function nombreMaterial(mat) {
  if (!mat) return '(sin material)';
  const marca = (mat.marca && mat.marca.trim()) ? mat.marca.trim() : 's/marca';
  return `${marca} · ${mat.color} · ${mat.grosor}mm`;
}

// Costo de una pieza de largo×ancho (mm) según el material. null si no hay precio.
function costoArea(largo, ancho, mat) {
  if (!mat || mat.precio_m2 == null) return null;
  const areaM2 = (Number(largo) * Number(ancho)) / 1e6;
  return Math.round(areaM2 * Number(mat.precio_m2) * 100) / 100;
}

// Medida útil de una sobra tras el refilado. Cada lado con valor > 0 se considera
// un corte: se descuenta el refilado de ese lado MÁS el ancho de sierra (kerf global).
//   izq/der achican el largo; sup/inf achican el ancho.
function utilRefilado(s) {
  const k = config.getKerf();
  const v = (x) => Number(x) || 0;
  const act = (x) => (v(x) > 0 ? v(x) + k : 0);
  const li = s.por_refilar ? act(s.refilar_izq) + act(s.refilar_der) : 0;
  const lu = s.por_refilar ? act(s.refilar_sup) + act(s.refilar_inf) : 0;
  return {
    largo_util: Math.max(0, Number(s.largo) - li),
    ancho_util: Math.max(0, Number(s.ancho) - lu),
  };
}

// Abreviatura de color para el código (2 letras, sin tildes ni símbolos).
// Ej: "Panela" -> "PA", "Blanco" -> "BL".
function abreviaColor(color) {
  // normalize('NFD') separa la tilde de la letra; al quitar lo que no sea A-Z0-9
  // se eliminan tildes, espacios y símbolos. "Panela"->"PA", "Café"->"CA".
  const s = String(color || '')
    .normalize('NFD')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return s.slice(0, 2) || 'XX';
}

// Código legible de una pieza: prefijo + color + número. Ej: S + PA + 0001 = SPA0001.
function codigoPieza(prefijo, id, color) {
  return prefijo + abreviaColor(color) + String(id).padStart(4, '0');
}

module.exports = { mapaMateriales, nombreMaterial, costoArea, utilRefilado, abreviaColor, codigoPieza };
