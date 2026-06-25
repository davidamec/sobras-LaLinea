// Configuración global de la app, cacheada en memoria.
// Hoy guarda el ancho de sierra (kerf) que usan: optimizador, lista de corte y refilado.
const db = require('./db');

const cache = { kerf_mm: 4 };

// Carga la config desde la base al arrancar (y tras cada cambio).
async function load() {
  try {
    const { rows } = await db.query('SELECT clave, valor FROM config');
    for (const r of rows) {
      if (r.clave === 'kerf_mm') {
        const n = Number(r.valor);
        if (n >= 0) cache.kerf_mm = n;
      }
    }
  } catch (e) {
    // La tabla puede no existir aún (antes de migrar): se usa el valor por defecto.
  }
  return { ...cache };
}

function getKerf() { return cache.kerf_mm; }
function all() { return { ...cache }; }

async function setKerf(v) {
  const n = Number(v);
  if (!(n >= 0)) throw new Error('Ancho de sierra inválido');
  await db.query(
    `INSERT INTO config (clave, valor) VALUES ('kerf_mm', $1)
     ON CONFLICT (clave) DO UPDATE SET valor = $1`, [String(n)]);
  cache.kerf_mm = n;
  return n;
}

module.exports = { load, getKerf, all, setKerf };
