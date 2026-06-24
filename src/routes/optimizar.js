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
  color: z.string().min(1),
  grosor: z.coerce.number().int().positive(),
  piezas: z.array(piezaSchema).min(1),
  kerf: z.coerce.number().min(0).default(opcut.KERF_DEFECTO),
});

router.post('/', async (req, res) => {
  const p = optSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ ok: false, error: 'Datos inválidos' });
  const { color, grosor, piezas, kerf } = p.data;

  // Solo sobras DISPONIBLES de ese color + grosor.
  const { rows } = await db.query(
    `SELECT * FROM sobras WHERE color=$1 AND grosor=$2 AND estado='disponible'`,
    [color, grosor]);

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

  const plan = await opcut.optimizar(sobras, piezas, kerf);
  res.json(plan);
});

module.exports = router;
