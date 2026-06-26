// Aplica el tamaño de etiqueta configurado y abre el diálogo de impresión.
(function () {
  const w = document.body.getAttribute('data-w');
  const h = document.body.getAttribute('data-h');
  if (w) document.documentElement.style.setProperty('--et-w', w + 'mm');
  if (h) document.documentElement.style.setProperty('--et-h', h + 'mm');
})();
document.getElementById('imprimir').addEventListener('click', () => window.print());
window.addEventListener('load', () => setTimeout(() => window.print(), 500));
