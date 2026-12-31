'use strict';
// el navegador escribe la palabra null cuando falta un elemento: acá los huecos se saltean, en toda la app
for (const k of ['replaceChildren', 'append', 'prepend']) { const f = Element.prototype[k]; Element.prototype[k] = function (...x) { return f.apply(this, x.filter(y => y !== null && y !== undefined && y !== false)); }; }
const AQUI = new URL('.', document.currentScript.src).href; // carpeta de las imágenes
const $ = s => document.querySelector(s);
function el(t, a, ...h) {
  const [tag, ...cl] = t.split('.'), e = document.createElement(tag || 'div');
  if (cl.length) e.className = cl.join(' ');
  for (const [k, v] of Object.entries(a || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'selected') e[k] = v;
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const x of h.flat(9)) if (x !== null && x !== undefined && x !== false) e.append(x);
  return e;
}
async function api(ruta, metodo = 'GET', datos) {
  if (window.API_PROPIA) return window.API_PROPIA(ruta, metodo, datos);
  const o = { method: metodo, headers: { 'X-Partes': '1' } };
  if (datos instanceof FormData) o.body = datos;
  else if (datos !== undefined) { o.body = JSON.stringify(datos); o.headers['Content-Type'] = 'application/json'; }
  let r;
  try { r = await fetch('/api/' + ruta, o); }
  catch { throw new Error('No hay conexión con la PC de la ' + PROPIA_M + '.'); }
  if ((r.headers.get('Content-Type') || '').includes('csv')) return r.blob();
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && S.u) { S.u = null; arrancar(); }
  if (!r.ok) throw new Error(j.error || 'No se pudo completar.');
  return j;
}
// avisos cortos abajo: a lo sumo dos a la vez. tipo: bien, mal o info; si no se dice, sale del texto
function avisar(t, ms = 5000, tipo) {
  tipo = tipo || (/^(?:Guardad|Copiad|Listo|Casilla conectada|Copia cargada|Lleg|Ingres|Hecho borrado|Es la última|Lector actualizado|Usuario guardado|Fondo|Escudo|Enlace)/.test(t) ? 'bien' : 'info'); const c = $('#avisos'), d = el('div.' + tipo, {}, el('i', {}, ico(tipo)), el('span', {}, t)), fuera = () => { if (!d.isConnected) return; d.classList.add('sale'); setTimeout(() => d.remove(), 200); };
  while (c.children.length > 1) c.firstElementChild.remove(); d.addEventListener('click', fuera); quitable(d, () => d.remove()); c.append(d); setTimeout(fuera, ms);
}
const intentar = f => async ev => {
  ev && ev.preventDefault && ev.preventDefault();
  const b = ev && (ev.submitter || ev.currentTarget);
  if (b && 'disabled' in b) b.disabled = true;
  try { await f(ev); } catch (e) { const rota = /^(?:Type|Reference|Range|Syntax)Error$/.test(e.name), mal = rota && anotarFalla(e, S.vista); if (!rota && ES_RED.test(e.message)) anotarFalla(e, S.vista); avisar(mal ? 'No se pudo completar. Quedó anotado en Ajustes, Registro de errores.' : rota ? 'Sin conexión a internet.' : e.message, 7000, 'mal'); } finally { if (b && 'disabled' in b) b.disabled = false; }
};
const S = { u: null, est: {}, hechos: [], vista: 'inicio', capa: 'puntos', f: { per: '365', desde: '', hasta: '', cpr: '', clase: 'D', tipo: '', q: '' }, ubicar: null };
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'], MES = 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ');
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const DIAS_M = new Map(), dia = s => { let t = DIAS_M.get(s); if (t === undefined) { const [a, m, d] = s.split('-').map(Number); t = +new Date(a, m - 1, d); if (DIAS_M.size > 20000) DIAS_M.clear(); DIAS_M.set(s, t); } return new Date(t); };
const mas = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fch = s => s ? s.split('-').reverse().join('/') : 'Sin fecha';
const pu = h => h.nro ? `PU ${h.nro}/${h.anio || ''}` : 'PU sin número';
const plano = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// los hechos son delitos; las infracciones y las otras intervenciones (siniestros, paraderos, hallazgos) van aparte
const contrav = h => S.est.contravenciones.includes(h.tipo), clase = h => contrav(h) ? 'I' : (S.est.otras || []).includes(h.tipo) ? 'O' : 'D', esDelito = h => clase(h) === 'D';
const CLASES = [['D', 'Hechos (delitos)'], ['I', 'Infracciones'], ['O', 'Otras intervenciones'], ['', 'Todos los partes']], nombrar = (n, c = S.f.clase) => `${n} ${{ D: ['hecho', 'hechos'], I: ['infracción', 'infracciones'], O: ['otra intervención', 'otras intervenciones'], '': ['parte', 'partes'] }[c][n === 1 ? 0 : 1]}`;
const gestiona = () => S.u && S.u.rol !== 'cpr';
const jefe = () => S.u && S.u.rol === 'coordinacion';
const opciones = (l, v) => l.map(x => { const [a, b] = Array.isArray(x) ? x : [x, x]; return el('option', { value: a, selected: a === (v || '') }, b); });

// ---------------------------------------------------------------- apariencia
const TEMAS = [['institucional', 'Institucional', '#12294a', '#1b4f8f', '#d3ae5c'], ['campo', 'Campo', '#173a30', '#1f6b52', '#dcb765'], ['grafito', 'Grafito', '#26292e', '#59636f', '#d9a441'], ['noche', 'Noche', '#0c131e', '#4b8fd9', '#e0bd70'], ['contraste', 'Alto contraste', '#000000', '#00338a', '#ffd24a']];
// las preferencias son de cada dispositivo; el artefacto las reemplaza para guardarlas en la cuenta
let leerPref = k => { try { return localStorage.getItem('partes-' + k); } catch { return null; } };
let ponerPref = (k, v) => { try { v === null ? localStorage.removeItem('partes-' + k) : localStorage.setItem('partes-' + k, v); } catch { avisar('Este navegador no permite guardar la preferencia.'); } };
function tema() { const t = leerPref('tema'), r = document.documentElement; if (TEMAS.some(x => x[0] === t)) return t; return r.dataset.theme === 'dark' || r.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme:dark)').matches ? 'noche' : 'institucional'; }
const conMov = () => !leerPref('sinmov') && !matchMedia('(prefers-reduced-motion:reduce)').matches;
function aplicarTema() { const t = tema(); document.documentElement.dataset.tema = t; document.documentElement.toggleAttribute('data-mov', conMov()); const m = $('meta[name=theme-color]'); if (m) m.content = TEMAS.find(x => x[0] === t)[2]; }
const NS = 'http://www.w3.org/2000/svg', svg = (t, a, ...h) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a || {})) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v); e.append(...h); return e; };
const TRAZOS = { servicios: 'M7 4h10v17H7zM10 2.5h4V6h-4zM10 11h4M10 14.500h4M10 18h2', nueva: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14', mal: 'M12 8v5M12 16.4v.1M10.3 4.3 2.8 17.5a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0z', bien: 'M5 12.5l4.5 4.5L19 7.5', info: 'M12 11v6M12 7.4v.1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', lee: 'M20 11a8 8 0 1 0-2.3 6.7M20 4v7h-7', cerrar: 'M6 6l12 12M18 6 6 18', salir: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9', cargar: 'M12 16V5M7.5 9.5 12 5l4.5 4.5M5 16v4h14v-4', buscar: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.5 4.5', agenda: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4M9 14h2M13 14h2M9 17h2', control: 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6zM9 12l2 2 4-4', vencer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l3 2M5 3 2.5 5.5M19 3l2.5 2.5', recursos: 'M8 4h8v3H8zM8 5H5v15h14V5h-3M8 11h1M12 11h4M8 15h1M12 15h4', radios: 'M5 9h14v11H5zM8 9l8-6M9 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM14 13h2M14 16h2', moviles: 'M3 16v-4l2-5h9l4 5h3v4h-2M8 16h7M3 16h1M5 12h13M6 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', inicio: 'M4 11 12 4l8 7M6 10v10h12V10M10 20v-6h4v6', mapa: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', hechos: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7', datos: 'M4 20h16M7 20v-7M12 20V5M17 20v-10', revisar: 'M9 11l3 3 8-9M20 12v8H4V4h11', prevencion: 'M12 3 4.500 6v6c0 4.500 3.200 7.700 7.500 9 4.300-1.300 7.500-4.500 7.500-9V6zM8.500 12l2.500 2.500 4.500-5', personas: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6.200M18 14.500c2.200.8 3.500 2.800 3.500 5.500', mas: 'M4 7h16M4 12h16M4 17h16', ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' };
const ico = k => svg('svg', { class: 'ico', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: TRAZOS[k] }));
// escudo de la Superintendencia de Seguridad Rural; se puede cambiar por otro en Ajustes
function escudo() { const u = leerPref('escudo'); return el('img.escudo', { src: u && /^data:image\/(png|webp|jpeg);base64,/.test(u) ? u : AQUI + 'escudo.png', alt: 'Escudo de la Superintendencia de Seguridad Rural' }); }
// fondo de la portada: la foto incluida (apaisada o vertical), el paisaje dibujado o la imagen que cargue la dependencia
function paisaje() {
  const u = leerPref('fondo'); if (u === 'liso') return null;
  if (u && /^data:image\/(png|webp|jpeg);base64,/.test(u)) return el('div.paisaje.foto', { 'aria-hidden': 'true', style: `background-image:url("${u}")` });
  if (u !== 'dibujo') return el('div.paisaje.campo', { 'aria-hidden': 'true' });
  const p = (d, c) => svg('path', { d, class: c }), H = 372, vx = 620, surcos = Array.from({ length: 25 }, (_, i) => { const x = -1500 + i * 180; return `M${vx + (x - vx) * .06} ${H + 6}L${x} 560`; }).join('');
  const postes = Array.from({ length: 19 }, (_, i) => `M${i * 82 - 10} ${462 + (i % 2)}v70`).join(''), hilos = [474, 490, 506].map(y => `M-20 ${y}H1480`).join('');
  const arbol = (x, y, k) => `M${x - 5 * k} ${y}v${-26 * k}h${10 * k}v${26 * k}zM${x} ${y - 92 * k}c${22 * k} 0 ${30 * k} ${26 * k} ${24 * k} ${46 * k}c${-2 * k} ${22 * k} ${-46 * k} ${24 * k} ${-50 * k} 0c${-6 * k} ${-20 * k} ${4 * k} ${-46 * k} ${26 * k} ${-46 * k}z`;
  const cx = 762, cy = 196, aspas = Array.from({ length: 14 }, (_, i) => { const a = i * Math.PI / 7, b = a + .2, q = (r, t) => `${(cx + r * Math.cos(t)).toFixed(1)} ${(cy + r * Math.sin(t)).toFixed(1)}`; return `M${q(9, a)}L${q(35, a)}L${q(35, b)}L${q(9, b)}z`; }).join('');
  return svg('svg', { class: 'paisaje', viewBox: '0 0 1440 520', preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true' },
    svg('circle', { cx: 668, cy: 312, r: 62, class: 'sol' }),
    p('M0 330C70 306 120 262 196 268S300 318 372 300 486 232 566 238 690 316 760 306 900 226 992 232 1130 306 1210 296 1370 256 1440 268V400H0z', 'l1'),
    p('M0 352C110 326 190 338 270 322S430 288 520 306 700 354 820 342 1010 290 1120 304 1330 350 1440 332V420H0z', 'l2'),
    p(`M0 ${H}C240 ${H - 8} 480 ${H + 4} 760 ${H - 2}S1240 ${H + 6} 1440 ${H - 4}V520H0z`, 'l3'), p(surcos, 'su'),
    p([[70, 1.05], [104, .8], [136, 1.15], [172, .9], [204, .7], [1180, .8], [1214, 1.1], [1250, .85], [1286, 1]].map(([x, k]) => arbol(x, H + 4, k)).join(''), 'l4'),
    p(`M${cx - 26} ${H + 6}L${cx - 4} ${cy}h8L${cx + 26} ${H + 6}M${cx - 20} 330h40M${cx - 14} 288h28M${cx - 9} 248h18M${cx - 20} 330L${cx + 14} 288M${cx + 20} 330L${cx - 14} 288M${cx - 14} 288L${cx + 9} 248M${cx + 14} 288L${cx - 9} 248`, 'mo'), svg('path', { d: aspas, class: 'l4 aspas', style: `transform-origin:${cx}px ${cy}px` }), p(`M${cx + 6} ${cy - 3}h34l16 -13v32l-16 -13h-34z`, 'l4'), p(`M${cx + 44} ${H + 6}v-24h74v24z`, 'l4'),
    p(postes, 'po'), p(hilos, 'hi'));
}
function apariencia() {
  const fondo = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', style: 'padding:9px', onchange: intentar(async () => {
    const f = fondo.files[0]; if (!f) return; const im = await createImageBitmap(f).catch(() => { throw new Error('No se pudo abrir la imagen.'); }); let u = '', w = 1600, q = .75;
    do { const k = Math.min(1, w / im.width), c = el('canvas', { width: Math.round(im.width * k), height: Math.round(im.height * k) }); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); u = c.toDataURL('image/jpeg', q); w *= .85; q = Math.max(.5, q - .05); } while (u.length > 190000 && w > 400);
    ponerPref('fondo', u); ir('inicio'); avisar('Fondo guardado.');
  }) });
  const inp = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', style: 'padding:9px', onchange: intentar(async () => {
    const f = inp.files[0]; if (!f) return; const im = await createImageBitmap(f).catch(() => { throw new Error('No se pudo abrir la imagen.'); }), k = Math.min(1, 200 / Math.max(im.width, im.height)), c = el('canvas', { width: Math.round(im.width * k), height: Math.round(im.height * k) });
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ponerPref('escudo', c.toDataURL('image/png')); marco(); avisar('Escudo guardado.');
  }) });
  return el('section.caja.seccion', {}, el('h2', {}, 'Apariencia'), el('div.temas', { role: 'group', 'aria-label': 'Tema' }, TEMAS.map(([k, n, a, b, c]) => el('button', { type: 'button', 'aria-pressed': String(tema() === k), onclick: e => { ponerPref('tema', k); aplicarTema(); e.currentTarget.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === e.currentTarget))); } }, el('i', {}, el('b', { style: 'background:' + a }), el('b', { style: 'background:' + b }), el('b', { style: 'background:' + c })), el('span.t', {}, n)))),
    el('label.k', { style: 'margin-top:16px' }, el('input', { type: 'checkbox', checked: !leerPref('sinmov'), onchange: e => { ponerPref('sinmov', e.target.checked ? null : '1'); aplicarTema(); } }), 'Animaciones'), el('label.c', { style: 'margin-top:16px' }, 'Usar otro escudo', inp), leerPref('escudo') ? el('button.btn', { type: 'button', style: 'margin-top:10px', onclick: () => { ponerPref('escudo', null); marco(); } }, 'Volver al escudo original') : null,
    el('label.c', { style: 'margin-top:16px' }, 'Otra imagen de fondo para el inicio', fondo), el('div.linea', { style: 'margin-top:10px' }, el('button.btn', { type: 'button', onclick: () => { ponerPref('fondo', null); ir('inicio'); } }, 'Foto del campo'), el('button.btn', { type: 'button', onclick: () => { ponerPref('fondo', 'dibujo'); ir('inicio'); } }, 'Paisaje dibujado'), el('button.btn', { type: 'button', onclick: () => { ponerPref('fondo', 'liso'); ir('inicio'); } }, 'Sin fondo')));
}

