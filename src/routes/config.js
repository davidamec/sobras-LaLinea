const express = require('express');
const { z } = require('zod');
const config = require('../config');

const router = express.Router();

router.get('/', (req, res) => res.json(config.all()));

const schema = z.object({ kerf_mm: z.coerce.number().min(0).max(20) });

router.put('/', async (req, res) => {
  const p = schema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  await config.setKerf(p.data.kerf_mm);
  res.json(config.all());
});

module.exports = router;
