// Motor de optimización propio en JavaScript (Best-Fit + MaxRects guillotine).
// Reemplazó a opcut/Python. Enfoque de mejor ajuste para sobras reales:
// 1. Piezas pequeñas primero (orden por área ascendente)
// 2. Para cada pieza, buscar la sobra que mejor se ajuste (menor desperdicio)
// 3. Colocar la pieza en la posición óptima dentro de la sobra
// 4. Recalcular los espacios libres tipo MaxRects
// 5. Repetir hasta colocar todas las piezas o agotar sobras

// secuenciaPlan se carga dinámicamente cuando se necesita
// (evita dependencia circular con db/config)
let secuenciaPlan = null;
function getSecuenciaPlan() {
  if (!secuenciaPlan) {
    try { secuenciaPlan = require('./secuencia').secuenciaPlan; } catch (e) {
      // Si no se puede cargar, devolvemos función dummy
      secuenciaPlan = () => ({ porTablero: {}, resumen: { total: 0 } });
    }
  }
  return secuenciaPlan;
}

const KERF_DEFECTO = 4;

// ===== ALGORITMO PROPIO EN JAVASCRIPT (no depende de rectpack) =====
// Implementamos Best-Fit + MaxRects directamente en Node para máximo control.

function ordenarPiezas(piezas) {
  // Piezas pequeñas primero (por área)
  const expandidas = [];
  for (const p of piezas) {
    const n = Math.max(1, parseInt(p.cantidad || 1, 10));
    for (let i = 0; i < n; i++) {
      expandidas.push({
        nombre: n === 1 ? p.nombre : `${p.nombre}-${i + 1}`,
        largo: Number(p.largo),
        ancho: Number(p.ancho),
        puede_rotar: !!p.puede_rotar,
      });
    }
  }
  // Ordenar: piezas pequeñas primero
  expandidas.sort((a, b) => (a.largo * a.ancho) - (b.largo * b.ancho));
  return expandidas;
}

// Espacios libres (MaxRects): mantenemos una lista de rectángulos libres
// en cada sobra. Al colocar una pieza, partimos los espacios libres.
function inicializarEspacios(ancho, largo) {
  return [{ x: 0, y: 0, w: ancho, h: largo }];
}

// Best Short Side Fit: elige el espacio libre que minimiza
// el lado más corto sobrante después de colocar la pieza
function mejorEspacio(espacios, pw, ph) {
  let mejor = null;
  let mejorScore = Infinity;
  for (const e of espacios) {
    if (pw <= e.w + 0.01 && ph <= e.h + 0.01) {
      const score = Math.min(e.w - pw, e.h - ph);
      if (score < mejorScore) { mejorScore = score; mejor = e; }
    }
  }
  return mejor;
}

// Partir espacios libres después de colocar una pieza (algoritmo MaxRects)
// Solo partimos en dos direcciones para evitar fragmentación excesiva
function partirEspacios(espacios, px, py, pw, ph) {
  const nuevos = [];
  for (const e of espacios) {
    // Si no se solapan, conservar
    if (px >= e.x + e.w || px + pw <= e.x || py >= e.y + e.h || py + ph <= e.y) {
      nuevos.push(e);
      continue;
    }
    // Recortar: generar hasta 2 espacios (horizontal y vertical),
    // tomando el área restante más grande posible
    // Espacio a la derecha de la pieza
    if (px + pw < e.x + e.w) {
      nuevos.push({ x: px + pw, y: e.y, w: e.x + e.w - px - pw, h: e.h });
    }
    // Espacio debajo de la pieza (solo el ancho de la pieza)
    if (py + ph < e.y + e.h) {
      nuevos.push({ x: px, y: py + ph, w: pw, h: e.y + e.h - py - ph });
    }
    // Espacio arriba de la pieza (ancho total)
    if (py > e.y) {
      nuevos.push({ x: e.x, y: e.y, w: e.w, h: py - e.y });
    }
    // Espacio a la izquierda de la pieza (altura total del espacio original)
    if (px > e.x) {
      nuevos.push({ x: e.x, y: e.y, w: px - e.x, h: e.h });
    }
  }
  // Eliminar espacios de área 0 y fusionar contenidos
  return nuevos.filter(e => e.w > 0.01 && e.h > 0.01);
}

