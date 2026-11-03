// Registro de trabajos (compartido escritorio/móvil): proyectos culminados y cobrados, lo cobrado por mes con
// su ganancia, y por trabajo: fecha de cobro, notas y fotos del trabajo realizado.
// Lo cobrado = precio final del proyecto (totales.final: el negociado o, si no hay, el calculado), CON IVA;
// se cuenta en el mes de la fecha de cobro. La ganancia es la del precio final (ver costos.conPrecioFinal).
// Todo queda en window.RT (IIFE: no choca con los nombres globales de desktop.js / mobile.js).
(function () {
  const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const CAMPOS = ['total', 'iva', 'subtotal', 'costo', 'ganancia'];
  const r2 = (x) => Math.round(x * 100) / 100;
  const el = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  };
  const boton = (txt, cls, fn) => { const b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const hoy = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  // '2026-10-03' -> '03/10/2026' sin pasar por Date (la zona horaria no cambia el día).
  const fecha = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');
  const urlFoto = (id, mini) => '/api/proyectos/fotos/' + id + (mini ? '?mini=1' : '');
  const anioDe = (p) => Number(String(p.cobrado_fecha).slice(0, 4));
  const mesDe = (p) => Number(String(p.cobrado_fecha).slice(5, 7));

  // Años con trabajos cobrados, más el actual, del más reciente al más antiguo.
  function anios(proyectos) {
    const s = new Set([new Date().getFullYear()]);
    proyectos.forEach((p) => { if (p.cobrado_fecha) s.add(anioDe(p)); });
    return [...s].sort((a, b) => b - a);
  }
  // Totales de cada mes del año y del año: { meses: [{ mes, nombre, trabajos, total, iva, subtotal, costo, ganancia, margen }], anual }.
  // margen = ganancia / precio sin IVA (igual que en el resumen del proyecto).
  function resumen(proyectos, anio) {
    const vacio = () => ({ trabajos: 0, total: 0, iva: 0, subtotal: 0, costo: 0, ganancia: 0 });
    const meses = MESES.map((nombre, i) => ({ mes: i + 1, nombre, ...vacio() }));
    const anual = vacio();
    proyectos.forEach((p) => {
      if (!p.cobrado_fecha || anioDe(p) !== anio) return;
      const f = p.totales.final;
      [meses[mesDe(p) - 1], anual].forEach((x) => {
        x.trabajos++; x.total += f.total; x.iva += f.iva; x.subtotal += f.subtotal; x.costo += p.totales.costo; x.ganancia += f.ganancia;
      });
    });
    [...meses, anual].forEach((x) => {
      CAMPOS.forEach((k) => { x[k] = r2(x[k]); });
      x.margen = x.subtotal > 0 ? r2(x.ganancia / x.subtotal * 100) : 0;
    });
    return { meses, anual };
  }
  // Trabajos cobrados del año (y del mes, si se da), del cobro más reciente al más antiguo.
  function cobrados(proyectos, anio, mes) {
    return proyectos.filter((p) => p.cobrado_fecha && anioDe(p) === anio && (!mes || mesDe(p) === mes))
      .sort((a, b) => (a.cobrado_fecha < b.cobrado_fecha ? 1 : a.cobrado_fecha > b.cobrado_fecha ? -1 : b.id - a.id));
  }

  // Marca (fecha = hoy, o la dada) o desmarca un proyecto como culminado y cobrado. Desmarcar pide confirmación.
  // Actualiza p.cobrado_fecha. Devuelve true si cambió.
  async function marcarCobrado(p, si, f) {
    if (!si && !confirm('¿Quitar «' + p.nombre + '» de los trabajos cobrados? Sale del Registro de trabajos; sus notas y fotos se conservan.')) return false;
    const r = await API.registroProyecto(p.id, { cobrado_fecha: si ? (f || hoy()) : null });
    if (!r || r.error) { toast('Error: ' + ((r && r.error) || 'sin respuesta del servidor')); return false; }
    p.cobrado_fecha = r.cobrado_fecha;
    toast(si ? '«' + p.nombre + '» culminado y cobrado ✓ (' + fecha(r.cobrado_fecha) + ')' : '«' + p.nombre + '» ya no está como cobrado');
    return true;
  }

  // Visor de fotos a pantalla completa: ‹ › (o deslizar), Esc o tocar fuera para cerrar.
  function verFoto(fotos, i) {
    let k = i;
    const img = el('img', 'rt-visor-img'); img.alt = '';
    const cuenta = el('span', 'rt-visor-n');
    const ir = (d) => { k = (k + d + fotos.length) % fotos.length; mostrar(); };
    const mostrar = () => { img.src = urlFoto(fotos[k].id); cuenta.textContent = (k + 1) + ' / ' + fotos.length; };
    const visor = el('div', 'rt-visor');
    const cerrar = () => { visor.remove(); document.removeEventListener('keydown', tecla); };
    const tecla = (e) => { if (e.key === 'Escape') cerrar(); if (e.key === 'ArrowLeft') ir(-1); if (e.key === 'ArrowRight') ir(1); };
    const barra = el('div', 'rt-visor-barra');
    barra.append(cuenta, boton('✕', 'rt-visor-btn', cerrar));
    visor.append(barra, img);
    if (fotos.length > 1) visor.append(boton('‹', 'rt-visor-btn rt-visor-ant', () => ir(-1)), boton('›', 'rt-visor-btn rt-visor-sig', () => ir(1)));
    visor.addEventListener('click', (e) => { if (e.target === visor) cerrar(); });
    let x0 = null;
    visor.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    visor.addEventListener('touchend', (e) => {
      if (x0 == null || fotos.length < 2) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) ir(dx < 0 ? 1 : -1);
    });
    document.addEventListener('keydown', tecla);
    document.body.appendChild(visor);
    mostrar();
  }

  // Tarjeta de un trabajo (p = proyecto de /api/proyectos con su registro). opts:
  //   cabecera (true): nombre, cliente y montos · abrir: fn → botón "Abrir proyecto"
  //   alCambiar(p, que): que = 'cobro' | 'notas' | 'fotos', después de guardarse.
  function tarjeta(p, opts = {}) {
    const avisar = (que) => { if (opts.alCambiar) opts.alCambiar(p, que); };
    const caja = el('div', 'rt-trabajo');
    if (opts.cabecera !== false) {
      const cab = el('div', 'rt-cab');
      const tit = el('div', 'rt-tit');
      tit.append(el('b', null, p.nombre), el('span', 'muted', ' · ' + p.cliente_nombre));
      const f = p.totales.final;
      const montos = el('div', 'rt-montos');
      montos.append('Cobrado ', el('b', null, fmtMoneda(f.total)), f.negociado ? '' : ' (calculado)', ' · ganancia ',
        el('b', f.ganancia < 0 ? 'rt-negativo' : null, (f.ganancia < 0 ? '−' + fmtMoneda(-f.ganancia) : fmtMoneda(f.ganancia)) + ' (' + f.margen_pct + '%)'));
      cab.append(tit, montos);
      caja.appendChild(cab);
    }

    // Culminado y cobrado + fecha de cobro (el mes en que se cuenta).
    const cobro = el('div', 'rt-cobro');
    const lab = el('label', 'lbl-chk');
    const chk = el('input'); chk.type = 'checkbox'; chk.checked = !!p.cobrado_fecha;
    lab.append(chk, 'Trabajo culminado y cobrado');
    const fec = el('input', 'rt-fecha'); fec.type = 'date'; fec.value = p.cobrado_fecha || '';
    fec.setAttribute('aria-label', 'Fecha de cobro');
    const fecLab = el('span', 'rt-fecha-lab muted', 'el');
    const pintarCobro = () => { [fec, fecLab].forEach((x) => x.classList.toggle('hide', !p.cobrado_fecha)); };
    chk.addEventListener('change', async () => {
      if (await marcarCobrado(p, chk.checked)) { fec.value = p.cobrado_fecha || ''; pintarCobro(); avisar('cobro'); } else chk.checked = !!p.cobrado_fecha;
    });
    fec.addEventListener('change', async () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fec.value)) { fec.value = p.cobrado_fecha || ''; return; }
      const r = await API.registroProyecto(p.id, { cobrado_fecha: fec.value });
      if (!r || r.error) { toast('Error: ' + ((r && r.error) || 'sin respuesta del servidor')); fec.value = p.cobrado_fecha || ''; return; }
      p.cobrado_fecha = r.cobrado_fecha;
      toast('Fecha de cobro: ' + fecha(r.cobrado_fecha) + ' ✓');
      avisar('cobro');
    });
    cobro.append(lab, fecLab, fec);
    if (opts.abrir) cobro.appendChild(boton('✎ Abrir proyecto', 'ghost mini rt-abrir', opts.abrir));
    pintarCobro();

    // Notas del trabajo realizado: se guardan solas (al dejar de escribir y al salir del cuadro).
    const notasLab = el('label', null, 'Notas del trabajo realizado');
    const notas = el('textarea', 'rt-notas'); notas.rows = 3; notas.maxLength = 5000;
    notas.placeholder = 'Qué se hizo, detalles de la instalación, pendientes, garantía…';
    notas.value = p.registro_notas || '';
    const estado = el('span', 'rt-estado muted');
    let guardado = notas.value, timer = null;
    const guardarNotas = async () => {
      clearTimeout(timer);
      const v = notas.value;
      if (v === guardado) return;
      estado.textContent = 'Guardando…';
      const r = await API.registroProyecto(p.id, { registro_notas: v });
      if (!r || r.error) { estado.textContent = 'No se guardó: ' + ((r && r.error) || 'sin conexión'); return; }
      guardado = v; p.registro_notas = r.registro_notas;
      estado.textContent = notas.value === v ? 'Guardado ✓' : '';
      avisar('notas');
    };
    notas.addEventListener('input', () => { estado.textContent = ''; clearTimeout(timer); timer = setTimeout(guardarNotas, 1200); });
    notas.addEventListener('blur', guardarNotas);
    notasLab.appendChild(estado);

    // Fotos del trabajo: miniaturas (tocar para verlas grandes), borrar y añadir varias a la vez.
    const fotosCab = el('div', 'rt-fotos-cab');
    const fotosTit = el('b');
    const subir = el('label', 'rt-subir', '+ Añadir fotos');
    const input = el('input'); input.type = 'file'; input.accept = 'image/*'; input.multiple = true;
    subir.appendChild(input);
    const progreso = el('span', 'muted');
    fotosCab.append(fotosTit, subir, progreso);
    const grilla = el('div', 'rt-fotos');
    const pintarFotos = () => {
      fotosTit.textContent = 'Fotos del trabajo (' + p.fotos.length + ')';
      grilla.textContent = '';
      if (!p.fotos.length) { grilla.appendChild(el('p', 'muted', 'Aún no hay fotos.')); return; }
      p.fotos.forEach((f, i) => {
        const cel = el('div', 'rt-foto');
        const ver = el('button', 'rt-foto-ver'); ver.type = 'button'; ver.title = 'Ver foto';
        const img = el('img'); img.alt = 'Foto ' + (i + 1); img.loading = 'lazy'; img.src = urlFoto(f.id, true);
        ver.appendChild(img);
        ver.addEventListener('click', () => verFoto(p.fotos, i));
        const borrar = boton('×', 'rt-foto-borrar', async () => {
          if (!confirm('¿Borrar esta foto del trabajo? No se puede deshacer.')) return;
          const r = await API.borrarFotoTrabajo(f.id);
          if (!r || r.error) { toast('Error: ' + ((r && r.error) || 'sin respuesta del servidor')); return; }
          p.fotos = p.fotos.filter((x) => x.id !== f.id);
          pintarFotos(); avisar('fotos');
        });
        borrar.title = 'Borrar foto'; borrar.setAttribute('aria-label', 'Borrar foto ' + (i + 1));
        cel.append(ver, borrar);
        grilla.appendChild(cel);
      });
    };
    input.addEventListener('change', async () => {
      const files = [...input.files]; input.value = '';
      let ok = 0;
      for (let i = 0; i < files.length; i++) {
        progreso.textContent = 'Subiendo ' + (i + 1) + ' de ' + files.length + '…';
        try {
          const img = await cargarImagen(files[i]);
          const r = await API.subirFotoTrabajo(p.id, imagenAJpeg(img, 1600, 0.82), imagenAJpeg(img, 360, 0.75));
          if (!r || r.error) throw new Error((r && r.error) || 'sin respuesta del servidor');
          p.fotos.push({ id: r.id }); ok++;
          pintarFotos();
        } catch (e) {
          toast('«' + files[i].name + '»: ' + e.message);
        }
      }
      progreso.textContent = '';
      if (ok) { toast(ok + ' foto(s) guardada(s) ✓'); avisar('fotos'); }
    });
    if (!p.fotos) p.fotos = [];
    pintarFotos();

    caja.append(cobro, notasLab, notas, fotosCab, grilla);
    return caja;
  }

  window.RT = { MESES, hoy, fecha, urlFoto, anios, resumen, cobrados, marcarCobrado, verFoto, tarjeta };
})();
