const express = require('express');
const { z } = require('zod');
const XLSX = require('xlsx');
const db = require('../db');

const router = express.Router();

// Convierte las filas (array de arrays) de una lista de corte de Polyboard en
// { nombre, piezas }. Columnas por posición: 0 N°, 2 mueble, 3 pieza, 4 largo(cm),
// 5 ancho(cm), 6 cant, 7 material, 8 espesor, 9 veta(1/0), 10..17 = 4 pares (filo, espesor cm).
// Cantos: pares 1-2 (cols 10-13) restan del ANCHO (amarillo); pares 3-4 (cols 14-17) del LARGO (verde).
function parsePolyboard(rows) {
  const piezas = [];
  let nombre = '';
  for (const r of rows) {
    const c = (i) => (r[i] != null ? String(r[i]).trim() : '');
    if (!(parseFloat(c(0)) > 0)) continue; // encabezado / fila vacía
    const num = (i) => { const v = parseFloat(c(i).replace(',', '.')); return isFinite(v) ? v : 0; };
    nombre = c(2) || nombre;
    const largo = num(4) * 10, ancho = num(5) * 10; // cm -> mm (medida final)
    if (!(largo > 0) || !(ancho > 0)) continue;
    const cantos = [];
    [[10, 11], [12, 13]].forEach(([fi, mi]) => { const f = c(fi); if (f) cantos.push({ grupo: 'ancho', filo: f, mm: num(mi) * 10 }); });
    [[14, 15], [16, 17]].forEach(([fi, mi]) => { const f = c(fi); if (f) cantos.push({ grupo: 'largo', filo: f, mm: num(mi) * 10 }); });
    piezas.push({
      nombre: c(3) || 'pieza',
      largo: Math.round(largo * 10) / 10,
      ancho: Math.round(ancho * 10) / 10,
      cantidad: Math.max(1, parseInt(num(6), 10) || 1),
      material: c(7) || null,
      puede_rotar: !(num(9) >= 1), // col 9 = veta: 1 tiene veta (no rota), 0 sin veta (rota)
      cantos,
    });
  }
  return { nombre: nombre || 'Importado', piezas };
}

const cantoSchema = z.object({
  grupo: z.enum(['largo', 'ancho']),
  filo: z.string().max(80),
  mm: z.coerce.number().min(0),
});
const piezaSchema = z.object({
  nombre: z.string().min(1).max(60),
  largo: z.coerce.number().positive(),
  ancho: z.coerce.number().positive(),
  cantidad: z.coerce.number().int().positive().default(1),
  puede_rotar: z.coerce.boolean().default(true),
  material: z.string().max(120).nullish(),
  cantos: z.array(cantoSchema).nullish(),
});

const muebleSchema = z.object({
  nombre: z.string().min(1).max(100),
  notas: z.string().max(500).nullish(),
  piezas: z.array(piezaSchema).min(1),
});

// Devuelve cada mueble con su lista de piezas (ordenadas).
async function conPiezas(muebles) {
  if (!muebles.length) return [];
  const ids = muebles.map((m) => m.id);
  const { rows } = await db.query(
    'SELECT * FROM mueble_piezas WHERE mueble_id = ANY($1::int[]) ORDER BY mueble_id, orden, id', [ids]);
  const porMueble = {};
  for (const p of rows) (porMueble[p.mueble_id] = porMueble[p.mueble_id] || []).push(p);
  return muebles.map((m) => ({ ...m, piezas: porMueble[m.id] || [] }));
}

async function guardarPiezas(muebleId, piezas) {
  await db.query('DELETE FROM mueble_piezas WHERE mueble_id=$1', [muebleId]);
  for (let i = 0; i < piezas.length; i++) {
    const p = piezas[i];
    const cantos = (p.cantos && p.cantos.length) ? JSON.stringify(p.cantos) : null;
    await db.query(
      `INSERT INTO mueble_piezas (mueble_id, nombre, largo, ancho, cantidad, puede_rotar, orden, material, cantos)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [muebleId, p.nombre.trim(), p.largo, p.ancho, p.cantidad, p.puede_rotar, i, p.material || null, cantos]);
  }
}

router.get('/', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM muebles ORDER BY nombre');
  res.json(await conPiezas(rows));
});

router.post('/', async (req, res) => {
  const p = muebleSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const { rows } = await db.query(
    'INSERT INTO muebles (nombre, notas) VALUES ($1,$2) RETURNING *',
    [p.data.nombre.trim(), p.data.notas || null]);
  await guardarPiezas(rows[0].id, p.data.piezas);
  res.json((await conPiezas(rows))[0]);
});

// Importar mueble desde archivo (xlsx/csv) de Polyboard, enviado en base64.
router.post('/importar', async (req, res) => {
  try {
    const b64 = String(req.body.archivo || '').replace(/^data:[^;]+;base64,/, '');
    if (!b64) return res.status(400).json({ error: 'No se recibió el archivo' });
    const buf = Buffer.from(b64, 'base64');
    const wb = XLSX.read(buf, { type: 'buffer' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
    const parsed = parsePolyboard(rows);
    if (!parsed.piezas.length) return res.status(400).json({ error: 'No se reconocieron piezas en el archivo. Revisa el formato de Polyboard.' });
    const { rows: mr } = await db.query('INSERT INTO muebles (nombre) VALUES ($1) RETURNING *', [parsed.nombre]);
    await guardarPiezas(mr[0].id, parsed.piezas);
    res.json((await conPiezas(mr))[0]);
  } catch (e) {
    res.status(400).json({ error: 'No se pudo leer el archivo: ' + e.message });
  }
});

router.put('/:id', async (req, res) => {
  const p = muebleSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const { rows } = await db.query(
    'UPDATE muebles SET nombre=$1, notas=$2 WHERE id=$3 RETURNING *',
    [p.data.nombre.trim(), p.data.notas || null, req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Mueble no encontrado' });
  await guardarPiezas(rows[0].id, p.data.piezas);
  res.json((await conPiezas(rows))[0]);
});

router.delete('/:id', async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM muebles WHERE id=$1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Mueble no encontrado' });
  res.json({ ok: true });
});

module.exports = router;
