const express = require('express');
const { z } = require('zod');
const db = require('../db');
const { mapaMateriales, nombreMaterial, costoArea, utilRefilado, codigoPieza } = require('../costos');

const router = express.Router();

const sobraSchema = z.object({
  material_id: z.coerce.number().int().positive(),
  largo: z.coerce.number().positive(),
  ancho: z.coerce.number().positive(),
  cantidad: z.coerce.number().int().positive().default(1),
  estado: z.enum(['disponible', 'bloqueada', 'reservada', 'utilizada']).default('disponible'),
  motivo: z.string().max(200).nullish(),
  por_refilar: z.coerce.boolean().default(false),
  refilar_izq: z.coerce.number().min(0).default(0),
  refilar_der: z.coerce.number().min(0).default(0),
  refilar_sup: z.coerce.number().min(0).default(0),
  refilar_inf: z.coerce.number().min(0).default(0),
  nota_estado: z.string().max(300).nullish(),
  ubicacion: z.string().max(120).nullish(),
  notas: z.string().max(500).nullish(),
  sesion_id: z.coerce.number().int().positive().nullish(),
});

// Añade medida útil (refilado) y costo (por m² del material).
function enriquecer(s, mat) {
  const { largo_util, ancho_util } = utilRefilado(s);
  const costoUnit = costoArea(s.largo, s.ancho, mat);
  return {
    ...s,
    codigo: codigoPieza('S', s.id, s.color),
    largo_util,
    ancho_util,
    material_nombre: nombreMaterial(mat),
    marca: mat ? mat.marca : null,
    precio_m2: mat ? mat.precio_m2 : null,
    costo_unit: costoUnit,
    costo_total: costoUnit != null ? Math.round(costoUnit * s.cantidad * 100) / 100 : null,
  };
}

async function materialDe(id) {
  const { rows } = await db.query('SELECT * FROM materiales WHERE id=$1', [id]);
  return rows[0] || null;
}

router.get('/', async (req, res) => {
  const cond = [], val = [];
  if (req.query.material_id) { val.push(parseInt(req.query.material_id, 10)); cond.push(`material_id = $${val.length}`); }
  if (req.query.estado) { val.push(req.query.estado); cond.push(`estado = $${val.length}`); }
  if (req.query.sesion_id) { val.push(parseInt(req.query.sesion_id, 10)); cond.push(`sesion_id = $${val.length}`); }
  // Filtros avanzados
  if (req.query.codigo) { val.push('%' + req.query.codigo.toUpperCase() + '%'); cond.push(`UPPER(color) || id LIKE $${val.length}`); }
  if (req.query.color) { val.push('%' + req.query.color.toLowerCase() + '%'); cond.push(`LOWER(color) LIKE $${val.length}`); }
  if (req.query.largo_min) { val.push(parseFloat(req.query.largo_min)); cond.push(`largo >= $${val.length}`); }
  if (req.query.largo_max) { val.push(parseFloat(req.query.largo_max)); cond.push(`largo <= $${val.length}`); }
  if (req.query.ancho_min) { val.push(parseFloat(req.query.ancho_min)); cond.push(`ancho >= $${val.length}`); }
  if (req.query.ancho_max) { val.push(parseFloat(req.query.ancho_max)); cond.push(`ancho <= $${val.length}`); }
  const where = cond.length ? 'WHERE ' + cond.join(' AND ') : '';
  const { rows } = await db.query(`SELECT * FROM sobras ${where} ORDER BY id DESC`, val);
  const mats = await mapaMateriales();
  res.json(rows.map((s) => enriquecer(s, mats[s.material_id])));
});

