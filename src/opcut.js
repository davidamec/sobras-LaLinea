// Puente Node -> opcut (Python) por línea de comandos.
// Recibe sobras disponibles (ya filtradas) y piezas requeridas; arma el JSON
// de entrada, invoca `opcut calculate`, parsea el resultado y lo enriquece
// con dimensiones para que el frontend dibuje el plan.
//
// Decisiones de la fase de validación:
//   - método forward_greedy + min_initial_usage=true (usa menos sobras).
//   - opcut suma el ancho de sierra a cada dimensión: si una pieza no cabe,
//     opcut sale con código != 0 -> devolvemos un mensaje claro (no crash).

const { spawn } = require('child_process');
const { secuenciaPlan } = require('./secuencia');

const METODO = 'forward_greedy';
const KERF_DEFECTO = 4;

// sobras: [{id, largo_util, ancho_util, cantidad}]
// piezas: [{nombre, largo, ancho, cantidad, puede_rotar}]
function construirEntrada(sobras, piezas, kerf) {
  const panels = {};
  for (const s of sobras) {
    const n = Math.max(1, parseInt(s.cantidad || 1, 10));
    for (let i = 0; i < n; i++) {
      const pid = n === 1 ? `S${s.id}` : `S${s.id}-${i + 1}`;
      panels[pid] = { width: Number(s.largo_util), height: Number(s.ancho_util) };
    }
  }
  const items = {};
  for (const p of piezas) {
    const n = Math.max(1, parseInt(p.cantidad || 1, 10));
    for (let i = 0; i < n; i++) {
      const iid = n === 1 ? p.nombre : `${p.nombre}-${i + 1}`;
      items[iid] = {
        width: Number(p.largo),
        height: Number(p.ancho),
        can_rotate: p.puede_rotar !== false,
      };
    }
  }
  return { cut_width: kerf, min_initial_usage: true, panels, items };
}

function ejecutarOpcut(entrada) {
  return new Promise((resolve) => {
    const proc = spawn('opcut', [
      'calculate', '--method', METODO,
      '--input-format', 'json', '--output-format', 'json',
      '--output', '-', '-',
    ]);
    let out = '', err = '';
    proc.stdout.on('data', (d) => (out += d));
    proc.stderr.on('data', (d) => (err += d));
    proc.on('error', () => resolve({ code: -1, out, err: 'opcut no disponible' }));
    proc.on('close', (code) => resolve({ code, out, err }));
    proc.stdin.write(JSON.stringify(entrada));
    proc.stdin.end();
  });
}

async function optimizar(sobras, piezas, kerf = KERF_DEFECTO) {
  if (!sobras.length) {
    return { ok: false, error: 'No hay sobras disponibles para ese color y grosor.' };
  }
  if (!piezas.length) {
    return { ok: false, error: 'La lista de piezas está vacía.' };
  }

  const entrada = construirEntrada(sobras, piezas, kerf);
  const { code, out } = await ejecutarOpcut(entrada);

  if (code !== 0 || !out) {
    return {
      ok: false,
      error: 'No es posible cortar todas las piezas con las sobras disponibles. ' +
        'Alguna pieza no cabe en ninguna sobra (recuerda que cada corte consume el ' +
        'ancho de sierra). Revisa medidas o libera más sobras.',
    };
  }

  let res;
  try { res = JSON.parse(out); } catch (e) {
    return { ok: false, error: 'No se pudo leer el resultado del optimizador.' };
  }

  const dimPanel = res.params.panels;     // { id: {width, height} }
  const dimItem = res.params.items;       // { id: {width, height} }

  const colocaciones = res.used.map((u) => {
    const it = dimItem[u.item];
    const w = u.rotate ? it.height : it.width;
    const h = u.rotate ? it.width : it.height;
    return { pieza: u.item, sobra_id: u.panel, x: u.x, y: u.y, rotada: u.rotate, w, h };
  });
  const restos = (res.unused || []).map((un) => ({
    sobra_id: un.panel, largo: un.width, ancho: un.height, x: un.x, y: un.y,
  }));

  const usadas = [...new Set(res.used.map((u) => u.panel))].sort();
  const sobras_usadas = usadas.map((pid) => ({
    sobra_id: pid, largo: dimPanel[pid].width, ancho: dimPanel[pid].height,
  }));

  let areaPiezas = 0;
  for (const p of piezas) areaPiezas += Number(p.largo) * Number(p.ancho) * Math.max(1, p.cantidad || 1);
  let areaUsadas = 0;
  for (const pid of usadas) areaUsadas += dimPanel[pid].width * dimPanel[pid].height;
  const aprov = areaUsadas ? Math.round((1000 * areaPiezas / areaUsadas)) / 10 : 0;

  const sec = secuenciaPlan({ sobras_usadas, colocaciones }, { kerf });

  return {
    ok: true, metodo: METODO,
    sobras_usadas, colocaciones, restos,
    aprovechamiento_pct: aprov,
    secuencia: sec.porTablero,   // { sobra_id: { feed, cortes:[...] } }
    reglajes: sec.resumen,       // { guia:[{cota,veces}], tope:[...] }
  };
}

module.exports = { optimizar, KERF_DEFECTO };
