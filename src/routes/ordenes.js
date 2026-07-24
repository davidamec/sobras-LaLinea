const express = require('express');
const { z } = require('zod');
const db = require('../db');
const router = express.Router();

// GET /api/ordenes — listar todas las órdenes
router.get('/', async (req, res) => {
  try {
    const { rows } = await db.query(
      'SELECT id, created_at, material_id, nombre_material, aprovechamiento_pct, sobras_usadas, estado FROM ordenes_corte ORDER BY id DESC'
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: 'Error al listar órdenes' });
  }
});

// GET /api/ordenes/:id — una orden completa
router.get('/:id', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM ordenes_corte WHERE id=$1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Orden no encontrada' });
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: 'Error al obtener orden' });
  }
});

const guardarSchema = z.object({
  material_id: z.number().int().positive(),
  nombre_material: z.string(),
  aprovechamiento_pct: z.number(),
  sobras_usadas: z.number(),
  sobras_ids: z.array(z.number()),
  tableros_ids: z.array(z.number()).optional().default([]),
  datos: z.any(),
});

// Extrae { sobras, tableros } (arrays de IDs) del campo datos de una orden.
function idsDeOrden(datos) {
  let sobras = [], tableros = [];
  if (datos) {
    if (datos.multi_color && datos.planes) {
      sobras = [...new Set(datos.planes.flatMap(pl => pl.sobras_ids || []))];
      tableros = [...new Set(datos.planes.flatMap(pl => pl.tableros_ids || []))];
    } else {
      sobras = datos.sobras_ids || [];
      tableros = datos.tableros_ids || [];
    }
  }
  return { sobras, tableros };
}

