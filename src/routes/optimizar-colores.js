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

const grupoSchema = z.object({
  material_id: z.coerce.number().int().positive(),
  piezas: z.array(piezaSchema).min(1),
});

const schema = z.object({
  grupos: z.array(grupoSchema).min(1).max(10),
  kerf: z.coerce.number().min(0).default(() => config.getKerf()),
  usar_tableros: z.coerce.boolean().default(false),
});

router.post('/', async (req, res) => {
  const p = schema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ ok: false, error: 'Datos inválidos', detalles: p.error.issues });
  const { grupos, kerf, usar_tableros } = p.data;

  const resultados = [];

  for (const g of grupos) {
    const materialId = g.material_id;

    // Info del material
    const matRes = await db.query(
      'SELECT m.*, ma.nombre as nombre_marca FROM materiales m JOIN marcas ma ON ma.id = m.marca_id WHERE m.id = $1',
      [materialId]
    );
    const mat = matRes.rows[0];
    if (!mat) {
      resultados.push({ material_id: materialId, ok: false, error: 'Material no encontrado' });
      continue;
    }

    let plan;

    if (usar_tableros) {
      // Usar tableros del material
      const { rows: tableros } = await db.query(
        `SELECT * FROM tableros WHERE material_id = $1 AND estado='disponible'`, [materialId]
      );

      if (!tableros.length) {
        resultados.push({
          material_id: materialId,
          color: mat.color,
          grosor: mat.grosor,
          marca: mat.nombre_marca,
          ok: false,
          error: 'No hay tableros disponibles de este material'
        });
        continue;
      }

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

      plan = await opcut.optimizar(sobrasParaOpcut, g.piezas, kerf, config.getEstrategiaOpt());
      if (plan.ok) {
        plan.veta = !!mat.tiene_veta;
        plan.sobras_info = {};
        plan.sobras_usadas.forEach((su) => {
          const idNum = parseInt(String(su.sobra_id).replace(/^S/, ''), 10);
          const info = sobrasMap[idNum];
          if (info) plan.sobras_info[su.sobra_id] = info;
        });
        plan.modo = 'tableros';
      }
    } else {
      // Usar sobras disponibles
      const { rows } = await db.query(
        `SELECT * FROM sobras WHERE material_id=$1 AND estado='disponible'`, [materialId]);

      if (!rows.length) {
        resultados.push({
          material_id: materialId,
          color: mat.color,
          grosor: mat.grosor,
          marca: mat.nombre_marca,
          ok: false,
          error: 'No hay sobras disponibles de este material'
        });
        continue;
      }

      const sobrasMap = {};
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

      plan = await opcut.optimizar(sobrasParaOpcut, g.piezas, kerf, config.getEstrategiaOpt());
      if (plan.ok) {
        plan.veta = !!mat.tiene_veta;
        plan.sobras_info = {};
        plan.sobras_usadas.forEach((su) => {
          const idNum = parseInt(String(su.sobra_id).replace(/^S/, ''), 10);
          const info = sobrasMap[idNum];
          if (info) plan.sobras_info[su.sobra_id] = info;
        });
      }
    }

    resultados.push({
      material_id: materialId,
      color: mat.color,
      grosor: mat.grosor,
      marca: mat.nombre_marca,
      ...plan,
    });
  }

  const todosOk = resultados.every(r => r.ok);
  res.json({
    ok: todosOk,
    resultados,
    kerf,
    usar_tableros,
  });
});

module.exports = router;