function colocarPiezaEnSobra(sobra, pieza, kerf) {
  const espacios = sobra.espacios;
  const pw = pieza.largo;
  const ph = pieza.ancho;

  // Evaluar ambas orientaciones, preferir la que siga el grano de la sobra
  let mejorE = null, mejorRotada = false, mejorW = pw, mejorH = ph;
  let mejorScore = Infinity;
  const sobraHorizontal = sobra.ancho >= sobra.largo;

  // Sin rotar
  let e = mejorEspacio(espacios, pw + kerf, ph + kerf);
  if (e) {
    const desp = Math.min(e.w - pw - kerf, e.h - ph - kerf);
    const piezaHorizontal = ph >= pw;
    const score = desp + (sobraHorizontal === piezaHorizontal ? 0 : 1);
    if (score < mejorScore) { mejorScore = score; mejorE = e; mejorRotada = false; mejorW = pw; mejorH = ph; }
  }

  // Rotada (si puede rotar y no es cuadrada)
  if (pieza.puede_rotar && pw !== ph) {
    e = mejorEspacio(espacios, ph + kerf, pw + kerf);
    if (e) {
      const desp = Math.min(e.w - ph - kerf, e.h - pw - kerf);
      const piezaHorizontal = pw >= ph;
      const score = desp + (sobraHorizontal === piezaHorizontal ? 0 : 1);
      if (score < mejorScore) { mejorScore = score; mejorE = e; mejorRotada = true; mejorW = ph; mejorH = pw; }
    }
  }

  if (!mejorE) return null;

  sobra.espacios = partirEspacios(espacios, mejorE.x, mejorE.y, mejorW + kerf, mejorH + kerf);

  return { x: mejorE.x, y: mejorE.y, w: mejorW, h: mejorH, rotada: mejorRotada };
}

// Cuánto desperdicio genera colocar esta pieza en esta sobra
function calcularDesperdicio(sobra, pieza, kerf) {
  const pw = pieza.largo, ph = pieza.ancho;
  const areaPieza = pw * ph;
  // Buscar el mejor espacio
  let e = mejorEspacio(sobra.espacios, pw + kerf, ph + kerf);
  if (!e && pieza.puede_rotar && pw !== ph) {
    e = mejorEspacio(sobra.espacios, ph + kerf, pw + kerf);
  }
  if (!e) return Infinity;
  // Desperdicio: min(sobrante horizontal, sobrante vertical)
  return Math.min(e.w - pw - kerf, e.h - ph - kerf);
}

function ejecutarBestFit(sobras, piezas, kerf) {
  // Inicializar espacios para cada sobra
  const sobrasEstado = sobras.map(s => ({
    id: s.id,
    largo: Number(s.largo_util),
    ancho: Number(s.ancho_util),
    espacios: inicializarEspacios(Number(s.largo_util), Number(s.ancho_util)),
    colocaciones: [],
    usada: false,
  }));

  const colocadas = [];
  const noColocadas = [];
  const piezasCopy = [...piezas]; // ya ordenadas

  for (const pieza of piezasCopy) {
    let mejorSobra = null;
    let mejorScore = -Infinity;

    const pw = pieza.largo, ph = pieza.ancho;
    const areaPieza = pw * ph;

    // Buscar la mejor sobra: priorizar sobras ya usadas (consolidar),
    // evaluar ambas orientaciones pero preferir la que siga el grano de la sobra
    for (const s of sobrasEstado) {
      let bestE = null, bestW = pw, bestH = ph, bestDesp = Infinity;

      // Sin rotar
      let e = mejorEspacio(s.espacios, pw + kerf, ph + kerf);
      if (e) {
        const desp = Math.min(e.w - pw - kerf, e.h - ph - kerf);
        // Bonus por misma orientación que la sobra (menor fragmentación)
        const sobraHorizontal = s.ancho >= s.largo;
        const piezaHorizontal = ph >= pw;
        const bonusOrientacion = (sobraHorizontal === piezaHorizontal) ? 0 : 1;
        if (desp + bonusOrientacion < bestDesp) { bestDesp = desp + bonusOrientacion; bestE = e; bestW = pw; bestH = ph; }
      }

      // Rotada
      if (pieza.puede_rotar && pw !== ph) {
        e = mejorEspacio(s.espacios, ph + kerf, pw + kerf);
        if (e) {
          const desp = Math.min(e.w - ph - kerf, e.h - pw - kerf);
          const sobraHorizontal = s.ancho >= s.largo;
          const piezaHorizontal = pw >= ph;
          const bonusOrientacion = (sobraHorizontal === piezaHorizontal) ? 0 : 1;
          if (desp + bonusOrientacion < bestDesp) { bestDesp = desp + bonusOrientacion; bestE = e; bestW = ph; bestH = pw; }
        }
      }

      if (!bestE) continue;

      // Score: bonus enorme por sobra ya usada, luego por mejor ajuste
      const score = (s.usada ? 1000000 : 0) + (100000 - bestDesp);

      if (score > mejorScore) {
        mejorScore = score;
        mejorSobra = s;
      }
    }

    if (!mejorSobra) {
      noColocadas.push(pieza);
      continue;
    }

    const resultado = colocarPiezaEnSobra(mejorSobra, pieza, kerf);
    if (!resultado) {
      noColocadas.push(pieza);
      continue;
    }

    mejorSobra.usada = true;
    mejorSobra.colocaciones.push({
      pieza: pieza.nombre,
      sobra_id: `S${mejorSobra.id}`,
      x: resultado.x,
      y: resultado.y,
      rotada: resultado.rotada,
      w: resultado.w,
      h: resultado.h,
    });

    colocadas.push({
      pieza: pieza.nombre,
      sobra_id: `S${mejorSobra.id}`,
      x: resultado.x,
      y: resultado.y,
      rotada: resultado.rotada,
      w: resultado.w,
      h: resultado.h,
    });
  }

  return { sobrasEstado, colocadas, noColocadas };
}