// POST /api/ordenes — guardar una nueva orden
router.post('/', async (req, res) => {
  const p = guardarSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const { material_id, nombre_material, aprovechamiento_pct, sobras_usadas, sobras_ids, tableros_ids, datos } = p.data;

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    // Insertar la orden
    const { rows } = await client.query(
      `INSERT INTO ordenes_corte (material_id, nombre_material, aprovechamiento_pct, sobras_usadas, datos)
       VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [material_id, nombre_material, aprovechamiento_pct, sobras_usadas, JSON.stringify(datos)]
    );
    const ordenId = rows[0].id;

    // Marcar sobras como reservadas
    if (sobras_ids.length) {
      await client.query(
        `UPDATE sobras SET estado='reservada' WHERE id = ANY($1::int[]) AND estado='disponible'`,
        [sobras_ids]
      );
    }

    // Marcar tableros como reservados
    if (tableros_ids.length) {
      await client.query(
        `UPDATE tableros SET estado='reservada' WHERE id = ANY($1::int[]) AND estado='disponible'`,
        [tableros_ids]
      );
    }

    await client.query('COMMIT');
    res.json({ id: ordenId, ok: true });
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Error al guardar orden:', e.message, e.stack);
    res.status(500).json({ error: 'Error al guardar orden: ' + e.message });
  } finally {
    client.release();
  }
});

// POST /api/ordenes/:id/confirmar — confirmar corte realizado
router.post('/:id/confirmar', async (req, res) => {
  const { sobras_confirmadas } = req.body; // array de IDs de sobras que SÍ se usaron
  const tableros_confirmados = Array.isArray(req.body.tableros_confirmados) ? req.body.tableros_confirmados : [];
  if (!Array.isArray(sobras_confirmadas)) return res.status(400).json({ error: 'sobras_confirmadas requerido' });

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    // Marcar orden como completada
    await client.query(
      `UPDATE ordenes_corte SET estado='completado' WHERE id=$1 AND estado='pendiente'`,
      [req.params.id]
    );

    // Sobras y tableros de ESTA orden (normal o multi-color)
    const { rows: ordRows } = await client.query('SELECT datos FROM ordenes_corte WHERE id=$1', [req.params.id]);
    const { sobras: sobrasOrden, tableros: tablerosOrden } =
      idsDeOrden(ordRows.length ? ordRows[0].datos : null);

    // Sobras confirmadas → utilizada
    if (sobras_confirmadas.length) {
      await client.query(
        `UPDATE sobras SET estado='utilizada' WHERE id = ANY($1::int[])`,
        [sobras_confirmadas]
      );
    }

    // Sobras de esta orden NO confirmadas → disponibles (solo las de esta orden)
    const noConfirmadas = sobrasOrden.filter(id => !sobras_confirmadas.includes(id));
    if (noConfirmadas.length) {
      await client.query(
        `UPDATE sobras SET estado='disponible' WHERE estado='reservada' AND id = ANY($1::int[])`,
        [noConfirmadas]
      );
    }

    // Tableros confirmados → utilizada
    if (tableros_confirmados.length) {
      await client.query(
        `UPDATE tableros SET estado='utilizada' WHERE id = ANY($1::int[])`,
        [tableros_confirmados]
      );
    }

    // Tableros de esta orden NO confirmados → disponibles
    const tabNoConfirmados = tablerosOrden.filter(id => !tableros_confirmados.includes(id));
    if (tabNoConfirmados.length) {
      await client.query(
        `UPDATE tableros SET estado='disponible' WHERE estado='reservada' AND id = ANY($1::int[])`,
        [tabNoConfirmados]
      );
    }

    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Error al confirmar orden:', e);
    res.status(500).json({ error: 'Error al confirmar orden' });
  } finally {
    client.release();
  }
});

// POST /api/ordenes/:id/cancelar — cancelar orden pendiente
router.post('/:id/cancelar', async (req, res) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    // Liberar sobras y tableros reservados de esta orden
    const { rows } = await client.query('SELECT datos FROM ordenes_corte WHERE id=$1', [req.params.id]);
    const { sobras: sobrasIds, tableros: tablerosIds } =
      idsDeOrden(rows.length ? rows[0].datos : null);

    if (sobrasIds.length) {
      await client.query(
        `UPDATE sobras SET estado='disponible' WHERE estado='reservada' AND id = ANY($1::int[])`,
        [sobrasIds]
      );
    }
    if (tablerosIds.length) {
      await client.query(
        `UPDATE tableros SET estado='disponible' WHERE estado='reservada' AND id = ANY($1::int[])`,
        [tablerosIds]
      );
    }

    await client.query(`DELETE FROM ordenes_corte WHERE id=$1 AND estado='pendiente'`, [req.params.id]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Error al cancelar orden' });
  } finally {
    client.release();
  }
});

// POST /api/ordenes/colores — guardar orden con multiples colores
const coloresSchema = z.object({
  nombre: z.string().optional().default(''),
  planes: z.array(z.object({
    material_id: z.coerce.number().int().positive(),
    color: z.string().optional().default(''),
    grosor: z.coerce.number().optional().default(0),
    marca: z.string().optional().default(''),
    aprovechamiento_pct: z.coerce.number().optional().default(0),
    sobras_usadas: z.number().int().optional().default(0),
    sobras_ids: z.array(z.number().int()).optional().default([]),
    tableros_ids: z.array(z.number().int()).optional().default([]),
    plan: z.any(),
    cantos_piezas: z.any().optional(),
  })).min(1).max(10),
  muebles: z.array(z.object({
    nombre: z.string(),
    foto: z.string().nullable().optional(),
  })).optional().default([]),
});

router.post('/colores', async (req, res) => {
  const p = coloresSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos', detalles: p.error.issues });
  const { nombre, planes, muebles } = p.data;

  const todosOk = planes.every(pl => pl.plan && pl.plan.ok);
  const avgPct = planes.length ? Math.round(planes.reduce((s, pl) => s + (pl.aprovechamiento_pct || 0), 0) / planes.length) : 0;
  const totalSobras = planes.reduce((s, pl) => s + (pl.sobras_usadas || 0), 0);
  const allSobrasIds = [...new Set(planes.flatMap(pl => pl.sobras_ids || []))];
  const allTablerosIds = [...new Set(planes.flatMap(pl => pl.tableros_ids || []))];

  // Nombre: lista de colores
  const nombreMat = nombre || planes.map(pl => pl.color + ' ' + pl.grosor + 'mm').join(', ');

  const datos = {
    multi_color: true,
    planes: planes.map(pl => ({
      material_id: pl.material_id,
      color: pl.color,
      grosor: pl.grosor,
      marca: pl.marca,
      aprovechamiento_pct: pl.aprovechamiento_pct,
      sobras_usadas: pl.sobras_usadas,
      sobras_ids: pl.sobras_ids || [],
      tableros_ids: pl.tableros_ids || [],
      plan: pl.plan,
      cantos_piezas: pl.cantos_piezas || {},
    })),
    muebles: (muebles || []).map(m => ({ nombre: m.nombre, foto: m.foto || null })),
  };

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `INSERT INTO ordenes_corte (material_id, nombre_material, aprovechamiento_pct, sobras_usadas, datos)
       VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [planes[0].material_id, nombreMat, avgPct, totalSobras, JSON.stringify(datos)]
    );
    const ordenId = rows[0].id;

    // Marcar todas las sobras como reservadas
    if (allSobrasIds.length) {
      await client.query(
        `UPDATE sobras SET estado='reservada' WHERE id = ANY($1::int[]) AND estado='disponible'`,
        [allSobrasIds]
      );
    }

    // Marcar todos los tableros como reservados
    if (allTablerosIds.length) {
      await client.query(
        `UPDATE tableros SET estado='reservada' WHERE id = ANY($1::int[]) AND estado='disponible'`,
        [allTablerosIds]
      );
    }

    await client.query('COMMIT');
    res.json({ id: ordenId, ok: true });
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Error al guardar orden colores:', e.message, e.stack);
    res.status(500).json({ error: 'Error al guardar orden: ' + e.message });
  } finally {
    client.release();
  }
});

