const express = require('express');
const { z } = require('zod');
const db = require('../db');

const router = express.Router();

// Schema para fórmula: texto como "Fondo+15" o null para medida fija
const formulaSchema = z.string().max(120).nullable().optional();

const piezaParamSchema = z.object({
  nombre: z.string().min(1).max(60),
  formula_largo: formulaSchema,
  formula_ancho: formulaSchema,
  largo_fijo: z.coerce.number().positive().nullish(),
  ancho_fijo: z.coerce.number().positive().nullish(),
  cantidad: z.coerce.number().int().positive().default(1),
  puede_rotar: z.coerce.boolean().default(true),
  material: z.string().max(120).nullish(),
  material_id: z.coerce.number().int().positive().nullish(),
  cantos: z.any().nullish(),
});

const muebleSchema = z.object({
  nombre: z.string().min(1).max(100),
  notas: z.string().max(500).nullish(),
  variables: z.object({
    ancho: z.object({ defecto: z.number().positive(), min: z.number().positive(), max: z.number().positive() }).optional(),
    fondo: z.object({ defecto: z.number().positive(), min: z.number().positive(), max: z.number().positive() }).optional(),
    alto: z.object({ defecto: z.number().positive(), min: z.number().positive(), max: z.number().positive() }).optional(),
  }).optional(),
  piezas: z.array(piezaParamSchema).min(1),
  datos: z.any().nullish(),
});

