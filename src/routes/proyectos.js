// Proyectos: costo de cada trabajo de un cliente, con varios muebles (pestañas en el editor).
//   Cada mueble: Polyboard (tableros+cantos, un solo valor) + herrajes + eléctricos (del catálogo)
//   + estructuras metálicas (líneas libres) + días de construcción/instalación × tarifa + transporte.
//   Global del proyecto: % de ganancia por rubro, IVA y tarifa por día.
//   Fórmula de totales en costos.totalesMueble / sumarTotales (costos sin IVA → + ganancia → + IVA).
// Precios congelados: al agregar un herraje/eléctrico se copia su precio del catálogo y ya no
// cambia aunque cambie el catálogo (salvo con "actualizar precios"). Igual con la tarifa por día y el IVA.
// El % de ganancia por rubro se toma de Proyectos → Ajustes al crear y luego se edita en el proyecto.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const { proyectosConTotales } = require('../costos');
const { limpiarHtml } = require('../html-seguro');
const { decodificarImagen, guardarImagen, borrarImagen } = require('../imagenes');
const { cotizacionHtml } = require('../cotizacion-html');

const router = express.Router();
// Express 4 no atrapa errores de funciones async: los pasa al manejador JSON de /api.
const ah = (fn) => (req, res, next) => fn(req, res, next).catch(next);
router.param('id', (req, res, next, id) => (/^\d+$/.test(id) ? next() : res.status(400).json({ error: 'Id inválido' })));
router.param('mid', (req, res, next, id) => (/^\d+$/.test(id) ? next() : res.status(400).json({ error: 'Id inválido' })));
router.param('aid', (req, res, next, id) => (/^\d+$/.test(id) ? next() : res.status(400).json({ error: 'Id inválido' })));
router.param('fid', (req, res, next, id) => (/^\d+$/.test(id) ? next() : res.status(400).json({ error: 'Id inválido' })));

// Archivos del despiece: volumen de Docker, NO se sirve como estático (se descargan con sesión).
const DIR_DESPIECES = path.join(__dirname, '..', 'public', 'uploads', 'despieces');
const MAX_ARCHIVO_MB = 10;
function borrarDespiece(archivo) {
  if (!archivo) return;
  try { fs.unlinkSync(path.join(DIR_DESPIECES, path.basename(archivo))); } catch (e) { /* no existía */ }
}
// Fotos del trabajo realizado (Registro de trabajos): mismo criterio, se ven solo con sesión.
const DIR_TRABAJOS = path.join(__dirname, '..', 'public', 'uploads', 'trabajos');
const MAX_FOTOS = 100; // por proyecto
function borrarFotoTrabajo(f) {
  [f.archivo, f.miniatura].filter(Boolean).forEach((a) => {
    try { fs.unlinkSync(path.join(DIR_TRABAJOS, path.basename(a))); } catch (e) { /* no existía */ }
  });
}

// Días de trabajo en pasos de medio día.
const dias = (min) => z.coerce.number().min(min).max(365).refine((v) => Number.isInteger(v * 2));

const itemSchema = z.object({
  id: z.coerce.number().int().positive().nullish(),        // línea ya guardada (precio congelado)
  copia_de: z.coerce.number().int().positive().nullish(),  // línea nueva copiada de otra del proyecto (mueble duplicado)
  tipo: z.enum(['herraje', 'electrico', 'estructura']),
  insumo_id: z.coerce.number().int().positive().nullish(), // herrajes y eléctricos
  descripcion: z.string().max(200).nullish(),              // solo estructuras
  cantidad: z.coerce.number().positive().max(100000),
  precio_unit: z.coerce.number().min(0).nullish(),         // solo estructuras
});

const muebleSchema = z.object({
  id: z.coerce.number().int().positive().nullish(),
  nombre: z.string().trim().min(1).max(120),
  costo_polyboard: z.coerce.number().min(0).default(0),
  polyboard_con_iva: z.boolean().default(true),
  estructuras_con_iva: z.boolean().default(true),
  dias_construccion: dias(0.5),
  dias_instalacion: dias(0),
  transporte: z.coerce.number().min(0).default(0),
  cot_descripcion: z.string().max(20000).nullish(),               // descripción para el cliente (HTML del editor)
  cot_precio: z.coerce.number().min(0).max(100000000).nullish(),  // precio en la cotización, con IVA (null = sugerido)
  items: z.array(itemSchema).max(500).default([]),
});

