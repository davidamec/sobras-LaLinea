const express = require('express');
const { z } = require('zod');
const db = require('../db');
const { nombreMaterial } = require('../costos');

const router = express.Router();

const matSchema = z.object({
  marca: z.string().max(80).default(''),
  marca_id: z.coerce.number().int().positive().nullish(),
  grosor: z.coerce.number().int().positive(),
  color: z.string().min(1).max(60),
  precio_m2: z.coerce.number().min(0).nullish(),
  largo: z.coerce.number().min(0).nullish(),
  ancho: z.coerce.number().min(0).nullish(),
  tiene_veta: z.coerce.boolean().default(false),
});

function conNombre(m) {
  return { ...m, nombre: nombreMaterial(m) };
}

// Si viene marca_id, el nombre de la marca manda sobre el texto libre.
async function resolverMarca(d) {
  if (d.marca_id) {
    const { rows } = await db.query('SELECT nombre FROM marcas WHERE id=$1', [d.marca_id]);
    if (!rows[0]) return { error: 'Marca inexistente' };
    return { marca_id: d.marca_id, marca: rows[0].nombre };
  }
  return { marca_id: null, marca: (d.marca || '').trim() };
}

router.get('/', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM materiales ORDER BY marca, color, grosor');
  res.json(rows.map(conNombre));
});

router.post('/', async (req, res) => {
  const p = matSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const d = p.data;
  const mk = await resolverMarca(d);
  if (mk.error) return res.status(400).json({ error: mk.error });
  try {
    const { rows } = await db.query(
      `INSERT INTO materiales (marca, marca_id, grosor, color, precio_m2, largo, ancho, tiene_veta)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [mk.marca, mk.marca_id, d.grosor, d.color.trim(), d.precio_m2 ?? null, d.largo ?? null, d.ancho ?? null, d.tiene_veta]);
    res.json(conNombre(rows[0]));
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Ya existe ese material (marca+grosor+color)' });
    throw e;
  }
});

router.put('/:id', async (req, res) => {
  const p = matSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const d = p.data;
  const mk = await resolverMarca(d);
  if (mk.error) return res.status(400).json({ error: mk.error });
  try {
    const { rows } = await db.query(
      `UPDATE materiales SET marca=$1, marca_id=$2, grosor=$3, color=$4, precio_m2=$5, largo=$6, ancho=$7, tiene_veta=$8
       WHERE id=$9 RETURNING *`,
      [mk.marca, mk.marca_id, d.grosor, d.color.trim(), d.precio_m2 ?? null, d.largo ?? null, d.ancho ?? null, d.tiene_veta, req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Material no encontrado' });
    res.json(conNombre(rows[0]));
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Ya existe ese material (marca+grosor+color)' });
    throw e;
  }
});

router.delete('/:id', async (req, res) => {
  const usoS = await db.query('SELECT 1 FROM sobras WHERE material_id=$1 LIMIT 1', [req.params.id]);
  const usoT = await db.query('SELECT 1 FROM tableros WHERE material_id=$1 LIMIT 1', [req.params.id]);
  if (usoS.rowCount || usoT.rowCount) {
    return res.status(409).json({ error: 'No se puede borrar: hay sobras o tableros de ese material.' });
  }
  const { rowCount } = await db.query('DELETE FROM materiales WHERE id=$1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Material no encontrado' });
  res.json({ ok: true });
});

module.exports = router;
