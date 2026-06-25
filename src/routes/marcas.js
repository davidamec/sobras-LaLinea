const express = require('express');
const { z } = require('zod');
const db = require('../db');

const router = express.Router();

const marcaSchema = z.object({
  nombre: z.string().min(1).max(80),
  notas: z.string().max(500).nullish(),
});

const precioSchema = z.object({
  lugar: z.string().min(1).max(120),
  precio: z.coerce.number().min(0).nullish(),
});

// Devuelve cada marca con su lista de precios por lugar.
async function conPrecios(marcas) {
  if (!marcas.length) return [];
  const ids = marcas.map((m) => m.id);
  const { rows } = await db.query(
    'SELECT * FROM marca_precios WHERE marca_id = ANY($1::int[]) ORDER BY lugar', [ids]);
  const porMarca = {};
  for (const p of rows) (porMarca[p.marca_id] = porMarca[p.marca_id] || []).push(p);
  return marcas.map((m) => ({ ...m, precios: porMarca[m.id] || [] }));
}

router.get('/', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM marcas ORDER BY nombre');
  res.json(await conPrecios(rows));
});

router.post('/', async (req, res) => {
  const p = marcaSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  try {
    const { rows } = await db.query(
      'INSERT INTO marcas (nombre, notas) VALUES ($1,$2) RETURNING *',
      [p.data.nombre.trim(), p.data.notas || null]);
    res.json(rows[0]);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Ya existe esa marca' });
    throw e;
  }
});

router.put('/:id', async (req, res) => {
  const p = marcaSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  try {
    const { rows } = await db.query(
      'UPDATE marcas SET nombre=$1, notas=$2 WHERE id=$3 RETURNING *',
      [p.data.nombre.trim(), p.data.notas || null, req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Marca no encontrada' });
    // Mantener sincronizado el texto de marca en los materiales.
    await db.query('UPDATE materiales SET marca=$1 WHERE marca_id=$2', [rows[0].nombre, rows[0].id]);
    res.json(rows[0]);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Ya existe esa marca' });
    throw e;
  }
});

router.delete('/:id', async (req, res) => {
  const uso = await db.query('SELECT 1 FROM materiales WHERE marca_id=$1 LIMIT 1', [req.params.id]);
  if (uso.rowCount) return res.status(409).json({ error: 'No se puede borrar: hay materiales con esa marca.' });
  const { rowCount } = await db.query('DELETE FROM marcas WHERE id=$1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Marca no encontrada' });
  res.json({ ok: true });
});

// ---- Precios por lugar/proveedor ----
router.post('/:id/precios', async (req, res) => {
  const p = precioSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const m = await db.query('SELECT 1 FROM marcas WHERE id=$1', [req.params.id]);
  if (!m.rowCount) return res.status(404).json({ error: 'Marca no encontrada' });
  const { rows } = await db.query(
    'INSERT INTO marca_precios (marca_id, lugar, precio) VALUES ($1,$2,$3) RETURNING *',
    [req.params.id, p.data.lugar.trim(), p.data.precio ?? null]);
  res.json(rows[0]);
});

router.delete('/precios/:pid', async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM marca_precios WHERE id=$1', [req.params.pid]);
  if (!rowCount) return res.status(404).json({ error: 'Precio no encontrado' });
  res.json({ ok: true });
});

module.exports = router;
