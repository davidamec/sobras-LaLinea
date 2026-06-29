const express = require('express');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const { nombreMaterial, codigoPieza } = require('../costos');

const router = express.Router();

// Progreso de hojas a partir del total de etiquetas (suma de cantidades).
function progreso(etiquetas) {
  const cap = config.getEtiquetasPorHoja();
  const hojas_completas = Math.floor(etiquetas / cap);
  const en_hoja = etiquetas % cap;
  // faltan para completar la hoja en curso. Sesión vacía -> falta una hoja entera.
  const faltan = en_hoja === 0 ? (etiquetas === 0 ? cap : 0) : cap - en_hoja;
  const dims = config.getEtiquetaDims();
  return { etiquetas, etiquetas_por_hoja: cap, hojas_completas, en_hoja, faltan,
    hoja_tamano: dims.tamano, hoja_orientacion: dims.orientacion };
}

// GET / -> lista de sesiones con sus conteos.
router.get('/', async (req, res) => {
  const { rows } = await db.query(
    `SELECT se.*, COALESCE(SUM(so.cantidad),0)::int AS etiquetas, COUNT(so.id)::int AS tablas
       FROM sesiones_ingreso se LEFT JOIN sobras so ON so.sesion_id = se.id
      GROUP BY se.id ORDER BY se.id DESC`);
  res.json(rows.map((s) => ({ ...s, ...progreso(s.etiquetas) })));
});

// POST / -> abre una sesión nueva.
router.post('/', async (req, res) => {
  const nombre = (typeof req.body.nombre === 'string' && req.body.nombre.trim()) ? req.body.nombre.trim().slice(0, 100) : null;
  const { rows } = await db.query(
    'INSERT INTO sesiones_ingreso (nombre) VALUES ($1) RETURNING *', [nombre]);
  res.json({ ...rows[0], ...progreso(0), tablas: 0, sobras: [] });
});

// GET /:id -> sesión con sus sobras y el progreso de hojas.
router.get('/:id', async (req, res) => {
  const { rows: ses } = await db.query('SELECT * FROM sesiones_ingreso WHERE id=$1', [req.params.id]);
  if (!ses[0]) return res.status(404).json({ error: 'Sesión no encontrada' });
  const { rows } = await db.query(
    `SELECT so.*, m.marca AS m_marca FROM sobras so
       LEFT JOIN materiales m ON m.id = so.material_id
      WHERE so.sesion_id = $1 ORDER BY so.id`, [req.params.id]);
  const sobras = rows.map((s) => ({
    id: s.id,
    codigo: codigoPieza('S', s.id, s.color),
    largo: s.largo, ancho: s.ancho, cantidad: s.cantidad, estado: s.estado,
    material_id: s.material_id,
    material_nombre: nombreMaterial({ marca: s.m_marca, color: s.color, grosor: s.grosor }),
    created_at: s.created_at,
  }));
  const etiquetas = sobras.reduce((a, s) => a + Number(s.cantidad), 0);
  res.json({ ...ses[0], sobras, tablas: sobras.length, ...progreso(etiquetas) });
});

router.post('/:id/cerrar', async (req, res) => {
  const { rows } = await db.query(
    `UPDATE sesiones_ingreso SET estado='cerrada', closed_at=now() WHERE id=$1 RETURNING *`, [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Sesión no encontrada' });
  res.json(rows[0]);
});

router.post('/:id/reabrir', async (req, res) => {
  const { rows } = await db.query(
    `UPDATE sesiones_ingreso SET estado='abierta', closed_at=NULL WHERE id=$1 RETURNING *`, [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Sesión no encontrada' });
  res.json(rows[0]);
});

// Borra la sesión (las sobras quedan en el inventario, sin sesión).
router.delete('/:id', async (req, res) => {
  await db.query('UPDATE sobras SET sesion_id=NULL WHERE sesion_id=$1', [req.params.id]);
  const { rowCount } = await db.query('DELETE FROM sesiones_ingreso WHERE id=$1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Sesión no encontrada' });
  res.json({ ok: true });
});

module.exports = router;
