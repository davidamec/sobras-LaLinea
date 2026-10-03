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

// ===== Proyectos (pestaña Proyectos) =====
// Total de un proyecto = Polyboard (tableros+cantos) + herrajes + eléctricos + estructuras
// + días × tarifa (construcción e instalación) + transporte.
// p trae las columnas de proyectos y las sumas de sus líneas (suma_herrajes, etc.).
function totalesProyecto(p) {
  const n = (x) => Number(x) || 0;
  const r2 = (x) => Math.round(x * 100) / 100;
  const t = {
    polyboard: r2(n(p.costo_polyboard)),
    herrajes: r2(n(p.suma_herrajes)),
    electricos: r2(n(p.suma_electricos)),
    estructuras: r2(n(p.suma_estructuras)),
    construccion: r2(n(p.dias_construccion) * n(p.tarifa_dia)),
    instalacion: r2(n(p.dias_instalacion) * n(p.tarifa_dia)),
    transporte: r2(n(p.transporte)),
  };
  t.total = r2(Object.values(t).reduce((a, b) => a + b, 0));
  return t;
}

// Proyectos (con nombre del cliente) + totales. where/params filtran (ej: 'WHERE p.id=$1').
async function proyectosConTotales(where = '', params = []) {
  const { rows } = await db.query(
    `SELECT p.id, p.cliente_id, c.nombre AS cliente_nombre, p.nombre,
            to_char(p.fecha, 'YYYY-MM-DD') AS fecha, p.notas, p.costo_polyboard,
            p.dias_construccion, p.dias_instalacion, p.tarifa_dia, p.transporte,
            p.created_at, p.updated_at,
            COALESCE(s.herrajes, 0) AS suma_herrajes,
            COALESCE(s.electricos, 0) AS suma_electricos,
            COALESCE(s.estructuras, 0) AS suma_estructuras
       FROM proyectos p
       JOIN clientes c ON c.id = p.cliente_id
       LEFT JOIN (
         SELECT proyecto_id,
                SUM(cantidad * precio_unit) FILTER (WHERE tipo = 'herraje') AS herrajes,
                SUM(cantidad * precio_unit) FILTER (WHERE tipo = 'electrico') AS electricos,
                SUM(cantidad * precio_unit) FILTER (WHERE tipo = 'estructura') AS estructuras
           FROM proyecto_items GROUP BY proyecto_id
       ) s ON s.proyecto_id = p.id
      ${where}
      ORDER BY p.fecha DESC, p.id DESC`, params);
  return rows.map((p) => ({ ...p, totales: totalesProyecto(p) }));
}

module.exports = { mapaMateriales, nombreMaterial, costoArea, utilRefilado, abreviaColor, codigoPieza,
  totalesProyecto, proyectosConTotales };
