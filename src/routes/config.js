const express = require('express');
const { z } = require('zod');
const config = require('../config');

const router = express.Router();

router.get('/', (req, res) => res.json(config.all()));

const schema = z.object({
  kerf_mm: z.coerce.number().min(0).max(20).optional(),
  recorte_activo: z.coerce.boolean().optional(),
  recorte_max: z.coerce.number().int().min(1).max(2000).optional(),
  timeout_s: z.coerce.number().min(5).max(300).optional(),
  etiquetas_por_hoja: z.coerce.number().int().min(1).max(200).optional(),
  etiqueta_ancho_mm: z.coerce.number().min(5).max(300).optional(),
  etiqueta_alto_mm: z.coerce.number().min(5).max(300).optional(),
  hoja_orientacion: z.enum(['vertical', 'horizontal']).optional(),
  hoja_tamano: z.enum(['A4', 'A5']).optional(),
  estrategia_opt: z.enum(['compacto', 'expandido', 'mixto']).optional(),
  tarifa_dia: z.coerce.number().min(0).max(100000).optional(),
  iva_pct: z.coerce.number().min(0).max(100).optional(),
  ganancia_pct: z.object(Object.fromEntries(config.RUBROS.map((k) => [k, z.coerce.number().min(0).max(1000)])))
    .partial().optional(),
});

router.put('/', async (req, res) => {
  const p = schema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  await config.set(p.data);
  res.json(config.all());
});

module.exports = router;