// ---------- Vista imprimible ----------

// Escapar HTML (nombres de materiales, piezas, muebles pueden traer < & ")
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Normaliza la orden a una lista de planes (1 para normal, N para multi-color)
function planesDeOrden(datos) {
  if (datos && datos.multi_color && datos.planes) return datos.planes;
  if (datos && datos.plan) return [{ plan: datos.plan, cantos_piezas: datos.cantos_piezas }];
  return [];
}

// Agrupa items iguales y devuelve { clave: cantidad }
function contar(items, claveFn) {
  const m = {};
  items.forEach((it) => { const k = claveFn(it); m[k] = (m[k] || 0) + 1; });
  return m;
}

// Normaliza un nombre de mueble para comparar: quita emoji 🧮, " ×N", " i/N",
// las medidas "(600×450×400)" y espacios extra.
function normNombreMueble(s) {
  return String(s || '')
    .replace(/^🧮\s*/, '')
    .replace(/\s+\d+\/\d+$/, '')
    .replace(/\s*×\d+$/, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/\s*×\d+$/, '')
    .trim().toLowerCase();
}

// Busca el mueble cuyo nombre corresponde al prefijo de las piezas ("Mueble 1/2·pieza").
function muebleDeGrupo(grupo, muebles) {
  const g = normNombreMueble(grupo);
  return muebles.find((mu) => {
    const n = normNombreMueble(mu.nombre);
    return n && (n === g || g.startsWith(n) || n.startsWith(g));
  }) || null;
}

// Checklist de piezas agrupadas por mueble, con foto y casillas para tachar.
function seccionChecklist(planes, muebles, esMulti) {
  const orden = [];           // orden de aparición de los grupos
  const grupos = {};          // grupo -> { items: { etiqueta: cantidad } }
  planes.forEach((pl, i) => {
    const colorTag = esMulti ? ' <span class="oc-color">🎨 ' + esc(pl.color || 'Color #' + (i + 1)) + '</span>' : '';
    ((pl.plan || {}).colocaciones || []).forEach((c) => {
      const idx = String(c.pieza).indexOf('·');
      const grupo = idx > 0 ? String(c.pieza).slice(0, idx) : '🔹 Piezas sueltas';
      const nom = idx > 0 ? String(c.pieza).slice(idx + 1) : String(c.pieza);
      const etiqueta = esc(nom) + ' — ' + Math.round(c.w) + '×' + Math.round(c.h) + ' mm' + colorTag;
      if (!grupos[grupo]) { grupos[grupo] = {}; orden.push(grupo); }
      grupos[grupo][etiqueta] = (grupos[grupo][etiqueta] || 0) + 1;
    });
  });
  if (!orden.length) return '';

  let h = '<div class="oc-box oc-checklist"><h4>🪚 Muebles y piezas a cortar</h4>';
  const usados = new Set();
  orden.forEach((grupo) => {
    const mue = grupo === '🔹 Piezas sueltas' ? null : muebleDeGrupo(grupo, muebles);
    if (mue) usados.add(mue);
    const foto = mue ? mue.foto : null;
    h += '<div class="oc-mueble-card">';
    h += foto
      ? '<img src="/img/muebles/' + esc(foto) + '" alt="">'
      : '<div class="oc-sin-foto">' + (grupo === '🔹 Piezas sueltas' ? '🔹' : 'Sin foto') + '</div>';
    h += '<div class="oc-mueble-piezas"><h5>' + esc(grupo) + '</h5>';
    Object.keys(grupos[grupo]).forEach((etiqueta) => {
      const cant = grupos[grupo][etiqueta];
      h += '<div class="oc-pieza-row">' + '<span class="oc-chk"></span>'.repeat(cant) + ' ' + etiqueta + (cant > 1 ? ' <span class="oc-color">×' + cant + '</span>' : '') + '</div>';
    });
    h += '</div></div>';
  });
  // Red de seguridad: muebles guardados que no emparejaron con ningún grupo
  muebles.filter((m) => !usados.has(m) && m.foto).forEach((m) => {
    h += '<div class="oc-mueble-card"><img src="/img/muebles/' + esc(m.foto) + '" alt="">'
      + '<div class="oc-mueble-piezas"><h5>' + esc(m.nombre) + '</h5></div></div>';
  });
  return h + '</div>';
}

