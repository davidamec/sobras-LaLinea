
// ===== CORTE EN COLORES =====
let ocMueblesCargados = []; // muebles cargados en la pestaña colores
let ocPiezasSueltas = [];   // piezas sueltas con color

function actualizarOcKerf() {
  const el = g('oc-kerf-nota');
  if (el) el.textContent = 'Ancho de sierra: ' + window.KERF_REFILADO + ' mm';
}

const mkOpt = (val, txt) => { const o = document.createElement('option'); o.value = val; o.textContent = txt; return o; };

async function cargarOcMuebles() {
  // Asegurar que los materiales esten cargados
  if (!window.MATERIALES || !window.MATERIALES.length) {
    try { window.MATERIALES = await API.materiales(); } catch (e) { /* sin conexion */ }
  }

  const sel = g('oc-mueble'), selPar = g('oc-par-mueble');
  sel.textContent = ''; selPar.textContent = '';
  sel.appendChild(mkOpt('', '— Seleccionar mueble —'));
  selPar.appendChild(mkOpt('', '— Mueble paramétrico —'));

  try {
    const muebles = await API.muebles();
    muebles.forEach(m => {
      sel.appendChild(mkOpt(m.id, m.nombre + ' (' + m.piezas.length + ' pza)'));
    });
  } catch (e) { /* vacío */ }

  try {
    const params = await API.parametricos();
    // Guardar datos completos para acceder a variables por defecto
    window._ocParamsCache = {};
    params.forEach(m => {
      selPar.appendChild(mkOpt(m.id, '🧮 ' + m.nombre));
      window._ocParamsCache[m.id] = m;
    });
  } catch (e) { /* vacío */ }
}

// Al seleccionar un parametrico, cargar medidas por defecto
g('oc-par-mueble').addEventListener('change', () => {
  const id = parseInt(g('oc-par-mueble').value);
  const m = (window._ocParamsCache || {})[id];
  if (m && m.variables) {
    const v = m.variables;
    g('oc-par-ancho').value = (v.ancho || {}).defecto || '';
    g('oc-par-fondo').value = (v.fondo || {}).defecto || '';
    g('oc-par-alto').value = (v.alto || {}).defecto || '';
  } else {
    g('oc-par-ancho').value = '';
    g('oc-par-fondo').value = '';
    g('oc-par-alto').value = '';
  }
});

// Cargar mueble normal con colores
g('oc-mueble-add').addEventListener('click', async () => {
  const id = parseInt(g('oc-mueble').value);
  if (!id) return;
  const cant = Math.max(1, parseInt(g('oc-mueble-cant').value || '1'));
  try {
    const m = await API.mueble(id);
    if (!m || !m.piezas) return;
    ocMueblesCargados.push({
      nombre: m.nombre + (cant > 1 ? ' ×' + cant : ''),
      cantidad: cant,
      foto: m.foto || null,
      piezas: m.piezas.map(p => ({
        nombre: p.nombre,
        largo: p.largo_fijo || Number(p.largo),
        ancho: p.ancho_fijo || Number(p.ancho),
        cantidad: p.cantidad || 1,
        material_id: p.material_id || null,
        puede_rotar: p.puede_rotar !== false,
        cantos: p.cantos || [],
      })),
    });
    renderOcCargados();
  } catch (e) { console.error('Error al cargar mueble:', e); toast('Error al cargar mueble: ' + (e.message || 'revisa consola')); }
});

// Cargar mueble paramétrico con colores
g('oc-par-add').addEventListener('click', async () => {
  const id = parseInt(g('oc-par-mueble').value);
  if (!id) return;
  const ancho = parseFloat(g('oc-par-ancho').value) || 0;
  const fondo = parseFloat(g('oc-par-fondo').value) || 0;
  const alto = parseFloat(g('oc-par-alto').value) || 0;
  if (!ancho || !fondo || !alto) { toast('Ingresa Ancho, Fondo y Alto'); return; }
  const cant = Math.max(1, parseInt(g('oc-par-cant').value || '1'));

  try {
    const r = await API.evaluarParametrico(id, { ancho, fondo, alto });
    if (r.error) { toast(r.error); return; }
    const parM = (window._ocParamsCache || {})[id];
    ocMueblesCargados.push({
      nombre: '🧮 ' + r.nombre + ' (' + ancho + '×' + fondo + '×' + alto + ')' + (cant > 1 ? ' ×' + cant : ''),
      cantidad: cant,
      paramId: id,
      foto: parM ? parM.foto : null,
      vars: { ancho, fondo, alto },
      piezas: (r.piezas || []).map(p => ({
        nombre: p.nombre,
        largo: Number(p.largo),
        ancho: Number(p.ancho),
        cantidad: p.cantidad || 1,
        material_id: p.material_id || null,
        puede_rotar: p.puede_rotar !== false,
        cantos: p.cantos || [],
      })),
    });
    renderOcCargados();
  } catch (e) { console.error('Error al evaluar paramétrico:', e); toast('Error al evaluar paramétrico: ' + (e.message || 'revisa consola')); }
});

