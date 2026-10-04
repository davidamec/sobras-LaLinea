const express = require('express');
const { z } = require('zod');
const config = require('../config');
const { limpiarHtml } = require('../html-seguro');
const { guardarImagen, borrarImagen } = require('../imagenes');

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
  // Puntos del control de calidad del despiece, en orden. El id une las casillas marcadas de cada mueble.
  qc_items: z.array(z.object({ id: z.string().regex(/^[a-z0-9_-]{1,40}$/), texto: z.string().trim().min(1).max(150) }))
    .max(30).refine((a) => new Set(a.map((x) => x.id)).size === a.length).optional(),
  // Textos de la cotización (el logo se cambia solo con POST /logo).
  ...Object.fromEntries(Object.entries(config.TEXTOS).filter(([k]) => k !== 'cot_logo')
    .map(([k, max]) => [k, z.string().max(max).optional()])),
});

router.put('/', async (req, res) => {
  const p = schema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const d = p.data;
  if (d.cot_condiciones != null) d.cot_condiciones = limpiarHtml(d.cot_condiciones);
  ['cot_empresa_nombre', 'cot_empresa_ruc', 'cot_empresa_direccion', 'cot_empresa_telefono', 'cot_empresa_correo', 'cot_tiempo_entrega']
    .forEach((k) => { if (d[k] != null) d[k] = d[k].trim(); });
  await config.set(d);
  res.json(config.all());
});

// Logo de la empresa para el encabezado de las cotizaciones (public/img/empresa/).
router.post('/logo', async (req, res) => {
  const r = guardarImagen(req.body.logo, 'empresa', 'logo');
  if (r.error) return res.status(400).json({ error: r.error });
  borrarImagen('empresa', config.all().cot_logo);
  await config.set({ cot_logo: r.archivo });
  res.json(config.all());
});
router.delete('/logo', async (req, res) => {
  borrarImagen('empresa', config.all().cot_logo);
  await config.set({ cot_logo: '' });
  res.json(config.all());
});

module.exports = router;
