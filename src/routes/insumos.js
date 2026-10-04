// Catálogo de herrajes y accesorios eléctricos: precios de referencia, no inventario.
// El precio se actualiza solo aquí; los proyectos guardan su propia copia del precio.
const express = require('express');
const { z } = require('zod');
const db = require('../db');
const { guardarImagen, borrarImagen } = require('../imagenes');

const router = express.Router();
// Express 4 no atrapa errores de funciones async: los pasa al manejador JSON de /api.
const ah = (fn) => (req, res, next) => fn(req, res, next).catch(next);
router.param('id', (req, res, next, id) => (/^\d+$/.test(id) ? next() : res.status(400).json({ error: 'Id inválido' })));

const TIPOS = ['herraje', 'electrico'];

const insumoSchema = z.object({
  tipo: z.enum(TIPOS),
  nombre: z.string().trim().min(1).max(120),
  marca: z.string().max(80).nullish(),
  unidad: z.string().trim().min(1).max(30).default('unidad'),
  precio: z.coerce.number().min(0),
});

const limpio = (v) => (v && v.trim() ? v.trim() : null);

const borrarFoto = (nombre) => borrarImagen('insumos', nombre);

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
  const { rows } = await db.query('SELECT foto FROM insumos WHERE id=$1', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Insumo no encontrado' });
  const r = guardarImagen(req.body.foto, 'insumos', 'insumo_' + req.params.id);
  if (r.error) return res.status(400).json({ error: r.error });
  borrarFoto(rows[0].foto);
  await db.query('UPDATE insumos SET foto=$1 WHERE id=$2', [r.archivo, req.params.id]);
  res.json({ foto: r.archivo });
}));

router.delete('/:id/foto', ah(async (req, res) => {
  const { rows } = await db.query('SELECT foto FROM insumos WHERE id=$1', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Insumo no encontrado' });
  borrarFoto(rows[0].foto);
  await db.query('UPDATE insumos SET foto=NULL WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
