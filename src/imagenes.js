// Imágenes subidas en base64 (PNG o JPEG; el navegador ya las reduce antes de enviarlas).
// Se guardan en public/img/<carpeta>/ (volumen de Docker: sobreviven a los rebuilds).
const fs = require('fs');
const path = require('path');

const BASE = path.join(__dirname, 'public', 'img');

// Valida una imagen en base64 (data URL PNG o JPEG) y devuelve { buf, ext } o { error }.
function decodificarImagen(dataUrl, maxKB = 500) {
  const b64 = String(dataUrl || '').replace(/^data:image\/(png|jpeg);base64,/, '');
  if (!b64) return { error: 'No se recibió la imagen' };
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > maxKB * 1024) return { error: 'La imagen no debe superar ' + maxKB + ' KB' };
  const esPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47;
  const esJpg = buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
  if (!esPng && !esJpg) return { error: 'Solo se aceptan imágenes PNG o JPG' };
  return { buf, ext: esPng ? 'png' : 'jpg' };
}

// Guarda la imagen y devuelve { archivo } o { error }.
function guardarImagen(dataUrl, carpeta, prefijo, maxKB = 500) {
  const img = decodificarImagen(dataUrl, maxKB);
  if (img.error) return img;
  const dir = path.join(BASE, carpeta);
  fs.mkdirSync(dir, { recursive: true });
  const archivo = `${prefijo}_${Date.now()}.${img.ext}`;
  fs.writeFileSync(path.join(dir, archivo), img.buf);
  return { archivo };
}

function borrarImagen(carpeta, archivo) {
  if (!archivo) return;
  try { fs.unlinkSync(path.join(BASE, carpeta, path.basename(archivo))); } catch (e) { /* no existía */ }
}

module.exports = { decodificarImagen, guardarImagen, borrarImagen };
