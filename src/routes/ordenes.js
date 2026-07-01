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