// GET /api/ordenes/:id/imprimir — vista imprimible de la orden
router.get('/:id/imprimir', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM ordenes_corte WHERE id=$1', [req.params.id]);
    if (!rows.length) return res.status(404).send('Orden no encontrada');
    const o = rows[0];
    const fecha = new Date(o.created_at).toLocaleDateString('es-EC', { day: '2-digit', month: '2-digit', year: 'numeric' });

    const planes = planesDeOrden(o.datos);
    const esMulti = !!(o.datos && o.datos.multi_color);
    const muebles = (o.datos && o.datos.muebles) || [];

    let sobrasHtml = '', restosHtml = '', planesHtml = '';

    planes.forEach((pl, i) => {
      const plan = pl.plan || {};
      const etiqueta = esMulti
        ? '<span class="oc-color">🎨 ' + esc(pl.color || 'Color #' + (i + 1)) + '</span> '
        : '';

      // Bloque del plan (SVG lo dibuja el cliente)
      const titulo = esMulti
        ? '<h3>🎨 ' + esc(pl.color || 'Color #' + (i + 1)) + ' · ' + esc(pl.grosor || '') + 'mm' + (pl.marca ? ' · ' + esc(pl.marca) : '') + '</h3>'
        : '';
      planesHtml += '<div class="oc-plan-bloque">' + titulo + '<div id="oc-plan-' + i + '"></div></div>';

      // Tableros/sobras a usar
      const sobrasInfo = plan.sobras_info || {};
      (plan.sobras_usadas || []).forEach((su) => {
        const codigo = (sobrasInfo[su.sobra_id] || {}).codigo || su.sobra_id;
        sobrasHtml += '<div>' + etiqueta + '• <b>' + esc(codigo) + '</b> — ' + Math.round(su.largo) + ' × ' + Math.round(su.ancho) + ' mm</div>';
      });

      // Restos aprovechables (>= 30mm por lado)
      const restos = contar(
        (plan.restos || []).filter((r) => Math.round(r.largo) >= 30 && Math.round(r.ancho) >= 30),
        (r) => Math.round(r.largo) + '×' + Math.round(r.ancho)
      );
      Object.keys(restos).forEach((key) => {
        restosHtml += '<div>' + etiqueta + '• ' + key + ' mm ×' + restos[key] + '</div>';
      });
    });

    const sobrasBox = sobrasHtml
      ? '<div class="oc-box"><h4>📦 Tableros / Sobras a usar</h4>' + sobrasHtml + '</div>'
      : '';
    const checklistHtml = seccionChecklist(planes, muebles, esMulti);
    const restosBox = restosHtml
      ? '<div class="oc-box oc-restos"><h4>🔸 Sobras resultantes del corte</h4>' + restosHtml + '</div>'
      : '';

    res.send(`<!DOCTYPE html><html lang="es"><head>
<meta charset="utf-8"><title>Orden de Corte N°${o.id}</title>
<link rel="stylesheet" href="/css/funcional.css">
<link rel="stylesheet" href="/css/orden-imprimir.css">
</head><body>
<div class="oc-barra"><button id="btn-imprimir">🖨️ Imprimir / PDF</button><button id="btn-cerrar">✕ Cerrar</button></div>
<div class="oc-page">
  <div class="oc-header">
    <h1>📋 ORDEN DE CORTE N°${o.id}</h1>
    <div class="oc-sub">Sobras · La Línea — ${fecha}</div>
  </div>
  <div class="oc-meta">
    <div><b>Material:</b> ${esc(o.nombre_material)}</div>
    <div><b>Aprovechamiento:</b> ${o.aprovechamiento_pct}%</div>
    <div><b>Sobras usadas:</b> ${o.sobras_usadas}</div>
    <div><b>Estado:</b> ${o.estado === 'completado' ? '✓ Completado' : '⏳ Pendiente'}</div>
  </div>
  ${sobrasBox}
  ${checklistHtml}
  ${planesHtml}
  ${restosBox}
  <div class="oc-footer">Generado el ${fecha} · Sobras La Línea</div>
</div>
<script src="/js/common.js"></script>
<script src="/js/orden-imprimir.js"></script>
</body></html>`);
  } catch (e) {
    console.error('Error al generar impresión:', e);
    res.status(500).send('Error al generar vista de impresión');
  }
});

module.exports = router;
