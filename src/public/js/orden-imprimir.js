// /js/orden-imprimir.js — Vista imprimible de orden de corte.
// El servidor renderiza todas las secciones; aquí solo se dibujan los SVG de los planes.
// CSP-safe: script externo con event listeners. Soporta normal y multi-color.
(function () {
  var btnI = document.getElementById('btn-imprimir');
  var btnC = document.getElementById('btn-cerrar');
  if (btnI) btnI.addEventListener('click', function () { window.print(); });
  if (btnC) btnC.addEventListener('click', function () { window.close(); });

  var m = location.pathname.match(/api\/ordenes\/(\d+)\/imprimir/);
  if (!m) return;

  var planDiv0 = document.getElementById('oc-plan-0');
  if (!planDiv0) return;

  if (typeof window.dibujarPlan !== 'function') {
    planDiv0.innerHTML = '<p style="color:#c44">Error: falta dibujarPlan()</p>';
    return;
  }

  fetch('/api/ordenes/' + m[1])
    .then(function (r) { return r.json(); })
    .then(function (orden) {
      if (!orden || !orden.datos) return;
      var d = orden.datos;
      // Normalizar: multi-color trae planes[], normal trae plan único
      var planes = d.multi_color && d.planes
        ? d.planes
        : (d.plan ? [{ plan: d.plan, cantos_piezas: d.cantos_piezas }] : []);

      planes.forEach(function (pl, i) {
        var div = document.getElementById('oc-plan-' + i);
        if (!div || !pl.plan) return;
        window.CANTOS_OPT = pl.cantos_piezas || {};
        window.dibujarPlan(pl.plan, div, { light: true });
      });
    })
    .catch(function () {
      planDiv0.innerHTML = '<p style="color:#c44">Error al cargar el plan.</p>';
    });
})();