const proyectoSchema = z.object({
  cliente_id: z.coerce.number().int().positive(),
  nombre: z.string().trim().min(1).max(150),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  notas: z.string().max(2000).nullish(),
  ganancia_pct: z.object(Object.fromEntries(config.RUBROS.map((k) => [k, z.coerce.number().min(0).max(1000)]))).nullish(),
  precio_final: z.coerce.number().min(0).max(100000000).nullish(), // con IVA; null = sin precio negociado
  cotizacion: z.object({
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
    tiempo_entrega: z.string().max(200).nullish(),
    condiciones: z.string().max(20000).nullish(),                 // condiciones de pago (HTML del editor)
  }).nullish(),
  // Control de calidad del despiece (uno por proyecto): { id del punto: 'YYYY-MM-DD' en que se marcó } y observaciones.
  qc: z.object({
    checks: z.record(z.string().regex(/^[a-z0-9_-]{1,40}$/), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
    notas: z.string().max(2000).nullish(),
  }).nullish(),
  muebles: z.array(muebleSchema).min(1).max(50),
});

const MSG = {
  cliente_id: 'Elige un cliente',
  nombre: 'Falta el nombre del proyecto',
  fecha: 'Fecha inválida',
  ganancia_pct: 'Revisa los % de ganancia (0 o más)',
  precio_final: 'El precio final no puede ser negativo',
  cotizacion: 'Revisa los datos de la cotización',
  qc: 'Revisa el control de calidad',
  muebles: 'El proyecto necesita al menos un mueble',
};
const MSG_MUEBLE = {
  nombre: 'falta el nombre del mueble',
  costo_polyboard: 'el valor de Polyboard no puede ser negativo',
  dias_construccion: 'construcción: mínimo medio día, en pasos de 0.5',
  dias_instalacion: 'instalación: en pasos de medio día (0, 0.5, 1…)',
  transporte: 'el transporte no puede ser negativo',
  cot_precio: 'el precio de la cotización no puede ser negativo',
  items: 'revisa las cantidades y precios de las líneas',
};
function msgInvalido(err, body) {
  const path = (err.issues[0] && err.issues[0].path) || [];
  if (path[0] === 'muebles' && typeof path[1] === 'number' && path[2]) {
    const m = (body.muebles || [])[path[1]] || {};
    return 'Mueble «' + (m.nombre || path[1] + 1) + '»: ' + (MSG_MUEBLE[path[2]] || 'datos inválidos');
  }
  return MSG[path[0]] || 'Datos inválidos';
}

// Proyecto con sus muebles y líneas. precio_catalogo = precio actual del insumo (para avisar si cambió).
async function detalle(id) {
  const [p] = await proyectosConTotales('WHERE p.id = $1', [id]);
  if (!p) return null;
  const { rows } = await db.query(
    `SELECT it.*, i.foto, i.precio AS precio_catalogo
       FROM proyecto_items it LEFT JOIN insumos i ON i.id = it.insumo_id
      WHERE it.proyecto_id = $1 ORDER BY it.orden, it.id`, [id]);
  const { rows: archivos } = await db.query(
    'SELECT id, nombre, tamano, created_at FROM proyecto_archivos WHERE proyecto_id=$1 ORDER BY created_at, id', [id]);
  return { ...p, items: rows, archivos };
}

// Arma las líneas a guardar (de todos los muebles).
//  - Herraje/eléctrico ya guardado (trae id): conserva nombre, marca, unidad y precio; solo cambia la cantidad.
//  - Copia de una línea guardada (copia_de, al duplicar un mueble): copia sus valores congelados.
//  - Herraje/eléctrico nuevo: copia nombre, marca, unidad y precio actuales del catálogo.
//  - Estructura metálica: descripción y precio libres.
// Solo se aceptan ids de líneas de ESTE proyecto.
async function resolverItems(client, proyectoId, items) {
  const previas = {};
  if (proyectoId) {
    const { rows } = await client.query('SELECT * FROM proyecto_items WHERE proyecto_id=$1', [proyectoId]);
    rows.forEach((r) => { previas[r.id] = r; });
  }
  const congelada = (it) => (it.id && previas[it.id]) || (it.copia_de && previas[it.copia_de]) || null;
  const nuevos = items.filter((it) => it.tipo !== 'estructura' && !congelada(it));
  const catalogo = {};
  if (nuevos.length) {
    const ids = nuevos.map((it) => it.insumo_id).filter(Boolean);
    const { rows } = await client.query('SELECT * FROM insumos WHERE id = ANY($1::int[])', [ids]);
    rows.forEach((r) => { catalogo[r.id] = r; });
  }
  const out = [];
  for (const it of items) {
    const id = (it.id && previas[it.id]) ? it.id : null;
    if (it.tipo === 'estructura') {
      const descripcion = (it.descripcion || '').trim();
      if (!descripcion) return { error: 'Falta la descripción de una estructura metálica' };
      out.push({ id, mueble: it.mueble, tipo: 'estructura', insumo_id: null, descripcion, marca: null, unidad: null,
        cantidad: it.cantidad, precio_unit: it.precio_unit || 0 });
      continue;
    }
    const prev = congelada(it);
    if (prev && prev.tipo === it.tipo) {
      out.push({ id: it.id && previas[it.id] ? prev.id : null, mueble: it.mueble, tipo: prev.tipo, insumo_id: prev.insumo_id,
        descripcion: prev.descripcion, marca: prev.marca, unidad: prev.unidad, cantidad: it.cantidad, precio_unit: prev.precio_unit });
      continue;
    }
    const ins = catalogo[it.insumo_id];
    if (!ins || ins.tipo !== it.tipo) return { error: 'Un herraje o eléctrico ya no existe en el catálogo' };
    out.push({ id: null, mueble: it.mueble, tipo: ins.tipo, insumo_id: ins.id, descripcion: ins.nombre, marca: ins.marca,
      unidad: ins.unidad, cantidad: it.cantidad, precio_unit: ins.precio });
  }
  return { items: out };
}

// Crea (id = null) o actualiza un proyecto con todos sus muebles y líneas, en una transacción.
async function guardar(req, res, id) {
  const p = proyectoSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: msgInvalido(p.error, req.body || {}) });
  const d = p.data;
  const client = await db.pool.connect();
  let proyectoId = id;
  let fotosQuitadas = []; // fotos de cotización de los muebles quitados (se borran tras el COMMIT)
  try {
    await client.query('BEGIN');
    // Líneas de todos los muebles, recordando a qué mueble (índice) pertenece cada una.
    const r = await resolverItems(client, id, d.muebles.flatMap((m, i) => m.items.map((it) => ({ ...it, mueble: i }))));
    if (r.error) { await client.query('ROLLBACK'); return res.status(400).json({ error: r.error }); }

    const campos = [d.cliente_id, d.nombre, d.fecha || null, (d.notas || '').trim() || null];
    const cot = d.cotizacion; // sin "cotizacion" en el cuerpo, se conservan sus textos
    const cotVals = [!!cot, cot ? cot.fecha || null : null, cot ? (cot.tiempo_entrega || '').trim() || null : null,
      cot ? limpiarHtml(cot.condiciones) || null : null];
    const qc = d.qc; // sin "qc" en el cuerpo, se conserva el control de calidad
    const qcVals = [!!qc, qc ? JSON.stringify(qc.checks) : null, qc ? (qc.notas || '').trim() || null : null];
    if (id) {
      // Sin ganancia_pct en el cuerpo se conservan los % del proyecto; sin precio_final, el precio guardado
      // (precio_final: null lo borra).
      const { rowCount } = await client.query(
        `UPDATE proyectos SET cliente_id=$1, nombre=$2, fecha=COALESCE($3::date, fecha), notas=$4,
           ganancia_pct=COALESCE($5::jsonb, ganancia_pct),
           precio_final=CASE WHEN $6::boolean THEN $7::numeric ELSE precio_final END,
           cot_fecha=CASE WHEN $8::boolean THEN $9::date ELSE cot_fecha END,
           cot_tiempo_entrega=CASE WHEN $8::boolean THEN $10 ELSE cot_tiempo_entrega END,
           cot_condiciones=CASE WHEN $8::boolean THEN $11 ELSE cot_condiciones END,
           qc_checks=CASE WHEN $12::boolean THEN $13::jsonb ELSE qc_checks END,
           qc_notas=CASE WHEN $12::boolean THEN $14 ELSE qc_notas END, updated_at=now()
         WHERE id=$15`, [...campos, d.ganancia_pct ? JSON.stringify(d.ganancia_pct) : null,
        d.precio_final !== undefined, d.precio_final ?? null, ...cotVals, ...qcVals, id]);
      if (!rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Proyecto no encontrado' }); }
    } else {
      // Tarifa e IVA se congelan con los valores de Ajustes; la ganancia, la enviada o la de Ajustes.
      const { rows } = await client.query(
        `INSERT INTO proyectos (cliente_id, nombre, fecha, notas, ganancia_pct, tarifa_dia, iva_pct, precio_final,
           cot_fecha, cot_tiempo_entrega, cot_condiciones, qc_checks, qc_notas)
         VALUES ($1,$2,COALESCE($3::date, CURRENT_DATE),$4,$5,$6,$7,$8,$9,$10,$11,COALESCE($12::jsonb, '{}'::jsonb),$13) RETURNING id`,
        [...campos, JSON.stringify(d.ganancia_pct || config.getGananciaPct()), config.getTarifaDia(), config.getIvaPct(),
          d.precio_final ?? null, ...cotVals.slice(1), ...qcVals.slice(1)]);
      proyectoId = rows[0].id;
    }

    // Muebles: los que siguen conservan su id; los quitados se borran (con sus líneas, por cascada).
    const { rows: prevMuebles } = await client.query('SELECT id FROM proyecto_muebles WHERE proyecto_id=$1', [proyectoId]);
    const prevIds = new Set(prevMuebles.map((m) => m.id));
    const muebleIds = [];
    for (let i = 0; i < d.muebles.length; i++) {
      const m = d.muebles[i];
      const vals = [m.nombre, i, m.costo_polyboard, m.polyboard_con_iva, m.estructuras_con_iva,
        m.dias_construccion, m.dias_instalacion, m.transporte, limpiarHtml(m.cot_descripcion) || null, m.cot_precio ?? null];
      if (m.id && prevIds.has(m.id)) {
        await client.query(
          `UPDATE proyecto_muebles SET nombre=$1, orden=$2, costo_polyboard=$3, polyboard_con_iva=$4, estructuras_con_iva=$5,
             dias_construccion=$6, dias_instalacion=$7, transporte=$8, cot_descripcion=$9, cot_precio=$10 WHERE id=$11`, [...vals, m.id]);
        muebleIds.push(m.id);
      } else {
        const { rows } = await client.query(
          `INSERT INTO proyecto_muebles (nombre, orden, costo_polyboard, polyboard_con_iva, estructuras_con_iva,
             dias_construccion, dias_instalacion, transporte, cot_descripcion, cot_precio, proyecto_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`, [...vals, proyectoId]);
        muebleIds.push(rows[0].id);
      }
    }
    const { rows: quitados } = await client.query(
      'DELETE FROM proyecto_muebles WHERE proyecto_id=$1 AND NOT (id = ANY($2::int[])) RETURNING cot_foto',
      [proyectoId, muebleIds]);
    fotosQuitadas = quitados.map((m) => m.cot_foto).filter(Boolean);

    // Líneas: las que siguen conservan su id (y su precio congelado); las quitadas se borran.
    const conservar = r.items.filter((it) => it.id).map((it) => it.id);
    await client.query('DELETE FROM proyecto_items WHERE proyecto_id=$1 AND NOT (id = ANY($2::int[]))',
      [proyectoId, conservar]);
    for (let i = 0; i < r.items.length; i++) {
      const it = r.items[i];
      const vals = [it.tipo, it.insumo_id, it.descripcion, it.marca, it.unidad, it.cantidad, it.precio_unit, i, muebleIds[it.mueble]];
      if (it.id) {
        await client.query(
          `UPDATE proyecto_items SET tipo=$1, insumo_id=$2, descripcion=$3, marca=$4, unidad=$5, cantidad=$6,
             precio_unit=$7, orden=$8, mueble_id=$9 WHERE id=$10`, [...vals, it.id]);
      } else {
        await client.query(
          `INSERT INTO proyecto_items (tipo, insumo_id, descripcion, marca, unidad, cantidad, precio_unit, orden, mueble_id, proyecto_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [...vals, proyectoId]);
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
  fotosQuitadas.forEach((f) => borrarImagen('cotizaciones', f));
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
  const { rows: fotos } = await db.query('SELECT cot_foto FROM proyecto_muebles WHERE proyecto_id=$1 AND cot_foto IS NOT NULL', [req.params.id]);
  const { rows: archivos } = await db.query('SELECT archivo FROM proyecto_archivos WHERE proyecto_id=$1', [req.params.id]);
  const { rows: fotosTrabajo } = await db.query('SELECT archivo, miniatura FROM proyecto_fotos WHERE proyecto_id=$1', [req.params.id]);
  const { rowCount } = await db.query('DELETE FROM proyectos WHERE id=$1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Proyecto no encontrado' });
  fotos.forEach((f) => borrarImagen('cotizaciones', f.cot_foto));
  archivos.forEach((a) => borrarDespiece(a.archivo));
  fotosTrabajo.forEach(borrarFotoTrabajo);
  res.json({ ok: true });
}));

// ---- Cotización ----
// Asigna el número de cotización (la primera vez que se imprime) y la fecha si no tiene.
router.post('/:id/cotizacion/numero', ah(async (req, res) => {
  const { rows } = await db.query(
    `UPDATE proyectos SET cot_numero = COALESCE(cot_numero, nextval('cot_numero_seq')),
       cot_fecha = COALESCE(cot_fecha, CURRENT_DATE)
     WHERE id=$1 RETURNING cot_numero, to_char(cot_fecha, 'YYYY-MM-DD') AS cot_fecha`, [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Proyecto no encontrado' });
  res.json(rows[0]);
}));

// Vista imprimible para el cliente (HTML).
router.get('/:id/cotizacion/imprimir', ah(async (req, res) => {
  const p = await detalle(req.params.id);
  if (!p) return res.status(404).send('Proyecto no encontrado');
  const { rows } = await db.query('SELECT * FROM clientes WHERE id=$1', [p.cliente_id]);
  res.type('html').send(cotizacionHtml(p, rows[0] || { nombre: p.cliente_nombre }));
}));

// Foto de un mueble para la cotización (una por mueble).
router.post('/muebles/:mid/foto', ah(async (req, res) => {
  const { rows } = await db.query('SELECT cot_foto FROM proyecto_muebles WHERE id=$1', [req.params.mid]);
  if (!rows[0]) return res.status(404).json({ error: 'Mueble no encontrado' });
  const r = guardarImagen(req.body.foto, 'cotizaciones', 'mueble_' + req.params.mid, 900);
  if (r.error) return res.status(400).json({ error: r.error });
  borrarImagen('cotizaciones', rows[0].cot_foto);
  await db.query('UPDATE proyecto_muebles SET cot_foto=$1 WHERE id=$2', [r.archivo, req.params.mid]);
  res.json({ foto: r.archivo });
}));
router.delete('/muebles/:mid/foto', ah(async (req, res) => {
  const { rows } = await db.query('SELECT cot_foto FROM proyecto_muebles WHERE id=$1', [req.params.mid]);
  if (!rows[0]) return res.status(404).json({ error: 'Mueble no encontrado' });
  borrarImagen('cotizaciones', rows[0].cot_foto);
  await db.query('UPDATE proyecto_muebles SET cot_foto=NULL WHERE id=$1', [req.params.mid]);
  res.json({ ok: true });
}));

// ---- Archivos del despiece (respaldo), del proyecto ----
// POST /api/proyectos/:id/archivos?nombre=… — el cuerpo es el archivo tal cual (application/octet-stream).
router.post('/:id/archivos', express.raw({ type: 'application/octet-stream', limit: MAX_ARCHIVO_MB + 'mb' }), ah(async (req, res) => {
  const nombre = String(req.query.nombre || '').replace(/[\\/\u0000-\u001f]/g, '').trim().slice(0, 200);
  if (!nombre) return res.status(400).json({ error: 'Falta el nombre del archivo' });
  if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'El archivo está vacío' });
  const { rowCount } = await db.query('SELECT 1 FROM proyectos WHERE id=$1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Proyecto no encontrado (guárdalo primero)' });
  const ext = (path.extname(nombre).toLowerCase().match(/^\.[a-z0-9]{1,8}$/) || [''])[0];
  const archivo = `proyecto_${req.params.id}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
  fs.mkdirSync(DIR_DESPIECES, { recursive: true });
  fs.writeFileSync(path.join(DIR_DESPIECES, archivo), req.body);
  const { rows: a } = await db.query(
    `INSERT INTO proyecto_archivos (proyecto_id, nombre, archivo, tamano) VALUES ($1,$2,$3,$4)
     RETURNING id, nombre, tamano, created_at`, [req.params.id, nombre, archivo, req.body.length]);
  res.json(a[0]);
}));
router.get('/archivos/:aid', ah(async (req, res) => {
  const { rows } = await db.query('SELECT nombre, archivo FROM proyecto_archivos WHERE id=$1', [req.params.aid]);
  if (!rows[0]) return res.status(404).json({ error: 'Archivo no encontrado' });
  res.download(path.join(DIR_DESPIECES, path.basename(rows[0].archivo)), rows[0].nombre, (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'El archivo ya no está en el servidor' });
  });
}));
router.delete('/archivos/:aid', ah(async (req, res) => {
  const { rows } = await db.query('DELETE FROM proyecto_archivos WHERE id=$1 RETURNING archivo', [req.params.aid]);
  if (!rows[0]) return res.status(404).json({ error: 'Archivo no encontrado' });
  borrarDespiece(rows[0].archivo);
  res.json({ ok: true });
}));

