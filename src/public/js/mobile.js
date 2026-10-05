const g = (id) => document.getElementById(id);

function ver(s) {
  g('sec-reg').classList.toggle('hide', s !== 'reg');
  g('sec-inv').classList.toggle('hide', s !== 'inv');
  g('sec-tab').classList.toggle('hide', s !== 'tab');
  g('nav-reg').classList.toggle('active', s === 'reg');
  g('nav-inv').classList.toggle('active', s === 'inv');
  g('nav-tab').classList.toggle('active', s === 'tab');
  if (s === 'inv') cargarInv();
  if (s === 'tab') cargarTableros();
}
g('nav-reg').addEventListener('click', () => ver('reg'));
g('nav-inv').addEventListener('click', () => ver('inv'));
g('nav-tab').addEventListener('click', () => ver('tab'));
g('salir').addEventListener('click', () => API.logout());

initRefilado(g);

g('guardar').addEventListener('click', async () => {
  const s = leerFormSobra(g);
  const err = validarSobra(s);
  if (err) { toast(err); return; }
  const r = await API.crear(s);
  if (r && r.error) { toast('Error: ' + r.error); return; }
  toast('Sobra guardada ✓');
  ['largo', 'ancho', 'nota_estado', 'ubicacion'].forEach((i) => (g(i).value = ''));
  LADOS_REFIL.forEach((id) => (g(id).value = 0));
  g('por_refilar').checked = false; g('refilado-box').classList.add('hide'); sincronizarRefilado(g);
});

g('f-material').addEventListener('change', cargarInv);
g('f-estado').addEventListener('change', cargarInv);

g('et-ultimas').addEventListener('click', async () => {
  const n = Math.max(1, parseInt(g('et-num').value || '20', 10));
  const list = await API.listar();
  const ids = list.slice(0, n).map((s) => s.id);
  if (!ids.length) { toast('No hay sobras'); return; }
  window.open('/etiquetas?tipo=sobras&ids=' + ids.join(','), '_blank');
});

async function refrescarMateriales() {
  await llenarSelectMaterial(g('material'), g('material').value);
  const mats = window.MATERIALES || [];
  const fm = g('f-material'); fm.innerHTML = '<option value="">Todos</option>';
  mats.forEach((m) => { const o = document.createElement('option'); o.value = m.id; o.textContent = m.nombre; fm.appendChild(o); });
  actualizarVetaHint();
}
function actualizarVetaHint() {
  const mat = materialPorId(g('material').value);
  g('veta-hint').classList.toggle('hide', !(mat && mat.tiene_veta));
}
g('material').addEventListener('change', actualizarVetaHint);

async function cargarInv() {
  const p = {};
  if (g('f-material').value) p.material_id = g('f-material').value;
  if (g('f-estado').value) p.estado = g('f-estado').value;
  // Las utilizadas no se listan aquí (en escritorio tienen su propia pestaña).
  const list = (await API.listar(p)).filter((s) => s.estado !== 'utilizada');
  const cont = g('lista');
  if (!list.length) { cont.innerHTML = '<p class="muted">Sin sobras.</p>'; return; }
  cont.textContent = '';
  list.forEach((s) => {
    const div = document.createElement('div'); div.className = 'sobra';
    const ref = s.por_refilar ? ' (útil ' + Math.round(s.largo_util) + '×' + Math.round(s.ancho_util) + ')' : '';
    const left = document.createElement('div');
    const meas = document.createElement('div'); meas.className = 'meas';
    meas.textContent = Math.round(s.largo) + '×' + Math.round(s.ancho) + ' mm ×' + s.cantidad + ref;
    const meta = document.createElement('div'); meta.className = 'meta';
    meta.textContent = s.material_nombre + ' · ' + fmtMoneda(s.costo_total) +
      (s.ubicacion ? ' · ' + s.ubicacion : '') + (s.nota_estado ? ' · ' + s.nota_estado : '');
    left.appendChild(meas); left.appendChild(meta);
    const right = document.createElement('div'); right.style.textAlign = 'right';
    const b = document.createElement('span'); b.className = 'badge ' + s.estado; b.textContent = s.estado;
    const del = document.createElement('button'); del.className = 'mini danger'; del.style.marginTop = '6px';
    del.textContent = 'Borrar'; del.addEventListener('click', async () => { await API.borrar(s.id); cargarInv(); });
    right.appendChild(b); right.appendChild(document.createElement('br')); right.appendChild(del);
    div.appendChild(left); div.appendChild(right); cont.appendChild(div);
  });
}

async function cargarTableros() {
  const list = await API.tableros();
  const cont = g('t-lista');
  if (!list.length) { cont.innerHTML = '<p class="muted">Sin tableros.</p>'; return; }
  cont.textContent = '';
  list.forEach((t) => {
    const div = document.createElement('div'); div.className = 'sobra';
    const left = document.createElement('div');
    const meas = document.createElement('div'); meas.className = 'meas';
    meas.textContent = Math.round(t.largo) + '×' + Math.round(t.ancho) + ' mm ×' + t.cantidad;
    const meta = document.createElement('div'); meta.className = 'meta';
    meta.textContent = t.material_nombre + ' · ' + fmtMoneda(t.costo_total) + (t.ubicacion ? ' · ' + t.ubicacion : '');
    left.appendChild(meas); left.appendChild(meta);
    const right = document.createElement('div'); right.style.textAlign = 'right';
    const b = document.createElement('span'); b.className = 'badge ' + t.estado; b.textContent = t.estado;
    right.appendChild(b);
    div.appendChild(left); div.appendChild(right); cont.appendChild(div);
  });
}

// Inicio
refrescarMateriales();
