// Proyectos: costo de insumos de cada trabajo de un cliente, ganancia por rubro e IVA.
//   Polyboard (tableros+cantos, un solo valor) + herrajes + eléctricos (del catálogo)
//   + estructuras metálicas (líneas libres) + días de construcción/instalación × tarifa + transporte.
//   Fórmula de totales en costos.totalesProyecto (costos sin IVA → + ganancia por rubro → + IVA).
// Precios congelados: al agregar un herraje/eléctrico se copia su precio del catálogo y ya no
// cambia aunque cambie el catálogo (salvo con "actualizar precios"). Igual con la tarifa por día y el IVA.
// El % de ganancia por rubro se toma de Proyectos → Ajustes al crear y luego se edita en el proyecto.
const express = require('express');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const { proyectosConTotales } = require('../costos');

const router = express.Router();
// Express 4 no atrapa errores de funciones async: los pasa al manejador JSON de /api.
const ah = (fn) => (req, res, next) => fn(req, res, next).catch(next);
router.param('id', (req, res, next, id) => (/^\d+$/.test(id) ? next() : res.status(400).json({ error: 'Id inválido' })));

// Días de trabajo en pasos de medio día.
const dias = (min) => z.coerce.number().min(min).max(365).refine((v) => Number.isInteger(v * 2));

const itemSchema = z.object({
  id: z.coerce.number().int().positive().nullish(),        // línea ya guardada (precio congelado)
  tipo: z.enum(['herraje', 'electrico', 'estructura']),
  insumo_id: z.coerce.number().int().positive().nullish(), // herrajes y eléctricos
  descripcion: z.string().max(200).nullish(),              // solo estructuras
  cantidad: z.coerce.number().positive().max(100000),
  precio_unit: z.coerce.number().min(0).nullish(),         // solo estructuras
});

const proyectoSchema = z.object({
  cliente_id: z.coerce.number().int().positive(),
  nombre: z.string().trim().min(1).max(150),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  notas: z.string().max(2000).nullish(),
  costo_polyboard: z.coerce.number().min(0).default(0),
  dias_construccion: dias(0.5),
  dias_instalacion: dias(0),
  transporte: z.coerce.number().min(0).default(0),
  polyboard_con_iva: z.boolean().default(true),
  estructuras_con_iva: z.boolean().default(true),
  ganancia_pct: z.object(Object.fromEntries(config.RUBROS.map((k) => [k, z.coerce.number().min(0).max(1000)]))).nullish(),
  items: z.array(itemSchema).max(500).default([]),
});

const MSG = {
  cliente_id: 'Elige un cliente',
  nombre: 'Falta el nombre del proyecto',
  fecha: 'Fecha inválida',
  costo_polyboard: 'El valor de Polyboard no puede ser negativo',
  dias_construccion: 'Construcción: mínimo medio día, en pasos de 0.5',
  dias_instalacion: 'Instalación: en pasos de medio día (0, 0.5, 1…)',
  transporte: 'El transporte no puede ser negativo',
  ganancia_pct: 'Revisa los % de ganancia (0 o más)',
  items: 'Revisa las cantidades y precios de las líneas',
};
const msgInvalido = (err) => MSG[err.issues[0] && err.issues[0].path[0]] || 'Datos inválidos';

// Proyecto con sus líneas. precio_catalogo = precio actual del insumo (para avisar si cambió).
async function detalle(id) {
  const [p] = await proyectosConTotales('WHERE p.id = $1', [id]);
  if (!p) return null;
  const { rows } = await db.query(
    `SELECT it.*, i.foto, i.precio AS precio_catalogo
       FROM proyecto_items it LEFT JOIN insumos i ON i.id = it.insumo_id
      WHERE it.proyecto_id = $1 ORDER BY it.orden, it.id`, [id]);
  return { ...p, items: rows };
}

// Arma las líneas a guardar.
//  - Herraje/eléctrico ya guardado (trae id): conserva nombre, marca, unidad y precio; solo cambia la cantidad.
//  - Herraje/eléctrico nuevo: copia nombre, marca, unidad y precio actuales del catálogo.
//  - Estructura metálica: descripción y precio libres.
async function resolverItems(client, proyectoId, items) {
  const previas = {};
  if (proyectoId) {
    const { rows } = await client.query('SELECT * FROM proyecto_items WHERE proyecto_id=$1', [proyectoId]);
    rows.forEach((r) => { previas[r.id] = r; });
  }
  const nuevos = items.filter((it) => it.tipo !== 'estructura' && !(it.id && previas[it.id]));
  const catalogo = {};
  if (nuevos.length) {
    const ids = nuevos.map((it) => it.insumo_id).filter(Boolean);
    const { rows } = await client.query('SELECT * FROM insumos WHERE id = ANY($1::int[])', [ids]);
    rows.forEach((r) => { catalogo[r.id] = r; });
  }
  const out = [];
  for (const it of items) {
    if (it.tipo === 'estructura') {
      const descripcion = (it.descripcion || '').trim();
      if (!descripcion) return { error: 'Falta la descripción de una estructura metálica' };
      out.push({ id: (it.id && previas[it.id]) ? it.id : null, tipo: 'estructura', insumo_id: null,
        descripcion, marca: null, unidad: null, cantidad: it.cantidad, precio_unit: it.precio_unit || 0 });
      continue;
    }
    const prev = it.id && previas[it.id];
    if (prev && prev.tipo === it.tipo) {
      out.push({ id: prev.id, tipo: prev.tipo, insumo_id: prev.insumo_id, descripcion: prev.descripcion,
        marca: prev.marca, unidad: prev.unidad, cantidad: it.cantidad, precio_unit: prev.precio_unit });
      continue;
    }
    const ins = catalogo[it.insumo_id];
    if (!ins || ins.tipo !== it.tipo) return { error: 'Un herraje o eléctrico ya no existe en el catálogo' };
    out.push({ id: null, tipo: ins.tipo, insumo_id: ins.id, descripcion: ins.nombre, marca: ins.marca,
      unidad: ins.unidad, cantidad: it.cantidad, precio_unit: ins.precio });
  }
  return { items: out };
}

