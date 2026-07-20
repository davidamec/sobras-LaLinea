// /js/orden-imprimir.js — Vista imprimible de orden de corte.
// CSP-safe: script externo con event listeners. Soporta normal y multi-color.
(function () {
  var btnI = document.getElementById('btn-imprimir');
  var btnP = document.getElementById('btn-pdf');
  var btnC = document.getElementById('btn-cerrar');
  if (btnI) btnI.addEventListener('click', function () { window.print(); });
  if (btnP) btnP.addEventListener('click', function () { window.print(); });
  if (btnC) btnC.addEventListener('click', function () { window.close(); });

  var m = location.pathname.match(/api\/ordenes\/(\d+)\/imprimir/);
  if (!m) return;
  var id = m[1];

  // Detectar si es multi-color (tiene divs oc-plan-0, oc-plan-1, ...)
  var planDiv0 = document.getElementById('oc-plan-0');
  var planDiv = document.getElementById('oc-plan');

  if (!planDiv0 && !planDiv) return;

  if (typeof window.dibujarPlan !== 'function') {
    if (planDiv) planDiv.innerHTML = '<p style="color:#c44">Error: falta dibujarPlan()</p>';
    return;
  }

  fetch('/api/ordenes/' + id)
    .then(function (r) { return r.json(); })
    .then(function (orden) {
      if (!orden || !orden.datos) return;

      // Mostrar muebles a realizar (con fotos) en ordenes normales
      var muebles = orden.datos && orden.datos.muebles ? orden.datos.muebles : [];
      if (!orden.datos.multi_color && muebles.length) {
        var mueblesDiv = document.createElement('div');
        mueblesDiv.style.cssText = 'margin-bottom:16px;padding:10px 14px;border:1px solid #d1d5db;border-radius:6px;font-size:13px';
        var mh = '<h4 style="margin:0 0 8px;color:#1a1a1a">🪚 Muebles a realizar</h4>';
        mh += '<div style="display:flex;flex-wrap:wrap;gap:16px">';
        muebles.forEach(function (m) {
          mh += '<div style="text-align:center;max-width:150px">';
          if (m.foto) {
            mh += '<img src="/img/muebles/' + m.foto + '" style="max-width:120px;max-height:90px;border-radius:4px;border:1px solid #d1d5db;display:block;margin:0 auto 4px">';
          } else {
            mh += '<div style="width:120px;height:90px;background:#f3f4f6;border:1px dashed #d1d5db;border-radius:4px;display:flex;align-items:center;justify-content:center;margin:0 auto 4px;color:#9ca3af;font-size:11px">Sin foto</div>';
          }
          mh += '<span style="font-size:11px;color:#333">' + m.nombre + '</span>';
          mh += '</div>';
        });
        mh += '</div>';
        mueblesDiv.innerHTML = mh;
        var firstChild = document.querySelector('.oc-page').firstChild;
        if (firstChild) {
          // Insertar despues del header (segundo hijo)
          var ocHeader = document.querySelector('.oc-header');
          if (ocHeader && ocHeader.nextSibling) {
            ocHeader.parentNode.insertBefore(mueblesDiv, ocHeader.nextSibling);
          }
        }
      }

      if (orden.datos.multi_color && orden.datos.planes) {
        // Multi-color: dibujar cada plan en su div
        orden.datos.planes.forEach(function (pl, i) {
          var div = document.getElementById('oc-plan-' + i);
          if (!div || !pl.plan) return;
          if (pl.cantos_piezas) window.CANTOS_OPT = pl.cantos_piezas;
          window.dibujarPlan(pl.plan, div, { light: true });
        });
        return;
      }

      // Normal: un solo plan
      if (!orden.datos.plan) {
        if (planDiv) planDiv.innerHTML = '<p style="color:#888">No hay plan disponible.</p>';
        return;
      }

      if (orden.datos.cantos_piezas) {
        window.CANTOS_OPT = orden.datos.cantos_piezas;
      }
      window.dibujarPlan(orden.datos.plan, planDiv, { light: true });

      // Resumen: piezas y sobras
      var plan = orden.datos.plan;
      var sobrasInfo = plan.sobras_info || {};

      var resumen = document.getElementById('oc-resumen');
      if (resumen && plan.sobras_usadas) {
        resumen.style.display = '';
        var htmlSobras = '<h4 style="margin:0 0 4px;color:#1a1a1a">📦 Tableros / Sobras a usar</h4>';
        plan.sobras_usadas.forEach(function (su) {
          var info = sobrasInfo[su.sobra_id] || {};
          var codigo = info.codigo || su.sobra_id;
          htmlSobras += '<div style="margin-left:8px">• <b>' + codigo + '</b> — ' + Math.round(su.largo) + ' × ' + Math.round(su.ancho) + ' mm</div>';
        });
        document.getElementById('oc-sobras-usadas').innerHTML = htmlSobras;

        var piezasUnicas = {};
        plan.colocaciones.forEach(function (c) {
          var key = c.pieza + '|' + Math.round(c.w) + '×' + Math.round(c.h);
          piezasUnicas[key] = (piezasUnicas[key] || 0) + 1;
        });
        var htmlPiezas = '<h4 style="margin:0 0 4px;color:#1a1a1a">🔹 Piezas a cortar</h4>';
        Object.keys(piezasUnicas).forEach(function (key) {
          var parts = key.split('|');
          htmlPiezas += '<div style="margin-left:8px">• ' + parts[0] + ' — ' + parts[1] + ' mm ×' + piezasUnicas[key] + '</div>';
        });
        document.getElementById('oc-piezas').innerHTML = htmlPiezas;
      }

      // Sobras resultantes
      var sobrasWrap = document.getElementById('oc-restos-wrap');
      if (sobrasWrap && plan.restos) {
        var restosFiltrados = plan.restos.filter(function (r) {
          return Math.round(r.largo) >= 30 && Math.round(r.ancho) >= 30;
        });
        if (restosFiltrados.length) {
          sobrasWrap.style.display = '';
          var restosUnicos = {};
          restosFiltrados.forEach(function (r) {
            var key = Math.round(r.largo) + '×' + Math.round(r.ancho);
            restosUnicos[key] = (restosUnicos[key] || 0) + 1;
          });
          var htmlRestos = '<h4 style="margin:0 0 4px;color:#1a1a1a">🔸 Sobras resultantes del corte</h4>';
          Object.keys(restosUnicos).forEach(function (key) {
            htmlRestos += '<div style="margin-left:8px">• ' + key + ' mm ×' + restosUnicos[key] + '</div>';
          });
          document.getElementById('oc-restos').innerHTML = htmlRestos;
        }
      }
    })
    .catch(function () {
      if (planDiv) planDiv.innerHTML = '<p style="color:#c44">Error al cargar el plan.</p>';
    });
})();