// GET /api/parametricos
router.get('/', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM muebles_parametricos ORDER BY id DESC');
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/parametricos/:id
router.get('/:id', async (req, res) => {
  try {
    const { rows } = await db.query('SELECT * FROM muebles_parametricos WHERE id=$1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'No encontrado' });
    const m = rows[0];
    const { rows: piezas } = await db.query(
      'SELECT * FROM mueble_parametrico_piezas WHERE mueble_id=$1 ORDER BY orden', [m.id]);
    m.piezas = piezas;
    res.json(m);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/parametricos
router.post('/', async (req, res) => {
  const p = muebleSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const { nombre, notas, variables, piezas, datos } = p.data;
  const vars = variables || { ancho: { defecto: 500, min: 100, max: 3000 }, fondo: { defecto: 400, min: 100, max: 3000 }, alto: { defecto: 400, min: 100, max: 3000 } };
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'INSERT INTO muebles_parametricos (nombre, notas, variables, datos) VALUES ($1,$2,$3,$4) RETURNING *',
      [nombre.trim(), notas || null, JSON.stringify(vars), datos || null]);
    const mueble = rows[0];
    for (let i = 0; i < piezas.length; i++) {
      const pz = piezas[i];
      await client.query(
        `INSERT INTO mueble_parametrico_piezas (mueble_id, nombre, formula_largo, formula_ancho, largo_fijo, ancho_fijo, cantidad, puede_rotar, material, material_id, cantos, orden)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [mueble.id, pz.nombre.trim(), pz.formula_largo || null, pz.formula_ancho || null,
         pz.formula_largo ? null : (pz.largo_fijo || 0), pz.formula_ancho ? null : (pz.ancho_fijo || 0),
         pz.cantidad, pz.puede_rotar, pz.material || null, pz.material_id || null,
         pz.cantos ? JSON.stringify(pz.cantos) : null, i]);
    }
    await client.query('COMMIT');
    mueble.piezas = piezas;
    res.json(mueble);
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally {
    client.release();
  }
});

// PUT /api/parametricos/:id
router.put('/:id', async (req, res) => {
  const p = muebleSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const { nombre, notas, variables, piezas, datos } = p.data;
  const vars = variables || {};
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'UPDATE muebles_parametricos SET nombre=$1, notas=$2, variables=$3, datos=$4, updated_at=NOW() WHERE id=$5 RETURNING *',
      [nombre.trim(), notas || null, JSON.stringify(vars), datos || null, req.params.id]);
    if (!rows.length) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'No encontrado' }); }
    const mueble = rows[0];
    await client.query('DELETE FROM mueble_parametrico_piezas WHERE mueble_id=$1', [mueble.id]);
    for (let i = 0; i < piezas.length; i++) {
      const pz = piezas[i];
      await client.query(
        `INSERT INTO mueble_parametrico_piezas (mueble_id, nombre, formula_largo, formula_ancho, largo_fijo, ancho_fijo, cantidad, puede_rotar, material, material_id, cantos, orden)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [mueble.id, pz.nombre.trim(), pz.formula_largo || null, pz.formula_ancho || null,
         pz.formula_largo ? null : (pz.largo_fijo || 0), pz.formula_ancho ? null : (pz.ancho_fijo || 0),
         pz.cantidad, pz.puede_rotar, pz.material || null, pz.material_id || null,
         pz.cantos ? JSON.stringify(pz.cantos) : null, i]);
    }
    await client.query('COMMIT');
    mueble.piezas = piezas;
    res.json(mueble);
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally {
    client.release();
  }
});

// DELETE /api/parametricos/:id
router.delete('/:id', async (req, res) => {
  try {
    const { rowCount } = await db.query('DELETE FROM muebles_parametricos WHERE id=$1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'No encontrado' });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Subir foto del mueble paramétrico (PNG, max 500KB)
router.post('/:id/foto', async (req, res) => {
  try {
    const b64 = String(req.body.foto || '').replace(/^data:image\/png;base64,/, '');
    if (!b64) return res.status(400).json({ error: 'No se recibió la imagen' });
    const buf = Buffer.from(b64, 'base64');
    if (buf.length > 500 * 1024) return res.status(400).json({ error: 'La imagen no debe superar 500 KB' });
    if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4E || buf[3] !== 0x47) {
      return res.status(400).json({ error: 'Solo se aceptan imágenes PNG' });
    }
    const fs = require('fs');
    const path = require('path');
    const dir = path.join(__dirname, '..', 'public', 'img', 'muebles');
    fs.mkdirSync(dir, { recursive: true });
    const filename = `par_${req.params.id}_${Date.now()}.png`;
    fs.writeFileSync(path.join(dir, filename), buf);
    const { rows } = await db.query('SELECT foto FROM muebles_parametricos WHERE id=$1', [req.params.id]);
    if (rows[0] && rows[0].foto) {
      const oldPath = path.join(dir, rows[0].foto);
      try { fs.unlinkSync(oldPath); } catch (e) { /* no existía */ }
    }
    await db.query('UPDATE muebles_parametricos SET foto=$1 WHERE id=$2', [filename, req.params.id]);
    res.json({ foto: filename });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET /api/parametricos/:id/evaluar?ancho=600&fondo=450&alto=400
// Evalúa las fórmulas con los valores dados y devuelve las piezas con medidas reales
router.get('/:id/evaluar', async (req, res) => {
  try {
    const ancho = parseFloat(req.query.ancho) || 0;
    const fondo = parseFloat(req.query.fondo) || 0;
    const alto = parseFloat(req.query.alto) || 0;
    if (!ancho || !fondo || !alto) return res.status(400).json({ error: 'Faltan ancho, fondo y/o alto' });

    const { rows } = await db.query('SELECT * FROM muebles_parametricos WHERE id=$1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'No encontrado' });
    const m = rows[0];
    const { rows: piezas } = await db.query(
      'SELECT * FROM mueble_parametrico_piezas WHERE mueble_id=$1 ORDER BY orden', [m.id]);

    const vars = { Ancho: ancho, Fondo: fondo, Alto: alto };
    const resultado = piezas.map((p) => {
      const largo = evaluarFormula(p.formula_largo, vars, p.largo_fijo);
      const ancho = evaluarFormula(p.formula_ancho, vars, p.ancho_fijo);
      return {
        nombre: p.nombre,
        largo: Math.round(largo),
        ancho: Math.round(ancho),
        cantidad: p.cantidad,
        puede_rotar: p.puede_rotar,
        cantos: p.cantos || [],
        material: p.material,
        material_id: p.material_id,
      };
    });

    res.json({ nombre: m.nombre, ancho, fondo, alto, piezas: resultado });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Evalúa una fórmula simple: "Fondo+15", "Ancho/2-3", "Alto*2+10", o null (usa fijo)
function evaluarFormula(formula, vars, fijo) {
  if (!formula) return Number(fijo) || 0;
  // Reemplazar variables por sus valores
  let expr = formula.trim();
  expr = expr.replace(/\bAncho\b/gi, vars.Ancho);
  expr = expr.replace(/\bFondo\b/gi, vars.Fondo);
  expr = expr.replace(/\bAlto\b/gi, vars.Alto);
  // Eliminar espacios y validar que solo queden números y operadores
  expr = expr.replace(/\s+/g, '');
  if (!/^[\d+\-*/().]+$/.test(expr)) return 0;
  try {
    const result = Function('"use strict"; return (' + expr + ')')();
    return Math.max(0, Number(result) || 0);
  } catch (e) {
    return 0;
  }
}

module.exports = router;
