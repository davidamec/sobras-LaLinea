const g = (id) => document.getElementById(id);

function ver(s) {
  g('sec-reg').classList.toggle('hide', s !== 'reg');
  g('sec-inv').classList.toggle('hide', s !== 'inv');
  g('nav-reg').classList.toggle('active', s === 'reg');
  g('nav-inv').classList.toggle('active', s === 'inv');
  if (s === 'inv') cargarInv();
}
g('nav-reg').addEventListener('click', () => ver('reg'));
g('nav-inv').addEventListener('click', () => ver('inv'));
g('salir').addEventListener('click', () => API.logout());

g('estado').addEventListener('change', () => {
  g('motivo-wrap').classList.toggle('hide', g('estado').value === 'disponible');
});
g('por_refilar').addEventListener('change', () => {
  g('refilado-box').classList.toggle('hide', !g('por_refilar').checked);
});

g('guardar').addEventListener('click', async () => {
  const s = leerFormSobra(g);
  const err = validarSobra(s);
  if (err) { toast(err); return; }
  const r = await API.crear(s);
  if (r && r.error) { toast('Error: ' + r.error); return; }
  toast('Sobra guardada ✓');
  ['largo', 'ancho', 'nota_estado', 'ubicacion'].forEach((i) => (g(i).value = ''));
  refrescarColores();
});

async function refrescarColores() {
  const cols = await API.colores();
  const dl = g('colores'); dl.textContent = '';
  const fc = g('f-color'); fc.innerHTML = '<option value="">Todos</option>';
  Object.keys(cols).forEach((c) => {
    const o = document.createElement('option'); o.value = c; dl.appendChild(o);
    const o2 = document.createElement('option'); o2.value = c; o2.textContent = c; fc.appendChild(o2);
  });
}

async function cargarInv() {
  const p = {};
  if (g('f-color').value) p.color = g('f-color').value;
  if (g('f-estado').value) p.estado = g('f-estado').value;
  const list = await API.listar(p);
  const cont = g('lista');
  if (!list.length) { cont.innerHTML = '<p class="muted">Sin sobras.</p>'; return; }
  cont.textContent = '';
  list.forEach((s) => {
    const div = document.createElement('div'); div.className = 'sobra';
    const ref = s.por_refilar ? ' (útil ' + Math.round(s.largo_util) + '×' + Math.round(s.ancho_util) + ')' : '';
    const left = document.createElement('div');
    const meas = document.createElement('div'); meas.className = 'meas';
    meas.textContent = Math.round(s.largo) + '×' + Math.round(s.ancho) + ' mm' + ref;
    const meta = document.createElement('div'); meta.className = 'meta';
    meta.textContent = s.color + ' · ' + s.grosor + 'mm · x' + s.cantidad +
      (s.ubicacion ? ' · ' + s.ubicacion : '') + (s.nota_estado ? ' · ' + s.nota_estado : '');
    left.appendChild(meas); left.appendChild(meta);
    const right = document.createElement('div'); right.style.textAlign = 'right';
    const b = document.createElement('span'); b.className = 'badge ' + s.estado; b.textContent = s.estado;
    const del = document.createElement('button'); del.className = 'mini danger'; del.style.marginTop = '6px';
    del.textContent = 'Borrar'; del.addEventListener('click', async () => { await API.borrar(s.id); cargarInv(); refrescarColores(); });
    right.appendChild(b); right.appendChild(document.createElement('br')); right.appendChild(del);
    div.appendChild(left); div.appendChild(right); cont.appendChild(div);
  });
}

// Inicio
refrescarColores();
