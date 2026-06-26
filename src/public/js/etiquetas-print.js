// Aplica el tamaño de etiqueta configurado y abre el diálogo de impresión.
(function () {
  const w = document.body.getAttribute('data-w');
  const h = document.body.getAttribute('data-h');
  if (w) document.documentElement.style.setProperty('--et-w', w + 'mm');
  if (h) document.documentElement.style.setProperty('--et-h', h + 'mm');
  // Orientación de la hoja al imprimir (vertical por defecto).
  if (document.body.getAttribute('data-orient') === 'horizontal') {
    try {
      const ss = document.styleSheets[0];
      ss.insertRule('@page { size: A4 landscape; margin: 6mm; }', ss.cssRules.length);
    } catch (e) { /* algunos navegadores no permiten @page dinámico */ }
  }
})();
document.getElementById('imprimir').addEventListener('click', () => window.print());
window.addEventListener('load', () => setTimeout(() => window.print(), 500));
