const express = require('express');
const { z } = require('zod');
const db = require('../db');
const { mapaMateriales, nombreMaterial, costoArea, codigoPieza } = require('../costos');

const router = express.Router();

const tableroSchema = z.object({
  material_id: z.coerce.number().int().positive(),
  largo: z.coerce.number().positive().nullish(),
  ancho: z.coerce.number().positive().nullish(),
  cantidad: z.coerce.number().int().positive().default(1),
  estado: z.enum(['disponible', 'bloqueada', 'reservada', 'utilizada']).default('disponible'),
  ubicacion: z.string().max(120).nullish(),
  notas: z.string().max(500).nullish(),
});

function enriquecer(t, mat) {
  const costoUnit = costoArea(t.largo, t.ancho, mat);
  return {
    ...t,
    codigo: codigoPieza('T', t.id, mat ? mat.color : ''),
    material_nombre: nombreMaterial(mat),
    color: mat ? mat.color : null,
    grosor: mat ? mat.grosor : null,
    marca: mat ? mat.marca : null,
    precio_m2: mat ? mat.precio_m2 : null,
    costo_unit: costoUnit,
    costo_total: costoUnit != null ? Math.round(costoUnit * t.cantidad * 100) / 100 : null,
  };
}

async function materialDe(id) {
  const { rows } = await db.query('SELECT * FROM materiales WHERE id=$1', [id]);
  return rows[0] || null;
}

router.get('/', async (req, res) => {
  const cond = [], val = [];
  if (req.query.material_id) { val.push(parseInt(req.query.material_id, 10)); cond.push(`material_id = $${val.length}`); }
  if (req.query.estado) { val.push(req.query.estado); cond.push(`estado = $${val.length}`); }
  // Filtros avanzados
  if (req.query.codigo) { val.push('%' + req.query.codigo.toUpperCase() + '%'); cond.push(`UPPER(m.color) || t.id LIKE $${val.length}`); }
  if (req.query.color) { val.push('%' + req.query.color.toLowerCase() + '%'); cond.push(`LOWER(m.color) LIKE $${val.length}`); }
  if (req.query.largo_min) { val.push(parseFloat(req.query.largo_min)); cond.push(`largo >= $${val.length}`); }
  if (req.query.largo_max) { val.push(parseFloat(req.query.largo_max)); cond.push(`largo <= $${val.length}`); }
  if (req.query.ancho_min) { val.push(parseFloat(req.query.ancho_min)); cond.push(`ancho >= $${val.length}`); }
  if (req.query.ancho_max) { val.push(parseFloat(req.query.ancho_max)); cond.push(`ancho <= $${val.length}`); }
  const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
  const { rows } = await db.query(`SELECT t.* FROM tableros t LEFT JOIN materiales m ON t.material_id = m.id ${where} ORDER BY t.id DESC`, val);
  const mats = await mapaMateriales();
  res.json(rows.map((t) => enriquecer(t, mats[t.material_id])));
});

router.post('/', async (req, res) => {
  const p = tableroSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const d = p.data;
  const mat = await materialDe(d.material_id);
  if (!mat) return res.status(400).json({ error: 'Material inexistente' });
  // Si no se dan medidas, se usan las estándar del material.
  const largo = d.largo ?? mat.largo;
  const ancho = d.ancho ?? mat.ancho;
  if (!largo || !ancho) return res.status(400).json({ error: 'Falta el tamaño del tablero (el material no tiene medidas estándar).' });
  const { rows } = await db.query(
    `INSERT INTO tableros (material_id,largo,ancho,cantidad,estado,ubicacion,notas)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [mat.id, largo, ancho, d.cantidad, d.estado, d.ubicacion || null, d.notas || null]);
  res.json(enriquecer(rows[0], mat));
});

router.put('/:id', async (req, res) => {
  const p = tableroSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const d = p.data;
  const mat = await materialDe(d.material_id);
  if (!mat) return res.status(400).json({ error: 'Material inexistente' });
  const largo = d.largo ?? mat.largo;
  const ancho = d.ancho ?? mat.ancho;
  const { rows } = await db.query(
    `UPDATE tableros SET material_id=$1,largo=$2,ancho=$3,cantidad=$4,estado=$5,ubicacion=$6,notas=$7
     WHERE id=$8 RETURNING *`,
    [mat.id, largo, ancho, d.cantidad, d.estado, d.ubicacion || null, d.notas || null, req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Tablero no encontrado' });
  res.json(enriquecer(rows[0], mat));
});

router.delete('/:id', async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM tableros WHERE id=$1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Tablero no encontrado' });
  res.json({ ok: true });
});

module.exports = router;
