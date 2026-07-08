// /js/orden-imprimir.js — Vista imprimible de orden de corte.
// CSP-safe: script externo con event listeners.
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

  var planDiv = document.getElementById('oc-plan');
  if (!planDiv) return;
  planDiv.innerHTML = '<p class="muted">Cargando plan…</p>';

  fetch('/api/ordenes/' + id)
    .then(function (r) { return r.json(); })
    .then(function (orden) {
      if (!orden || !orden.datos || !orden.datos.plan) {
        planDiv.innerHTML = '<p style="color:#888">No hay plan disponible.</p>';
        return;
      }
      if (typeof window.dibujarPlan !== 'function') {
        planDiv.innerHTML = '<p style="color:#c44">Error: falta dibujarPlan()</p>';
        return;
      }
      // Inyectar cantos_piezas guardados en la orden
      if (orden.datos.cantos_piezas) {
        window.CANTOS_OPT = orden.datos.cantos_piezas;
      }
      window.dibujarPlan(orden.datos.plan, planDiv, { light: true });

      // Resumen: piezas a cortar + sobras resultantes
      var plan = orden.datos.plan;
      var resumen = document.getElementById('oc-resumen');
      if (resumen && plan.colocaciones) {
        resumen.style.display = '';
        // Piezas a cortar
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

        // Sobras resultantes
        var restos = plan.restos || [];
        var restosFiltrados = restos.filter(function (r) {
          return Math.round(r.largo) >= 30 && Math.round(r.ancho) >= 30;
        });
        if (restosFiltrados.length) {
          var restosUnicos = {};
          restosFiltrados.forEach(function (r) {
            var key = Math.round(r.largo) + '×' + Math.round(r.ancho);
            restosUnicos[key] = (restosUnicos[key] || 0) + 1;
          });
          var htmlRestos = '<h4 style="margin:8px 0 4px;color:#1a1a1a">🔸 Sobras resultantes del corte</h4>';
          Object.keys(restosUnicos).forEach(function (key) {
            htmlRestos += '<div style="margin-left:8px">• ' + key + ' mm ×' + restosUnicos[key] + '</div>';
          });
          document.getElementById('oc-restos').innerHTML = htmlRestos;
        }
      }
    })
    .catch(function () {
      planDiv.innerHTML = '<p style="color:#c44">Error al cargar el plan.</p>';
    });
})();
