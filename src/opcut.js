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
const config = require('./config');

// Motor: opcut. Preferimos el backend NATIVO (C), mucho más rápido; si no está
// compilado en la imagen, se cae automáticamente al de Python.
const METODO_NATIVO = 'forward_greedy_native';
const METODO_PY = 'forward_greedy';
let metodoPreferido = METODO_NATIVO; // se ajusta solo si el nativo no está disponible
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
  return { cut_width: kerf, min_initial_usage: false, panels, items };
}

function ejecutarOpcut(entrada, metodo) {
  return new Promise((resolve) => {
    const proc = spawn('opcut', [
      'calculate', '--method', metodo,
      '--input-format', 'json', '--output-format', 'json',
      '--output', '-', '-',
    ]);
    let out = '', err = '', terminado = false;
    const fin = (r) => { if (!terminado) { terminado = true; clearTimeout(temporiz); resolve(r); } };
    const temporiz = setTimeout(() => { try { proc.kill('SIGKILL'); } catch (e) {} fin({ code: -2, out: '', err: 'timeout' }); }, config.getTimeoutMs());
    proc.stdout.on('data', (d) => (out += d));
    proc.stderr.on('data', (d) => (err += d));
    proc.on('error', () => fin({ code: -1, out, err: 'opcut no disponible' }));
    proc.on('close', (code) => fin({ code, out, err }));
    proc.stdin.on('error', () => {}); // evita EPIPE si el proceso muere antes de tiempo
    proc.stdin.write(JSON.stringify(entrada));
    proc.stdin.end();
  });
}

// ¿La pieza cabe en la sobra (con o sin rotación)?
function cabe(s, p) {
  const fit = (pl, pa) => pl <= Number(s.largo_util) + 1e-6 && pa <= Number(s.ancho_util) + 1e-6;
  return fit(p.largo, p.ancho) || (p.puede_rotar !== false && fit(p.ancho, p.largo));
}

// Preselección por MEJOR AJUSTE (menor desperdicio): para cada pieza, las N sobras
// con menor área sobrante tras colocarla. Solo se usa si el recorte está activo.
function preseleccionar(sobras, piezas, N) {
  const sel = new Map();
  for (const p of piezas) {
    const areaPieza = Number(p.largo) * Number(p.ancho);
    sobras.filter((s) => cabe(s, p))
      .map((s) => ({ s, sobrante: Number(s.largo_util) * Number(s.ancho_util) - areaPieza }))
      .sort((a, b) => a.sobrante - b.sobrante)
      .slice(0, N)
      .forEach((x) => sel.set(x.s.id, x.s));
  }
  return [...sel.values()];
}

async function optimizar(sobras, piezas, kerf = KERF_DEFECTO) {
  if (!sobras.length) {
    return { ok: false, error: 'No hay sobras disponibles para ese color y grosor.' };
  }
  if (!piezas.length) {
    return { ok: false, error: 'La lista de piezas está vacía.' };
  }

  // Si una pieza no cabe en NINGUNA sobra, no tiene sentido invocar a opcut.
  for (const p of piezas) {
    if (!sobras.some((s) => cabe(s, p))) {
      return { ok: false, error: `La pieza "${p.nombre}" (${p.largo}×${p.ancho}) no cabe en ninguna sobra disponible.` };
    }
  }

  // Corre opcut con el método preferido (nativo); si el nativo no está disponible
  // (falla al ejecutar) pero Python sí resuelve, se cambia el preferido para siempre.
  // Priorizar retazos más chicos:
  // - Sobras ordenadas por área ascendente (chicas primero)
  // - Piezas ordenadas por área descendente (grandes primero, así ocupan sobras grandes
  //   y las piezas chicas después se acomodan en los retazos)
  function ordenarSobrasPiezas(setSobras) {
    const sobrasOrd = [...setSobras].sort((a, b) =>
      (Number(a.largo_util) * Number(a.ancho_util)) -
      (Number(b.largo_util) * Number(b.ancho_util))
    );
    const piezasOrd = [...piezas].sort((a, b) =>
      (Number(b.largo) * Number(b.ancho)) -
      (Number(a.largo) * Number(a.ancho))
    );
    return construirEntrada(sobrasOrd, piezasOrd, kerf);
  }

  async function correr(setSobras) {
    const entrada = ordenarSobrasPiezas(setSobras);
    const r = await ejecutarOpcut(entrada, metodoPreferido);
    // Solo probamos Python si el nativo FALTA (falla rápido), no si se pasó de tiempo.
    if ((r.code !== 0 || !r.out) && r.code !== -2 && metodoPreferido === METODO_NATIVO) {
      const py = await ejecutarOpcut(entrada, METODO_PY);
      if (py.code === 0 && py.out) { metodoPreferido = METODO_PY; return py; }
    }
    return r;
  }

  // Recorte configurable: si está activo, opcut ve solo las N mejores candidatas;
  // si no, ve TODAS las sobras que sirven (mínimo desperdicio, lo recomendado en
  // inventarios chicos). El set completo queda de respaldo igual.
  const { activo, max } = config.getRecorte();
  const queSirven = sobras.filter((s) => piezas.some((p) => cabe(s, p)));
  const filtradas = activo ? preseleccionar(sobras, piezas, max) : queSirven;

  let usadasCompletas = false;
  let { code, out } = await correr(filtradas);
  if ((code !== 0 || !out) && code !== -2 && filtradas.length < sobras.length) {
    usadasCompletas = true;
    ({ code, out } = await correr(sobras));
  }
  const fueTimeout = (code === -2);
  const modoSel = usadasCompletas ? 'respaldo (todas)'
    : (activo ? 'recorte · mejor ajuste' : 'sin recorte (todas)');

  if (code !== 0 || !out) {
    return {
      ok: false,
      error: fueTimeout
        ? 'El cálculo tardó demasiado (más de ' + (config.getTimeoutMs() / 1000) + 's) y se detuvo. ' +
          'Prueba con menos piezas por vez o filtra/libera sobras.'
        : 'No es posible cortar todas las piezas con las sobras disponibles. ' +
          'Quizá no caben todas juntas (cada corte consume el ancho de sierra). ' +
          'Revisa medidas o libera más sobras.',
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
    ok: true, metodo: metodoPreferido,
    motor: metodoPreferido === METODO_NATIVO ? 'nativo (C)' : 'Python',
    sobras_usadas, colocaciones, restos,
    aprovechamiento_pct: aprov,
    secuencia: sec.porTablero,   // { sobra_id: { feed, cortes:[...] } }
    reglajes: sec.resumen,       // { guia:[{cota,veces}], tope:[...] }
    candidatas: usadasCompletas ? sobras.length : filtradas.length,
    sobras_totales: sobras.length,
    modo_seleccion: modoSel,
  };
}

module.exports = { optimizar, KERF_DEFECTO };
