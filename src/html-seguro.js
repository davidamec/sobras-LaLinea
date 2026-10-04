// Limpia el HTML que produce el editor de texto (Quill) antes de guardarlo: solo formato básico
// (negrita, cursiva, subrayado, títulos, listas, alineación, color), sin scripts ni atributos raros.
// Las listas y la alineación de Quill usan clases ql-* y data-list: la vista imprimible carga quill.core.css.
const sanitizeHtml = require('sanitize-html');

const COLOR = [/^#[0-9a-f]{3,8}$/i, /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*[\d.]+\s*)?\)$/i];
const OPCIONES = {
  allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'h1', 'h2', 'h3', 'ol', 'ul', 'li', 'span', 'blockquote', 'a'],
  allowedAttributes: { '*': ['class'], li: ['class', 'data-list'], span: ['class', 'style'], a: ['href', 'target', 'rel'] },
  allowedClasses: {
    '*': ['ql-align-center', 'ql-align-right', 'ql-align-justify', 'ql-ui',
      ...Array.from({ length: 8 }, (_, i) => 'ql-indent-' + (i + 1))],
  },
  allowedStyles: { span: { color: COLOR, 'background-color': COLOR } },
  allowedSchemes: ['http', 'https', 'mailto'],
  transformTags: { a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }) },
};

// Devuelve el HTML limpio, o '' si no queda texto (Quill deja "<p><br></p>" cuando está vacío).
function limpiarHtml(html) {
  const limpio = sanitizeHtml(String(html || ''), OPCIONES).trim();
  const soloTexto = sanitizeHtml(limpio, { allowedTags: [], allowedAttributes: {} }).replace(/&nbsp;/g, ' ').trim();
  return soloTexto ? limpio : '';
}

module.exports = { limpiarHtml };