// agregados propios de cada versión (PC, celular): se ejecutan al armar la pantalla y al refrescar
let abrirOriginal = null; // en el celular el original se baja de la casilla
const MESES_L = [['1', 'Último mes'], ['3', 'Últimos 3 meses'], ['6', 'Últimos 6 meses'], ['12', 'Últimos 12 meses']];
let salirApp = () => null; // cada equipo pone cómo se cierra del todo
const AL_ARMAR = [], AL_AJUSTAR = [], EXTRA_MAS = [['Cargar un parte', 'Desde un archivo de este equipo', 'M12 16V5M7.5 9.5 12 5l4.5 4.5M5 16v4h14v-4', () => gestiona() ? cargar() : avisar('Disponible para la ' + PROPIA_M + '.')]];
// lee la casilla y avisa qué llegó; el celular lo reemplaza por su propia lectura
let actualizarPartes = async () => { const r = await api('correo/leer', 'POST', {}).catch(e => { refrescar(false); throw e; }); await refrescar(true); avisar(r.nuevo || r.actualizado || r.pendiente || r.planilla || r.cumplimiento || r.radiograma ? [[r.nuevo, 'nuevos'], [r.actualizado, 'actualizados'], [r.planilla, 'planillas de móviles'], [r.cumplimiento, 'cumplimientos'], [r.radiograma, 'radiogramas'], [r.pendiente, 'para cargar a mano']].filter(x => x[0]).map(x => x.join(' ')).join(', ') + '.' : 'No hay partes nuevos.', 8000); };
// en la PC, si la última lectura falló: el celular tiene su propia franja
AL_ARMAR.push(() => { if (window.API_PROPIA || !$('#marco')) return; const l = S.est.lectura, mal = l && l.ok === false && !S.est.leyendo, red = mal && ES_RED.test(l.error); franja('fred', !mal ? '' : { t: red ? 'Sin conexión' : 'No se pudo leer la casilla', sub: red ? `Último intento ${l.cuando.slice(11, 16)}. Lo cargado se ve igual y se reintenta sola` : l.error, tipo: 'mal' }, el('button.btn', { onclick: intentar(() => actualizarPartes()) }, 'Reintentar')); });
// aviso fijo arriba de la pantalla; sin texto, lo quita
// tarjeta fija arriba del contenido. x: texto, o { t, sub, tipo: lee | mal | nueva | info, pct }
// los avisos se sacan deslizándolos a un costado o con la cruz. Uno sacado no vuelve por un rato; el de la copia, nunca más
const SACADOS = new Map(), DURA_F = { lee: 6, mal: 1 };
const marcaF = (id, x) => id + '|' + (x.tipo === 'lee' ? 'lee' : (x.t || '').replace(/\d+ %/, ''));
const sacadoF = k => { if (k.startsWith('fcopia')) try { if (localStorage.getItem('sincopia')) return true; } catch { /* sin memoria: vale lo de esta vez */ } return (SACADOS.get(k) || 0) > Date.now(); };
function sacarF(id, x) { SACADOS.set(marcaF(id, x), Date.now() + (DURA_F[x.tipo] || 12) * 36e5); if (id === 'fcopia') { try { localStorage.setItem('sincopia', '1'); } catch { /* sin memoria */ } avisar('Aviso quitado. Para abrir una copia más adelante: Ajustes, Otros celulares.'); } }
function quitable(v, fuera) {
  let x0 = null, y0 = 0, dx = 0, t0 = 0, va = false, salto = false; const vuelve = () => { v.style.transition = 'transform .18s, opacity .18s'; v.style.transform = v.style.opacity = ''; };
  v.style.touchAction = 'pan-y'; v.addEventListener('pointerdown', e => { if (e.button > 0 || !e.isPrimary) return; x0 = e.clientX; y0 = e.clientY; dx = 0; t0 = Date.now(); va = salto = false; });
  v.addEventListener('pointermove', e => { if (x0 === null) return; dx = e.clientX - x0; if (!va) { if (Math.abs(e.clientY - y0) > 12 && Math.abs(e.clientY - y0) > Math.abs(dx)) { x0 = null; return; } if (Math.abs(dx) < 10) return; va = salto = true; v.style.transition = 'none'; try { v.setPointerCapture(e.pointerId); } catch { /* el dedo ya se levantó */ } } v.style.transform = `translateX(${dx}px)`; v.style.opacity = Math.max(.2, 1 - Math.abs(dx) / v.offsetWidth); });
  v.addEventListener('pointerup', () => { if (x0 === null) return; x0 = null; if (!va) return; const lejos = Math.abs(dx) > Math.min(130, v.offsetWidth * .35) || Math.abs(dx) > 45 && Date.now() - t0 < 260; if (!lejos) return vuelve(); v.style.transition = 'transform .16s, opacity .16s'; v.style.transform = `translateX(${dx < 0 ? -110 : 110}%)`; v.style.opacity = 0; setTimeout(fuera, 160); });
  v.addEventListener('pointercancel', () => { if (x0 !== null && va) vuelve(); x0 = null; }); v.addEventListener('click', e => { if (salto) { salto = false; e.stopPropagation(); e.preventDefault(); } }, true); v.addEventListener('dragstart', e => e.preventDefault()); return v;
}
// flotan sobre la pantalla: aparecer o irse no mueve lo que se está mirando. A los segundos se achican; tocándolos se abren de nuevo
const flota = () => { const m = $('#marco main'); if (!m) return null; let f = $('#flota'); if (!f) { f = el('div', { id: 'flota' }); m.append(f); } return f; };
function abrirF(v, seg) { clearTimeout(v.reloj); v.classList.remove('chica'); v.removeAttribute('tabindex'); if (v.id !== 'fpu') v.reloj = setTimeout(() => { v.classList.add('chica'); v.tabIndex = 0; }, seg * 1000); }
// la barra de la lectura: los colores son los de todo el recorrido y se van descubriendo
const barraColor = pct => { const p = Math.max(2, Math.min(100, pct)); return el('div.bcol', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.floor(pct), 'aria-label': 'Mails leídos' }, el('i', { style: `width:${p}%;background-size:26px 100%,${10000 / p}% 100%` })); };
const cuantoFalta = s => { if (s === null || s === undefined) return ''; const m = Math.ceil(s / 60); if (m < 2) return 'menos de 2 minutos'; if (m < 60) return `unos ${m > 20 ? Math.round(m / 5) * 5 : m} minutos`; const q = Math.round(m / 10) * 10, h = Math.floor(q / 60); return `unas ${h} h${q % 60 ? ` ${q % 60} min` : ''}`; };
// n leídos de t, y los segundos que faltan. El porcentaje solo llega a 100 cuando terminó
const textoLee = ([n, t, s]) => { const p = Math.min(99, Math.floor(100 * n / t)), f = cuantoFalta(s); return { t: `${p} % de los mails${f ? `. Faltan ${f}` : ''}`, sub: `${milP(n)} de ${milP(t)} revisados${f ? '' : '. Calculando cuánto falta'}`, pct: 100 * n / t, color: true, tipo: 'lee' }; };
function franja(id, x, ...h) {
  let v = document.getElementById(id); if (typeof x === 'string' && x) x = { t: x }; if (!x || sacadoF(marcaF(id, x))) { if (v) v.remove(); return; } const p = /(\d{1,3}) %/.exec(x.t), pct = x.pct ?? (p ? +p[1] : null), color = x.color && pct !== null, tipo = x.tipo || 'info', m = flota(), nuevo = !v || v.marca !== marcaF(id, x); if (!v) { if (!m) return; v = el('div.franja', { id, role: 'status' }); m.prepend(v); quitable(v, () => v.saca()); const abre = e => { if (v.classList.contains('chica')) { e.preventDefault(); abrirF(v, 8); } }; v.addEventListener('click', abre); v.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') abre(e); }); }
  v.marca = marcaF(id, x);
  v.saca = () => { if (x.saca) x.saca(); else sacarF(id, x); v.remove(); };
  v.className = 'franja ' + tipo + (color ? ' prog' : '') + (v.classList.contains('chica') ? ' chica' : ''); if (nuevo) abrirF(v, tipo === 'mal' ? 12 : 7); v.replaceChildren(el('i.fi', {}, ico(tipo)), el('div.ft', {}, el('b', {}, x.t), x.sub ? el('span', {}, x.sub) : null), ...h.filter(Boolean).length ? [el('div.fb', {}, h)] : [], ...id === 'fpu' ? [] : [el('button.fx', { type: 'button', 'aria-label': 'Quitar el aviso', onclick: () => v.saca() }, ico('cerrar'))], ...pct === null ? [] : [color ? barraColor(pct) : el('div.fp', {}, el('i', { style: `width:${Math.max(3, Math.min(100, pct))}%` }))]);
}
const leyendoAhora = si => { const m = $('#marco'); if (m) m.toggleAttribute('data-lee', !!si); };

// ---------------------------------------------------------------- inicio
async function arrancar() {
  aplicarTema();
  try { S.est = await api('estado'); window.S_VERSION = S.est.version; } catch (e) { $('#app').replaceChildren(el('div.vacio', {}, e.message, el('p', {}, el('button.btn', { onclick: arrancar }, 'Reintentar')))); return; }
  S.u = S.est.usuario;
  if ($('dialog')) $('dialog').remove();
  if (!S.est.instalado) return acceso(true);
  if (!S.u) return acceso(false);
  try { S.hechos = imputar(sanos(await api('hechos'))); } catch (e) { $('#app').replaceChildren(el('div.vacio', {}, e.message, el('p', {}, el('button.btn', { onclick: arrancar }, 'Reintentar')))); return; } S.marca = S.est.marca;
  marco();
}
function acceso(nuevo) {
  const err = el('div.err', { role: 'alert' });
  const f = el('form', {
    onsubmit: async e => {
      e.preventDefault(); err.textContent = '';
      const d = Object.fromEntries(new FormData(f));
      if (nuevo && d.clave !== d.clave2) { err.textContent = 'Las contraseñas no coinciden.'; return; }
      try { await api(nuevo ? 'instalar' : 'login', 'POST', d); arrancar(); } catch (x) { err.textContent = x.message; }
    }
  }, el('h2', {}, nuevo ? 'Primer ingreso' : 'Ingresar'),
  nuevo && !S.est.local ? el('p', {}, 'Falta crear el primer usuario. Se hace desde la PC donde está instalada la app.') : [
    nuevo ? el('p', { style: 'margin:0' }, 'Primer ingreso: crear el usuario de la ' + PROPIA_M + '.') : null,
    nuevo ? el('label.c', {}, 'Nombre', el('input', { name: 'nombre', required: true })) : null,
    el('label.c', {}, 'Usuario', el('input', { name: 'usuario', required: true, autocomplete: 'username', autocapitalize: 'none' })),
    el('label.c', {}, 'Contraseña', el('input', { name: 'clave', type: 'password', required: true, minlength: nuevo ? 8 : null, autocomplete: nuevo ? 'new-password' : 'current-password' })),
    nuevo ? el('label.c', {}, 'Repetir contraseña', el('input', { name: 'clave2', type: 'password', required: true, autocomplete: 'new-password' })) : null,
    err, el('button.btn.p', {}, nuevo ? 'Crear usuario' : 'Ingresar')]);
  $('#app').replaceChildren(el('div.acc', {}, paisaje(), el('header', {}, escudo(), el('h1', {}, PERFIL.app), el('div.sub', {}, PERFIL.titulo)), f));
}
function marco() {
  const v = [['inicio', 'Inicio'], ['mapa', 'Mapa'], ['prevencion', 'Prevención'], ['hechos', 'Hechos'], ['personas', 'Personas'], ['datos', 'Estadísticas'], ['moviles', 'Móviles'], ['recursos', 'Cumplimientos'], ['vencer', 'Vencimientos'], ['radios', 'Radiogramas'], ['guia', 'Guía de control']];
  if (gestiona()) v.push(['novedades', 'Novedades'], ['resumen', 'Resumen del día'], ['agenda', 'Agenda'], ['servicios', 'Órdenes y C.O.P.'], ['localidades', 'CPR'], ['control', 'Control'], ['visita', 'Visita de control'], ['revisar', 'Revisar']); const SEC = ['buscar', 'guia', 'novedades', 'resumen', 'agenda', 'servicios', 'localidades', 'control', 'visita', 'personas', 'datos', 'moviles', 'recursos', 'vencer', 'radios', 'revisar'];
  const masOpciones = () => ventana('Más', null, el('div.masop', {}, v.filter(x => SEC.includes(x[0])).concat([['ajustes', gestiona() ? 'Ajustes' : 'Mi cuenta']]).map(([k, t]) => el('button', { onclick: () => { $('dialog').close(); ir(k); } }, ico(k), t, k === 'novedades' && NOV && NOV.n.length ? el('span.num', {}, String(NOV.n.length)) : null, k === 'revisar' && porRevisar() ? el('span.num', {}, String(porRevisar())) : null)), EXTRA_MAS.map(([t, sub, d, f]) => el('button', { onclick: () => { $('dialog').close(); f(); } }, svg('svg', { viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true' }, svg('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round' })), el('span', {}, t, el('span.sub', { style: 'display:block' }, sub))))));
  $('#app').replaceChildren(el('div', { id: 'marco' },
    el('header.cab', {}, escudo(), el('div.tit', {}, el('b', {}, PERFIL.app + (S.est.demo ? ' (demo)' : '')), el('div.sub', {}, S.u.rol === 'cpr' ? 'CPR ' + S.u.cpr : PERFIL.corto)),
      el('div.esp'), el('button.red.lupa', { 'aria-label': 'Buscar', 'aria-expanded': 'false', title: 'Buscar', onclick: () => $('#bbus') ? cerrarBusqueda(true) : abrirBusqueda() }, ico('buscar')), gestiona() && !S.est.demo ? el('button.red.act', { 'aria-label': 'Actualizar partes', title: 'Actualizar partes', onclick: async e => { const b = e.currentTarget; if (!S.est.correo_listo) { ir('ajustes'); return; } b.classList.add('gira'); leyendoAhora(true); await intentar(actualizarPartes)(e); b.classList.remove('gira'); leyendoAhora(false); } }, ico('lee')) : null, el('button.red.aj', { 'data-v': 'ajustes', 'aria-label': gestiona() ? 'Ajustes' : 'Mi cuenta', onclick: () => ir('ajustes') }, ico('ajustes'))),
    el('nav', { 'aria-label': 'Secciones' }, v.map(([k, t]) => el('button' + (SEC.includes(k) ? '.secun' : ''), { 'data-v': k, onclick: () => ir(k) }, ico(k), t, k === 'revisar' ? el('span.num.npend') : k === 'novedades' ? el('span.num.nnov', { hidden: true }) : null)), el('button.mas', { id: 'bmas', onclick: masOpciones }, ico('mas'), 'Más', el('span.num.npend'))),
    el('main', {}, el('div', { id: 'filtros' }), el('div', { id: 'vista' }))));
  AL_ARMAR.forEach(f => f()); filtros(); ir(S.vista);
}
// ---------------------------------------------------------------- animaciones: al entrar a una sección, no cada vez que se refresca
let ENTRO = 0;
function animarEntrada(nodos) {
  const v = $('#vista'); v.classList.add('entra'); setTimeout(() => v.classList.remove('entra'), 1100); const l = nodos.flatMap(n => n.matches('.pag') ? [...n.children] : [n]).flatMap(n => n.matches('.kpis,.dos') ? [...n.children] : [n]).filter(n => !n.querySelector('.leaflet-container') && !n.matches('.leaflet-container')).slice(0, 12);
  l.forEach((n, i) => n.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: i * 35, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' }));
  for (const s of v.querySelectorAll('.kpi strong')) { const n = +s.textContent; if (!(n > 3)) continue; const t0 = performance.now(), paso = t => { const k = Math.min(1, (t - t0) / 500); s.textContent = String(Math.round(n * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(paso); }; requestAnimationFrame(paso); }
}
AL_ARMAR.push(() => { const v = $('#vista'); if (!v || v.mira) return; v.mira = new MutationObserver(l => { if (Date.now() - ENTRO > 6000 || !conMov()) return; const n = l.flatMap(x => [...x.addedNodes]).filter(x => x.nodeType === 1 && x.isConnected); if (!n.length || n.every(x => x.matches('.vacio'))) return; ENTRO = 0; animarEntrada(n); }); v.mira.observe(v, { childList: true }); });
function ir(v) {
  if (v !== 'buscar') cerrarBusqueda(); S.vista = v; S.ubicar = null; ENTRO = Date.now(); if (v !== 'hechos') S.soloSin = false;
  document.querySelectorAll('[data-v]').forEach(b => b.dataset.v === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('#filtros').hidden = ['inicio', 'buscar', 'guia', 'novedades', 'resumen', 'agenda', 'servicios', 'localidades', 'control', 'visita', 'moviles', 'recursos', 'vencer', 'radios', 'revisar', 'ajustes', 'prevencion', 'personas'].includes(v);
  const bm = $('#bmas'); if (bm) ['buscar', 'guia', 'novedades', 'resumen', 'agenda', 'servicios', 'localidades', 'control', 'visita', 'personas', 'datos', 'moviles', 'recursos', 'vencer', 'radios', 'revisar', 'ajustes'].includes(v) ? bm.setAttribute('aria-current', 'page') : bm.removeAttribute('aria-current'); if (v !== 'mapa') S.foco = null;
  $('#vista').scrollTop = 0; pintar(true); darPaso();
}
// el mapa se saca aunque esté en medio de una animación: si no, Leaflet sigue moviendo uno que ya no está
function quitarMapa() { if (!MAPA) return; const m = MAPA; MAPA = null; m.off(); m._animatingZoom = false; m.stop().remove(); }
// un dato mal guardado en un parte no puede voltear una página entera
const TXT_H = 'hora tipo lugar partido localidad cuartel naturaleza sintesis personal confeccion firma ipp fiscalia modalidad extracto secuestrados sustraidos esclarecido periodo recibido fecha_conocimiento cpr'.split(' ');
const sanos = l => { for (const h of l) { for (const k in h) if (h[k] === undefined || h[k] !== h[k]) h[k] = null; for (const k of TXT_H) if (k in h && typeof h[k] !== 'string') h[k] = h[k] === null || typeof h[k] === 'object' ? '' : String(h[k]); if (!Array.isArray(h.avisos)) h.avisos = []; if (h.fecha && !/^\d{4}-\d\d-\d\d$/.test(h.fecha)) h.fecha = null; if (h.lat === undefined || h.lat === null || !(Math.abs(h.lat) <= 90 && Math.abs(h.lon) <= 180)) h.lat = h.lon = null; } return l; };
// una regla de control que falla no apaga a las demás
const regla = (f, ...a) => { try { return f(...a); } catch (e) { anotarFalla(e, 'reglas de control'); } };
function noSePudo(v, e, entrar) { if (S.vista !== v) return anotarFalla(e, v); const red = !anotarFalla(e, v), x = $('#vista'); if (!entrar && x.querySelector('.pag,.mapa') && !x.querySelector('.vacio')) return; x.replaceChildren(el('div.vacio', {}, el('p', {}, red ? e.message : 'Esta página no se pudo armar.'), el('button.btn', { onclick: () => pintar(true) }, 'Reintentar'))); }
function pintar(entrar) {
  document.querySelectorAll('.npend').forEach(n => { const c = porRevisar(); n.textContent = c || ''; n.hidden = !c; });
  if (!['mapa', 'prevencion'].includes(S.vista)) quitarMapa(); const vv = S.vista; document.body.dataset.vista = vv; try { const r = ({ inicio: verInicio, mapa: verMapa, hechos: verHechos, datos: verDatos, prevencion: verPrevencion, personas: verPersonas, moviles: verMoviles, recursos: verRecursos, vencer: verVencer, radios: verRadios, control: verControl, visita: verVisita, resumen: verResumen, novedades: verNovedades, agenda: verAgenda, servicios: verServicios, localidades: verLocalidades, buscar: verBuscar, guia: verGuia, revisar: verRevisar, ajustes: verAjustes })[vv](entrar); if (r && r.catch) r.catch(e => noSePudo(vv, e, entrar)); } catch (e) { noSePudo(vv, e, entrar); }
}
async function refrescar(forzar) {
  if (!S.u) return;
  try {
    const e = await api('estado'); if (!e.usuario) return arrancar();
    const cambio = e.marca !== S.marca, antes = S.hechos.length, pend = S.est.pendientes !== e.pendientes; S.est = e; franja('fsrv', ''); AL_ARMAR.forEach(f => f());
    if (cambio || forzar) {
      S.hechos = imputar(sanos(await api('hechos'))); S.marca = e.marca;
      if (!forzar && S.hechos.length > antes) avisar(S.hechos.length - antes === 1 ? 'Ingresó un parte nuevo.' : `Ingresaron ${S.hechos.length - antes} partes nuevos.`);
    }
    if ((cambio || forzar || pend) && !S.ubicar && (S.vista !== 'ajustes')) pintar(false);
  } catch (e) { anotarFalla(e, 'actualizar'); if (!window.API_PROPIA && /No hay conexión con la PC/.test(e.message)) franja('fsrv', { t: 'El programa no responde', sub: 'Lo que está en pantalla es lo último que llegó. Si sigue así, cerrar y volver a abrir la app', tipo: 'mal' }, el('button.btn', { onclick: intentar(() => refrescar(true)) }, 'Reintentar')); if (forzar) avisar(e.message); }
}
setInterval(() => { if (!document.hidden) refrescar(false); }, 60000);

// ---------------------------------------------------------------- pantalla principal
function verInicio() {
  const hoy = new Date(), dias = n => { const a = iso(mas(hoy, 1 - n)), b = iso(hoy); return S.hechos.filter(h => h.fecha && h.fecha >= a && h.fecha <= b); };
  const lim = new Date(+hoy - 864e5), d1 = S.hechos.filter(h => { if (!h.fecha) return false; const [H, M] = (h.hora || '12:00').split(':').map(Number), t = dia(h.fecha); t.setHours(H, M); return t >= lim && t <= hoy; });
  const D = l => l.filter(esDelito), I = l => l.filter(contrav), t7 = dias(7), s7 = D(t7), i7 = I(t7), t14 = S.hechos.filter(h => h.fecha && h.fecha >= iso(mas(hoy, -13)) && h.fecha <= iso(mas(hoy, -7))), a7 = D(t14), t30 = dias(30), m30 = D(t30), mes = S.hechos.filter(h => h.fecha && h.fecha.slice(0, 7) === iso(hoy).slice(0, 7)), d24 = D(d1), i24 = I(d1), o24 = d1.length - d24.length - i24.length;
  const irA = (v, f) => { Object.assign(S.f, { q: '', clase: 'D', tipo: '', cpr: '' }, f); filtros(); ir(v); }, frase = l => contar(l, h => h.tipo).slice(0, 4).map(([t, n]) => `${t} ${n}`).join(', ');
  const cprs = S.u.rol === 'cpr' ? [S.u.cpr] : S.est.cprs, por = Object.fromEntries(cprs.map(c => [c, m30.filter(h => h.cpr === c).length])), anio = String(hoy.getFullYear()), a7d = iso(mas(hoy, -6)), a30d = iso(mas(hoy, -29)), delA = S.hechos.filter(h => h.fecha && h.fecha <= iso(hoy) && h.fecha.startsWith(anio));
  const mapaA = Object.fromEntries(cprs.map(c => { const l = delA.filter(h => h.cpr === c), u = m30.filter(h => h.cpr === c).reduce((m, h) => h.fecha > m ? h.fecha : m, ''); return [c, { h: D(l).length, i: I(l).length, b: u >= a7d ? 'sem' : u >= a30d ? 'mes' : '' }]; }));
  const ult = S.hechos.filter(h => esDelito(h) && h.fecha && h.fecha <= iso(hoy)).slice(0, 5), hace = f => { const n = Math.round((dia(iso(hoy)) - dia(f)) / 864e5); return n <= 0 ? 'Hoy' : n === 1 ? 'Ayer' : `Hace ${n} días`; };
  const kpi = (t, n, d, f) => el('button.caja.kpi', { style: 'text-align:left', onclick: f }, el('span.sub', {}, t), el('strong', {}, String(n)), el('span.sub', {}, d));
  $('#vista').replaceChildren(el('section.porta', {}, paisaje(),
    el('div', {}, el('div.enc', {}, escudo(), el('div', {}, el('p.org', {}, PERFIL.org), el('h1', {}, PERFIL.titulo))),
      el('p.dia', {}, hoy.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase())),
      el('p.res', {}, !S.hechos.length ? 'Todavía no hay partes cargados' : `${d24.length ? nombrar(d24.length, 'D') : 'Sin hechos'} en las últimas 24 horas`),
      d24.length ? el('p.det', {}, frase(d24) + '.') : s7.length ? el('p.det', {}, `En los últimos 7 días: ${frase(s7)}.`) : null,
      S.hechos.length ? el('p.det', {}, el('b', {}, i24.length ? nombrar(i24.length, 'I') : 'Sin infracciones'), ' en las últimas 24 horas', i24.length ? `: ${frase(i24).replace(/Infracción (?:de )?/g, '')}.` : '.', o24 ? ` Además, ${nombrar(o24, 'O')}.` : '') : null,
      el('div.acc2', {}, el('button.p', { onclick: () => irA('mapa', { per: '30' }) }, 'Ver mapa'), el('button', { onclick: () => irA('hechos', { per: '7' }) }, 'Ver últimos hechos'), el('button', { onclick: () => irGuia() }, 'Guía de control'), gestiona() && !S.est.demo && !S.est.correo_listo ? el('button', { onclick: () => ir('ajustes') }, 'Conectar la casilla') : null, botonSalir())),
    jurisdiccion(mapaA, anio, c => gestiona() ? irCpr(c) : irA('hechos', { per: 'anio', cpr: S.u.rol === 'cpr' ? '' : c }))),
  el('div.pag', {}, el('div.kpis', {},
    kpi('Hechos en 7 días', s7.length, `${a7.length} en los 7 días anteriores, ${D(mes).length} en ${hoy.toLocaleDateString('es-AR', { month: 'long' })}`, () => irA('hechos', { per: '7' })), kpi('Infracciones en 7 días', i7.length, `${I(t14).length} en los 7 días anteriores`, () => irA('hechos', { per: '7', clase: 'I' })),
    kpi('Hechos esclarecidos este año', S.hechos.filter(h => esDelito(h) && h.esclarecido && h.fecha && h.fecha.startsWith(String(hoy.getFullYear()))).length, 'según lo informado en los partes', () => verNumero('Hechos esclarecidos este año', S.hechos.filter(h => esDelito(h) && h.esclarecido && h.fecha && h.fecha.startsWith(String(hoy.getFullYear()))))),
    gestiona() ? kpi('Para revisar', porRevisar(), 'para resolver acá, últimos 60 días', () => ir('revisar')) : kpi('Sin coordenadas', S.hechos.filter(h => h.lat === null).length, 'no aparecen en el mapa', () => verNumero('Sin coordenadas', S.hechos.filter(h => h.lat === null)))),
  el('section', { id: 'agehoy' }), el('section', { id: 'osshoy' }), el('section', { id: 'movhoy' }), el('section', { id: 'venhoy' }), el('section', { id: 'ctlhoy' }), el('div.dos', {}, el('section', {}, el('h2.s', {}, 'Últimos hechos'), el('div.caja.lista', {}, ult.length ? ult.map(fila) : el('p.sub', { style: 'padding:16px;margin:0' }, 'Sin hechos cargados.'))),
    el('section', {}, el('h2.s', {}, 'Últimos 30 días por CPR'), el('div.caja', { style: 'padding:6px 16px' }, el('table.cprs', {}, el('tr', {}, el('th', {}, 'CPR'), el('th.nn', {}, 'Hechos'), el('th.nn', {}, 'Infrac.'), el('th.nn', {}, 'Último hecho')), cprs.map(c => { const u = S.hechos.find(h => h.cpr === c && esDelito(h) && h.fecha && h.fecha <= iso(hoy)); return el('tr', {}, el('td', {}, el('button', { onclick: () => irA('hechos', { per: '30', cpr: S.u.rol === 'cpr' ? '' : c }) }, c)), el('td.nn', {}, String(por[c])), el('td.nn', {}, String(I(t30).filter(h => h.cpr === c).length)), el('td.nn', {}, u ? hace(u.fecha) : 'Sin datos')); })))))));
  resumenMoviles(); resumenVencer(); resumenControl(); if (gestiona()) { resumenAgenda(); resumenOS().catch(e => anotarFalla(e, 'órdenes de servicio')); }
}
let SALE = 0; // la pantalla se puede volver a dibujar entre un toque y el otro
function botonSalir() {
  const f = salirApp(); if (!f) return null; const t = () => Date.now() - SALE < 6000 ? 'Confirmar: deja de leer' : 'Salir', poner = () => document.querySelectorAll('.bsalir').forEach(b => { b.textContent = t(); });
  return el('button.bsalir', { onclick: async e => { if (Date.now() - SALE > 6000) { SALE = Date.now(); poner(); setTimeout(poner, 6100); return; } await intentar(f)(e); } }, t());
}
// los partidos de la jurisdicción, más claros cuantos más hechos
// y, más oscuros y sin número, los de la Sub Coordinación Olavarría: de esos no llegan partes a esta casilla
const OLAVARRIA = Object.fromEntries(Object.entries(CARTO_CPR).filter(([, c]) => !CPRS_P.includes(c)));
// por: { cpr: { h: hechos del año, i: infracciones del año, b: 'sem' | 'mes' | '' según cuándo fue el último hecho } }
const CORRE_J = { Alvear: [-14, -12], Tapalqué: [2, 14], Laprida: [-8, 8], Juárez: [4, 8], Azul: [0, -4] };
function jurisdiccion(por, anio, alTocar) {
  const mx = Math.max(1, ...Object.values(por).map(x => x.h)), DICE = { sem: ', con hechos en los últimos 7 días', mes: ', con hechos en los últimos 30 días', '': ', sin hechos en los últimos 30 días' };
  const P = CARTO.partidos.filter(p => p[1]), V = CARTO.partidos.filter(p => OLAVARRIA[p[0]]), k = Math.cos(37 * Math.PI / 180), pts = [...P, ...V].flatMap(p => p[2].flat()), x0 = Math.min(...pts.map(p => p[1])), x1 = Math.max(...pts.map(p => p[1])), y0 = Math.min(...pts.map(p => p[0])), y1 = Math.max(...pts.map(p => p[0]));
  const H = 460, e = H / (y1 - y0), W = (x1 - x0) * k * e, X = b => ((b - x0) * k * e).toFixed(1), Y = a => ((y1 - a) * e).toFixed(1);
  return el('figure', {}, svg('svg', { class: 'juris' + (ES_COORD ? ' once' : ''), viewBox: `-6 -4 ${(W + 12).toFixed(0)} ${H + 8}`, role: 'group', 'aria-label': PERFIL.titulo + `: hechos e infracciones de ${anio} por partido` }, ...V.map(([n, , pol, c]) => svg('g', { class: 'vec' }, svg('title', {}, `${OLAVARRIA[n]}, ${PERFIL.vecinos}`), svg('path', { d: pol.map(r => 'M' + r.map(p => `${X(p[1])} ${Y(p[0])}`).join('L') + 'Z').join('') }), svg('text', { class: 'c', x: X(c[1]), y: +Y(c[0]) + 6 }, OLAVARRIA[n]))), ...P.map(([n, , pol, c], j) => {
    const cpr = CARTO_CPR[n] || n, q = por[cpr], v = q && q.h, d = pol.map(r => 'M' + r.map(p => `${X(p[1])} ${Y(p[0])}`).join('L') + 'Z').join(''), r = v / mx, t = v === undefined ? .06 : r < .5 ? .1 + .44 * r : .62 + .6 * (r - .5), f = () => { if (v !== undefined) alTocar(cpr); };
    return svg('g', { class: t > .55 ? 'osc' : '', tabindex: 0, role: 'button', 'aria-label': q ? `${n}: ${nombrar(q.h, 'D')} y ${nombrar(q.i, 'I')} en ${anio}${DICE[q.b]}` : n, onclick: f, onkeydown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); f(); } } },
      ...[svg('path', { style: `fill:color-mix(in srgb,var(--jur) ${Math.round(t * 100)}%,var(--marca))`, d }), q && q.b ? [svg('clipPath', { id: 'jur' + j }, svg('path', { d })), svg('path', { class: 'bor ' + q.b, d, 'clip-path': `url(#jur${j})` })] : null, null].flat().filter(Boolean));
  }), ...P.map(([n, , , c]) => { // los textos van encima de todos los partidos; algunos se corren para que no se pisen con el vecino
    const cpr = CARTO_CPR[n] || n, q = por[cpr], [dx, dy] = CORRE_J[cpr] || [0, 0], x = (+X(c[1]) + dx).toFixed(1), v = q ? q.h / mx : 0, t = q ? v < .5 ? .1 + .44 * v : .62 + .6 * (v - .5) : 0;
    return svg('g', { class: 'txj' + (t > .55 ? ' osc' : ''), 'aria-hidden': 'true' }, svg('text', { x, y: (+Y(c[0]) + dy - (q ? 17 : 0)).toFixed(1) }, svg('tspan', { class: 'c' }, ES_COORD ? cpr : n), ...(q ? [svg('tspan', { class: 'n', x, dy: '.98em' }, milP(q.h)), svg('tspan', { class: 'i', x, dy: '1.2em' }, `${milP(q.i)} infr.`)] : [])));
  })), el('figcaption', {}, el('span', {}, `Año ${anio}: número grande, hechos (delitos); abajo, infracciones`), el('span', {}, el('i.sem'), 'Con hechos en la última semana'), el('span', {}, el('i.mes'), 'Con hechos en el último mes'), V.length ? el('span', {}, el('i'), PERFIL.vecinos) : null));
}

// ---------------------------------------------------------------- filtros
function rango() {
  const h = new Date(), f = S.f;
  if (f.per === 'todo') return ['', ''];
  if (f.per === 'elegir') return [f.desde, f.hasta];
  if (f.per === 'anio') return [h.getFullYear() + '-01-01', iso(h)];
  return [iso(mas(h, 1 - Number(f.per))), iso(h)];
}
function filtrar(ini, fin) {
  const q = plano(S.f.q).split(/\s+/).filter(Boolean);
  return S.hechos.filter(h => {
    if ((ini || fin) && !h.fecha) return false;
    if (ini && h.fecha < ini || fin && h.fecha > fin) return false;
    if (S.f.cpr && h.cpr !== S.f.cpr || S.f.clase && clase(h) !== S.f.clase || S.f.tipo && h.tipo !== S.f.tipo) return false;
    if (q.length) {
      h._t = h._t || plano([contrav(h) ? vehT(h) : '', pu(h), h.cpr, h.tipo, h.extracto, h.lugar, h.localidad, h.partido, 'cuartel ' + h.cuartel, h.ipp, h.gente, h.sustraidos, h.secuestrados].join(' '));
      if (!q.every(x => h._t.includes(x))) return false;
    }
    return true;
  });
}
const actuales = () => filtrar(...rango());
function filtros() {
  const f = S.f, z = $('#filtros'), pon = k => e => { f[k] = e.target.value; if (k === 'clase') { f.tipo = ''; filtros(); } if (k === 'per') { if (f.per === 'elegir' && !f.desde) { f.hasta = iso(new Date()); f.desde = iso(mas(new Date(), -30)); } filtros(); } pintar(false); };
  const usados = S.est.tipos.map(t => t[0]).filter(t => S.hechos.some(h => h.tipo === t && (!f.clase || clase(h) === f.clase)));
  z.replaceChildren(
    el('select', { 'aria-label': 'Período', onchange: pon('per') }, opciones([['7', '7 días'], ['30', '30 días'], ['90', '90 días'], ['365', '12 meses'], ['anio', 'Este año'], ['todo', 'Todo'], ['elegir', 'Elegir fechas']], f.per)),
    ...(f.per === 'elegir' ? [el('input', { type: 'date', 'aria-label': 'Desde', value: f.desde, onchange: pon('desde') }), el('input', { type: 'date', 'aria-label': 'Hasta', value: f.hasta, onchange: pon('hasta') })] : []),
    ...(S.u.rol === 'cpr' ? [] : [el('select', { 'aria-label': 'CPR', onchange: pon('cpr') }, opciones([['', 'CPR: todos'], ...S.est.cprs], f.cpr))]),
    el('select', { 'aria-label': 'Hechos o infracciones', onchange: pon('clase') }, opciones(CLASES, f.clase)),
    el('select', { 'aria-label': 'Tipo', onchange: pon('tipo') }, opciones([['', 'Tipo: todos'], ...usados], f.tipo)),
    el('input', { type: 'search', placeholder: 'Buscar lugar, persona, DNI, IPP', 'aria-label': 'Buscar', value: f.q, oninput: e => { f.q = e.target.value; clearTimeout(filtros.t); filtros.t = setTimeout(() => pintar(false), 200); } }));
}

// ---------------------------------------------------------------- mapa
let MAPA = null, CAPA = null, CENTRO = null;
const SIGLA = t => (S.est.tipos.find(x => x[0] === t) || ['', 'OT'])[1];
// Capas propias (partidos, rutas, ferrocarril, localidades): se ven aunque no haya internet
function cartografia(solo) {
  const C = window.CARTO, g = {}, clase = (l, c, w, extra) => L.polyline(l, { pane: 'carto', interactive: false, className: c, weight: w, ...extra });
  MAPA.createPane('carto').style.zIndex = 250; MAPA.createPane('rotulos').style.zIndex = 260;
  for (const p of ['carto', 'rotulos']) MAPA.getPane(p).style.pointerEvents = 'none';
  const rot = (t, a, b, c) => L.marker([a, b], { pane: 'rotulos', interactive: false, keyboard: false, icon: L.divIcon({ className: 'rot ' + c, html: `<span>${t}</span>`, iconSize: [0, 0] }) });
  g['Partidos'] = L.layerGroup(C.partidos.map(([n, z, pol]) => L.polygon(pol, { pane: 'carto', interactive: false, className: 'ptdo' + (z ? ' zona' : '') + (solo ? ' lleno' : ''), weight: z ? 2 : 1, fill: !!solo }))
    .concat(C.partidos.map(([n, z, , c]) => rot(n, c[0], c[1], 'rp' + (z ? ' z' : '')))));
  if (solo) {
    g['Río Salado'] = L.layerGroup(C.rios.map(l => clase(l, 'rio', 2)));
    g['Ferrocarril'] = L.layerGroup(C.trenes.map(l => clase(l, 'tren', 1.5, { dashArray: '6 4' })));
    const orden = [...C.rutas].sort((a, b) => a[1] - b[1]);
    g['Rutas'] = L.layerGroup(orden.map(([, t, l]) => clase(l, 'ruta0 r' + t, [2.5, 4, 5][t])).concat(orden.map(([, t, l]) => clase(l, 'ruta1 r' + t, [1.2, 2.4, 3.2][t])))
      .concat(orden.filter(r => r[0] && r[2].length > 6).flatMap(([n, t, l]) => [.3, .7].map(k => { const p = l[Math.floor(l.length * k)]; return rot(n, p[0], p[1], 'rr r' + t); }))));
    g['Localidades'] = L.layerGroup(C.localidades.map(([n, a, b, t]) => rot(n, a, b, 'rl l' + t)));
  }
  Object.values(g).forEach(x => x.addTo(MAPA));
  const zoom = () => { $('#mapa').dataset.z = MAPA.getZoom() < 8 ? 'lejos' : MAPA.getZoom() < 10 ? 'medio' : 'cerca'; };
  MAPA.on('zoomend', zoom); MAPA.whenReady(zoom);
  return g;
}
function ponerFondo() {
  const cred = '© <a href="https://www.ign.gob.ar" target="_blank" rel="noopener">IGN</a>, Natural Earth, GeoNames';
  if (window.SIN_TESELAS) { MAPA.attributionControl.addAttribution(cred); L.control.layers(null, cartografia(true), { position: 'topleft' }).addTo(MAPA); return; }
  const capa = (u, a, z = 18) => L.tileLayer(u, { maxZoom: 18, maxNativeZoom: z, attribution: a }), ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  const bases = {
    'Cartográfico IGN': capa('https://wms.ign.gob.ar/geoserver/gwc/service/tms/1.0.0/capabaseargenmap@EPSG%3A3857@png/{z}/{x}/{-y}.png', '© IGN, OpenStreetMap'),
    'Calles y caminos': capa('https://tile.openstreetmap.org/{z}/{x}/{y}.png', '© OpenStreetMap'),
    'Topográfico': capa(ESRI + 'World_Topo_Map/MapServer/tile/{z}/{y}/{x}', '© Esri y colaboradores'),
    'Satélite': capa(ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', '© Esri, Maxar'),
    'Esquema sin internet': L.layerGroup([], { attribution: cred })
  };
  let esquema = null; const extra = cartografia(false), ctl = L.control.layers(bases, extra, { position: 'topleft' }).addTo(MAPA);
  const alCambiar = n => { S.base = n; const e = n === 'Esquema sin internet'; if (e !== !!esquema) { verMapaEsquema(e); } };
  const verMapaEsquema = e => { Object.values(esquema || extra).forEach(x => { MAPA.removeLayer(x); ctl.removeLayer(x); }); const g = cartografia(e); if (e) esquema = g; else { esquema = null; Object.assign(extra, g); } Object.entries(g).forEach(([k, x]) => ctl.addOverlay(x, k)); };
  // si un servicio de mapas no responde, pasa al siguiente en vez de dejar el mapa vacío
  const orden = Object.keys(bases);
  orden.slice(0, -1).forEach((n, i) => { let bien = 0, mal = 0; bases[n].on('tileload', () => { bien++; }).on('tileerror', () => { if (!bien && ++mal === 4 && MAPA && MAPA.hasLayer(bases[n])) { const sig = i < 2 ? orden[i + 1] : orden[4]; MAPA.removeLayer(bases[n]); bases[sig].addTo(MAPA); alCambiar(sig); if (sig === orden[4]) avisar('Los mapas de internet no responden. Se muestra el esquema propio.'); } }); });
  MAPA.on('baselayerchange', e => alCambiar(e.name));
  const ini = bases[S.base] ? S.base : orden[0]; bases[ini].addTo(MAPA); if (ini === orden[4]) alCambiar(ini);
}
function verMapa(entrar) {
  const hs = actuales(), con = hs.filter(h => h.lat !== null && h.lon !== null), sin = hs.length - con.length;
  if (!MAPA || entrar) {
    quitarMapa();
    $('#vista').replaceChildren(el('div', { id: 'mapa' }), el('div', { id: 'encima' }));
    MAPA = L.map('mapa', { zoomControl: false, maxZoom: 18, zoomSnap: window.SIN_TESELAS ? .25 : 1 });
    L.control.zoom({ position: 'topleft', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(MAPA);
    ponerFondo();
    L.control.scale({ imperial: false, position: 'bottomright' }).addTo(MAPA);
    if (CENTRO) MAPA.setView(...CENTRO);
    else if (con.length) MAPA.fitBounds(con.map(h => [h.lat, h.lon]), { paddingTopLeft: [50, 60], paddingBottomRight: [30, 110], maxZoom: 12 });
    else MAPA.setView([-37.05, -59.4], 8);
    MAPA.on('zoomend', () => { if (S.capa === 'calor' && !S.ubicar) verMapa(); });
    MAPA.on('moveend', () => { CENTRO = [MAPA.getCenter(), MAPA.getZoom()]; });
    CAPA = null;
  }
  if (CAPA) { MAPA.removeLayer(CAPA); CAPA = null; }
  if (S.ubicar) return modoUbicar();
  if (S.foco) { if (S.marcaFoco) MAPA.removeLayer(S.marcaFoco); S.marcaFoco = L.marker(S.foco.p, { zIndexOffset: 2000, title: S.foco.txt, icon: L.divIcon({ className: '', html: '<div class="foco"></div>', iconSize: [30, 30] }) }).bindTooltip(S.foco.txt, { permanent: true, direction: 'top', offset: [0, -16] }).addTo(MAPA); }
  let nota = null;
  if (S.capa === 'campos') {
    CAPA = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 36, iconCreateFunction: g => L.divIcon({ className: '', html: `<div class="grupo" style="width:36px;height:36px">${g.getChildCount()}</div>`, iconSize: [36, 36] }) }); const capa = CAPA; nota = el('div', {}, 'Cargando campos...');
    traerPersonas().then(P => { if (CAPA !== capa) return; const l = P.v.filter(x => x.p); l.forEach(x => capa.addLayer(L.marker(x.p, { title: x.campo || x.nombre, icon: L.divIcon({ className: '', html: '<div class="campo-m"></div>', iconSize: [24, 24] }) }).on('click', () => persona(x)))); nota.textContent = `${l.length} campos de víctimas y denunciantes`; }).catch(e => avisar(e.message)); MAPA.addLayer(CAPA);
  } else if (S.capa === 'calor') {
    // la escala se ajusta al lugar más cargado según el zoom, para que las zonas no se fundan de lejos
    const c = {}, z = MAPA.getZoom(); con.forEach(h => { const p = MAPA.project([h.lat, h.lon], z); for (const d of [0, .5]) { const k = d + '|' + Math.floor(p.x / 44 + d) + '|' + Math.floor(p.y / 44 + d); c[k] = (c[k] || 0) + 1; } });
    const max = Math.max(1.5, ...Object.values(c));
    CAPA = L.heatLayer(con.map(h => [h.lat, h.lon, 1]), { radius: 26, blur: 22, maxZoom: 1, max: max * .9, minOpacity: .18, gradient: { .15: '#fdd9a8', .4: '#f59a4a', .7: '#d4501c', 1: '#7a1808' } }).addTo(MAPA);
  } else {
    CAPA = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 44, iconCreateFunction: g => { const n = g.getChildCount(), t = n < 10 ? 34 : n < 50 ? 42 : 50; return L.divIcon({ className: '', html: `<div class="grupo" style="width:${t}px;height:${t}px">${n}</div>`, iconSize: [t, t] }); } });
    con.forEach(h => CAPA.addLayer(L.marker([h.lat, h.lon], { title: h.tipo, alt: h.tipo, icon: L.divIcon({ className: '', html: `<div class="marca" style="width:30px;height:30px">${SIGLA(h.tipo)}</div>`, iconSize: [30, 30] }) })
      .bindPopup(() => el('div', {}, el('b', {}, h.tipo), el('div', {}, `${fch(h.fecha)} ${h.hora || ''}`), el('div', {}, `CPR ${h.cpr || '?'}, ${pu(h)}`), h.lugar ? el('div', {}, h.lugar) : null, distEnc(h), el('p', { style: 'margin:10px 0 0' }, el('button.btn.p', { onclick: () => ficha(h.id) }, 'Ver parte'))))));
    MAPA.addLayer(CAPA);
  }
  $('#encima').replaceChildren(
    el('div.capas', { role: 'group', 'aria-label': 'Forma de ver' }, [['puntos', 'Puntos'], ['calor', 'Calor'], ['campos', 'Campos']].map(([k, t]) => el('button', { 'aria-pressed': String(S.capa === k), onclick: () => { S.capa = k; verMapa(); } }, t))),
    el('div.pie', {}, S.capa === 'calor' ? [el('div.rampa'), el('div.sub', {}, 'Menos hechos → más hechos')] : null,
      nota || el('div', {}, `${nombrar(con.length)} en el mapa`),
      sin && !nota ? el('div', {}, `${sin} sin coordenadas. `, el('button', { onclick: () => { S.soloSin = true; ir('hechos'); } }, 'Ver cuáles')) : null));
}
function modoUbicar() {
  const u = S.ubicar;
  $('#encima').replaceChildren(el('div.mira'), el('div.ubicar', {}, el('span', {}, `Mover el mapa hasta el ${u.guardar ? 'campo' : 'lugar del hecho'} (${u.txt}).`),
    el('button.btn', { onclick: () => { S.ubicar = null; pintar(true); u.volver ? u.volver() : ficha(u.id); } }, 'Cancelar'),
    el('button.btn.p', { onclick: intentar(async () => { const c = MAPA.getCenter(); if (u.guardar) { S.ubicar = null; pintar(true); await u.guardar(+c.lat.toFixed(6), +c.lng.toFixed(6)); avisar('Ubicación guardada.'); return; } await api('hechos/' + u.id, 'PUT', { lat: +c.lat.toFixed(6), lon: +c.lng.toFixed(6) }); S.ubicar = null; avisar('Ubicación guardada.'); await refrescar(true); ficha(u.id); }) }, 'Guardar acá')));
}

async function guardarArchivo(b, nombre) { const a = el('a', { href: URL.createObjectURL(b), download: nombre }); document.body.append(a); a.click(); a.remove(); }

// ---------------------------------------------------------------- lista
function fila(h) {
  return el('button.fila', { onclick: () => ficha(h.id) },
    el('span.f', {}, fch(h.fecha), ' ', h.hora || ''),
    el('span', {}, el('b', {}, h.tipo), el('span', {}, [h.lugar, h.partido || h.localidad, h.cuartel && 'cuartel ' + h.cuartel].filter(Boolean).join(', ') || h.extracto), el('span.sub', { style: 'display:block' }, [`CPR ${h.cpr || 'sin identificar'}, ${pu(h)}`, gestiona() && casillaT(origenH(h.id))].filter(Boolean).join('. '))),
    h.estado === 'revisar' && gestiona() ? el('span.et.rev', {}, 'Revisar') : gestiona() && ANTE && (regla(previosA, h) || []).length ? el('span.et', {}, 'Con antecedentes cerca') : el('span'));
}
function verHechos() {
  if (!ANTE && gestiona() && S.hechos.length) traerAnte().then(() => { if (S.vista === 'hechos' && !$('dialog')) verHechos(); }).catch(e => anotarFalla(e, 'antecedentes'));
  let hs = actuales(); const n = hs.length, cu = c => { const v = S.f.clase; S.f.clase = c; const x = filtrar(...rango()).length; S.f.clase = v; return x; };
  if (S.soloSin) hs = hs.filter(h => h.lat === null);
  const lim = S.lim || 200;
  $('#vista').replaceChildren(el('div.clases', { role: 'group', 'aria-label': 'Hechos o infracciones' }, CLASES.slice(0, 3).map(([c, t]) => el('button', { 'aria-pressed': String(S.f.clase === c), onclick: () => { S.f.clase = c; S.f.tipo = ''; S.soloSin = false; filtros(); pintar(); } }, t.replace(' (delitos)', '').replace('Otras intervenciones', 'Otras'), el('b', {}, String(cu(c)))))), S.f.cpr && gestiona() ? REC ? regla(lineaMando, S.f.cpr) : (traerRecursos().then(() => { if (S.vista === 'hechos' && !$('dialog')) verHechos(); }).catch(() => {}), null) : null, el('div.linea.hbar', {},
    el('b', {}, S.soloSin ? `${hs.length} sin coordenadas` : nombrar(n)),
    S.soloSin ? el('button.btn', { onclick: () => { S.soloSin = false; pintar(); } }, 'Ver todos') : null,
    el('button.btn', { 'aria-label': 'Bajar para Excel', disabled: !hs.length, onclick: intentar(async () => { const b = await api('exportar', 'POST', { ids: hs.map(h => h.id) }); await guardarArchivo(b, `hechos-${iso(new Date())}.csv`); }) }, 'Excel'),
    gestiona() ? el('button.btn', { onclick: cargar }, 'Cargar parte') : null, gestiona() ? el('button.btn', { onclick: () => editar(null) }, 'Alta manual') : null),
  hs.length ? el('div', {}, hs.slice(0, lim).map(fila)) : el('div.vacio', {}, S.hechos.length ? 'No hay partes con estos filtros.' : 'Todavía no hay partes cargados.'),
  hs.length > lim ? el('div.vacio', {}, el('button.btn', { onclick: () => { S.lim = lim + 200; pintar(); } }, 'Ver más')) : null);
}

// ---------------------------------------------------------------- estadísticas
const contar = (l, f) => { const m = new Map(); l.forEach(x => { const k = f(x); if (k) m.set(k, (m.get(k) || 0) + 1); }); return [...m].sort((a, b) => b[1] - a[1]); };
// desde cuándo hay partes de corrido (de un CPR o de todos): un parte viejo suelto no alcanza para comparar con un período anterior
function hayDesde(c) {
  if (hayDesde.de !== S.hechos || hayDesde.n !== S.hechos.length) { hayDesde.de = S.hechos; hayDesde.n = S.hechos.length; hayDesde.m = new Map(); } const g = hayDesde.m, k = c || ''; if (g.has(k)) return g.get(k); const act = iso(new Date()), m = new Map(); for (const h of S.hechos) if (h.fecha && h.fecha <= act && (!c || h.cpr === c)) { const x = h.fecha.slice(0, 7), y = m.get(x) || [0, h.fecha]; y[0]++; if (h.fecha < y[1]) y[1] = h.fecha; m.set(x, y); }
  const l = [...m].sort((a, b) => a[0] < b[0] ? -1 : 1), v = l.filter(x => x[0] < act.slice(0, 7)).slice(-12).map(x => x[1][0]).sort((a, b) => a - b), piso = Math.max(1, (v[v.length >> 1] || 0) * .3), i = l.findIndex(([, y], j) => y[0] >= piso && (!l[j + 1] || l[j + 1][1][0] >= piso)), r = i < 0 ? '9' : l[i][1][1].slice(8) <= '05' ? l[i][0] + '-01' : l[i][1][1]; g.set(k, r); return r;
}
// variación contra el período anterior: solo si ese período está entero, y en porcentaje solo si había al menos diez casos
const variaP = (x, y, hay) => !hay ? '' : y < 10 || x > 4 * y ? ` (antes ${y})` : (d => d ? ` (${d > 0 ? '+' : ''}${d} %)` : ' (igual)')(Math.round(100 * (x - y) / y));
// el informe de un número: de qué está hecho y todos sus partes
function verNumero(t, l, sub) {
  const o = [...l].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')), en = f => contar(o, f).slice(0, 8).map(([k, n]) => `${k} ${n}`).join(', '); return ventana(t, [sub, nombrar(o.length)].filter(Boolean).join('. '), o.length ? [S.u.rol !== 'cpr' && new Set(o.map(h => h.cpr)).size > 1 ? el('p', {}, el('b', {}, 'Por CPR: '), en(h => h.cpr || 'Sin identificar') + '.') : null, new Set(o.map(h => h.tipo)).size > 1 ? el('p', {}, el('b', {}, 'Por tipo: '), en(h => h.tipo) + '.') : null, secV('Partes', o.map(h => parteV(h)), 40)] : el('p.sub', {}, 'Nada para mostrar.'), [botonPdf()]);
}
function barras(tit, datos, total, alTocar) {
  const max = Math.max(1, ...datos.map(d => d[1]));
  return el('section.caja', {}, el('h2', {}, tit), datos.length ? datos.map(([k, n]) => el(alTocar ? 'button.barra' : 'div.barra', { title: `${k}: ${n} (${Math.round(100 * n / total)} %)`, onclick: alTocar ? () => alTocar(k) : null },
    el('span', {}, k), el('span.p', {}, el('i', { style: `width:${n / max * 80}%` }), String(n)))) : el('p.sub', {}, 'Sin datos.'));
}
function serie(hs, ini, fin) {
  const fs = hs.map(h => h.fecha).filter(Boolean).sort(); if (!fs.length) return [];
  const a = dia(ini || fs[0]), b = dia(fin || fs[fs.length - 1]), dias = Math.round((b - a) / 864e5) + 1, r = [];
  if (dias <= 31) for (let d = a; d <= b; d = mas(d, 1)) r.push([iso(d), iso(d), String(d.getDate())]);
  else if (dias <= 120) for (let d = a; d <= b; d = mas(d, 7)) r.push([iso(d), iso(mas(d, 6)), `${d.getDate()}/${d.getMonth() + 1}`]);
  else if (dias <= 366 * 3) for (let d = new Date(a.getFullYear(), a.getMonth(), 1); d <= b; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) r.push([iso(d), iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)), MES[d.getMonth()] + (d.getMonth() === 0 ? ' ' + String(d.getFullYear()).slice(2) : '')]);
  else for (let y = a.getFullYear(); y <= b.getFullYear(); y++) r.push([y + '-01-01', y + '-12-31', String(y)]);
  r.unidad = dias <= 31 ? 'día' : dias <= 120 ? 'semana' : dias <= 1098 ? 'mes' : 'año';
  return Object.assign(r.map(([i, f, t]) => [t, fs.filter(x => x >= i && x <= f).length, i]), { unidad: r.unidad });
}
function verDatos() {
  const [ini, fin] = rango(), hs = actuales(), n = hs.length, v = $('#vista');
  if (!n) { v.replaceChildren(el('div.vacio', {}, 'No hay partes con estos filtros.')); return; }
  let dif = 'en todo el registro';
  if (ini && fin) {
    const d = Math.round((dia(fin) - dia(ini)) / 864e5) + 1, a0 = iso(mas(dia(ini), -d)), a1 = iso(mas(dia(ini), -1)), ant = filtrar(a0, a1).length;
    const cubre = hayDesde(S.f.cpr) <= a0;
    dif = cubre ? `${ant} en el período anterior` : 'sin período anterior completo para comparar';
  }
  const Nom = { D: 'Hechos', I: 'Infracciones', O: 'Otras intervenciones', '': 'Partes' }[S.f.clase], cl = c => hs.filter(h => clase(h) === c).length, del = hs.filter(esDelito), imp = del.filter(h => h.imputados).length, escl = del.filter(h => h.esclarecido).length, ds = serie(hs, ini, fin), mx = Math.max(1, ...ds.map(d => d[1])), salto = Math.ceil(ds.length / (innerWidth < 760 ? 7 : 14));
  const mt = Array.from({ length: 7 }, () => Array(8).fill(0)); let ch = 0;
  hs.forEach(h => { if (h.fecha && h.hora) { ch++; mt[(dia(h.fecha).getDay() + 6) % 7][Math.floor(+h.hora.slice(0, 2) / 3)]++; } });
  const mm = Math.max(1, ...mt.flat()), tono = x => x ? 1 + Math.min(4, Math.floor(x / mm * 4.99)) : 0;
  const zonaD = h => (h.partido || h.localidad) && h.cuartel ? `${h.partido || h.localidad}, cuartel ${h.cuartel}` : '', zonas = contar(hs, zonaD).slice(0, 10);
  const lista = l => (l.length > 12 ? [...l.slice(0, 11), ['Los demás', l.slice(11).reduce((a, b) => a + b[1], 0)]] : l);
  const perT = ini ? `Del ${fch(ini)} al ${fch(fin || iso(new Date()))}` : 'Todo lo leído', ver = (t, l) => l.length ? () => verNumero(t, l, perT) : null;
  const tocar = (k, tit) => x => { const nom = lista(contar(hs, h => h.tipo)).slice(0, -1).map(y => y[0]), l = hs.filter(h => x === 'Los demás' ? !nom.includes(h.tipo) : (h[k] || 'Sin identificar') === x), d = verNumero(`${tit}: ${x}`, l, perT); if (x === 'Los demás' || x === 'Sin identificar') return; d.querySelector('.dp').append(el('button.btn', { onclick: () => { d.close(); S.f[k] = S.f[k] === x ? '' : x; filtros(); pintar(); } }, S.f[k] === x ? 'Sacar el filtro' : 'Filtrar toda la pantalla')); };
  v.replaceChildren(el('div.pag', {},
    el('div.kpis', {}, [[Nom, n, dif, ver(Nom, hs)], ...(S.f.clase === '' ? [['Hechos', del.length, `${imp} con imputado, ${escl} esclarecidos`, ver('Hechos', del)], ['Infracciones', cl('I'), 'SENASA, tránsito, guías, código rural y otras', ver('Infracciones', hs.filter(contrav))], ['Otras intervenciones', cl('O'), 'siniestros, paraderos, hallazgos', ver('Otras intervenciones', hs.filter(h => clase(h) === 'O'))]] : S.f.clase === 'D' ? [['Con imputado', imp, `${sumaIm(del)} ${sumaIm(del) === 1 ? 'imputado' : 'imputados'} en total`, ver('Hechos con imputado', del.filter(h => h.imputados))], ['Esclarecidos', escl, 'según los partes', ver('Hechos esclarecidos', del.filter(h => h.esclarecido))]] : []), ...(S.f.clase !== 'I' || sumaAp(hs) ? [['Aprehendidos', sumaAp(hs), conAp(hs).length ? `en ${conAp(hs).length} ${conAp(hs).length === 1 ? 'parte' : 'partes'}. Ver` : 'según los partes', conAp(hs).length ? () => verAp(hs) : null]] : []), ['Sin coordenadas', hs.filter(h => h.lat === null).length, 'no aparecen en el mapa', ver('Sin coordenadas', hs.filter(h => h.lat === null))]]
      .map(([a, b, c, f]) => el(f ? 'button.caja.kpi' : 'div.caja.kpi', f ? { type: 'button', onclick: f } : {}, el('span.sub', {}, a), el('strong', { 'data-n': b }, String(b)), el('span.sub', {}, c)))),
    el('section.caja', { style: 'margin-bottom:14px' }, el('h2', {}, `${Nom} por ${ds.unidad}`),
      el('div.cols', {}, ds.map(([t, c, i]) => el('div', { title: `${ds.unidad === 'mes' ? t + ' ' + i.slice(0, 4) : fch(i)}: ${c}` }, ds.length <= 16 && c ? String(c) : ds.length > 16 && c === mx ? String(c) : null, el('i', { style: `height:${c / mx * 85}%` })))),
      el('div.colx', {}, ds.map(([t], i) => el('span', {}, i % salto ? '' : t)))),
    el('div.dos', {},
      barras('Tipo', lista(contar(hs, h => h.tipo)), n, tocar('tipo', 'Tipo')),
      S.u.rol === 'cpr' ? null : barras('CPR', contar(hs, h => h.cpr || 'Sin identificar'), n, tocar('cpr', 'CPR')),
      S.u.rol === 'cpr' || !sumaAp(hs) ? null : barras('Aprehendidos por CPR', S.est.cprs.map(c => [c, sumaAp(hs.filter(h => h.cpr === c))]).filter(x => x[1]).sort((a, b) => b[1] - a[1]), sumaAp(hs), c => verAp(hs.filter(h => h.cpr === c), 'CPR ' + c)),
      el('section.caja', {}, el('h2', {}, 'Día y franja horaria'), el('div.matriz', {}, el('span'), [0, 3, 6, 9, 12, 15, 18, 21].map(x => el('span.t', {}, `${x}-${x + 3}`)),
        mt.map((f, i) => [el('span.t', {}, DIAS[i]), f.map((x, j) => { const t = tono(x); return el('span', { title: `${DIAS[i]} de ${j * 3} a ${j * 3 + 3} hs: ${x}`, style: `background:var(--m${t});color:${t > 3 ? 'var(--sup)' : 'var(--tinta)'}` }, x ? String(x) : ''); })])),
        el('p.sub', { style: 'margin:10px 0 0' }, `Sobre ${ch} partes con hora informada.`)),
      S.f.clase === 'I' ? barras('Vehículo', contar(hs, vehT), n, k => verLista(k, '', hs.filter(h => vehT(h) === k).map(h => parteV(h)))) : null,
      cajaNormas(hs),
      barras(`Cuarteles con más ${Nom.toLowerCase()}`, zonas, n, x => verNumero(x, hs.filter(h => zonaD(h) === x), perT)))));
}

// ---------------------------------------------------------------- revisar
async function verRevisar() {
  const v = $('#vista'), rev = S.hechos.filter(h => h.estado === 'revisar');
  let ms; try { ms = await api('correos'); } catch (e) { return avisar(e.message); }
  if (S.vista !== 'revisar') return;
  const pend = ms.filter(m => m.pendiente), l = S.est.lectura, RES = { nuevo: 'Cargado', actualizado: 'Actualizado', repetido: 'Repetido', planilla: 'Planilla', cumplimiento: 'Cumplimiento', radiograma: 'Radiograma', orden: 'Orden de servicio', omitida: 'No se guarda', no_es_parte: 'No es un parte', sin_leer: 'No se pudo leer' };
  v.replaceChildren(el('div.pag', {},
    el('section.caja.seccion', {}, el('div.linea', {}, el('div', { style: 'flex:1;min-width:200px' }, el('b', {}, 'Casilla de Gmail'), el('div.sub', {}, !S.est.correo_listo ? `Todavía no está configurada (Ajustes).` : !l ? 'Todavía no se leyó.' : l.ok ? `Última lectura: ${fch(l.cuando.slice(0, 10))} ${l.cuando.slice(11, 16)}` : null, l && !l.ok ? el('span.err', {}, l.error) : null)),
      el('button.btn.p', { disabled: !S.est.correo_listo, onclick: intentar(() => actualizarPartes()) }, 'Actualizar partes'))),
    pend.length ? el('section.seccion', {}, el('h2', { style: 'font-size:17px;margin-bottom:8px' }, 'Mails que no se pudieron cargar'), pend.map(m => el('div.caja', { style: 'margin-bottom:8px' }, el('b', {}, m.archivo), el('div', {}, m.detalle), el('div.sub', {}, [m.fecha, m.de, m.asunto, casillaT(origenA(m.archivo, m.fecha))].filter(Boolean).join(', ')),
      el('div.linea', { style: 'margin-top:10px' }, m.url ? el('a.btn', { href: m.url, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir mail') : m.tiene ? el('a.btn', { href: `/api/correos/${m.id}/archivo` }, 'Abrir archivo') : null, el('button.btn', { onclick: () => editar(null) }, 'Alta manual'), el('button.btn', { onclick: intentar(async () => { await api(`correos/${m.id}/resolver`, 'POST', {}); await refrescar(true); pintar(); }) }, 'Ya está resuelto'))))) : null,
    el('h2', { style: 'font-size:17px;margin-bottom:8px' }, 'Partes para revisar'),
    rev.length ? el('div.caja', { style: 'padding:0;overflow:hidden' }, rev.map(h => { const f = fila(h); f.children[1].append(el('span', { style: 'display:block;color:var(--calido);font-size:13px;margin-top:4px' }, h.avisos.join('. '))); return f; })) : el('div.vacio', {}, 'No hay partes pendientes de revisión.'),
    ms.length ? el('details', { style: 'margin-top:20px' }, el('summary', { style: 'min-height:42px;font-weight:600' }, 'Últimos mails leídos'), el('div.ancha', {}, el('table', {}, el('tr', {}, ['Fecha', 'Remitente', 'Archivo', 'Resultado'].map(t => el('th', {}, t))), ms.map(m => el('tr', {}, el('td', {}, m.fecha), el('td', {}, m.de), el('td', {}, m.archivo), el('td', {}, RES[m.resultado] || m.resultado)))))) : null));
}

// ---------------------------------------------------------------- ficha
function ventana(titulo, sub, cuerpo, pie) {
  let d = $('dialog'); if (d && !d.open) { d.remove(); d = null; }
  if (!d) { d = el('dialog', { onclose: () => d.remove() }); d._ = null; const cerrar = d.close; d.close = () => { dejaVentana(d); cerrar.call(d); }; document.body.append(d); }
  const antes = pasoVentana(d, titulo, sub); if (antes) { const b = [pie].flat(9).filter(x => x && !(x.nodeType === 1 && x.textContent === 'Volver')); pie = [el('button.btn', { onclick: volverVentana }, 'Volver'), ...b]; }
  d.replaceChildren(el('div.dc', {}, el('div.dt', {}, el('div', {}, el('h2', {}, titulo), sub ? el('div.sub', {}, sub) : null), el('button.btn', { onclick: () => d.close() }, 'Cerrar')), el('div.db', {}, cuerpo), pie ? el('div.dp', {}, pie) : null));
  const cz = /DNI/.test(sub || '') ? null : conChips(titulo, sub || '', null); if (cz) d.querySelector('.dt > div').append(cz); conPdf(d); if (!d.open) d.showModal(); d.querySelector('.db').scrollTop = 0;
  return d;
}
async function ficha(id) {
  let h; try { h = await api('hechos/' + id); } catch (e) { return avisar(e.message); } pila('h', id); await precargar(); await traerAnte().catch(e => anotarFalla(e, 'antecedentes')); const T = t => conVinculos(t, h.cpr, h.personas);
  const dato = l => el('dl', {}, l.filter(x => x[1]).map(([a, b]) => [el('dt', {}, a), el('dd', {}, b)]));
  const tiene = h.lat !== null, coord = tiene ? `${h.lat}, ${h.lon}` : '';
  const guardar = d => intentar(async () => { await api('hechos/' + id, 'PUT', d); await refrescar(true); ficha(id); });
  const ubicar = () => { $('dialog').close(); S.vista = 'mapa'; if (tiene) CENTRO = [[h.lat, h.lon], 13]; ir('mapa'); S.ubicar = { id, txt: [h.lugar, h.partido].filter(Boolean).join(', ') || pu(h) }; verMapa(); };
  ventana(h.tipo, `CPR ${h.cpr || 'sin identificar'}, ${pu(h)}`, [
    h.avisos.length && gestiona() ? el('div.ojo', {}, el('b', {}, 'Para revisar'), el('ul', {}, h.avisos.map(a => el('li', {}, a)))) : null,
    regla(bloquePrevios, S.hechos.find(x => x.id === h.id)),
    dato([['Fecha y hora', `${fch(h.fecha)} ${h.hora || ''}`], ['Período', h.periodo], ['Esclarecido', h.esclarecido], ['Aprehendidos', regla(textoAp, h)], ['Conocimiento', h.fecha_conocimiento && fch(h.fecha_conocimiento.slice(0, 10)) + h.fecha_conocimiento.slice(10)], ['Extracto', h.extracto && T(h.extracto)], ['Calificación', h.calificacion && h.calificacion !== h.extracto && T(h.calificacion)], ['Modalidad', h.modalidad], ['Vehículo', contrav(h) && vehH(h) !== 'ND' && vehT(h)], ['Lugar', h.lugar && enMapa(h.lugar, [h.lugar, h.localidad].filter(Boolean).join(', '), h.partido || h.cpr, h.lat, h.lon)], ['Localidad', h.localidad], ['Partido', h.partido], ['Cuartel', h.cuartel], ['Zona', h.zona],
      ['Coordenadas', tiene && el('span', {}, coord, ' ', el('a', { href: `https://www.google.com/maps/search/?api=1&query=${h.lat},${h.lon}`, target: '_blank', rel: 'noopener noreferrer', style: 'color:var(--acento)' }, 'Abrir en Google Maps'))], ['Jurisdicción', h.jurisdiccion]]),
    h.personas.length ? [el('h3', {}, 'Personas'), h.personas.map(p => el('div.per', {}, el('div', {}, el('b', {}, vin('d', personaK(p), p.nombre || 'Sin nombre')), ' ', el('span.et', {}, p.rol), regla(apreP, h, p) ? [' ', el('span.et', {}, 'Aprehendido')] : null, +p.edad && +p.edad < 18 ? [' ', el('span.et.rev', {}, 'Menor de edad')] : null), el('div', {}, unirV([p.dni && el('span', {}, 'DNI ', vin('d', personaK(p), p.dni)), p.edad && p.edad + ' años', p.nacionalidad, p.ocupacion].filter(Boolean))), p.telefono ? el('div', {}, telefonos(p.telefono, h.cpr)) : null, el('div.sub', {}, [p.domicilio, p.localidad].filter(Boolean).join(', '))))] : null,
    h.sustraidos ? [el('h3', {}, 'Elementos sustraídos'), el('div.rel', {}, T(h.sustraidos))] : null,
    h.secuestrados ? [el('h3', {}, 'Elementos secuestrados'), el('div.rel', {}, T(h.secuestrados))] : null,
    bloqueSecuestro(h),
    h.sintesis ? [el('h3', {}, 'Síntesis'), el('div.rel', {}, T(h.sintesis)), regla(notaSiglas, h.sintesis)] : null,
    regla(bloqueCuartel, S.hechos.find(x => x.id === h.id)), regla(bloqueEncuadre, h), regla(bloquePenal, h), regla(bloqueDelitos, h), regla(bloqueCalidad, h), regla(bloqueCotejo, S.hechos.find(x => x.id === h.id) || h), regla(bloqueModelo, h), regla(bloqueCpe, h), regla(bloqueVerificar, h, h.personas || []), regla(bloqueGuias, h), regla(bloqueCatastro, h),
    [h.ipp, h.fiscalia, h.juzgado, h.personal, h.confeccion, h.firma].some(Boolean) ? el('h3', {}, 'Actuaciones') : null, dato([['IPP', h.ipp && (ippK(h.ipp) ? vin('i', ippK(h.ipp), h.ipp) : h.ipp)], ['Fiscalía', h.fiscalia], ['Juzgado', h.juzgado], ['Personal', h.personal && conVinculos(h.personal, h.cpr, h.personas, true)], ['Confeccionó', h.confeccion && conVinculos(h.confeccion, h.cpr, h.personas, true)], ['Firma', h.firma && conVinculos(h.firma, h.cpr, h.personas, true)]]), regla(bloqueOrganismos, h),
    h.archivos.length ? [el('h3', {}, 'Parte original'), h.archivos.map(a => [el('p', { style: 'margin:0 0 8px' }, abrirOriginal ? a.bajar ? el('button.btn', { onclick: intentar(() => abrirOriginal(a)), style: 'height:auto;padding:8px 14px;overflow-wrap:anywhere' }, a.nombre) : el('span.sub', {}, `${a.nombre}, cargado a mano`) : el('a.btn', { href: a.url || `/api/hechos/${id}/archivo/${encodeURIComponent(a.hash)}`, target: a.url ? '_blank' : null, rel: 'noopener noreferrer', style: 'height:auto;padding:8px 14px;overflow-wrap:anywhere' }, a.nombre)), a.mail ? origenEn(() => origenA(a.nombre, a.mail)) : null])] : null,
    regla(bloqueInvestigar, S.hechos.find(x => x.id === h.id)),
    (v => v.length ? el('div.vtodo', {}, el('h2', {}, 'Información vinculada'), v) : null)(vinculadoCon(h, h.personas))
  ], !gestiona() ? pieInf() : [...pieInf(), botonPedir(h.cpr, puntosParte(h), `${pu(h)}, solicitud de datos`),
    h.estado === 'revisar' ? el('button.btn.p', { onclick: guardar({ confirmar: true }) }, 'Dar por revisado') : null,
    el('button.btn', { onclick: () => editar(h) }, 'Corregir'), el('button.btn', { onclick: ubicar }, tiene ? 'Mover en el mapa' : 'Ubicar en el mapa'),
    jefe() ? el('button.btn.peligro', { onclick: intentar(async e => { const b = e.currentTarget; if (!b.dataset.ya) { b.dataset.ya = 1; b.textContent = 'Tocar otra vez: se borra para siempre'; return; } await api('hechos/' + id, 'DELETE'); $('dialog').close(); avisar('Hecho borrado.'); await refrescar(true); }) }, 'Borrar') : null]);
}
function editar(h) {
  const n = !h; h = h || { personas: [], fecha: iso(new Date()), zona: 'Rural' };
  const i = (k, t, o = {}) => el('label.c' + (o.a ? '.a' : ''), {}, t, o.l ? el('select', { name: k }, opciones(o.l, h[k])) : o.t ? el('textarea', { name: k, rows: o.t, value: h[k] ?? '' }) : el('input', { name: k, type: o.tipo || 'text', inputmode: o.im, value: h[k] ?? '' }));
  const pers = el('div.a'), RP = ['Imputado', 'Víctima', 'Denunciante', 'Testigo', 'Otro'];
  const persona = (p = { rol: 'Imputado' }) => { const c = el('div.per', {}, el('div.form', {}, [['rol', 'Carácter'], ['nombre', 'Apellido y nombre'], ['dni', 'DNI'], ['edad', 'Edad'], ['telefono', 'Teléfono'], ['domicilio', 'Domicilio'], ['localidad', 'Localidad'], ['nacionalidad', 'Nacionalidad'], ['ocupacion', 'Ocupación']].map(([k, t]) => el('label.c', {}, t, k === 'rol' ? el('select', { 'data-p': k }, opciones(RP, p[k])) : el('input', { 'data-p': k, value: p[k] || '' })))), el('button.btn.peligro', { type: 'button', style: 'margin-top:10px', onclick: () => c.remove() }, 'Quitar persona')); c._p = p; pers.append(c); };
  h.personas.forEach(p => persona(p));
  const f = el('form.form', { id: 'fe', onsubmit: intentar(async () => {
    const d = Object.fromEntries(new FormData(f)); d.personas = [...pers.children].map(c => ({ ...c._p, ...Object.fromEntries([...c.querySelectorAll('[data-p]')].map(x => [x.dataset.p, x.value])) }));
    if (!n) d.confirmar = true;
    const r = await api(n ? 'hechos' : 'hechos/' + h.id, n ? 'POST' : 'PUT', d); avisar('Guardado.'); await refrescar(true); ficha(n ? r.id : h.id);
  }) },
  i('cpr', 'CPR', { l: [['', 'Elegir'], ...S.est.cprs] }), i('tipo', 'Tipo de hecho', { l: [['', 'Elegir'], ...S.est.tipos.map(t => t[0])] }),
  i('nro', 'Número de parte', { im: 'numeric' }), i('anio', 'Año', { im: 'numeric' }), i('fecha', 'Fecha del hecho', { tipo: 'date' }), i('hora', 'Hora', { tipo: 'time' }),
  i('extracto', 'Extracto', { a: 1 }), i('calificacion', 'Calificación', { a: 1 }), i('modalidad', 'Modalidad', { a: 1 }), i('lugar', 'Lugar', { a: 1 }), i('localidad', 'Localidad'), i('partido', 'Partido'), i('cuartel', 'Cuartel'), i('zona', 'Zona', { l: [['', 'Sin dato'], 'Rural', 'Suburbana', 'Urbana'] }), i('esclarecido', 'Esclarecido', { l: [['', 'No'], 'Sí'] }),
  i('lat', 'Latitud (ej. -37.4721)'), i('lon', 'Longitud (ej. -58.8337)'), i('ipp', 'IPP'), i('fiscalia', 'Fiscalía'), i('juzgado', 'Juzgado', { a: 1 }), i('sustraidos', 'Elementos sustraídos', { a: 1, t: 2 }), i('secuestrados', 'Elementos secuestrados', { a: 1, t: 2 }), i('sintesis', 'Síntesis', { a: 1, t: 8 }),
  el('h3.a', {}, 'Personas'), pers, el('button.btn.a', { type: 'button', onclick: () => persona() }, 'Agregar persona'));
  ventana(n ? 'Alta manual' : 'Corregir parte', n ? 'Para partes que no llegaron en Word' : `CPR ${h.cpr || '?'}, ${pu(h)}`, f, [el('button.btn.p', { form: 'fe' }, n ? 'Guardar' : 'Guardar y dar por revisado'), n ? null : el('button.btn', { onclick: () => ficha(h.id) }, 'Volver')]);
}
function cargar() {
  const sal = el('div', { style: 'margin-top:14px' }), RES = { nuevo: 'Cargado', actualizado: 'Actualizado', repetido: 'Ya estaba', planilla: 'Planilla cargada', cumplimiento: 'Cumplimiento cargado', radiograma: 'Radiograma cargado', omitida: 'No se guarda', no_es_parte: 'No se reconoce', sin_leer: 'No se pudo leer' };
  const inp = el('input', { type: 'file', multiple: true, accept: '.doc,.docx,.rtf,.xls,.xlsx', style: 'padding:10px', onchange: async () => {
    if (!inp.files.length) return; const d = new FormData(); [...inp.files].forEach(a => d.append('archivos', a)); sal.textContent = 'Leyendo...'; inp.disabled = true;
    try { const r = await api('subir', 'POST', d); sal.replaceChildren(...r.map(x => el('div.per', {}, el('b', {}, RES[x.resultado]), ' ', x.archivo, x.detalle ? el('div.sub', {}, x.detalle) : null, x.id ? el('p', { style: 'margin:8px 0 0' }, el('button.btn', { onclick: () => ficha(x.id) }, 'Ver parte')) : null))); await refrescar(true); } catch (e) { sal.textContent = e.message; }
    inp.disabled = false; inp.value = '';
  } });
  ventana('Cargar archivos', 'Partes, planillas de móviles y radiogramas en Word, y cumplimientos en Excel. Se pueden elegir varios a la vez', [inp, sal]);
}

// ---------------------------------------------------------------- ajustes
async function verAjustes() {
  const v = $('#vista'), sec = (t, ...h) => el('section.caja.seccion', {}, el('h2', {}, t), h);
  const cuenta = sec('Mi cuenta', el('p', {}, `${S.u.nombre} (${S.u.usuario})`), el('form', { onsubmit: intentar(async e => { const f = e.target; await api('clave', 'POST', Object.fromEntries(new FormData(f))); f.reset(); avisar('Contraseña cambiada.'); }) },
    el('label.c', {}, 'Contraseña actual', el('input', { type: 'password', name: 'actual', required: true, autocomplete: 'current-password' })), el('label.c', {}, 'Contraseña nueva', el('input', { type: 'password', name: 'nueva', required: true, minlength: 8, autocomplete: 'new-password' })),
    el('div.linea', {}, el('button.btn.p', {}, 'Cambiar contraseña'), el('button.btn', { type: 'button', onclick: intentar(async () => { await api('salir', 'POST', {}); S.u = null; S.hechos = []; S.vista = 'inicio'; CENTRO = null; quitarMapa(); arrancar(); }) }, 'Cerrar sesión'))));
  if (!jefe()) { v.replaceChildren(el('div.pag', { style: 'max-width:640px' }, apariencia(), gestiona() ? cajaAvisosPU(sec) : null, cuenta, cajaFallas(sec))); return; }
  let c; try { c = await api('config'); } catch (e) { return avisar(e.message); }
  if (S.vista !== 'ajustes') return;
  const m = c.correo, filas = el('div', { style: 'display:grid;gap:8px' }), rem = (d = '', p = S.est.cprs[0]) => { const l = el('div.linea', {}, el('input', { type: 'email', placeholder: 'direccion@mail', 'aria-label': 'Dirección', value: d }), el('select', { 'aria-label': 'CPR' }, opciones(S.est.cprs, p)), el('button.btn', { type: 'button', onclick: () => l.remove() }, 'Quitar')); filas.append(l); };
  Object.entries(c.remitentes).forEach(([a, b]) => rem(a, b)); if (!filas.children.length) S.est.cprs.forEach(p => rem('', p));
  const ROL = [['coordinacion', 'Sub coordinación (todo)'], ['turno', 'Jefe de turno (ver y corregir)'], ['cpr', 'CPR (solo lo suyo)']];
  const usuario = (u = { rol: 'turno', activo: 1 }) => ventana(u.id ? 'Usuario' : 'Usuario nuevo', null, (() => {
    const cp = el('label.c', { hidden: u.rol !== 'cpr' }, 'CPR', el('select', { name: 'cpr' }, opciones(S.est.cprs, u.cpr)));
    const f = el('form', { id: 'fu', style: 'display:grid;gap:12px', onsubmit: intentar(async () => { const d = Object.fromEntries(new FormData(f)); d.activo = !!d.activo; if (u.id) d.id = u.id; await api('usuarios', 'POST', d); $('dialog').close(); avisar('Usuario guardado.'); verAjustes(); }) },
      el('label.c', {}, 'Nombre', el('input', { name: 'nombre', value: u.nombre || '' })), el('label.c', {}, 'Usuario', el('input', { name: 'usuario', required: true, autocapitalize: 'none', value: u.usuario || '' })),
      el('label.c', {}, 'Permiso', el('select', { name: 'rol', onchange: e => { cp.hidden = e.target.value !== 'cpr'; } }, opciones(ROL, u.rol))), cp,
      el('label.c', {}, u.id ? 'Contraseña nueva (vacío: no cambia)' : 'Contraseña inicial', el('input', { name: 'clave', type: 'password', minlength: 8, autocomplete: 'new-password' })),
      el('label.k', {}, el('input', { type: 'checkbox', name: 'activo', checked: !!u.activo }), 'Puede ingresar'));
    return f;
  })(), el('button.btn.p', { form: 'fu' }, 'Guardar'));
  v.replaceChildren(el('div.pag', { style: 'max-width:820px' }, ...(c.correo.tiene_clave || c.correo.casilla ? [apariencia(), cajaAvisosPU(sec), AL_AJUSTAR.map(f => f(sec, c))] : [AL_AJUSTAR.map(f => f(sec, c)), cajaAvisosPU(sec), apariencia()]), // sin conectar, lo primero es la casilla
     el('details.caja.seccion', { open: c.correo.metodo === 'clave' }, el('summary', {}, 'Otra forma de conectar: contraseña de aplicación'), el('p.sub', { style: 'margin-top:12px' }, 'No sirve la contraseña común de Gmail. Hay que crear una contraseña de aplicación, de 16 letras: entrar con la cuenta de la casilla, activar la verificación en dos pasos y después abrir ', el('a', { href: 'https://myaccount.google.com/apppasswords', target: '_blank', rel: 'noopener noreferrer', style: 'color:var(--acento)' }, 'myaccount.google.com/apppasswords'), '. La app solo lee: no marca, mueve ni borra mails.', c.cifrado ? '' : ' En este sistema la contraseña queda guardada sin cifrar.'), el('form', { onsubmit: intentar(async e => { const d = Object.fromEntries(new FormData(e.target)); d.activo = !!d.activo; await api('config/correo', 'PUT', d); avisar('Conexión probada y guardada.'); await refrescar(true); verAjustes(); }) },
      el('div.form', {}, el('label.c', {}, 'Dirección', el('input', { type: 'email', name: 'usuario', required: true, value: m.usuario })), el('label.c', {}, 'Contraseña de aplicación', el('input', { type: 'password', name: 'clave', autocomplete: 'off', placeholder: m.tiene_clave ? 'Ya guardada' : '16 letras' })),
        el('label.c', {}, 'Carpeta o etiqueta (INBOX: todo el correo)', el('input', { name: 'carpeta', value: m.carpeta })), el('label.c', {}, 'Leer mails desde', el('input', { type: 'date', name: 'desde', required: true, value: m.desde })), el('label.c', {}, 'Leer cada (minutos)', el('input', { type: 'number', name: 'minutos', min: 1, max: 120, value: m.minutos }))),
      el('label.k', {}, el('input', { type: 'checkbox', name: 'activo', checked: m.activo || !m.tiene_clave }), 'Leer automáticamente'), el('div', {}, el('button.btn.p', {}, 'Probar y guardar')))),
    sec('Direcciones de los CPR', el('p.sub', {}, 'Los partes de otras direcciones también se cargan, pero quedan marcados para revisar. Sin direcciones cargadas, el CPR se reconoce por el remitente y el texto del parte.'), filas, el('div.linea', { style: 'margin-top:12px' }, el('button.btn', { onclick: () => rem() }, 'Agregar dirección'), el('button.btn.p', { onclick: intentar(async () => { const r = {}; [...filas.children].forEach(l => { const a = l.children[0].value.trim(); if (a) r[a] = l.children[1].value; }); await api('config/remitentes', 'PUT', r); avisar('Direcciones guardadas.'); }) }, 'Guardar'))),
    sec('Usuarios', c.usuarios.map(u => el('button.fila', { style: 'padding:12px 4px;grid-template-columns:1fr auto', onclick: () => usuario(u) }, el('span', {}, el('b', {}, u.nombre), el('span.sub', {}, `${u.usuario}, ${u.rol === 'cpr' ? 'CPR ' + u.cpr : ROL.find(r => r[0] === u.rol)[1]}`)), u.activo ? el('span') : el('span.et', {}, 'Sin acceso'))), el('p', { style: 'margin:12px 0 0' }, el('button.btn', { onclick: () => usuario() }, 'Agregar usuario'))),
    cuenta, cajaFallas(sec), sec('Registro de actividad', el('div.ancha', { style: 'max-height:320px;overflow:auto' }, el('table', {}, el('tr', {}, ['Cuándo', 'Usuario', 'Acción', 'Detalle'].map(t => el('th', {}, t))), c.auditoria.map(a => el('tr', {}, el('td', {}, a.cuando.slice(0, 16)), el('td', {}, a.usuario), el('td', {}, a.accion), el('td', {}, a.detalle))))))));
}
