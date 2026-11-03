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
// Un proyecto tiene varios muebles; cada mueble tiene sus propios costos. Globales del proyecto:
// % de ganancia por rubro, IVA y tarifa por día.
// Costos SIN IVA por rubro (el IVA de compras vuelve como crédito tributario):
//   Polyboard (tableros+cantos) y estructuras pueden venir con IVA → se dividen para (1 + IVA).
//   Herrajes/eléctricos ya se guardan sin IVA en el catálogo. Mano de obra = días × tarifa.
// Ganancia por rubro = costo × % del rubro. Subtotal = costo + ganancia. IVA sobre el subtotal.
// El editor (desktop-proyectos.js → proTotalesMueble) replica esta fórmula en vivo.
const n = (x) => Number(x) || 0;
const r2 = (x) => Math.round(x * 100) / 100;
const sumaObj = (o) => r2(Object.values(o).reduce((a, b) => a + b, 0));

// m = fila de proyecto_muebles + sumas de sus líneas (suma_herrajes, etc.); p = su proyecto.
function totalesMueble(m, p) {
  const sinIva = (v, conIva) => (conIva ? n(v) / (1 + n(p.iva_pct) / 100) : n(v));
  const pct = p.ganancia_pct || {};
  const costos = {
    polyboard: r2(sinIva(m.costo_polyboard, m.polyboard_con_iva)),
    herrajes: r2(n(m.suma_herrajes)),
    electricos: r2(n(m.suma_electricos)),
    estructuras: r2(sinIva(m.suma_estructuras, m.estructuras_con_iva)),
    construccion: r2(n(m.dias_construccion) * n(p.tarifa_dia)),
    instalacion: r2(n(m.dias_instalacion) * n(p.tarifa_dia)),
    transporte: r2(n(m.transporte)),
  };
  const ganancias = {};
  config.RUBROS.forEach((k) => { ganancias[k] = r2(costos[k] * n(pct[k]) / 100); });
  const costo = sumaObj(costos);
  const ganancia = sumaObj(ganancias);
  const subtotal = r2(costo + ganancia);
  const iva = r2(subtotal * n(p.iva_pct) / 100);
  return conIndicadores({ costos, ganancias, costo, ganancia, subtotal, iva, total: r2(subtotal + iva) });
}

// margen_pct = % real de ganancia sobre el precio sin IVA; mano_obra = construcción + instalación.
function conIndicadores(t) {
  return { ...t, margen_pct: t.subtotal > 0 ? r2(t.ganancia / t.subtotal * 100) : 0,
    mano_obra: r2(t.costos.construccion + t.costos.instalacion) };
}

// Totales del proyecto = suma de los de sus muebles (así la tabla por mueble cuadra con el total).
function sumarTotales(lista) {
  const t = { costos: {}, ganancias: {}, costo: 0, ganancia: 0, subtotal: 0, iva: 0, total: 0 };
  config.RUBROS.forEach((k) => { t.costos[k] = 0; t.ganancias[k] = 0; });
  for (const m of lista) {
    config.RUBROS.forEach((k) => { t.costos[k] += m.costos[k]; t.ganancias[k] += m.ganancias[k]; });
    ['costo', 'ganancia', 'subtotal', 'iva', 'total'].forEach((k) => { t[k] += m[k]; });
  }
  config.RUBROS.forEach((k) => { t.costos[k] = r2(t.costos[k]); t.ganancias[k] = r2(t.ganancias[k]); });
  ['costo', 'ganancia', 'subtotal', 'iva', 'total'].forEach((k) => { t[k] = r2(t[k]); });
  return conIndicadores(t);
}

// Precio final negociado (con IVA, escrito a mano): se le quita el IVA y la diferencia de subtotal
// con el calculado se suma (o resta) a la ganancia. Sin precio final, "final" = lo calculado.
// t.final = { total, subtotal, iva, ganancia, ajuste, margen_pct, negociado }.
function conPrecioFinal(t, p) {
  if (p.precio_final == null) {
    return { ...t, final: { total: t.total, subtotal: t.subtotal, iva: t.iva, ganancia: t.ganancia, ajuste: 0,
      margen_pct: t.margen_pct, negociado: false } };
  }
  const total = r2(n(p.precio_final));
  const subtotal = r2(total / (1 + n(p.iva_pct) / 100));
  const ganancia = r2(subtotal - t.costo);
  return { ...t, final: { total, subtotal, iva: r2(total - subtotal), ganancia, ajuste: r2(ganancia - t.ganancia),
    margen_pct: subtotal > 0 ? r2(ganancia / subtotal * 100) : 0, negociado: true } };
}

