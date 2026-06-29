const express = require('express');
const { z } = require('zod');
const db = require('../db');

const router = express.Router();

const cantoSchema = z.object({
  grupo: z.enum(['largo', 'ancho']),
  filo: z.string().max(80),
  mm: z.coerce.number().min(0),
});
const piezaSchema = z.object({
  nombre: z.string().min(1).max(60),
  largo: z.coerce.number().positive(),
  ancho: z.coerce.number().positive(),
  cantidad: z.coerce.number().int().positive().default(1),
  puede_rotar: z.coerce.boolean().default(true),
  material: z.string().max(120).nullish(),
  cantos: z.array(cantoSchema).nullish(),
});

const muebleSchema = z.object({
  nombre: z.string().min(1).max(100),
  notas: z.string().max(500).nullish(),
  piezas: z.array(piezaSchema).min(1),
});

// Devuelve cada mueble con su lista de piezas (ordenadas).
async function conPiezas(muebles) {
  if (!muebles.length) return [];
  const ids = muebles.map((m) => m.id);
  const { rows } = await db.query(
    'SELECT * FROM mueble_piezas WHERE mueble_id = ANY($1::int[]) ORDER BY mueble_id, orden, id', [ids]);
  const porMueble = {};
  for (const p of rows) (porMueble[p.mueble_id] = porMueble[p.mueble_id] || []).push(p);
  return muebles.map((m) => ({ ...m, piezas: porMueble[m.id] || [] }));
}

async function guardarPiezas(muebleId, piezas) {
  await db.query('DELETE FROM mueble_piezas WHERE mueble_id=$1', [muebleId]);
  for (let i = 0; i < piezas.length; i++) {
    const p = piezas[i];
    const cantos = (p.cantos && p.cantos.length) ? JSON.stringify(p.cantos) : null;
    await db.query(
      `INSERT INTO mueble_piezas (mueble_id, nombre, largo, ancho, cantidad, puede_rotar, orden, material, cantos)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [muebleId, p.nombre.trim(), p.largo, p.ancho, p.cantidad, p.puede_rotar, i, p.material || null, cantos]);
  }
}

router.get('/', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM muebles ORDER BY nombre');
  res.json(await conPiezas(rows));
});

router.post('/', async (req, res) => {
  const p = muebleSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const { rows } = await db.query(
    'INSERT INTO muebles (nombre, notas) VALUES ($1,$2) RETURNING *',
    [p.data.nombre.trim(), p.data.notas || null]);
  await guardarPiezas(rows[0].id, p.data.piezas);
  res.json((await conPiezas(rows))[0]);
});

router.put('/:id', async (req, res) => {
  const p = muebleSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const { rows } = await db.query(
    'UPDATE muebles SET nombre=$1, notas=$2 WHERE id=$3 RETURNING *',
    [p.data.nombre.trim(), p.data.notas || null, req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Mueble no encontrado' });
  await guardarPiezas(rows[0].id, p.data.piezas);
  res.json((await conPiezas(rows))[0]);
});

router.delete('/:id', async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM muebles WHERE id=$1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Mueble no encontrado' });
  res.json({ ok: true });
});

module.exports = router;
