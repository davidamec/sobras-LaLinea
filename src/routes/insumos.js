// Catálogo de herrajes y accesorios eléctricos: precios de referencia, no inventario.
// El precio se actualiza solo aquí; los proyectos guardan su propia copia del precio.
const fs = require('fs');
const path = require('path');
const express = require('express');
const { z } = require('zod');
const db = require('../db');

const router = express.Router();
// Express 4 no atrapa errores de funciones async: los pasa al manejador JSON de /api.
const ah = (fn) => (req, res, next) => fn(req, res, next).catch(next);
router.param('id', (req, res, next, id) => (/^\d+$/.test(id) ? next() : res.status(400).json({ error: 'Id inválido' })));

const DIR_FOTOS = path.join(__dirname, '..', 'public', 'img', 'insumos');
const TIPOS = ['herraje', 'electrico'];

const insumoSchema = z.object({
  tipo: z.enum(TIPOS),
  nombre: z.string().trim().min(1).max(120),
  marca: z.string().max(80).nullish(),
  unidad: z.string().trim().min(1).max(30).default('unidad'),
  precio: z.coerce.number().min(0),
});

const limpio = (v) => (v && v.trim() ? v.trim() : null);

function borrarFoto(nombre) {
  if (!nombre) return;
  try { fs.unlinkSync(path.join(DIR_FOTOS, path.basename(nombre))); } catch (e) { /* no existía */ }
}

// GET /api/insumos?tipo=herraje|electrico
router.get('/', ah(async (req, res) => {
  const tipo = TIPOS.includes(req.query.tipo) ? req.query.tipo : null;
  const { rows } = await db.query(
    `SELECT * FROM insumos ${tipo ? 'WHERE tipo=$1' : ''} ORDER BY nombre, marca`, tipo ? [tipo] : []);
  res.json(rows);
}));

router.post('/', ah(async (req, res) => {
  const p = insumoSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const d = p.data;
  const { rows } = await db.query(
    `INSERT INTO insumos (tipo, nombre, marca, unidad, precio)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [d.tipo, d.nombre, limpio(d.marca), d.unidad, d.precio]);
  res.json(rows[0]);
}));

router.put('/:id', ah(async (req, res) => {
  const p = insumoSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const d = p.data;
  const { rows } = await db.query(
    `UPDATE insumos SET tipo=$1, nombre=$2, marca=$3, unidad=$4, precio=$5, updated_at=now()
     WHERE id=$6 RETURNING *`,
    [d.tipo, d.nombre, limpio(d.marca), d.unidad, d.precio, req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Insumo no encontrado' });
  res.json(rows[0]);
}));

// Borrar del catálogo no afecta a los proyectos: sus líneas guardan nombre y precio.
router.delete('/:id', ah(async (req, res) => {
  const { rows } = await db.query('DELETE FROM insumos WHERE id=$1 RETURNING foto', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Insumo no encontrado' });
  borrarFoto(rows[0].foto);
  res.json({ ok: true });
}));

// Subir foto (PNG o JPEG en base64, máx 500 KB). El navegador ya la reduce antes de enviarla.
router.post('/:id/foto', ah(async (req, res) => {
  const b64 = String(req.body.foto || '').replace(/^data:image\/(png|jpeg);base64,/, '');
  if (!b64) return res.status(400).json({ error: 'No se recibió la imagen' });
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > 500 * 1024) return res.status(400).json({ error: 'La imagen no debe superar 500 KB' });
  const esPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47;
  const esJpg = buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
  if (!esPng && !esJpg) return res.status(400).json({ error: 'Solo se aceptan imágenes PNG o JPG' });
  const { rows } = await db.query('SELECT foto FROM insumos WHERE id=$1', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Insumo no encontrado' });
  fs.mkdirSync(DIR_FOTOS, { recursive: true });
  const filename = `insumo_${req.params.id}_${Date.now()}.${esPng ? 'png' : 'jpg'}`;
  fs.writeFileSync(path.join(DIR_FOTOS, filename), buf);
  borrarFoto(rows[0].foto);
  await db.query('UPDATE insumos SET foto=$1 WHERE id=$2', [filename, req.params.id]);
  res.json({ foto: filename });
}));

router.delete('/:id/foto', ah(async (req, res) => {
  const { rows } = await db.query('SELECT foto FROM insumos WHERE id=$1', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Insumo no encontrado' });
  borrarFoto(rows[0].foto);
  await db.query('UPDATE insumos SET foto=NULL WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