// Precios de la cotización (CON IVA) por mueble. Sugerido = total del mueble; con precio final negociado,
// ese precio se reparte en proporción a los totales de los muebles (el último absorbe los centavos).
// El precio escrito en la cotización (cot_precio) manda sobre el sugerido. Total = suma; IVA incluido.
// El editor (desktop-proyectos.js → proPreciosCot) replica esta fórmula.
function preciosCotizacion(muebles, t, ivaPct) {
  const base = t.final.total;
  let acum = 0;
  const precios = muebles.map((m, i) => {
    let sugerido;
    if (i === muebles.length - 1) sugerido = r2(base - acum);
    else { sugerido = t.total > 0 ? r2(base * m.totales.total / t.total) : 0; acum += sugerido; }
    return { mueble_id: m.id, sugerido, precio: m.cot_precio != null ? r2(n(m.cot_precio)) : sugerido };
  });
  const total = r2(precios.reduce((a, x) => a + x.precio, 0));
  const subtotal = r2(total / (1 + n(ivaPct) / 100));
  return { precios, total, subtotal, iva: r2(total - subtotal) };
}

// Avance del control de calidad del despiece (uno por proyecto): puntos de la lista actual
// (config.qc_items) marcados en el proyecto. Los puntos quitados de la lista ya no cuentan.
function avanceQc(p) {
  const ids = config.getQcItems().map((x) => x.id);
  const c = p.qc_checks || {};
  return { hechos: ids.filter((id) => c[id]).length, total: ids.length };
}

// Proyectos (con nombre del cliente), sus muebles con totales, los totales del proyecto y su registro
// (cobrado_fecha, registro_notas, fotos). where/params filtran (ej: 'WHERE p.id=$1').
async function proyectosConTotales(where = '', params = []) {
  const { rows } = await db.query(
    `SELECT p.id, p.cliente_id, c.nombre AS cliente_nombre, p.nombre,
            to_char(p.fecha, 'YYYY-MM-DD') AS fecha, p.notas, p.tarifa_dia, p.iva_pct, p.ganancia_pct, p.precio_final,
            p.cot_numero, to_char(p.cot_fecha, 'YYYY-MM-DD') AS cot_fecha, p.cot_tiempo_entrega, p.cot_condiciones,
            p.qc_checks, p.qc_notas,
            to_char(p.cobrado_fecha, 'YYYY-MM-DD') AS cobrado_fecha, p.registro_notas,
            p.created_at, p.updated_at
       FROM proyectos p
       JOIN clientes c ON c.id = p.cliente_id
      ${where}
      ORDER BY p.fecha DESC, p.id DESC`, params);
  if (!rows.length) return [];
  const { rows: muebles } = await db.query(
    `SELECT m.*, COALESCE(s.herrajes, 0) AS suma_herrajes,
            COALESCE(s.electricos, 0) AS suma_electricos,
            COALESCE(s.estructuras, 0) AS suma_estructuras
       FROM proyecto_muebles m
       LEFT JOIN (
         SELECT mueble_id,
                SUM(cantidad * precio_unit) FILTER (WHERE tipo = 'herraje') AS herrajes,
                SUM(cantidad * precio_unit) FILTER (WHERE tipo = 'electrico') AS electricos,
                SUM(cantidad * precio_unit) FILTER (WHERE tipo = 'estructura') AS estructuras
           FROM proyecto_items GROUP BY mueble_id
       ) s ON s.mueble_id = m.id
      WHERE m.proyecto_id = ANY($1::int[])
      ORDER BY m.orden, m.id`, [rows.map((p) => p.id)]);
  const porProyecto = {};
  for (const m of muebles) (porProyecto[m.proyecto_id] = porProyecto[m.proyecto_id] || []).push(m);
  // Fotos del trabajo realizado (Registro de trabajos): solo ids; la imagen se pide a /api/proyectos/fotos/:id.
  const { rows: fotos } = await db.query(
    'SELECT id, proyecto_id FROM proyecto_fotos WHERE proyecto_id = ANY($1::int[]) ORDER BY id', [rows.map((p) => p.id)]);
  const fotosDe = {};
  for (const f of fotos) (fotosDe[f.proyecto_id] = fotosDe[f.proyecto_id] || []).push({ id: f.id });
  return rows.map((p) => {
    const ms = (porProyecto[p.id] || []).map((m) => ({ ...m, totales: totalesMueble(m, p) }));
    const totales = conPrecioFinal(sumarTotales(ms.map((m) => m.totales)), p);
    return { ...p, muebles: ms, totales, cotizacion: preciosCotizacion(ms, totales, p.iva_pct), qc: avanceQc(p),
      fotos: fotosDe[p.id] || [] };
  });
}

module.exports = { mapaMateriales, nombreMaterial, costoArea, utilRefilado, abreviaColor, codigoPieza,
  totalesMueble, sumarTotales, proyectosConTotales };