function renderOcCargados() {
  const cont = g('oc-muebles-cargados'); cont.textContent = '';
  if (!ocMueblesCargados.length) { cont.innerHTML = '<p class="muted">Carga un mueble con colores para empezar.</p>'; return; }

  ocMueblesCargados.forEach((c, idx) => {
    const card = document.createElement('details'); card.className = 'mue-cargado'; card.open = ocMueblesCargados.length <= 2;

    // Boton eliminar fuera del summary (accesibilidad)
    const delBar = document.createElement('div');
    delBar.style.cssText = 'display:flex;justify-content:flex-end;margin-bottom:4px';
    const del = document.createElement('button'); del.className = 'ghost mini'; del.textContent = '✕ Eliminar';
    del.style.cssText = 'color:var(--warn)';
    del.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); ocMueblesCargados.splice(idx, 1); renderOcCargados(); });
    delBar.appendChild(del);
    card.appendChild(delBar);

    const summary = document.createElement('summary'); summary.className = 'mc-head';
    const t = document.createElement('span'); t.innerHTML = '<b>' + c.nombre + '</b> — ' + c.piezas.length + ' piezas';
    summary.appendChild(t);
    card.appendChild(summary);

    // Botón actualizar para paramétricos
    if (c.paramId) {
      const updDiv = document.createElement('div');
      updDiv.style.cssText = 'margin:8px 0;padding:8px;background:var(--card-2);border-radius:var(--r-sm)';
      updDiv.innerHTML = '<b>🔄 Actualizar medidas</b>' +
        '<div style="display:flex;gap:6px;margin-top:4px">' +
        '<label style="flex:1;display:flex;flex-direction:column;font-size:10px;color:var(--muted);gap:2px">Ancho (frente)<input class="oc-upd-ancho" type="number" value="' + (c.vars?.ancho || '') + '"></label>' +
        '<label style="flex:1;display:flex;flex-direction:column;font-size:10px;color:var(--muted);gap:2px">Fondo (prof.)<input class="oc-upd-fondo" type="number" value="' + (c.vars?.fondo || '') + '"></label>' +
        '<label style="flex:1;display:flex;flex-direction:column;font-size:10px;color:var(--muted);gap:2px">Alto<input class="oc-upd-alto" type="number" value="' + (c.vars?.alto || '') + '"></label>' +
        '<button class="oc-upd-btn ghost mini" style="align-self:flex-end">Actualizar</button></div>';
      card.appendChild(updDiv);
    }

    card.appendChild(summary);

    // Layout flex: foto + tabla
    const flexRow = document.createElement('div');
    flexRow.style.cssText = 'display:flex;gap:12px;align-items:flex-start';
    // Foto del mueble
    if (c.foto) {
      const fotoWrap = document.createElement('div');
      fotoWrap.style.cssText = 'flex-shrink:0;display:flex;align-items:center;min-height:60px';
      const img = document.createElement('img');
      img.src = '/img/muebles/' + c.foto;
      img.style.cssText = 'max-width:120px;max-height:90px;border-radius:6px;border:1px solid var(--line)';
      fotoWrap.appendChild(img);
      flexRow.appendChild(fotoWrap);
    }
    // Tabla de piezas
    const tablaWrap = document.createElement('div'); tablaWrap.style.cssText = 'flex:1;min-width:0';
    const table = document.createElement('table');
    table.innerHTML = '<thead><tr><th>Pieza</th><th style="width:50px">Largo</th><th style="width:50px">Ancho</th><th style="width:42px">Cant</th><th>Color</th><th style="width:38px">Rota</th></tr></thead><tbody></tbody>';
    const tbody = table.querySelector('tbody');
    c.piezas.forEach((p, pIdx) => {
      const tr = document.createElement('tr');
      tr.innerHTML =
        '<td>' + p.nombre + '</td>' +
        '<td>' + Math.round(p.largo) + '</td>' +
        '<td>' + Math.round(p.ancho) + '</td>' +
        '<td>' + p.cantidad + '</td>' +
        '<td><select data-oc-idx="' + idx + '" data-oc-pieza="' + pIdx + '" class="oc-color-sel" style="font-size:12px;padding:2px"></select></td>' +
        '<td><input type="checkbox" ' + (p.puede_rotar ? 'checked' : '') + ' data-oc-idx="' + idx + '" data-oc-pieza="' + pIdx + '" data-oc-field="puede_rotar"></td>';
      tbody.appendChild(tr);

      // Llenar selector de color después
      const sel = tr.querySelector('.oc-color-sel');
      llenarSelectorColor(sel, p.material_id);
    });
    tablaWrap.appendChild(table);
    flexRow.appendChild(tablaWrap);
    card.appendChild(flexRow);
    cont.appendChild(card);
  });
}

