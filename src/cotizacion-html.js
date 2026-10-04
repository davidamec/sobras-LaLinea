// Vista imprimible de la cotización para el cliente (HTML generado en el servidor; el navegador la
// imprime o guarda como PDF). NO muestra costos, Polyboard, días de trabajo ni ganancia.
// Texto plano → esc(). Textos con formato (descripciones, condiciones) ya se guardaron limpios
// (html-seguro.js); usan clases de Quill, por eso se carga quill.core.css.
const config = require('./config');

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const dinero = (n) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fecha = (iso) => { if (!iso) return ''; const [y, m, d] = String(iso).slice(0, 10).split('-'); return d + '/' + m + '/' + y; };
const numero = (n) => String(n).padStart(4, '0');

// p = detalle del proyecto (proyectosConTotales + items); cli = fila del cliente.
function cotizacionHtml(p, cli) {
  const c = config.all();
  const num = p.cot_numero ? 'N° ' + numero(p.cot_numero) : 'Borrador (sin número)';
  const precioDe = {};
  p.cotizacion.precios.forEach((x) => { precioDe[x.mueble_id] = x.precio; });

  const contacto = [c.cot_empresa_telefono, c.cot_empresa_correo].filter(Boolean).map(esc).join(' · ');
  const empresa = '<div class="cz-emp">' +
    (c.cot_logo ? '<img class="cz-logo" src="/img/empresa/' + esc(c.cot_logo) + '" alt="">' : '') +
    '<div>' + (c.cot_empresa_nombre ? '<h1>' + esc(c.cot_empresa_nombre) + '</h1>' : '') +
    (c.cot_empresa_ruc ? '<p>RUC ' + esc(c.cot_empresa_ruc) + '</p>' : '') +
    (c.cot_empresa_direccion ? '<p>' + esc(c.cot_empresa_direccion) + '</p>' : '') +
    (contacto ? '<p>' + contacto + '</p>' : '') + '</div></div>';

  const cliente = '<div class="cz-bloque"><span class="cz-etq">Cliente</span><b>' + esc(cli.nombre) + '</b>' +
    (cli.facturacion ? '<div class="cz-pre">' + esc(cli.facturacion) + '</div>' : '') +
    [cli.direccion, cli.telefono].filter(Boolean).map((v) => '<div>' + esc(v) + '</div>').join('') + '</div>';

  const items = p.muebles.map((m, i) => '<article class="cz-item">' +
    '<div class="cz-item-cab"><h3>' + (i + 1) + '. ' + esc(m.nombre) + '</h3><b>' + dinero(precioDe[m.id]) + '</b></div>' +
    '<div class="cz-item-cuerpo">' +
      (m.cot_foto ? '<img class="cz-foto" src="/img/cotizaciones/' + esc(m.cot_foto) + '" alt="">' : '') +
      (m.cot_descripcion ? '<div class="ql-editor cz-texto">' + m.cot_descripcion + '</div>' : '') +
    '</div></article>').join('');

  const k = p.cotizacion;
  const totales = '<table class="cz-totales">' +
    '<tr><td>Subtotal (sin IVA)</td><td>' + dinero(k.subtotal) + '</td></tr>' +
    '<tr><td>IVA ' + Number(p.iva_pct) + '%</td><td>' + dinero(k.iva) + '</td></tr>' +
    '<tr class="cz-total"><td>TOTAL</td><td>' + dinero(k.total) + '</td></tr></table>' +
    '<p class="cz-nota">Los precios de cada mueble incluyen IVA.</p>';

  const condiciones = (p.cot_tiempo_entrega ? '<h3>Tiempo de entrega</h3><p>' + esc(p.cot_tiempo_entrega) + '</p>' : '') +
    (p.cot_condiciones ? '<h3>Condiciones de pago</h3><div class="ql-editor cz-texto">' + p.cot_condiciones + '</div>' : '');

  const pie = [c.cot_empresa_nombre, c.cot_empresa_telefono, c.cot_empresa_correo].filter(Boolean).map(esc).join(' · ');

  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cotización ${esc(p.cot_numero ? numero(p.cot_numero) : 'borrador')} — ${esc(cli.nombre)}</title>
<link rel="stylesheet" href="/vendor/quill/quill.core.css">
<link rel="stylesheet" href="/css/cotizacion.css">
</head><body>
<div class="cz-barra cz-no-print">
  <button type="button" id="cz-imprimir">🖨 Imprimir / Guardar PDF</button>
  <span>En el diálogo de impresión elige «Guardar como PDF» para enviarla.</span>
</div>
<main class="cz-hoja">
  <header class="cz-cab">
    ${empresa}
    <div class="cz-doc"><h2>COTIZACIÓN</h2><p class="cz-num">${esc(num)}</p><p>Fecha: ${esc(fecha(p.cot_fecha || p.fecha))}</p></div>
  </header>
  <section class="cz-datos">${cliente}<div class="cz-bloque"><span class="cz-etq">Proyecto</span><b>${esc(p.nombre)}</b></div></section>
  <section class="cz-items">${items}</section>
  <section class="cz-resumen">${totales}</section>
  ${condiciones ? '<section class="cz-condiciones">' + condiciones + '</section>' : ''}
  ${pie ? '<footer class="cz-pie">' + pie + '</footer>' : ''}
</main>
<script src="/js/cotizacion-imprimir.js"></script>
</body></html>`;
}

module.exports = { cotizacionHtml };
