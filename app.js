/* Scores Ortopédicos — app instalable (PWA)
 * Backend: Apps Script publicado como aplicación web (ver Codigo.gs).
 * Las fórmulas viven en el servidor: la app solo muestra formularios, envía y muestra resultados.
 */
'use strict';

const LS = {
  get: (k, def) => { try { const v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch { return def; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  del: k => localStorage.removeItem(k)
};

const $vista = document.getElementById('vista');
const $titulo = document.getElementById('titulo');
const $volver = document.getElementById('btn-volver');
const $red = document.getElementById('estado-red');

let defs = LS.get('defs', null);

/* ───────── Configuración por link: ...?servidor=URL ───────── */
(function leerParametros() {
  const p = new URLSearchParams(location.search);
  const s = p.get('servidor');
  if (s && /^https:\/\/script\.google(usercontent)?\.com\//.test(s)) {
    LS.set('servidor', s);
    history.replaceState(null, '', location.pathname + location.hash);
  }
})();
const servidor = () => LS.get('servidor', '');

/* ───────── Utilidades ───────── */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hoy = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

function toast(msg, ms = 2800) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, ms);
}

function actualizarRed() {
  const n = LS.get('cola', []).length;
  const online = navigator.onLine;
  $red.className = 'pill' + (online ? '' : ' offline');
  $red.textContent = (online ? 'En línea' : 'Sin conexión') + (n ? ` · ${n} pendiente${n > 1 ? 's' : ''}` : '');
}

/* ───────── API ───────── */
async function apiGet(params) {
  const url = servidor() + '?' + new URLSearchParams(params);
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

async function apiPost(body) {
  const r = await fetch(servidor(), {
    method: 'POST', redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // evita preflight CORS con Apps Script
    body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(j.error || 'Error del servidor'), { servidor: true });
  return j;
}

async function cargarDefs() {
  if (!servidor()) return;
  try {
    const j = await apiGet({ accion: 'definiciones' });
    if (j.ok) { defs = j; LS.set('defs', j); }
  } catch (e) { /* sin conexión: se usan las definiciones guardadas */ }
}

let sincronizando = false;
async function sincronizar() {
  if (sincronizando || !navigator.onLine || !servidor()) return;
  sincronizando = true;
  let enviados = 0;
  try {
    for (const item of LS.get('cola', [])) {
      try {
        await apiPost(item);
        LS.set('cola', LS.get('cola', []).filter(x => x.idCliente !== item.idCliente));
        enviados++;
      } catch (e) {
        if (e.servidor) { // rechazado por el servidor: se marca para revisar, no se reintenta en bucle
          const cola = LS.get('cola', []);
          const x = cola.find(c => c.idCliente === item.idCliente);
          if (x) { x.error = e.message; LS.set('cola', cola); }
        } else break; // sin red: se reintenta más tarde
      }
    }
  } finally {
    sincronizando = false;
    actualizarRed();
    if (enviados) toast(`${enviados} carga${enviados > 1 ? 's' : ''} pendiente${enviados > 1 ? 's' : ''} enviada${enviados > 1 ? 's' : ''}`);
    if (location.hash === '#/pendientes') render();
  }
}

/* ───────── Router ───────── */
function ir(hash) { location.hash = hash; }
window.addEventListener('hashchange', render);
$volver.addEventListener('click', () => (history.length > 1 ? history.back() : ir('#/')));

function render() {
  window.scrollTo(0, 0);
  actualizarRed();
  const h = location.hash || '#/';
  $volver.hidden = h === '#/' || h === '';
  if (!servidor() && h !== '#/config') return vistaConfig(true);
  if (h.startsWith('#/score/')) return vistaFormulario(decodeURIComponent(h.slice(8)));
  if (h === '#/resultados') return vistaResultados();
  if (h === '#/pendientes') return vistaPendientes();
  if (h === '#/config') return vistaConfig(false);
  return vistaInicio();
}

/* ───────── Vistas ───────── */
function vistaInicio() {
  $titulo.textContent = 'Scores Ortopédicos';
  const cola = LS.get('cola', []);
  if (!defs) {
    $vista.innerHTML = `<div class="aviso">No se pudieron descargar los formularios. Verificá la conexión y la dirección del servidor.</div>
      <div class="acciones"><button class="btn" id="reint">Reintentar</button><button class="btn sec" onclick="ir('#/config')">Configuración</button></div>`;
    document.getElementById('reint').onclick = async () => { await cargarDefs(); render(); };
    return;
  }
  $vista.innerHTML = `
    ${cola.length ? `<div class="aviso">Hay ${cola.length} carga(s) guardada(s) sin enviar. <button class="enlace" onclick="ir('#/pendientes')">Ver</button></div>` : ''}
    <h2>Nueva evaluación</h2>
    ${LS.get('precarga', null) ? `<div class="aviso ok">Se precargarán los datos del paciente ${esc(LS.get('precarga').paciente)}. <button class="enlace" id="quitar-pre">Quitar</button></div>` : ''}
    <p class="sub">Elegí el score a cargar.</p>
    <div class="tarjetas">
      ${defs.scores.map(s => `<button class="tarjeta" data-id="${esc(s.id)}"><b>${esc(s.nombre)}</b><span>${esc(s.descripcion).slice(0, 110)}${s.descripcion.length > 110 ? '…' : ''}</span>
        ${LS.get('borrador_' + s.id, null) ? '<span><br>✎ Borrador guardado</span>' : ''}</button>`).join('')}
    </div>
    <h2>Más</h2>
    <div class="acciones">
      <button class="btn sec" onclick="ir('#/resultados')">Ver resultados (lectores)</button>
      <button class="btn sec" onclick="ir('#/pendientes')">Cargas pendientes</button>
      <button class="btn sec" onclick="ir('#/config')">Configuración</button>
    </div>
    <div id="instalar"></div>`;
  const qp = document.getElementById('quitar-pre'); if (qp) qp.onclick = () => { LS.del('precarga'); render(); };
  $vista.querySelectorAll('.tarjeta').forEach(b => b.onclick = () => ir('#/score/' + encodeURIComponent(b.dataset.id)));
  mostrarBotonInstalar();
}

function campoHTML(it, valor, prefijo) {
  const name = prefijo + it.id;
  const req = it.opcional ? ' <span class="opcional">(opcional)</span>' : '';
  const ayuda = it.ayuda ? `<p class="ayuda">${esc(it.ayuda)}</p>` : '';
  if (it.tipo === 'opcion') {
    const corta = it.opciones.length <= 4 && it.opciones.every(o => o.length <= 14);
    return `<fieldset data-campo="${esc(name)}"><legend>${esc(it.texto)}${req}</legend>${ayuda}
      <div class="opciones${corta ? ' fila' : ''}">${it.opciones.map(o =>
        `<label class="opcion"><input type="radio" name="${esc(name)}" value="${esc(o)}"${valor === o ? ' checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div></fieldset>`;
  }
  const tipo = it.tipo === 'numero' ? 'number' : it.tipo === 'fecha' ? 'date' : 'text';
  const extra = it.tipo === 'numero' ? ` inputmode="decimal" step="any" min="${it.min}" max="${it.max}"` : (it.id === 'paciente' ? ' autocapitalize="characters" autocomplete="off"' : '');
  return `<fieldset data-campo="${esc(name)}"><label class="campo" for="${esc(name)}">${esc(it.texto)}${req}</label>${ayuda}
    <input id="${esc(name)}" name="${esc(name)}" type="${tipo}"${extra} value="${esc(valor ?? '')}"></fieldset>`;
}

function vistaFormulario(id) {
  const def = defs && defs.scores.find(s => s.id === id);
  if (!def) { ir('#/'); return; }
  $titulo.textContent = def.nombre.split(' - ')[0];
  const borrador = LS.get('borrador_' + id, {});
  const pre = LS.get('precarga', null); // datos del mismo paciente al pasar a otro score
  if (pre) { Object.entries(pre).forEach(([k, v]) => { if (borrador['c_' + k] === undefined) borrador['c_' + k] = v; }); LS.del('precarga'); }
  const valComun = it => borrador['c_' + it.id] ?? (it.id === 'fecha' ? hoy() : it.id === 'evaluador' ? LS.get('evaluador', '') : '');

  $vista.innerHTML = `
    <form id="form" novalidate>
      <p class="sub">${esc(def.descripcion)}</p>
      <h3 class="seccion-titulo">Datos de la evaluación</h3>
      ${defs.comunes.map(it => campoHTML(it, valComun(it), 'c_')).join('')}
      ${def.secciones.map(sec => `
        <h3 class="seccion-titulo">${esc(sec.titulo)}</h3>
        ${sec.descripcion ? `<p class="sub">${esc(sec.descripcion)}</p>` : ''}
        ${sec.items.map(it => campoHTML(it, borrador['r_' + it.id], 'r_')).join('')}`).join('')}
      <div class="acciones"><button type="button" class="btn sec" id="limpiar">Borrar formulario</button></div>
      <div class="fijo"><button class="btn" type="submit" id="guardar">Guardar evaluación</button></div>
    </form>`;

  const form = document.getElementById('form');
  const leer = () => Object.fromEntries(new FormData(form).entries());
  form.addEventListener('input', () => LS.set('borrador_' + id, leer()));
  form.addEventListener('change', e => e.target.closest('fieldset')?.classList.remove('invalido'));
  document.getElementById('limpiar').onclick = () => {
    if (confirm('¿Borrar todo lo cargado en este formulario?')) { LS.del('borrador_' + id); render(); }
  };

  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const datos = leer();
    const items = [...defs.comunes.map(it => ['c_', it]), ...def.secciones.flatMap(s => s.items.map(it => ['r_', it]))];
    let primero = null;
    for (const [p, it] of items) {
      const v = (datos[p + it.id] ?? '').trim();
      let malo = !it.opcional && !v;
      if (v && it.tipo === 'numero') { const n = Number(v.replace(',', '.')); malo = isNaN(n) || n < it.min || n > it.max; }
      const fs = form.querySelector(`[data-campo="${CSS.escape(p + it.id)}"]`);
      fs.classList.toggle('invalido', malo);
      if (malo && !primero) primero = fs;
    }
    if (primero) { primero.scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('Faltan datos o hay valores fuera de rango'); return; }

    const pick = p => Object.fromEntries(Object.entries(datos).filter(([k]) => k.startsWith(p)).map(([k, v]) => [k.slice(2), v.trim()]));
    const envio = { scoreId: id, idCliente: uuid(), creado: new Date().toISOString(), comunes: pick('c_'), respuestas: pick('r_') };
    envio.comunes.paciente = (envio.comunes.paciente || '').toUpperCase();
    if (envio.comunes.evaluador) LS.set('evaluador', envio.comunes.evaluador);

    const btn = document.getElementById('guardar'); btn.disabled = true; btn.textContent = 'Guardando…';
    let resultados = null, enCola = false;
    try {
      if (!navigator.onLine) throw new Error('offline');
      resultados = (await apiPost(envio)).resultados;
    } catch (e) {
      if (e.servidor) { btn.disabled = false; btn.textContent = 'Guardar evaluación'; toast('El servidor rechazó la carga: ' + e.message, 5000); return; }
      LS.set('cola', [...LS.get('cola', []), envio]); enCola = true;
    }
    LS.del('borrador_' + id);
    vistaConfirmacion(def, envio, resultados, enCola);
  });
}

function vistaConfirmacion(def, envio, resultados, enCola) {
  actualizarRed();
  $vista.innerHTML = `
    <div class="aviso ${enCola ? '' : 'ok'}">${enCola
      ? 'Sin conexión: la evaluación quedó guardada en este dispositivo y se enviará sola cuando vuelva la conexión.'
      : 'Evaluación guardada en la base de datos.'}</div>
    <div class="panel">
      <b>${esc(def.nombre)}</b>
      <p class="sub">Paciente ${esc(envio.comunes.paciente)} · ${esc(envio.comunes.fecha)} · Rodilla ${esc(envio.comunes.lado)} · ${esc(envio.comunes.instancia)}</p>
      ${resultados ? resultados.map(r => `<div class="resultado"><span>${esc(r.subescala)}</span>
          <span><span class="valor">${esc(r.puntaje === '' ? '' : r.puntaje)}</span><div class="interp">${esc(r.interpretacion)}</div></span></div>`).join('')
        : '<p class="sub">El puntaje se calcula al enviarse.</p>'}
    </div>
    <div class="acciones">
      <button class="btn" id="otra">Otra evaluación de este paciente</button>
      <button class="btn sec" onclick="ir('#/')">Inicio</button>
    </div>`;
  document.getElementById('otra').onclick = () => {
    // Precarga los datos comunes para cargar otro score del mismo paciente
    LS.set('precarga', envio.comunes); ir('#/');
  };
}

function vistaPendientes() {
  $titulo.textContent = 'Cargas pendientes';
  const cola = LS.get('cola', []);
  const nombre = id => defs?.scores.find(s => s.id === id)?.nombre || id;
  $vista.innerHTML = cola.length ? `
    <p class="sub">Estas evaluaciones están guardadas solo en este dispositivo y se envían automáticamente al haber conexión.</p>
    ${cola.map(c => `<div class="panel"><b>${esc(nombre(c.scoreId))}</b>
      <p class="sub">Paciente ${esc(c.comunes.paciente)} · ${esc(c.comunes.fecha)} · cargada ${esc(new Date(c.creado).toLocaleString())}</p>
      ${c.error ? `<div class="aviso">Rechazada por el servidor: ${esc(c.error)}</div>` : ''}</div>`).join('')}
    <div class="acciones"><button class="btn" id="sync">Enviar ahora</button></div>`
    : '<div class="aviso ok">No hay cargas pendientes. Todo está en la base de datos.</div>';
  const b = document.getElementById('sync');
  if (b) b.onclick = () => (navigator.onLine ? sincronizar() : toast('Sin conexión'));
}

async function vistaResultados() {
  $titulo.textContent = 'Resultados';
  const clave = LS.get('clave', '');
  if (!clave) {
    $vista.innerHTML = `<div class="panel"><p>Esta sección es solo para usuarios autorizados.</p>
      <label class="campo" for="k">Clave de lectura</label><input id="k" type="password" autocomplete="off">
      <div class="acciones"><button class="btn" id="entrar">Entrar</button></div></div>`;
    document.getElementById('entrar').onclick = async () => {
      const k = document.getElementById('k').value.trim();
      try { const j = await apiGet({ accion: 'verificar', clave: k }); if (j.ok) { LS.set('clave', k); render(); } else toast('Clave incorrecta'); }
      catch { toast('Sin conexión con el servidor'); }
    };
    return;
  }
  $vista.innerHTML = '<p class="sub">Cargando…</p>';
  let datos;
  try {
    datos = await apiGet({ accion: 'resultados', clave });
    if (!datos.ok) { LS.del('clave'); toast(datos.error); return render(); }
  } catch { $vista.innerHTML = '<div class="aviso">Se necesita conexión para ver los resultados.</div>'; return; }

  const H = datos.encabezados;
  const col = n => H.indexOf(n);
  const scores = [...new Set(datos.filas.map(f => f[col('Score')]))];
  $vista.innerHTML = `
    <div class="filtros">
      <select id="f-score"><option value="">Todos los scores</option>${scores.map(s => `<option>${esc(s)}</option>`).join('')}</select>
      <input id="f-pac" type="text" placeholder="Código de paciente" autocapitalize="characters">
    </div>
    <p class="sub" id="conteo"></p>
    <div class="tabla-wrap"><table><thead><tr>${['Fecha evaluación', 'Código paciente', 'Score', 'Instancia', 'Meses postop', 'Lado', 'Subescala', 'Puntaje', 'Interpretación']
      .map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody id="cuerpo"></tbody></table></div>
    <div class="acciones"><button class="btn" id="csv">Descargar CSV (Excel)</button><button class="btn sec" id="salir">Cerrar sesión de lector</button></div>`;
  const cols = ['Fecha evaluación', 'Código paciente', 'Score', 'Instancia', 'Meses postop', 'Lado', 'Subescala', 'Puntaje', 'Interpretación'].map(col);
  let visibles = [];
  const filtrar = () => {
    const s = document.getElementById('f-score').value, p = document.getElementById('f-pac').value.trim().toUpperCase();
    visibles = datos.filas.filter(f => (!s || f[col('Score')] === s) && (!p || String(f[col('Código paciente')]).includes(p)))
      .sort((a, b) => String(b[col('Fecha evaluación')]).localeCompare(String(a[col('Fecha evaluación')])));
    document.getElementById('conteo').textContent = `${visibles.length} fila(s)`;
    document.getElementById('cuerpo').innerHTML = visibles.slice(0, 500).map(f => `<tr>${cols.map(i => `<td>${esc(f[i])}</td>`).join('')}</tr>`).join('');
  };
  document.getElementById('f-score').onchange = filtrar;
  document.getElementById('f-pac').oninput = filtrar;
  document.getElementById('salir').onclick = () => { LS.del('clave'); ir('#/'); };
  document.getElementById('csv').onclick = () => {
    const cel = v => { const s = String(v ?? ''); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const txt = '\ufeff' + [H, ...visibles].map(f => f.map(cel).join(';')).join('\r\n');
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([txt], { type: 'text/csv' })), download: `scores_${hoy()}.csv` });
    a.click(); URL.revokeObjectURL(a.href);
  };
  filtrar();
}

