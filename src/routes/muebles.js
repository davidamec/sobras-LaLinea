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
    const ancho = num(4) * 10, largo = num(5) * 10; // col 4=ancho, col 5=largo (Polyboard)
    if (!(largo > 0) || !(ancho > 0)) continue;
    const cantos = [];
    [[10, 11]].forEach(([fi, mi]) => { const f = c(fi); if (f) cantos.push({ lado: 'superior', filo: f, mm: num(mi) * 10 }); });
    [[12, 13]].forEach(([fi, mi]) => { const f = c(fi); if (f) cantos.push({ lado: 'inferior', filo: f, mm: num(mi) * 10 }); });
    [[14, 15]].forEach(([fi, mi]) => { const f = c(fi); if (f) cantos.push({ lado: 'izquierda', filo: f, mm: num(mi) * 10 }); });
    [[16, 17]].forEach(([fi, mi]) => { const f = c(fi); if (f) cantos.push({ lado: 'derecha', filo: f, mm: num(mi) * 10 }); });
    piezas.push({
      nombre: c(3) || 'pieza',
      largo: Math.round(largo * 10) / 10,
      ancho: Math.round(ancho * 10) / 10,
      cantidad: Math.max(1, parseInt(num(6), 10) || 1),
      material: c(7) || null,
      grosor_mm: Math.round(num(8) * 10), // col 8 = espesor del material (cm -> mm)
      puede_rotar: !(num(9) >= 1), // col 9 = veta: 1 tiene veta (no rota), 0 sin veta (rota)
      cantos,
    });
  }
  return { nombre: nombre || 'Importado', piezas };
}

// Normaliza un texto para comparar (sin tildes, minúsculas, espacios colapsados).
function norm(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// Empareja cada pieza con un material del catálogo por "Marca Color" + grosor.
// Devuelve la lista (texto) de materiales que no se pudieron mapear.
async function mapearMateriales(piezas) {
  const { rows } = await db.query('SELECT id, marca, color, grosor FROM materiales');
  const porClave = {};
  for (const m of rows) {
    const k1 = norm(`${m.marca || ''} ${m.color}`) + '|' + m.grosor;
    const k2 = norm(m.color) + '|' + m.grosor; // respaldo: solo color
    if (!(k1 in porClave)) porClave[k1] = m.id;
    if (!(k2 in porClave)) porClave[k2] = m.id;
  }
  const faltan = new Set();
  for (const p of piezas) {
    const g = p.grosor_mm || 0;
    const id = porClave[norm(p.material) + '|' + g];
    if (id) p.material_id = id;
    else if (p.material) faltan.add(p.material + (g ? ' (' + g + 'mm)' : ''));
  }
  return [...faltan];
}

const cantoSchema = z.object({
  lado: z.enum(['superior', 'inferior', 'izquierda', 'derecha']),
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
  material_id: z.coerce.number().int().positive().nullish(),
  cantos: z.array(cantoSchema).nullish(),
});

const muebleSchema = z.object({
  nombre: z.string().min(1).max(100),
  notas: z.string().max(500).nullish(),
  piezas: z.array(piezaSchema).min(1),
  datos: z.any().nullish(), // JSONB: { materiales:[], cantos:[] }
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
      `INSERT INTO mueble_piezas (mueble_id, nombre, largo, ancho, cantidad, puede_rotar, orden, material, material_id, cantos)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [muebleId, p.nombre.trim(), p.largo, p.ancho, p.cantidad, p.puede_rotar, i, p.material || null, p.material_id || null, cantos]);
  }
}

router.get('/', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM muebles ORDER BY nombre');
  res.json(await conPiezas(rows));
});

router.get('/:id', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM muebles WHERE id=$1', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Mueble no encontrado' });
  res.json((await conPiezas(rows))[0]);
});

router.post('/', async (req, res) => {
  const p = muebleSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const { rows } = await db.query(
    'INSERT INTO muebles (nombre, notas, datos) VALUES ($1,$2,$3) RETURNING *',
    [p.data.nombre.trim(), p.data.notas || null, p.data.datos || null]);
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
    const faltan = await mapearMateriales(parsed.piezas);
    const { rows: mr } = await db.query('INSERT INTO muebles (nombre) VALUES ($1) RETURNING *', [parsed.nombre]);
    await guardarPiezas(mr[0].id, parsed.piezas);
    const mueble = (await conPiezas(mr))[0];
    res.json({ ...mueble, faltan_mapear: faltan });
  } catch (e) {
    res.status(400).json({ error: 'No se pudo leer el archivo: ' + e.message });
  }
});

router.put('/:id', async (req, res) => {
  const p = muebleSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const { rows } = await db.query(
    'UPDATE muebles SET nombre=$1, notas=$2, datos=$3 WHERE id=$4 RETURNING *',
    [p.data.nombre.trim(), p.data.notas || null, p.data.datos || null, req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Mueble no encontrado' });
  await guardarPiezas(rows[0].id, p.data.piezas);
  res.json((await conPiezas(rows))[0]);
});

router.delete('/:id', async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM muebles WHERE id=$1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Mueble no encontrado' });
  res.json({ ok: true });
});

// Subir foto del mueble (PNG, max 500KB, se guarda en public/img/muebles/)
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
    const filename = `mueble_${req.params.id}_${Date.now()}.png`;
    fs.writeFileSync(path.join(dir, filename), buf);
    // Borrar foto anterior si existe
    const { rows } = await db.query('SELECT foto FROM muebles WHERE id=$1', [req.params.id]);
    if (rows[0] && rows[0].foto) {
      const oldPath = path.join(dir, rows[0].foto);
      try { fs.unlinkSync(oldPath); } catch (e) { /* no existía */ }
    }
    await db.query('UPDATE muebles SET foto=$1 WHERE id=$2', [filename, req.params.id]);
    res.json({ foto: filename });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
