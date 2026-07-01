const express = require('express');
const { z } = require('zod');
const db = require('../db');
const opcut = require('../opcut');
const { utilRefilado, codigoPieza } = require('../costos');
const config = require('../config');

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
  kerf: z.coerce.number().min(0).default(() => config.getKerf()),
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

  const sobrasMap = {}; // id → datos completos
  for (const s of rows) {
    const { largo_util, ancho_util } = utilRefilado(s);
    sobrasMap[s.id] = {
      codigo: codigoPieza('S', s.id, s.color),
      largo_bruto: Number(s.largo), ancho_bruto: Number(s.ancho),
      largo_util, ancho_util,
      por_refilar: s.por_refilar,
      refilar_izq: Number(s.refilar_izq) || 0,
      refilar_der: Number(s.refilar_der) || 0,
      refilar_sup: Number(s.refilar_sup) || 0,
      refilar_inf: Number(s.refilar_inf) || 0,
      nota_estado: s.nota_estado || null,
    };
  }
  const sobrasParaOpcut = rows.map((s) => {
    const { largo_util, ancho_util } = utilRefilado(s);
    return { id: s.id, largo_util, ancho_util, cantidad: s.cantidad };
  });

  const plan = await opcut.optimizar(sobrasParaOpcut, piezasFinal, kerf);
  if (plan.ok) {
    plan.veta = !!tieneVeta;
    // Enriquecer sobras_usadas con datos de refilado y notas
    plan.sobras_info = {};
    plan.sobras_usadas.forEach((su) => {
      // su.sobra_id es "S1", extraemos el id numérico
      const idNum = parseInt(String(su.sobra_id).replace(/^S/, ''), 10);
      const info = sobrasMap[idNum];
      if (info) plan.sobras_info[su.sobra_id] = info;
    });
  }
  res.json(plan);
});

module.exports = router;
