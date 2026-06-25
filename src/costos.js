// Motor de costos por metro cuadrado.
// El usuario define el precio por m² de cada material; el costo de cualquier
// pieza = área (m²) × precio_m². Área m² = (largo_mm × ancho_mm) / 1.000.000.
const db = require('./db');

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

module.exports = { mapaMateriales, nombreMaterial, costoArea };