router.get('/:id', async (req, res) => {
  const { rows } = await db.query('SELECT * FROM sobras WHERE id=$1', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Sobra no encontrada' });
  res.json(enriquecer(rows[0], await materialDe(rows[0].material_id)));
});

router.post('/', async (req, res) => {
  const p = sobraSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos', detalle: p.error.issues });
  const d = p.data;
  const mat = await materialDe(d.material_id);
  if (!mat) return res.status(400).json({ error: 'Material inexistente' });
  const { rows } = await db.query(
    `INSERT INTO sobras (material_id,color,grosor,largo,ancho,cantidad,estado,motivo,por_refilar,
       refilar_izq,refilar_der,refilar_sup,refilar_inf,nota_estado,ubicacion,notas,sesion_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING *`,
    [mat.id, mat.color, mat.grosor, d.largo, d.ancho, d.cantidad, d.estado, d.motivo || null,
     d.por_refilar, d.refilar_izq, d.refilar_der, d.refilar_sup, d.refilar_inf,
     d.nota_estado || null, d.ubicacion || null, d.notas || null, d.sesion_id || null]);
  res.json(enriquecer(rows[0], mat));
});

router.put('/:id', async (req, res) => {
  const p = sobraSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const d = p.data;
  const mat = await materialDe(d.material_id);
  if (!mat) return res.status(400).json({ error: 'Material inexistente' });
  const { rows } = await db.query(
    `UPDATE sobras SET material_id=$1,color=$2,grosor=$3,largo=$4,ancho=$5,cantidad=$6,estado=$7,motivo=$8,
       por_refilar=$9,refilar_izq=$10,refilar_der=$11,refilar_sup=$12,refilar_inf=$13,
       nota_estado=$14,ubicacion=$15,notas=$16 WHERE id=$17 RETURNING *`,
    [mat.id, mat.color, mat.grosor, d.largo, d.ancho, d.cantidad, d.estado, d.motivo || null,
     d.por_refilar, d.refilar_izq, d.refilar_der, d.refilar_sup, d.refilar_inf,
     d.nota_estado || null, d.ubicacion || null, d.notas || null, req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Sobra no encontrada' });
  res.json(enriquecer(rows[0], mat));
});

// Actualización parcial (solo los campos enviados). Útil para editar inline en la sesión.
const patchSchema = z.object({
  largo: z.coerce.number().positive().optional(),
  ancho: z.coerce.number().positive().optional(),
  cantidad: z.coerce.number().int().positive().optional(),
  estado: z.enum(['disponible', 'bloqueada', 'reservada', 'utilizada']).optional(),
  material_id: z.coerce.number().int().positive().optional(),
});
router.patch('/:id', async (req, res) => {
  const p = patchSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const campos = [], val = [];
  for (const k of ['largo', 'ancho', 'cantidad', 'estado']) {
    if (p.data[k] != null) { val.push(p.data[k]); campos.push(`${k}=$${val.length}`); }
  }
  // Cambio de material: actualiza material_id y el color/grosor denormalizados.
  if (p.data.material_id != null) {
    const mat = await materialDe(p.data.material_id);
    if (!mat) return res.status(400).json({ error: 'Material inexistente' });
    val.push(mat.id); campos.push(`material_id=$${val.length}`);
    val.push(mat.color); campos.push(`color=$${val.length}`);
    val.push(mat.grosor); campos.push(`grosor=$${val.length}`);
  }
  if (!campos.length) return res.status(400).json({ error: 'Nada que actualizar' });
  val.push(req.params.id);
  const { rows } = await db.query(`UPDATE sobras SET ${campos.join(', ')} WHERE id=$${val.length} RETURNING *`, val);
  if (!rows[0]) return res.status(404).json({ error: 'Sobra no encontrada' });
  res.json(enriquecer(rows[0], await materialDe(rows[0].material_id)));
});

// Registrar uso: cambia el estado de una sobra (reservar, marcar utilizada o liberar).
// Si la sobra tiene cantidad > 1 y se indica una cantidad menor, se separa: la fila original queda con
// el resto y se crea una fila nueva (mismo material, medidas y datos) con esa cantidad y el nuevo estado.
const usoSchema = z.object({
  estado: z.enum(['disponible', 'reservada', 'utilizada']),
  cantidad: z.coerce.number().int().positive().optional(),
});
router.post('/:id/uso', async (req, res) => {
  const p = usoSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Datos inválidos' });
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM sobras WHERE id=$1 FOR UPDATE', [req.params.id]);
    const s = rows[0];
    if (!s) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Sobra no encontrada' }); }
    const n = Math.min(p.data.cantidad || s.cantidad, s.cantidad);
    let fila;
    if (n >= s.cantidad) {
      ({ rows: [fila] } = await client.query('UPDATE sobras SET estado=$1 WHERE id=$2 RETURNING *', [p.data.estado, s.id]));
    } else {
      await client.query('UPDATE sobras SET cantidad = cantidad - $1 WHERE id=$2', [n, s.id]);
      ({ rows: [fila] } = await client.query(
        `INSERT INTO sobras (material_id,color,grosor,largo,ancho,cantidad,estado,motivo,por_refilar,
           refilar_izq,refilar_der,refilar_sup,refilar_inf,nota_estado,ubicacion,notas,sesion_id)
         SELECT material_id,color,grosor,largo,ancho,$1,$2,motivo,por_refilar,
           refilar_izq,refilar_der,refilar_sup,refilar_inf,nota_estado,ubicacion,notas,sesion_id
           FROM sobras WHERE id=$3 RETURNING *`, [n, p.data.estado, s.id]));
    }
    await client.query('COMMIT');
    res.json({ ...enriquecer(fila, await materialDe(fila.material_id)), separada: n < s.cantidad });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'No se pudo cambiar el estado: ' + e.message });
  } finally {
    client.release();
  }
});

router.delete('/:id', async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM sobras WHERE id=$1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Sobra no encontrada' });
  res.json({ ok: true });
});

module.exports = router;
