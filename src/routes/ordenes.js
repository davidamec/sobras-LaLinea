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
    if (rows.length && rows[0].datos && rows[0].datos.sobras_ids) {
      await client.query(
        `UPDATE sobras SET estado='disponible' WHERE estado='reservada' AND id = ANY($1::int[])`,
        [rows[0].datos.sobras_ids]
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

module.exports = router;

// GET /api/ordenes/:id/imprimir — vista imprimible de la orden
router.get('/:id/imprimir', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM ordenes_corte WHERE id=$1', [req.params.id]);
    if (!rows.length) return res.status(404).send('Orden no encontrada');
    const o = rows[0];
    const fecha = new Date(o.created_at).toLocaleDateString('es-EC', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const planJson = JSON.stringify(o.datos).replace(/</g, '\\u003c').replace(/-->/g, '--\\>');
    res.send(`<!DOCTYPE html><html lang="es"><head>
<meta charset="utf-8"><title>Orden de Corte N°${o.id}</title>
<link rel="stylesheet" href="/css/funcional.css">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: system-ui, sans-serif; background: #f5f5f5; color: #1a1a1a; padding: 20px; }
  .oc-page { max-width: 210mm; margin: auto; }
  .oc-header { text-align: center; border-bottom: 2px solid #2563eb; padding-bottom: 16px; margin-bottom: 20px; }
  .oc-header h1 { font-size: 22px; color: #1e3a5f; }
  .oc-header .oc-sub { font-size: 13px; color: #666; margin-top: 4px; }
  .oc-meta { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 24px; font-size: 13px; margin-bottom: 20px; padding: 12px; background: #fff; border-radius: 6px; border: 1px solid #e5e7eb; }
  .oc-meta b { color: #1e3a5f; }
  .oc-sobra { background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px; margin-bottom: 16px; }
  .oc-sobra h3 { font-size: 14px; color: #1e3a5f; margin-bottom: 8px; }
  .oc-sobra .oc-info { font-size: 12px; color: #555; margin-bottom: 8px; line-height: 1.6; }
  .oc-sobra svg { max-width: 100%; height: auto; }
  .oc-footer { text-align: center; margin-top: 20px; padding-top: 16px; border-top: 1px solid #ddd; font-size: 12px; color: #888; }
  .oc-barra { display: flex; gap: 8px; justify-content: center; margin-bottom: 16px; flex-wrap: wrap; }
  .oc-barra button { padding: 6px 18px; background: #2563eb; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 13px; }
  .oc-barra button:hover { background: #1d4ed8; }
  .oc-barra button.oc-pdf { background: #059669; }
  .oc-barra button.oc-pdf:hover { background: #047857; }
  .oc-reglajes { background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px; margin-top: 16px; font-size: 13px; }
  .oc-reglajes h3 { font-size: 14px; color: #1e3a5f; margin-bottom: 8px; }
  .oc-reglajes p { margin: 3px 0; }
  @media print {
    body { background: #fff; padding: 0; }
    .oc-barra { display: none; }
    .oc-page { max-width: 100%; }
    .oc-sobra, .oc-meta, .oc-reglajes { border: 1px solid #ccc; break-inside: avoid; }
  }
</style>
</head><body>
<div class="oc-barra"><button onclick="window.print()">🖨️ Imprimir</button><button class="oc-pdf" onclick="window.print()">📄 Guardar PDF</button><button onclick="window.close()">✕ Cerrar</button></div>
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
  <div id="oc-plan"></div>
  <div class="oc-footer">Generado el ${fecha} · Sobras La Línea</div>
</div>
<script src="/js/common.js"></script>
<script>
  var __plan = ${planJson};
  if (__plan && __plan.plan && window.dibujarPlan) {
    window.dibujarPlan(__plan.plan, document.getElementById('oc-plan'));
  } else {
    document.getElementById('oc-plan').innerHTML = '<p style="color:#888">No se puede mostrar el plan.</p>';
  }
</script>
</body></html>`);
  } catch (e) {
    console.error('Error al generar impresión:', e);
    res.status(500).send('Error al generar vista de impresión');
  }
});