function llenarSelectorColor(sel, materialIdActual) {
  sel.textContent = '';
  // Agregar opción vacía
  const optVacia = document.createElement('option'); optVacia.value = ''; optVacia.textContent = '— sin color —';
  sel.appendChild(optVacia);

  const mats = window.MATERIALES || [];
  const coloresUnicos = new Map();
  mats.forEach(m => {
    const key = m.id;
    if (!coloresUnicos.has(key)) {
      coloresUnicos.set(key, { id: m.id, label: (m.nombre_marca || '') + ' ' + m.color + ' ' + m.grosor + 'mm' });
    }
  });

  coloresUnicos.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v.id;
    opt.textContent = v.label;
    if (v.id === materialIdActual) opt.selected = true;
    sel.appendChild(opt);
  });

  sel.addEventListener('change', () => {
    const idx = parseInt(sel.dataset.ocIdx);
    const pIdx = parseInt(sel.dataset.ocPieza);
    if (ocMueblesCargados[idx] && ocMueblesCargados[idx].piezas[pIdx]) {
      ocMueblesCargados[idx].piezas[pIdx].material_id = sel.value ? parseInt(sel.value) : null;
    }
  });
}

// Delegación de eventos para checkboxes y botones dentro de oc-muebles-cargados
g('oc-muebles-cargados').addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset.ocIdx != null && el.dataset.ocPieza != null && el.dataset.ocField) {
    const idx = parseInt(el.dataset.ocIdx), pIdx = parseInt(el.dataset.ocPieza);
    if (ocMueblesCargados[idx] && ocMueblesCargados[idx].piezas[pIdx]) {
      ocMueblesCargados[idx].piezas[pIdx][el.dataset.ocField] = el.checked;
    }
  }
});

g('oc-muebles-cargados').addEventListener('click', async (ev) => {
  if (ev.target.classList.contains('oc-upd-btn')) {
    ev.preventDefault();
    const card = ev.target.closest('details');
    const idxEl = card.querySelector('[data-oc-idx]');
    if (!idxEl) return;
    const idx = parseInt(idxEl.dataset.ocIdx);
    const ancho = parseFloat(card.querySelector('.oc-upd-ancho').value) || 0;
    const fondo = parseFloat(card.querySelector('.oc-upd-fondo').value) || 0;
    const alto = parseFloat(card.querySelector('.oc-upd-alto').value) || 0;
    if (!ancho || !fondo || !alto) { toast('Ingresa medidas válidas'); return; }

    const c = ocMueblesCargados[idx];
    if (!c || !c.paramId) return;
    try {
      const r = await API.evaluarParametrico(c.paramId, { ancho, fondo, alto });
      if (r.error) { toast(r.error); return; }
      c.vars = { ancho, fondo, alto };
      // Merge: conservar material_id, cantos, puede_rotar y cantidad
      // actual de cada pieza; solo reemplazar largo/ancho con las
      // nuevas medidas calculadas por la formula.
      const mapaViejas = new Map();
      c.piezas.forEach(p => {
        // Guardar datos por cada instancia (nombre + indice) para
        // preservar asignaciones de color por pieza.
        const key = p.nombre;
        if (!mapaViejas.has(key)) mapaViejas.set(key, []);
        mapaViejas.get(key).push(p);
      });
      c.piezas = (r.piezas || []).map((p, i) => {
        const cola = mapaViejas.get(p.nombre) || [];
        const vieja = cola.length ? cola.shift() : null;
        return {
          nombre: p.nombre,
          largo: Number(p.largo),
          ancho: Number(p.ancho),
          // Preservar material, rotacion y cantos del usuario
          cantidad: vieja ? vieja.cantidad : (p.cantidad || 1),
          material_id: vieja ? vieja.material_id : (p.material_id || null),
          puede_rotar: vieja ? vieja.puede_rotar : (p.puede_rotar !== false),
          cantos: vieja ? vieja.cantos : (p.cantos || []),
        };
      });
      renderOcCargados();
      toast('Medidas actualizadas ✓ — colores y configuración conservados');
    } catch (e) { toast('Error al actualizar'); }
  }
});

