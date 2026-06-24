const express = require('express');
const { z } = require('zod');
const db = require('../db');

const router = express.Router();

const colorSchema = z.object({
  nombre: z.string().min(1).max(60),
  costo: z.coerce.number().min(0).nullish(),
});

// Listar catálogo de colores
router.get('/', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM colores ORDER BY nombre');
  res.json(rows);
});

// Crear color
router.post('/', async (req, res) => {
  const p = colorSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const { nombre, costo } = p.data;
  try {
    const { rows } = await db.query(
      'INSERT INTO colores (nombre, costo) VALUES ($1, $2) RETURNING *',
      [nombre.trim(), costo ?? null]);
    res.json(rows[0]);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Ese color ya existe' });
    throw e;
  }
});

// Editar (nombre y/o costo)
router.put('/:id', async (req, res) => {
  const p = colorSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const { nombre, costo } = p.data;
  try {
    const { rows } = await db.query(
      'UPDATE colores SET nombre=$1, costo=$2 WHERE id=$3 RETURNING *',
      [nombre.trim(), costo ?? null, req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Color no encontrado' });
    res.json(rows[0]);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Ese color ya existe' });
    throw e;
  }
});

// Borrar (bloquea si hay sobras usando ese color)
router.delete('/:id', async (req, res) => {
  const { rows } = await db.query('SELECT nombre FROM colores WHERE id=$1', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Color no encontrado' });
  const uso = await db.query('SELECT 1 FROM sobras WHERE color=$1 LIMIT 1', [rows[0].nombre]);
  if (uso.rowCount) {
    return res.status(409).json({ error: 'No se puede borrar: hay sobras con ese color.' });
  }
  await db.query('DELETE FROM colores WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
});

module.exports = router;
