const express = require('express');
const { z } = require('zod');
const db = require('../db');

const router = express.Router();

// Medida útil tras refilado (la que usa el optimizador).
function conUtil(s) {
  const li = s.por_refilar ? Number(s.refilar_izq) + Number(s.refilar_der) : 0;
  const lu = s.por_refilar ? Number(s.refilar_sup) + Number(s.refilar_inf) : 0;
  return {
    ...s,
    largo_util: Math.max(0, Number(s.largo) - li),
    ancho_util: Math.max(0, Number(s.ancho) - lu),
  };
}

const sobraSchema = z.object({
  color: z.string().min(1).max(60),
  grosor: z.coerce.number().int().positive(),
  largo: z.coerce.number().positive(),
  ancho: z.coerce.number().positive(),
  cantidad: z.coerce.number().int().positive().default(1),
  estado: z.enum(['disponible', 'reservada', 'bloqueada']).default('disponible'),
  motivo: z.string().max(200).nullish(),
  por_refilar: z.coerce.boolean().default(false),
  refilar_izq: z.coerce.number().min(0).default(0),
  refilar_der: z.coerce.number().min(0).default(0),
  refilar_sup: z.coerce.number().min(0).default(0),
  refilar_inf: z.coerce.number().min(0).default(0),
  nota_estado: z.string().max(300).nullish(),
  ubicacion: z.string().max(120).nullish(),
  notas: z.string().max(500).nullish(),
});

// Listar (filtros: color, grosor, estado)
router.get('/', async (req, res) => {
  const cond = [], val = [];
  if (req.query.color) { val.push(req.query.color); cond.push(`color = $${val.length}`); }
  if (req.query.grosor) { val.push(parseInt(req.query.grosor, 10)); cond.push(`grosor = $${val.length}`); }
  if (req.query.estado) { val.push(req.query.estado); cond.push(`estado = $${val.length}`); }
  const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
  const { rows } = await db.query(`SELECT * FROM sobras ${where} ORDER BY id DESC`, val);
  res.json(rows.map(conUtil));
});

// Combinaciones color+grosor (para los menús)
router.get('/colores', async (req, res) => {
  const { rows } = await db.query('SELECT DISTINCT color, grosor FROM sobras ORDER BY color, grosor');
  const out = {};
  for (const r of rows) { (out[r.color] ||= []).push(r.grosor); }
  res.json(out);
});

router.get('/:id', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM sobras WHERE id = $1', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Sobra no encontrada' });
  res.json(conUtil(rows[0]));
});

router.post('/', async (req, res) => {
  const p = sobraSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos', detalle: p.error.issues });
  const d = p.data;
  const { rows } = await db.query(
    `INSERT INTO sobras (color,grosor,largo,ancho,cantidad,estado,motivo,por_refilar,
       refilar_izq,refilar_der,refilar_sup,refilar_inf,nota_estado,ubicacion,notas)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
    [d.color, d.grosor, d.largo, d.ancho, d.cantidad, d.estado, d.motivo || null,
     d.por_refilar, d.refilar_izq, d.refilar_der, d.refilar_sup, d.refilar_inf,
     d.nota_estado || null, d.ubicacion || null, d.notas || null]);
  res.json(conUtil(rows[0]));
});

router.put('/:id', async (req, res) => {
  const p = sobraSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos', detalle: p.error.issues });
  const d = p.data;
  const { rows } = await db.query(
    `UPDATE sobras SET color=$1,grosor=$2,largo=$3,ancho=$4,cantidad=$5,estado=$6,motivo=$7,
       por_refilar=$8,refilar_izq=$9,refilar_der=$10,refilar_sup=$11,refilar_inf=$12,
       nota_estado=$13,ubicacion=$14,notas=$15 WHERE id=$16 RETURNING *`,
    [d.color, d.grosor, d.largo, d.ancho, d.cantidad, d.estado, d.motivo || null,
     d.por_refilar, d.refilar_izq, d.refilar_der, d.refilar_sup, d.refilar_inf,
     d.nota_estado || null, d.ubicacion || null, d.notas || null, req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Sobra no encontrada' });
  res.json(conUtil(rows[0]));
});

router.delete('/:id', async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM sobras WHERE id = $1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Sobra no encontrada' });
  res.json({ ok: true });
});

module.exports = router;