// Piezas sueltas con color
function filaOcPieza(nombre = '', largo = '', ancho = '', cant = '1', matId = '', rota = true) {
  const tr = document.createElement('tr');
  tr.innerHTML =
    '<td><input value="' + nombre + '" placeholder="Nombre" style="width:80px"></td>' +
    '<td><input value="' + largo + '" type="number" min="1" style="width:60px"></td>' +
    '<td><input value="' + ancho + '" type="number" min="1" style="width:60px"></td>' +
    '<td><input value="' + cant + '" type="number" min="1" style="width:50px"></td>' +
    '<td><select class="oc-pieza-color" style="width:100px;font-size:12px;padding:2px"></select></td>' +
    '<td><input type="checkbox" ' + (rota ? 'checked' : '') + ' style="width:auto"></td>' +
    '<td><button class="ghost mini" onclick="this.closest(\'tr\').remove()">✕</button></td>';
  const sel = tr.querySelector('.oc-pieza-color');
  llenarSelectorColor(sel, matId ? parseInt(matId) : null);
  return tr;
}

g('oc-add-pieza').addEventListener('click', () => {
  g('oc-piezas').appendChild(filaOcPieza());
});

// Optimizar colores
g('btn-oc-opt').addEventListener('click', async () => {
  // Recolectar piezas por material
  const grupos = {}; // material_id → { material_id, piezas: [] }
  window.CANTOS_OPT = {}; // Reinicializar para esta optimizacion

  // De muebles cargados
  ocMueblesCargados.forEach(c => {
    const cantMueble = c.cantidad || 1;
    const nombreBase = (c.nombre || '').replace(/ ×\d+$/, '').replace(/^🧮 /, '');
    for (let copia = 1; copia <= cantMueble; copia++) {
      const sufijo = cantMueble > 1 ? ' ' + copia + '/' + cantMueble : '';
      c.piezas.forEach(p => {
        if (!p.material_id) return;
        if (!grupos[p.material_id]) grupos[p.material_id] = { material_id: p.material_id, piezas: [] };
        const nombre = nombreBase + sufijo + '·' + p.nombre;
        grupos[p.material_id].piezas.push({
          nombre,
          largo: Math.round(p.largo),
          ancho: Math.round(p.ancho),
          cantidad: p.cantidad,
          puede_rotar: p.puede_rotar,
        });
        if (p.cantos && p.cantos.length) window.CANTOS_OPT[nombre] = p.cantos;
      });
    }
  });

  // De piezas sueltas
  Array.from(g('oc-piezas').querySelectorAll('tr')).forEach(tr => {
    const inputs = tr.querySelectorAll('input');
    const sel = tr.querySelector('select');
    const matId = sel ? sel.value : '';
    if (!matId) return;
    const nombre = inputs[0].value.trim();
    const largo = parseFloat(inputs[1].value);
    const ancho = parseFloat(inputs[2].value);
    const cant = parseInt(inputs[3].value) || 1;
    const rota = inputs[4].checked;
    if (!nombre || !largo || !ancho) return;

    if (!grupos[matId]) grupos[matId] = { material_id: parseInt(matId), piezas: [] };
    grupos[matId].piezas.push({ nombre, largo, ancho, cantidad: cant, puede_rotar: rota });
  });

  const listaGrupos = Object.values(grupos);
  if (!listaGrupos.length) { toast('No hay piezas con color asignado'); return; }

  const usarTableros = g('oc-usar-tableros').checked;
  const kerf = window.KERF_REFILADO || 4;

  g('btn-oc-opt').disabled = true; g('btn-oc-opt').textContent = 'Optimizando...';
  g('oc-planes').innerHTML = '<p class="muted">Calculando...</p>';

  try {
    const data = await API.optimizarColores({ grupos: listaGrupos, kerf, usar_tableros: usarTableros });

    const cont = g('oc-planes'); cont.textContent = '';

    if (!data.resultados || !data.resultados.length) {
      cont.innerHTML = '<p class="result-bad">Sin resultados.</p>';
      return;
    }

    // Mostrar errores por material/color si alguno fallo (antes de los planes)
    const fallidos = data.resultados.filter(r => !r.ok);
    if (fallidos.length) {
      const errDiv = document.createElement('div');
      errDiv.style.cssText = 'background:var(--card-2);border:1px solid var(--warn);border-radius:var(--r-sm);padding:10px 14px;margin-bottom:16px;font-size:13px';
      let errHtml = '<b style="color:var(--warn)">⚠️ Materiales sin solución:</b><ul style="margin:6px 0 0;padding-left:18px">';
      fallidos.forEach(r => {
        const matLabel = r.color ? (r.marca || 'Sin marca') + ' · ' + r.color + ' · ' + r.grosor + 'mm' : 'Material #' + r.material_id;
        const motivo = r.error || 'No se encontró combinación';
        errHtml += `<li><b>${matLabel}</b> → ${motivo}</li>`;
      });
      errHtml += '</ul>';
      errDiv.innerHTML = errHtml;
      cont.appendChild(errDiv);
    }

    // Mostrar cada plan por color
    data.resultados.forEach((res, i) => {
      const colorDiv = document.createElement('div');
      colorDiv.className = 'color-bloque';

      const label = document.createElement('div');
      label.className = 'titulo';
      label.textContent = (res.color || 'Color #' + (i + 1)) + ' · ' + (res.grosor || '') + 'mm' +
        (res.marca ? ' · ' + res.marca : '');
      colorDiv.appendChild(label);

      if (!res.ok) {
        const err = document.createElement('p');
        err.className = 'result-bad'; err.textContent = '✗ ' + (res.error || 'Sin solución');
        colorDiv.appendChild(err);
        cont.appendChild(colorDiv);
        return;
      }

      // Reutilizar dibujarPlan para cada resultado
      const planDiv = document.createElement('div');
      window.dibujarPlan(res, planDiv);
      colorDiv.appendChild(planDiv);
      cont.appendChild(colorDiv);
    });

    // Resumen y boton unico
    const okCount = data.resultados.filter(r => r.ok).length;
    const summary = document.createElement('p');
    summary.style.cssText = 'margin-top:12px;font-size:13px;color:var(--muted)';
    summary.textContent = okCount + '/' + data.resultados.length + ' colores optimizados correctamente';
    cont.appendChild(summary);

    // Boton unico para guardar todos los colores
    if (okCount > 0) {
      const btnGuardar = document.createElement('button');
      btnGuardar.textContent = '💾 Guardar orden (' + okCount + ' colores)';
      btnGuardar.style.cssText = 'margin-top:8px;width:100%;background:var(--accent);color:#000;font-weight:600';
      btnGuardar.addEventListener('click', () => guardarOrdenColores(data.resultados));
      cont.appendChild(btnGuardar);
    }

  } catch (e) {
    console.error('Error optimizar colores:', e);
    g('oc-planes').innerHTML = '<p class="result-bad">Error de conexión: ' + (e.message || 'desconocido') + '</p>';
  } finally {
    g('btn-oc-opt').disabled = false; g('btn-oc-opt').textContent = '🎨 Optimizar colores';
  }
});

