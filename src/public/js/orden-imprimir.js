// /js/orden-imprimir.js — Vista imprimible de orden de corte.
// CSP-safe: script externo con event listeners.
(function () {
  // Botones
  var btnI = document.getElementById('btn-imprimir');
  var btnP = document.getElementById('btn-pdf');
  var btnC = document.getElementById('btn-cerrar');
  if (btnI) btnI.addEventListener('click', function () { window.print(); });
  if (btnP) btnP.addEventListener('click', function () { window.print(); });
  if (btnC) btnC.addEventListener('click', function () { window.close(); });

  // Extraer ID de la URL
  var m = location.pathname.match(/api\/ordenes\/(\d+)\/imprimir/);
  if (!m) return;
  var id = m[1];

  var planDiv = document.getElementById('oc-plan');
  if (!planDiv) return;
  planDiv.innerHTML = '<p class=\"muted\">Cargando plan…</p>';

  // Cargar el plan via API
  fetch('/api/ordenes/' + id)
    .then(function (r) { return r.json(); })
    .then(function (orden) {
      if (!orden || !orden.datos || !orden.datos.plan) {
        planDiv.innerHTML = '<p style=\"color:#888\">No hay plan disponible.</p>';
        return;
      }
      if (typeof window.dibujarPlan !== 'function') {
        planDiv.innerHTML = '<p style=\"color:#c44\">Error: falta dibujarPlan()</p>';
        return;
      }
      window.dibujarPlan(orden.datos.plan, planDiv);
    })
    .catch(function () {
      planDiv.innerHTML = '<p style=\"color:#c44\">Error al cargar el plan.</p>';
    });
})();
