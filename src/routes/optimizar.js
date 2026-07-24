const express = require('express');
const { z } = require('zod');
const db = require('../db');
const opcut = require('../rectpack-engine');
const { utilRefilado, codigoPieza } = require('../costos');
const config = require('../config');

const router = express.Router();

const piezaSchema = z.object({
  nombre: z.string().min(1).max(200),
  largo: z.coerce.number().positive(),
  ancho: z.coerce.number().positive(),
  cantidad: z.coerce.number().int().positive().default(1),
  puede_rotar: z.coerce.boolean().default(true),
});
const optSchema = z.object({
  material_id: z.coerce.number().int().positive(),
  piezas: z.array(piezaSchema).min(1),
  kerf: z.coerce.number().min(0).default(() => config.getKerf()),
  tableros_ids: z.array(z.coerce.number().int().positive()).optional(),
});

router.post('/', async (req, res) => {
  const p = optSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ ok: false, error: 'Datos inválidos' });
  const { material_id, piezas, kerf, tableros_ids } = p.data;

  // Si el material tiene veta, las piezas que NO pueden rotar se respetan.
  // Las que SÍ pueden rotar (puede_rotar=true) rotan libremente aunque el material tenga veta.
  const matRes = await db.query('SELECT tiene_veta FROM materiales WHERE id=$1', [material_id]);
  const tieneVeta = matRes.rows[0] && matRes.rows[0].tiene_veta;
  const piezasFinal = piezas; // respetar el flag puede_rotar de cada pieza

  let plan;

  if (tableros_ids && tableros_ids.length) {
    // === MODO TABLEROS: usar solo los tableros seleccionados como hojas ===
    const { rows: tableros } = await db.query(
      `SELECT * FROM tableros WHERE id = ANY($1::int[]) AND material_id = $2 AND estado='disponible'`,
      [tableros_ids, material_id]
    );
    if (!tableros.length) return res.status(400).json({ ok: false, error: 'Ningún tablero seleccionado está disponible para este material.' });

    const sobrasMap = {};
    const sobrasParaOpcut = tableros.map((t) => {
      sobrasMap[t.id] = {
        codigo: t.codigo || codigoPieza('T', t.id, t.color || ''),
        largo_bruto: Number(t.largo), ancho_bruto: Number(t.ancho),
        largo_util: Number(t.largo), ancho_util: Number(t.ancho),
        por_refilar: false, refilar_izq: 0, refilar_der: 0, refilar_sup: 0, refilar_inf: 0,
        nota_estado: null,
      };
      return { id: t.id, largo_util: Number(t.largo), ancho_util: Number(t.ancho), cantidad: t.cantidad || 1 };
    });

    plan = await opcut.optimizar(sobrasParaOpcut, piezasFinal, kerf, config.getEstrategiaOpt());
    if (plan.ok) {
      plan.veta = !!tieneVeta;
      plan.sobras_info = {};
      plan.sobras_usadas.forEach((su) => {
        const idNum = parseInt(String(su.sobra_id).replace(/^S/, ''), 10);
        const info = sobrasMap[idNum];
        if (info) plan.sobras_info[su.sobra_id] = info;
      });
      plan.modo = 'tableros'; // para que el frontend sepa que son tableros, no sobras
    }
  } else {
    // === MODO NORMAL: usar sobras disponibles ===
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

    plan = await opcut.optimizar(sobrasParaOpcut, piezasFinal, kerf, config.getEstrategiaOpt());
    if (plan.ok) {
      plan.veta = !!tieneVeta;
      plan.sobras_info = {};
      plan.sobras_usadas.forEach((su) => {
        const idNum = parseInt(String(su.sobra_id).replace(/^S/, ''), 10);
        const info = sobrasMap[idNum];
        if (info) plan.sobras_info[su.sobra_id] = info;
      });
    }
  }
  res.json(plan);
});

module.exports = router;