async function guardarOrdenColores(resultados) {
  // Guardar una sola orden con todos los colores
  const planes = resultados
    .filter(r => r.ok)
    .map(r => {
      const ids = (r.sobras_usadas || []).map((s) => parseInt(String(s.sobra_id).replace(/^S/, ''), 10));
      const esTableros = r.modo === 'tableros';
      return {
      material_id: r.material_id,
      color: r.color || '',
      grosor: r.grosor || 0,
      marca: r.marca || '',
      aprovechamiento_pct: r.aprovechamiento_pct || 0,
      sobras_usadas: (r.sobras_usadas || []).length,
      sobras_ids: esTableros ? [] : ids,
      tableros_ids: esTableros ? ids : [],
      plan: r,
      cantos_piezas: window.CANTOS_OPT || {},
    };
    });

  if (!planes.length) { toast('No hay planes para guardar'); return; }

  try {
    const r = await API.guardarOrdenColores({
      planes,
      muebles: ocMueblesCargados.map(m => ({
        nombre: m.nombre,
        foto: m.foto || null,
      })),
    });
    if (r && r.ok) {
      toast('Orden de corte N°' + r.id + ' guardada (' + planes.length + ' colores) ✓');
    } else {
      toast((r && r.error) || 'Error al guardar orden');
    }
  } catch (e) {
    toast('Error de conexión al guardar orden');
  }
}
