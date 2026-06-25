const express = require('express');
const { z } = require('zod');
const db = require('../db');
const opcut = require('../opcut');

const router = express.Router();

const piezaSchema = z.object({
  nombre: z.string().min(1).max(60),
  largo: z.coerce.number().positive(),
  ancho: z.coerce.number().positive(),
  cantidad: z.coerce.number().int().positive().default(1),
  puede_rotar: z.coerce.boolean().default(true),
});
const optSchema = z.object({
  material_id: z.coerce.number().int().positive(),
  piezas: z.array(piezaSchema).min(1),
  kerf: z.coerce.number().min(0).default(opcut.KERF_DEFECTO),
});

router.post('/', async (req, res) => {
  const p = optSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ ok: false, error: 'Datos inválidos' });
  const { material_id, piezas, kerf } = p.data;

  // Si el material tiene veta, las piezas NO pueden rotar (se respeta la dirección).
  const matRes = await db.query('SELECT tiene_veta FROM materiales WHERE id=$1', [material_id]);
  const tieneVeta = matRes.rows[0] && matRes.rows[0].tiene_veta;
  const piezasFinal = tieneVeta ? piezas.map((p2) => ({ ...p2, puede_rotar: false })) : piezas;

  // Solo sobras DISPONIBLES de ese material.
  const { rows } = await db.query(
    `SELECT * FROM sobras WHERE material_id=$1 AND estado='disponible'`, [material_id]);

  const sobras = rows.map((s) => {
    const li = s.por_refilar ? Number(s.refilar_izq) + Number(s.refilar_der) : 0;
    const lu = s.por_refilar ? Number(s.refilar_sup) + Number(s.refilar_inf) : 0;
    return {
      id: s.id,
      largo_util: Math.max(0, Number(s.largo) - li),
      ancho_util: Math.max(0, Number(s.ancho) - lu),
      cantidad: s.cantidad,
    };
  });

  const plan = await opcut.optimizar(sobras, piezasFinal, kerf);
  if (plan.ok) plan.veta = !!tieneVeta;
  res.json(plan);
});

module.exports = router;
