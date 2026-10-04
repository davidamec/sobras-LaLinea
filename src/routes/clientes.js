// Clientes: cada uno con su historial de trabajos (proyectos).
const express = require('express');
const { z } = require('zod');
const db = require('../db');
const { proyectosConTotales } = require('../costos');

const router = express.Router();
// Express 4 no atrapa errores de funciones async: los pasa al manejador JSON de /api.
const ah = (fn) => (req, res, next) => fn(req, res, next).catch(next);
router.param('id', (req, res, next, id) => (/^\d+$/.test(id) ? next() : res.status(400).json({ error: 'Id inválido' })));

const clienteSchema = z.object({
  nombre: z.string().trim().min(1).max(120),
  telefono: z.string().max(40).nullish(),
  direccion: z.string().max(300).nullish(),
  facturacion: z.string().max(2000).nullish(), // texto libre
  notas: z.string().max(1000).nullish(),
});

const limpio = (v) => (v && v.trim() ? v.trim() : null);

// Lista de clientes con nº de trabajos, total acumulado (con IVA) y ganancia acumulada.
router.get('/', ah(async (req, res) => {
  const { rows } = await db.query('SELECT * FROM clientes ORDER BY nombre');
  const proyectos = await proyectosConTotales();
  const acc = {};
  for (const p of proyectos) {
    const a = acc[p.cliente_id] || (acc[p.cliente_id] = { trabajos: 0, total: 0, ganancia: 0 });
    a.trabajos += 1; a.total += p.totales.final.total; a.ganancia += p.totales.final.ganancia; // con precio negociado
  }
  const r2 = (x) => Math.round(x * 100) / 100;
  res.json(rows.map((c) => {
    const a = acc[c.id] || { trabajos: 0, total: 0, ganancia: 0 };
    return { ...c, trabajos: a.trabajos, total: r2(a.total), ganancia: r2(a.ganancia) };
  }));
}));

// Un cliente con su lista de trabajos (más reciente primero).
router.get('/:id', ah(async (req, res) => {
  const { rows } = await db.query('SELECT * FROM clientes WHERE id=$1', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Cliente no encontrado' });
  const proyectos = await proyectosConTotales('WHERE p.cliente_id = $1', [req.params.id]);
  res.json({ ...rows[0], proyectos });
}));

router.post('/', ah(async (req, res) => {
  const p = clienteSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const d = p.data;
  const { rows } = await db.query(
    `INSERT INTO clientes (nombre, telefono, direccion, facturacion, notas)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [d.nombre, limpio(d.telefono), limpio(d.direccion), limpio(d.facturacion), limpio(d.notas)]);
  res.json(rows[0]);
}));

router.put('/:id', ah(async (req, res) => {
  const p = clienteSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const d = p.data;
  const { rows } = await db.query(
    `UPDATE clientes SET nombre=$1, telefono=$2, direccion=$3, facturacion=$4, notas=$5
     WHERE id=$6 RETURNING *`,
    [d.nombre, limpio(d.telefono), limpio(d.direccion), limpio(d.facturacion), limpio(d.notas), req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Cliente no encontrado' });
  res.json(rows[0]);
}));

// Solo se borra un cliente sin trabajos (para no perder el historial).
router.delete('/:id', ah(async (req, res) => {
  const uso = await db.query('SELECT 1 FROM proyectos WHERE cliente_id=$1 LIMIT 1', [req.params.id]);
  if (uso.rowCount) return res.status(409).json({ error: 'No se puede borrar: el cliente tiene trabajos registrados.' });
  const { rowCount } = await db.query('DELETE FROM clientes WHERE id=$1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Cliente no encontrado' });
  res.json({ ok: true });
}));

module.exports = router;
