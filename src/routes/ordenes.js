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
  datos: z.any(),
});

// POST /api/ordenes — guardar una nueva orden
router.post('/', async (req, res) => {
  const p = guardarSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const { material_id, nombre_material, aprovechamiento_pct, sobras_usadas, sobras_ids, datos } = p.data;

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
  if (!Array.isArray(sobras_confirmadas)) return res.status(400).json({ error: 'sobras_confirmadas requerido' });

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    // Marcar orden como completada
    await client.query(
      `UPDATE ordenes_corte SET estado='completado' WHERE id=$1 AND estado='pendiente'`,
      [req.params.id]
    );

    // Sobras confirmadas → utilizada
    if (sobras_confirmadas.length) {
      await client.query(
        `UPDATE sobras SET estado='utilizada' WHERE id = ANY($1::int[])`,
        [sobras_confirmadas]
      );
    }

    // Sobras NO confirmadas (las que estaban reservadas para esta orden) → disponibles
    await client.query(
      `UPDATE sobras SET estado='disponible' WHERE estado='reservada' AND id NOT IN (SELECT unnest($1::int[]))`,
      [sobras_confirmadas]
    );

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

    // Liberar sobras reservadas de esta orden
    const { rows } = await client.query('SELECT datos FROM ordenes_corte WHERE id=$1', [req.params.id]);
    let sobrasIds = [];
    if (rows.length && rows[0].datos) {
      const d = rows[0].datos;
      if (d.multi_color && d.planes) {
        // Multi-color: recolectar sobras_ids de cada plan
        sobrasIds = [...new Set(d.planes.flatMap(pl => pl.sobras_ids || []))];
      } else if (d.sobras_ids) {
        sobrasIds = d.sobras_ids;
      }
    }

    if (sobrasIds.length) {
      await client.query(
        `UPDATE sobras SET estado='disponible' WHERE estado='reservada' AND id = ANY($1::int[])`,
        [sobrasIds]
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

module.exports = router;

// GET /api/ordenes/:id/imprimir — vista imprimible de la orden
router.get('/:id/imprimir', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM ordenes_corte WHERE id=$1', [req.params.id]);
    if (!rows.length) return res.status(404).send('Orden no encontrada');
    const o = rows[0];
    const fecha = new Date(o.created_at).toLocaleDateString('es-EC', { day: '2-digit', month: '2-digit', year: 'numeric' });

    const esMulti = o.datos && o.datos.multi_color && o.datos.planes;
    const planesJson = esMulti ? JSON.stringify(o.datos.planes).replace(/</g, '\\u003c').replace(/-->/g, '--\\>') : 'null';
    const planJson = !esMulti ? JSON.stringify(o.datos).replace(/</g, '\\u003c').replace(/-->/g, '--\\>') : 'null';

    // Construir secciones de plan y resumen para multi-color
    let planesHtml = '';

    // Seccion de muebles a realizar (con fotos)
    const muebles = o.datos && o.datos.muebles ? o.datos.muebles : [];
    if (muebles.length) {
      let mueblesHtml = '<div style="margin-bottom:16px;padding:10px 14px;border:1px solid #d1d5db;border-radius:6px;font-size:13px">';
      mueblesHtml += '<h4 style="margin:0 0 8px;color:#1a1a1a">🪚 Muebles a realizar</h4>';
      mueblesHtml += '<div style="display:flex;flex-wrap:wrap;gap:16px">';
      muebles.forEach(m => {
        mueblesHtml += '<div style="text-align:center;max-width:150px">';
        if (m.foto) {
          mueblesHtml += '<img src="/img/muebles/' + m.foto + '" style="max-width:120px;max-height:90px;border-radius:4px;border:1px solid #d1d5db;display:block;margin:0 auto 4px">';
        } else {
          mueblesHtml += '<div style="width:120px;height:90px;background:#f3f4f6;border:1px dashed #d1d5db;border-radius:4px;display:flex;align-items:center;justify-content:center;margin:0 auto 4px;color:#9ca3af;font-size:11px">Sin foto</div>';
        }
        mueblesHtml += '<span style="font-size:11px;color:#333">' + m.nombre + '</span>';
        mueblesHtml += '</div>';
      });
      mueblesHtml += '</div></div>';
      planesHtml = mueblesHtml;
    }
    if (esMulti) {
      // Resumen combinado: tableros/sobras a usar + piezas a cortar
      let todasSobrasHtml = '';
      let todasPiezasHtml = '';
      let todosRestosHtml = '';

      o.datos.planes.forEach((pl, i) => {
        const plan = pl.plan || {};
        const colorLabel = pl.color || 'Color #' + (i+1);

        // Seccion de plan SVG
        planesHtml += `
  <div style="margin-bottom:20px;padding:12px;border:2px solid #ccc;border-radius:6px;page-break-inside:avoid">
    <h3 style="margin:0 0 8px;font-size:15px">🎨 ${colorLabel} · ${pl.grosor || ''}mm${pl.marca ? ' · ' + pl.marca : ''}</h3>
    <div id="oc-plan-${i}"></div>
  </div>`;

        // Tableros/sobras usadas
        const sobrasInfo = plan.sobras_info || {};
        (plan.sobras_usadas || []).forEach((su) => {
          const info = sobrasInfo[su.sobra_id] || {};
          const codigo = info.codigo || su.sobra_id;
          todasSobrasHtml += '<div><span style="color:#666">🎨 ' + colorLabel + '</span> • <b>' + codigo + '</b> — ' + Math.round(su.largo) + ' × ' + Math.round(su.ancho) + ' mm</div>';
        });

        // Piezas
        const piezasUnicas = {};
        (plan.colocaciones || []).forEach((c) => {
          const key = c.pieza + '|' + Math.round(c.w) + '×' + Math.round(c.h);
          piezasUnicas[key] = (piezasUnicas[key] || 0) + 1;
        });
        Object.keys(piezasUnicas).forEach((key) => {
          const parts = key.split('|');
          todasPiezasHtml += '<div><span style="color:#666">🎨 ' + colorLabel + '</span> • ' + parts[0] + ' — ' + parts[1] + ' mm ×' + piezasUnicas[key] + '</div>';
        });

        // Restos
        const restosFiltrados = (plan.restos || []).filter((r) => Math.round(r.largo) >= 30 && Math.round(r.ancho) >= 30);
        const restosUnicos = {};
        restosFiltrados.forEach((r) => {
          const key = Math.round(r.largo) + '×' + Math.round(r.ancho);
          restosUnicos[key] = (restosUnicos[key] || 0) + 1;
        });
        Object.keys(restosUnicos).forEach((key) => {
          todosRestosHtml += '<div><span style="color:#666">🎨 ' + colorLabel + '</span> • ' + key + ' mm ×' + restosUnicos[key] + '</div>';
        });
      });

      // Armar HTML del resumen y restos inline
      const resumenHtml = todasSobrasHtml || todasPiezasHtml ? `
  <div style="margin-bottom:16px;padding:10px 14px;border:1px solid #d1d5db;border-radius:6px;font-size:13px">
    ${todasSobrasHtml ? '<h4 style="margin:0 0 4px;color:#1a1a1a">📦 Tableros / Sobras a usar</h4>' + todasSobrasHtml : ''}
    ${todasPiezasHtml ? '<h4 style="margin:8px 0 4px;color:#1a1a1a">🔹 Piezas a cortar</h4>' + todasPiezasHtml : ''}
  </div>` : '';

      const restosHtml = todosRestosHtml ? `
  <div style="margin-top:16px;padding:10px 14px;border:1px solid #d1d5db;border-radius:6px;font-size:13px">
    <h4 style="margin:0 0 4px;color:#1a1a1a">🔸 Sobras resultantes del corte</h4>${todosRestosHtml}
  </div>` : '';

      planesHtml = resumenHtml + planesHtml + restosHtml;
    }

    res.send(`<!DOCTYPE html><html lang="es"><head>
<meta charset="utf-8"><title>Orden de Corte N°${o.id}</title>
<link rel="stylesheet" href="/css/funcional.css">
<link rel="stylesheet" href="/css/orden-imprimir.css">
</head><body>
<div class="oc-barra"><button id="btn-imprimir">🖨️ Imprimir</button><button id="btn-pdf" class="oc-pdf">📄 Guardar PDF</button><button id="btn-cerrar">✕ Cerrar</button></div>
<div class="oc-page">
  <div class="oc-header">
    <h1>📋 ORDEN DE CORTE N°${o.id}</h1>
    <div class="oc-sub">Sobras · La Línea — ${fecha}</div>
  </div>
  <div class="oc-meta">
    <div><b>Material:</b> ${o.nombre_material}</div>
    <div><b>Aprovechamiento:</b> ${o.aprovechamiento_pct}%</div>
    <div><b>Sobras usadas:</b> ${o.sobras_usadas}</div>
    <div><b>Estado:</b> ${o.estado === 'completado' ? '✓ Completado' : '⏳ Pendiente'}</div>
  </div>
  ${!esMulti ? '<div id="oc-resumen" style="display:none;margin-bottom:16px;padding:10px 14px;border:1px solid #d1d5db;border-radius:6px;font-size:13px"><div id="oc-sobras-usadas"></div><div id="oc-piezas" style="margin-top:8px"></div></div>' : ''}
  ${esMulti ? planesHtml : '<div id="oc-plan"></div>'}
  ${!esMulti ? '<div id="oc-restos-wrap" style="display:none;margin-top:16px;padding:10px 14px;border:1px solid #d1d5db;border-radius:6px;font-size:13px"><div id="oc-restos"></div></div>' : ''}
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