// Crea (id = null) o actualiza un proyecto con todas sus líneas, en una transacción.
async function guardar(req, res, id) {
  const p = proyectoSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: msgInvalido(p.error) });
  const d = p.data;
  const client = await db.pool.connect();
  let proyectoId = id;
  try {
    await client.query('BEGIN');
    const r = await resolverItems(client, id, d.items);
    if (r.error) { await client.query('ROLLBACK'); return res.status(400).json({ error: r.error }); }
    const campos = [d.cliente_id, d.nombre, d.fecha || null, (d.notas || '').trim() || null,
      d.costo_polyboard, d.dias_construccion, d.dias_instalacion, d.transporte,
      d.polyboard_con_iva, d.estructuras_con_iva];
    if (id) {
      // Sin ganancia_pct en el cuerpo, se conservan los % del proyecto.
      const { rowCount } = await client.query(
        `UPDATE proyectos SET cliente_id=$1, nombre=$2, fecha=COALESCE($3::date, fecha), notas=$4,
           costo_polyboard=$5, dias_construccion=$6, dias_instalacion=$7, transporte=$8,
           polyboard_con_iva=$9, estructuras_con_iva=$10, ganancia_pct=COALESCE($11::jsonb, ganancia_pct),
           updated_at=now()
         WHERE id=$12`, [...campos, d.ganancia_pct ? JSON.stringify(d.ganancia_pct) : null, id]);
      if (!rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Proyecto no encontrado' }); }
    } else {
      // Tarifa e IVA se congelan con los valores de Ajustes; la ganancia, la enviada o la de Ajustes.
      const { rows } = await client.query(
        `INSERT INTO proyectos (cliente_id, nombre, fecha, notas, costo_polyboard, dias_construccion,
           dias_instalacion, transporte, polyboard_con_iva, estructuras_con_iva, ganancia_pct, tarifa_dia, iva_pct)
         VALUES ($1,$2,COALESCE($3::date, CURRENT_DATE),$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [...campos, JSON.stringify(d.ganancia_pct || config.getGananciaPct()), config.getTarifaDia(), config.getIvaPct()]);
      proyectoId = rows[0].id;
    }
    // Las líneas que siguen conservan su id (y su precio congelado); las quitadas se borran.
    const conservar = r.items.filter((it) => it.id).map((it) => it.id);
    await client.query('DELETE FROM proyecto_items WHERE proyecto_id=$1 AND NOT (id = ANY($2::int[]))',
      [proyectoId, conservar]);
    for (let i = 0; i < r.items.length; i++) {
      const it = r.items[i];
      const vals = [it.tipo, it.insumo_id, it.descripcion, it.marca, it.unidad, it.cantidad, it.precio_unit, i];
      if (it.id) {
        await client.query(
          `UPDATE proyecto_items SET tipo=$1, insumo_id=$2, descripcion=$3, marca=$4, unidad=$5, cantidad=$6,
             precio_unit=$7, orden=$8 WHERE id=$9`, [...vals, it.id]);
      } else {
        await client.query(
          `INSERT INTO proyecto_items (tipo, insumo_id, descripcion, marca, unidad, cantidad, precio_unit, orden, proyecto_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [...vals, proyectoId]);
      }
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    if (e.code === '23503') return res.status(400).json({ error: 'El cliente no existe' });
    if (e.code === '22007' || e.code === '22008') return res.status(400).json({ error: 'Fecha inválida' });
    throw e;
  } finally {
    client.release();
  }
  res.json(await detalle(proyectoId));
}

// GET /api/proyectos?cliente_id=N
router.get('/', ah(async (req, res) => {
  const cid = parseInt(req.query.cliente_id, 10);
  res.json(cid > 0 ? await proyectosConTotales('WHERE p.cliente_id = $1', [cid]) : await proyectosConTotales());
}));

router.get('/:id', ah(async (req, res) => {
  const p = await detalle(req.params.id);
  if (!p) return res.status(404).json({ error: 'Proyecto no encontrado' });
  res.json(p);
}));

router.post('/', ah((req, res) => guardar(req, res, null)));
router.put('/:id', ah((req, res) => guardar(req, res, Number(req.params.id))));

// Trae al proyecto los precios actuales del catálogo, la tarifa por día y el IVA de Ajustes.
// Los % de ganancia NO se tocan: son decisión de cada proyecto.
router.post('/:id/actualizar-precios', ah(async (req, res) => {
  const { rowCount } = await db.query(
    'UPDATE proyectos SET tarifa_dia=$2, iva_pct=$3, updated_at=now() WHERE id=$1',
    [req.params.id, config.getTarifaDia(), config.getIvaPct()]);
  if (!rowCount) return res.status(404).json({ error: 'Proyecto no encontrado' });
  await db.query(
    `UPDATE proyecto_items it SET descripcion=i.nombre, marca=i.marca, unidad=i.unidad, precio_unit=i.precio
       FROM insumos i WHERE it.insumo_id = i.id AND it.proyecto_id = $1`, [req.params.id]);
  res.json(await detalle(req.params.id));
}));

router.delete('/:id', ah(async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM proyectos WHERE id=$1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Proyecto no encontrado' });
  res.json({ ok: true });
}));

module.exports = router;
