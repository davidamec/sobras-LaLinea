// Reconstrucción de la secuencia de cortes (guillotina) a partir del plan de
// opcut, para sierra de mesa con guía paralela + tope de ingletes.
//   - RIP-FIRST: se ripa primero a lo largo del lado más largo (feed automático).
//   - cota = número a marcar (ancho de tira al hilo / largo de tope transversal).
//   - Avisos de seguridad sobre el lado MÁS ANGOSTO del corte.
//   - Cada corte incluye su segmento (x1,y1,x2,y2 en mm) para dibujarlo.
// Coordenadas: x = a lo largo del largo del tablero; y como las da opcut
// (sin voltear, igual que dibujarPlan).

const TOL = 1.0;
const DEFAULTS = { kerf: 4, min_seguro: 60, push_stick: 150, push_block: 50, mesa_ext: 300 };

function bbox(p) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of p) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.w); y1 = Math.max(y1, q.y + q.h); }
  return { x0, y0, x1, y1 };
}
function corteVertical(p, x0, x1) {
  const e = [...new Set(p.map((q) => q.x + q.w))].filter((c) => c > x0 + TOL && c < x1 - TOL).sort((a, b) => a - b);
  for (const c of e) {
    if (p.some((q) => q.x < c - TOL && q.x + q.w > c + TOL)) continue;
    const izq = p.filter((q) => q.x + q.w <= c + TOL), der = p.filter((q) => q.x >= c - TOL);
    if (izq.length && der.length && izq.length + der.length === p.length) return { c, izq, der };
  }
  return null;
}
function corteHorizontal(p, y0, y1) {
  const e = [...new Set(p.map((q) => q.y + q.h))].filter((c) => c > y0 + TOL && c < y1 - TOL).sort((a, b) => a - b);
  for (const c of e) {
    if (p.some((q) => q.y < c - TOL && q.y + q.h > c + TOL)) continue;
    const inf = p.filter((q) => q.y + q.h <= c + TOL), sup = p.filter((q) => q.y >= c - TOL);
    if (inf.length && sup.length && inf.length + sup.length === p.length) return { c, inf, sup };
  }
  return null;
}
const round = (n) => Math.round(n * 10) / 10;

function secuenciaTablero(tablero, opts = {}) {
  const cfg = { ...DEFAULTS, ...opts };
  const feed = opts.feed || (tablero.largo >= tablero.ancho ? 'largo' : 'ancho');
  const ejeAlHilo = feed === 'largo' ? 'y' : 'x';
  const cortes = [];
  let n = 0;

  function avisos(tipo, cota, remanente) {
    const a = [];
    if (tipo === 'al_hilo') {
      if (cota > cfg.mesa_ext) a.push(`>${cfg.mesa_ext} mm: extender mesa (escala l)`);
      const est = Math.min(cota, remanente == null ? Infinity : remanente);
      if (est < cfg.push_block) a.push(`lado de ${round(est)} mm: usar bloque de empuje`);
      else if (est < cfg.push_stick) a.push(`lado de ${round(est)} mm: usar barra de empuje`);
      if (est < cfg.min_seguro) a.push(`tira angosta ${round(est)} mm: riesgosa, valorar cortarla aparte`);
    }
    return a;
  }
  // region: {x0,y0,x1,y1}. eje 'x' => línea vertical en x=pos; eje 'y' => horizontal en y=pos.
  function emite(eje, pos, region, cota, recorta, remanente, piezasLib) {
    const tipo = eje === ejeAlHilo ? 'al_hilo' : 'transversal';
    n++;
    const seg = eje === 'x'
      ? { x1: pos, y1: region.y0, x2: pos, y2: region.y1 }
      : { x1: region.x0, y1: pos, x2: region.x1, y2: pos };
    cortes.push({
      n, eje, tipo, cota: round(cota), recorta,
      herramienta: tipo === 'al_hilo' ? 'guía paralela' : 'tope de ingletes',
      seg: { x1: round(seg.x1), y1: round(seg.y1), x2: round(seg.x2), y2: round(seg.y2) },
      avisos: avisos(tipo, cota, remanente),
      piezas: piezasLib && piezasLib.length ? piezasLib : undefined,
    });
  }

  function recurse(region, piezas) {
    if (!piezas.length) return;
    const bb = bbox(piezas);
    // Si la región contiene una sola pieza, los recortes de desperdicio la dejan lista.
    const unica = piezas.length === 1 ? [piezas[0].pieza] : null;
    if (region.x1 - bb.x1 > cfg.kerf + TOL) { emite('x', bb.x1, region, bb.x1 - region.x0, 'desperdicio', region.x1 - bb.x1, unica); region = { ...region, x1: bb.x1 }; }
    if (region.y1 - bb.y1 > cfg.kerf + TOL) { emite('y', bb.y1, region, bb.y1 - region.y0, 'desperdicio', region.y1 - bb.y1, unica); region = { ...region, y1: bb.y1 }; }
    if (piezas.length === 1) return;
    const v = corteVertical(piezas, region.x0, region.x1);
    const h = corteHorizontal(piezas, region.y0, region.y1);
    const alHilo = ejeAlHilo === 'y' ? h : v;
    const elegido = alHilo || (ejeAlHilo === 'y' ? v : h);
    // Un corte "libera" una pieza cuando uno de sus lados queda con exactamente 1 pieza.
    if (elegido === v) {
      const lib = [...(v.izq.length === 1 ? [v.izq[0].pieza] : []), ...(v.der.length === 1 ? [v.der[0].pieza] : [])];
      emite('x', v.c, region, v.c - region.x0, 'pieza', null, lib);
      recurse({ ...region, x1: v.c }, v.izq);
      recurse({ ...region, x0: v.c }, v.der);
    } else {
      const lib = [...(h.inf.length === 1 ? [h.inf[0].pieza] : []), ...(h.sup.length === 1 ? [h.sup[0].pieza] : [])];
      emite('y', h.c, region, h.c - region.y0, 'pieza', region.y1 - h.c, lib);
      recurse({ ...region, y1: h.c }, h.inf);
      recurse({ ...region, y0: h.c }, h.sup);
    }
  }
  recurse({ x0: 0, y0: 0, x1: tablero.largo, y1: tablero.ancho }, tablero.piezas);
  return { feed, cortes };
}

function resumenReglajes(porTablero) {
  const guia = {}, tope = {};
  for (const id of Object.keys(porTablero)) {
    for (const c of porTablero[id].cortes) {
      if (c.recorta !== 'pieza') continue;
      const t = c.tipo === 'al_hilo' ? guia : tope;
      t[c.cota] = (t[c.cota] || 0) + 1;
    }
  }
  const ord = (o) => Object.entries(o).map(([k, v]) => ({ cota: Number(k), veces: v })).sort((a, b) => b.cota - a.cota);
  return { guia: ord(guia), tope: ord(tope) };
}

// plan: { sobras_usadas:[{sobra_id,largo,ancho}], colocaciones:[{pieza,sobra_id,x,y,w,h}] }
function secuenciaPlan(plan, opts = {}) {
  const porTablero = {};
  for (const s of plan.sobras_usadas) {
    const piezas = plan.colocaciones
      .filter((c) => c.sobra_id === s.sobra_id)
      .map((c) => ({ pieza: c.pieza, x: c.x, y: c.y, w: c.w, h: c.h }));
    porTablero[s.sobra_id] = secuenciaTablero({ id: s.sobra_id, largo: s.largo, ancho: s.ancho, piezas }, opts);
  }
  return { porTablero, resumen: resumenReglajes(porTablero) };
}

module.exports = { secuenciaPlan, secuenciaTablero };