// ===== SEGUNDA PASADA: intentar con piezas grandes primero =====
function ordenarPiezasGrandes(piezas) {
  const expandidas = [];
  for (const p of piezas) {
    const n = Math.max(1, parseInt(p.cantidad || 1, 10));
    for (let i = 0; i < n; i++) {
      expandidas.push({
        nombre: n === 1 ? p.nombre : `${p.nombre}-${i + 1}`,
        largo: Number(p.largo),
        ancho: Number(p.ancho),
        puede_rotar: !!p.puede_rotar,
      });
    }
  }
  // Ordenar: piezas grandes primero
  expandidas.sort((a, b) => (b.largo * b.ancho) - (a.largo * a.ancho));
  return expandidas;
}

// ===== TERCERA PASADA: probar con opcut para las no colocadas (fallback) =====
// Esto lo dejamos como opción. Por ahora solo comparamos las dos estrategias.

function calcularAprovechamiento(sobrasEstado, areaPiezas) {
  let areaUsada = 0;
  for (const s of sobrasEstado) {
    if (s.usada) {
      areaUsada += s.largo * s.ancho;
    }
  }
  return areaUsada ? Math.round((1000 * areaPiezas / areaUsada)) / 10 : 0;
}

// Calcular restos (espacios libres finales en sobras usadas)
function calcularRestos(sobrasEstado) {
  const restos = [];
  for (const s of sobrasEstado) {
    if (!s.usada) continue;
    for (const e of s.espacios) {
      if (e.w > 1 && e.h > 1) {
        restos.push({
          sobra_id: `S${s.id}`,
          largo: Math.round(e.w),
          ancho: Math.round(e.h),
          x: e.x,
          y: e.y,
        });
      }
    }
  }
  return restos;
}

