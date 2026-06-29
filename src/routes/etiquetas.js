// Página imprimible de etiquetas (40×30 mm) para pegar en el filo de las piezas.
// Se abre en el navegador y se imprime / guarda como PDF (Ctrl+P).
// CSP-safe: estilos en /css/etiquetas.css y el auto-print en /js/etiquetas-print.js.
const express = require('express');
const db = require('../db');
const config = require('../config');
const { codigoPieza } = require('../costos');

const router = express.Router();

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

router.get('/', async (req, res) => {
  const tipo = req.query.tipo === 'tableros' ? 'tableros' : 'sobras';
  let ids = String(req.query.ids || '').split(',').map((x) => parseInt(x, 10)).filter(Boolean);
  // Imprimir todas las etiquetas de una sesión de ingreso (en orden de ingreso).
  if (req.query.sesion) {
    const { rows } = await db.query('SELECT id FROM sobras WHERE sesion_id=$1 ORDER BY id', [parseInt(req.query.sesion, 10)]);
    ids = rows.map((r) => r.id);
  }
  if (!ids.length) return res.status(400).send('No hay piezas seleccionadas para etiquetar.');

  const { rows } = await db.query(
    `SELECT t.id, t.largo, t.ancho, t.cantidad, t.created_at, m.marca, m.color AS m_color, m.grosor AS m_grosor
       FROM ${tipo} t LEFT JOIN materiales m ON m.id = t.material_id
      WHERE t.id = ANY($1::int[])
      ORDER BY t.id`, [ids]);

  const fmtFecha = (d) => {
    if (!d) return '';
    const f = new Date(d);
    return String(f.getDate()).padStart(2, '0') + '/' +
      String(f.getMonth() + 1).padStart(2, '0') + '/' + f.getFullYear();
  };

  // Una etiqueta por pieza física: cada registro se repite según su cantidad.
  // Si cantidad > 1, se muestra "copia c/n" para distinguir las piezas iguales.
  const piezas = [];
  for (const r of rows) {
    const n = Math.max(1, parseInt(r.cantidad, 10) || 1);
    for (let c = 1; c <= n; c++) piezas.push({ ...r, copia: c, copias: n });
  }

  const prefijo = tipo === 'tableros' ? 'T' : 'S';
  const total = piezas.length;
  const labels = piezas.map((r, i) => {
    const codigo = codigoPieza(prefijo, r.id, r.m_color);
    const med = Math.round(r.largo) + ' × ' + Math.round(r.ancho) + ' mm';
    const grosor = r.m_grosor != null ? r.m_grosor + 'mm' : '';
    const marcaColor = [r.marca, r.m_color].filter((x) => x && String(x).trim()).join(' · ');
    const sub = [marcaColor, grosor].filter(Boolean).join(' · ');
    const copia = r.copias > 1 ? `<div class="copia">copia ${r.copia}/${r.copias}</div>` : '';
    return `<div class="label">
      <div class="idx">${i + 1}/${total}</div>
      <div class="cod">${esc(codigo)}</div>
      <div class="med">${esc(med)}</div>
      <div class="mat">${esc(sub)}</div>
      <div class="fecha">${esc(fmtFecha(r.created_at))}</div>
      ${copia}
    </div>`;
  }).join('');

  res.send(`<!DOCTYPE html><html lang="es"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Etiquetas (${total})</title>
<link rel="stylesheet" href="/css/etiquetas.css">
</head><body data-w="${config.getEtiquetaDims().ancho}" data-h="${config.getEtiquetaDims().alto}" data-orient="${config.getEtiquetaDims().orientacion}" data-size="${config.getEtiquetaDims().tamano}">
<div class="barra"><button id="imprimir">Imprimir</button>
<span>${total} etiqueta(s) · 40×30 mm</span></div>
<div class="hoja">${labels}</div>
<script src="/js/etiquetas-print.js"></script>
</body></html>`);
});

module.exports = router;
