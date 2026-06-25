// Botón imprimir + apertura automática del diálogo de impresión.
document.getElementById('imprimir').addEventListener('click', () => window.print());
window.addEventListener('load', () => setTimeout(() => window.print(), 500));