// ---- Registro de trabajos: culminado y cobrado (fecha de cobro), notas y fotos del trabajo realizado ----
// Se guarda al momento (no con el botón "Guardar" del editor), solo los campos enviados.
const registroSchema = z.object({
  cobrado_fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), // null = no cobrado
  registro_notas: z.string().max(5000).nullable().optional(),
});
router.put('/:id/registro', ah(async (req, res) => {
  const p = registroSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Revisa la fecha de cobro o las notas' });
  const d = p.data;
  const { rows } = await db.query(
    `UPDATE proyectos SET
       cobrado_fecha = CASE WHEN $2::boolean THEN $3::date ELSE cobrado_fecha END,
       registro_notas = CASE WHEN $4::boolean THEN $5 ELSE registro_notas END
     WHERE id=$1 RETURNING to_char(cobrado_fecha, 'YYYY-MM-DD') AS cobrado_fecha, registro_notas`,
    [req.params.id, d.cobrado_fecha !== undefined, d.cobrado_fecha ?? null,
      d.registro_notas !== undefined, (d.registro_notas || '').trim() || null]);
  if (!rows[0]) return res.status(404).json({ error: 'Proyecto no encontrado' });
  res.json(rows[0]);
}));
// POST /api/proyectos/:id/fotos { foto, mini } — data URLs JPEG/PNG (el navegador ya las reduce).
router.post('/:id/fotos', ah(async (req, res) => {
  const foto = decodificarImagen(req.body && req.body.foto, 1500);
  if (foto.error) return res.status(400).json({ error: foto.error });
  const mini = req.body && req.body.mini ? decodificarImagen(req.body.mini, 200) : null;
  const { rows: cuenta } = await db.query(
    'SELECT (SELECT COUNT(*) FROM proyecto_fotos WHERE proyecto_id=$1)::int AS n, EXISTS(SELECT 1 FROM proyectos WHERE id=$1) AS existe',
    [req.params.id]);
  if (!cuenta[0].existe) return res.status(404).json({ error: 'Proyecto no encontrado (guárdalo primero)' });
  if (cuenta[0].n >= MAX_FOTOS) return res.status(400).json({ error: 'Máximo ' + MAX_FOTOS + ' fotos por proyecto' });
  const base = `trabajo_${req.params.id}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const archivo = base + '.' + foto.ext;
  const miniatura = mini && !mini.error ? base + '_mini.' + mini.ext : null;
  fs.mkdirSync(DIR_TRABAJOS, { recursive: true });
  fs.writeFileSync(path.join(DIR_TRABAJOS, archivo), foto.buf);
  if (miniatura) fs.writeFileSync(path.join(DIR_TRABAJOS, miniatura), mini.buf);
  const { rows } = await db.query(
    'INSERT INTO proyecto_fotos (proyecto_id, archivo, miniatura) VALUES ($1,$2,$3) RETURNING id', [req.params.id, archivo, miniatura]);
  res.json({ id: rows[0].id });
}));
// GET /api/proyectos/fotos/:fid[?mini=1] — la imagen (solo con sesión; no cambia, se puede cachear).
router.get('/fotos/:fid', ah(async (req, res) => {
  const { rows } = await db.query('SELECT archivo, miniatura FROM proyecto_fotos WHERE id=$1', [req.params.fid]);
  if (!rows[0]) return res.status(404).json({ error: 'Foto no encontrada' });
  const archivo = path.basename((req.query.mini && rows[0].miniatura) || rows[0].archivo);
  res.set('Cache-Control', 'private, max-age=604800');
  res.sendFile(archivo, { root: DIR_TRABAJOS }, (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'La foto ya no está en el servidor' });
  });
}));
router.delete('/fotos/:fid', ah(async (req, res) => {
  const { rows } = await db.query('DELETE FROM proyecto_fotos WHERE id=$1 RETURNING archivo, miniatura', [req.params.fid]);
  if (!rows[0]) return res.status(404).json({ error: 'Foto no encontrada' });
  borrarFotoTrabajo(rows[0]);
  res.json({ ok: true });
}));

module.exports = router;