// ===== INTERFAZ PÚBLICA (compatible con opcut.js) =====
// estrategia: 'compacto' (menos sobras, todo junto), 'expandido' (distribuir en sobras),
//             'mixto' (probar ambas y elegir la mejor)
async function optimizar(sobras, piezas, kerf = KERF_DEFECTO, estrategia = 'compacto') {
  if (!sobras.length) {
    return { ok: false, error: 'No hay sobras disponibles para ese color y grosor.' };
  }
  if (!piezas.length) {
    return { ok: false, error: 'La lista de piezas está vacía.' };
  }

  // Calcular área total de piezas
  let areaPiezas = 0;
  for (const p of piezas) areaPiezas += Number(p.largo) * Number(p.ancho) * Math.max(1, p.cantidad || 1);
  const areaPiezasM2 = (areaPiezas / 1_000_000).toFixed(2) + ' m²';

  // Validar que cada pieza cabe en al menos una sobra
  for (const p of piezas) {
    const cabe = (s) => {
      const pl = Number(p.largo), pa = Number(p.ancho);
      const sl = Number(s.largo_util), sa = Number(s.ancho_util);
      const fit = (l, a) => l <= sl + 0.01 && a <= sa + 0.01;
      const puedeRotar = !!p.puede_rotar;
      return fit(pl, pa) || (puedeRotar && fit(pa, pl));
    };
    const n = Math.max(1, parseInt(p.cantidad || 1, 10));
    if (!sobras.some(cabe)) {
      return { ok: false, error: `La pieza "${p.nombre}" (${p.largo}×${p.ancho}) no cabe en ninguna sobra disponible.` };
    }
  }

  // Expandir sobras por cantidad: una fila con cantidad ×N son N hojas reales.
  // Cada copia recibe un id "12#2" (parseInt lo reduce al id real 12 en el resto del sistema).
  const sobrasExp = [];
  for (const s of sobras) {
    const n = Math.max(1, parseInt(s.cantidad || 1, 10));
    for (let i = 0; i < n; i++) {
      sobrasExp.push({ ...s, id: n === 1 ? s.id : `${s.id}#${i + 1}`, cantidad: 1 });
    }
  }
  sobras = sobrasExp;

  const totalPiezas = ordenarPiezas(piezas).length;

  // Definir estrategias de orden de sobras
  let ordenesSobras;
  if (estrategia === 'compacto') {
    // Compacto: sobras chicas primero (gastar las pequeñas)
    ordenesSobras = [
      { label: 'compacto ↓', orden: 'chicas' },
    ];
  } else if (estrategia === 'expandido') {
    // Expandido: sobras grandes primero (distribuir, preservar chicas)
    ordenesSobras = [
      { label: 'expandido ↓', orden: 'grandes' },
    ];
  } else {
    // Mixto: probar ambos y elegir el mejor
    ordenesSobras = [
      { label: 'mixto ↓', orden: 'chicas' },
      { label: 'mixto ↑', orden: 'grandes' },
    ];
  }

  let mejor = null;
  let mejorEtiqueta = '';

  const piezasChicas = ordenarPiezas(piezas);
  const piezasGrandes = ordenarPiezasGrandes(piezas);

  for (const ordenSobras of ordenesSobras) {
    // Ordenar sobras según estrategia
    const sobrasOrd = [...sobras].sort((a, b) => {
      const area = (Number(a.largo_util) * Number(a.ancho_util)) - (Number(b.largo_util) * Number(b.ancho_util));
      return ordenSobras.orden === 'chicas' ? area : -area;
    });

    // Probar ambos ordenamientos de piezas
    for (const ordenPiezas of [
      { label: '↓', piezas: piezasChicas },
      { label: '↑', piezas: piezasGrandes },
    ]) {
      // Probar con 1, 2, 3... N sobras
      for (let nSobras = 1; nSobras <= sobrasOrd.length; nSobras++) {
        if (mejor && nSobras > mejor.sobrasUsadas + 1) break;

        const subset = sobrasOrd.slice(0, nSobras);
        const r = ejecutarBestFit(subset, ordenPiezas.piezas, kerf);

        if (r.colocadas.length < totalPiezas) continue;

        const aprov = calcularAprovechamiento(r.sobrasEstado, areaPiezas);
        const sobrasUsadas = r.sobrasEstado.filter(s => s.usada).length;

        if (!mejor || sobrasUsadas < mejor.sobrasUsadas ||
            (sobrasUsadas === mejor.sobrasUsadas && aprov > mejor.aprov)) {
          mejor = { ...r, aprov, sobrasUsadas, subset: nSobras };
          mejorEtiqueta = ordenSobras.label + ' ' + ordenPiezas.label + ' · ' + sobrasUsadas + ' sobra(s) (' + aprov + '%)';
        }

        if (aprov >= 85) break;
      }
    }
  }

  if (!mejor) {
    return {
      ok: false,
      error: 'No se encontró combinación que coloque todas las piezas. Revisa medidas o libera más sobras.',
      areaPiezas: areaPiezasM2
    };
  }

  const { sobrasEstado, colocadas } = mejor;

  // Construir resultado en formato compatible con dibujarPlan
  const sobras_usadas = sobrasEstado
    .filter(s => s.usada)
    .map(s => ({
      sobra_id: `S${s.id}`,
      largo: s.largo,
      ancho: s.ancho,
    }));

  const aprov = calcularAprovechamiento(sobrasEstado, areaPiezas);
  const restos = calcularRestos(sobrasEstado);

  // Calcular secuencia de cortes tipo guillotina
  const sp = getSecuenciaPlan();
  const sec = sp({ sobras_usadas, colocaciones: colocadas }, { kerf });

  // Construir lista de intentos para el debug
  const intentos = [
    { etiqueta: mejorEtiqueta, ok: true },
  ];

  return {
    ok: true,
    motor: 'rectpack (best-fit JS)',
    sobras_usadas,
    colocaciones: colocadas,
    restos,
    aprovechamiento_pct: aprov,
    secuencia: sec.porTablero,
    reglajes: sec.resumen,
    candidatas: sobras.length,
    sobras_totales: sobras.length,
    modo_seleccion: 'best-fit (menor desperdicio)',
    area_piezas: areaPiezasM2,
    intentos,
  };
}

module.exports = { optimizar, KERF_DEFECTO };