function vistaConfig(primeraVez) {
  $titulo.textContent = 'Configuración';
  $vista.innerHTML = `
    ${primeraVez ? '<div class="aviso">Para empezar, pegá la dirección del servidor que te pasó el administrador (o abrí el link de instalación que te compartieron).</div>' : ''}
    <div class="panel">
      <label class="campo" for="srv">Dirección del servidor (Apps Script)</label>
      <input id="srv" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(servidor())}">
      <div class="acciones"><button class="btn" id="guardar-srv">Guardar</button></div>
    </div>
    <div class="panel">
      <b>Compartir la app</b>
      <p class="sub">Este link abre la app ya configurada con el servidor:</p>
      <input type="text" readonly id="link" value="${esc(servidor() ? location.origin + location.pathname + '?servidor=' + encodeURIComponent(servidor()) : '')}">
      <div class="acciones"><button class="btn sec" id="copiar">Copiar link</button></div>
    </div>
    <div class="panel"><b>Formularios</b><p class="sub">${defs ? defs.scores.length + ' scores disponibles.' : 'Sin descargar.'}</p>
      <button class="btn sec" id="act">Actualizar formularios</button></div>`;
  document.getElementById('guardar-srv').onclick = async () => {
    const v = document.getElementById('srv').value.trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(v)) return toast('La dirección debe empezar con https://script.google.com/');
    LS.set('servidor', v); await cargarDefs();
    if (defs) { toast('Servidor configurado'); ir('#/'); } else toast('No se pudo conectar con ese servidor');
  };
  document.getElementById('copiar').onclick = () => navigator.clipboard?.writeText(document.getElementById('link').value).then(() => toast('Link copiado'));
  document.getElementById('act').onclick = async () => { await cargarDefs(); toast(defs ? 'Formularios actualizados' : 'Sin conexión'); render(); };
}

/* ───────── Instalación (PWA) ───────── */
let eventoInstalar = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); eventoInstalar = e; mostrarBotonInstalar(); });
function mostrarBotonInstalar() {
  const c = document.getElementById('instalar');
  if (!c || matchMedia('(display-mode: standalone)').matches) return;
  if (eventoInstalar) {
    c.innerHTML = '<div class="acciones"><button class="btn" id="btn-inst">Instalar la app en este dispositivo</button></div>';
    document.getElementById('btn-inst').onclick = async () => { eventoInstalar.prompt(); await eventoInstalar.userChoice; eventoInstalar = null; c.innerHTML = ''; };
  } else if (/iphone|ipad/i.test(navigator.userAgent)) {
    c.innerHTML = '<p class="sub">Para instalar en iPhone: tocá Compartir y luego "Agregar a pantalla de inicio".</p>';
  }
}

/* ───────── Arranque ───────── */
window.addEventListener('online', () => { actualizarRed(); sincronizar(); });
window.addEventListener('offline', actualizarRed);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
cargarDefs().then(() => { if (!location.hash.startsWith('#/score/')) render(); sincronizar(); });
setInterval(sincronizar, 60000);
