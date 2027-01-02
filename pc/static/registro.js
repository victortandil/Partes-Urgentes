'use strict';
// Registro de errores: fallas, cierres inesperados, cortes de conexión y problemas de lectura. Queda en el equipo, sin datos de los partes, y se puede mandar.
const TIPOS_REG = { cierre: ['Cierres', 'Cierre inesperado'], falla: ['Fallas', 'Falla'], conexion: ['Conexión', 'Conexión'], lectura: ['Lectura de mails', 'Lectura'], aviso: ['Avisos', 'Aviso'] };
const Registro = (() => {
  const K = 'registro', TOPE = 200, DIAS_R = 60;
  const leer = () => { try { const l = JSON.parse(localStorage.getItem(K)); return Array.isArray(l) ? l : []; } catch { return []; } };
  const poner = l => { try { localStorage.setItem(K, JSON.stringify(l)); } catch { try { localStorage.setItem(K, JSON.stringify(l.slice(0, 40))); } catch { /* sin lugar */ } } };
  // nada que identifique a una persona, una casilla o un parte
  const limpio = t => String(t || '').replace(/https?:\/\/([^\s/"']+)[^\s"']*/g, '$1').replace(/[\w.+-]+@[\w.-]+/g, '(mail)').replace(/(["'`“«])(.*?)(["'`”»])/g, (x, a, b, c) => /^[a-z_$][\w$.]*$/.test(b) && b.length < 40 ? x : `${a}…${c}`).replace(/\d[\d.]{4,}/g, '…').replace(/\s+/g, ' ').trim().slice(0, 240);
  function anotar(c, d, m, x = '', t = Date.now()) { // lo mismo, repetido, suma veces en un solo renglón
    m = limpio(m); if (!m) return; let l = leer().filter(y => t - y.t < DIAS_R * 864e5); const y = l.find(z => z.c === c && z.d === d && z.m === m && Math.abs(t - z.t) < 864e5);
    if (y) { y.n++; y.t = Math.max(y.t, t); } else l.push({ t, p: t, n: 1, c, d, m, x: limpio(x), v: window.S_VERSION || '' }); l.sort((a, b) => b.t - a.t); poner(l.slice(0, TOPE));
  }
  return { leer, limpio, anotar, borrar: () => poner([]) };
})();
const ES_RED = /conexi[oó]n|failed to fetch|networkerror|load failed|internet|ERR_|no responde|timed? ?out/i;
// devuelve si fue una falla de la app; un corte de internet no lo es, pero también se anota
function anotarFalla(e, donde) {
  const m = String(e && e.message || e || ''), p = (String(e && e.stack || '').match(/[\w-]+\.js:\d+/g) || []).slice(0, 5).join(' < '); if (!m || /ResizeObserver|AbortError|aborted|interrupted|play\(\)|Java object is gone/i.test(m)) return false;
  if (ES_RED.test(m)) { Registro.anotar('conexion', donde || 'app', m); return false; } console.warn('falla:', donde, m, p); Registro.anotar('falla', donde || 'app', m, p); return true;
}
const dondeR = () => { try { return S.vista; } catch { return 'arranque'; } };
let FALLA_T = 0;
addEventListener('unhandledrejection', e => { if (anotarFalla(e.reason, dondeR()) && Date.now() - FALLA_T > 3e4 && S.u) { FALLA_T = Date.now(); avisar('Algo no se pudo mostrar. Quedó anotado en Ajustes, Registro de errores.', 6000, 'mal'); } });
addEventListener('error', e => { if (e.message) anotarFalla(e.error || e.message, dondeR()); });
// cuánto duró cada corte de internet
let CORTE_T = navigator.onLine === false ? Date.now() : 0;
const horaR = t => new Date(t).toTimeString().slice(0, 5), duro = ms => ms < 6e4 ? 'menos de un minuto' : ms < 36e5 ? `${Math.round(ms / 6e4)} min` : `${Math.floor(ms / 36e5)} h ${Math.round(ms % 36e5 / 6e4)} min`;
addEventListener('offline', () => { if (!CORTE_T) CORTE_T = Date.now(); });
addEventListener('online', () => { if (!CORTE_T) return; Registro.anotar('conexion', 'internet', `Sin internet de ${horaR(CORTE_T)} a ${horaR(Date.now())}, ${duro(Date.now() - CORTE_T)}.`); CORTE_T = 0; });
// el mapa de fondo viene de internet; los límites y los puntos, no
let MOSAICOS = 0, MOS_T = 0;
L.TileLayer.addInitHook(function () { this.on('tileload', () => { MOSAICOS = 0; }); this.on('tileerror', () => { if (this.options.aparte) return; if (++MOSAICOS !== 4) return; Registro.anotar('conexion', 'mapa', 'No se pudo bajar el mapa de fondo.'); if (Date.now() - MOS_T > 6e5 && S.u) { MOS_T = Date.now(); avisar('No se pudo bajar el mapa de fondo. Los límites y los puntos se ven igual.', 6000, 'mal'); } }); });

const cuandoR = x => { const f = t => new Date(t).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }); return x.n > 1 && x.t - x.p > 6e4 ? `${f(x.p)} a ${f(x.t)}` : f(x.t); };
async function todoRegistro() { // la PC suma lo que anotó el programa que lee los mails
  let otro = { l: [], eq: {} }; try { otro = await api('registro'); } catch (e) { anotarFalla(e, 'registro'); }
  return { eq: otro.eq || {}, l: [...Registro.leer(), ...(otro.l || [])].sort((a, b) => b.t - a.t) };
}
const textoRegistro = r => [`${PERFIL.app}, registro de errores`, `Generado el ${new Date().toLocaleString('es-AR')}`, ...Object.entries(r.eq).map(([k, v]) => `${k}: ${v}`), `Internet ahora: ${navigator.onLine === false ? 'no' : 'sí'}`, `Pantalla: ${innerWidth} x ${innerHeight}. ${(/Chrome\/\d+/.exec(navigator.userAgent) || [''])[0]}`, '', ...r.l.map(x => `${cuandoR(x)} | ${TIPOS_REG[x.c] ? TIPOS_REG[x.c][1] : x.c} | ${x.d} | ${x.m}${x.n > 1 ? ` (${x.n} veces)` : ''}${x.x ? ` | ${x.x}` : ''}${x.v ? ` | v${x.v}` : ''}`), r.l.length ? '' : 'Sin errores anotados.'].join('\n');
async function verRegistro(c = '') {
  const r = await todoRegistro(), hay = Object.keys(TIPOS_REG).filter(k => r.l.some(x => x.c === k)), l = r.l.filter(x => !c || x.c === c); let seguro = false;
  const cuerpo = el('div.reg', {}, hay.length > 1 ? el('div.pver', { role: 'group', 'aria-label': 'Qué ver' }, [['', `Todo ${r.l.length}`], ...hay.map(k => [k, `${TIPOS_REG[k][0]} ${r.l.filter(x => x.c === k).length}`])].map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(k === c), onclick: () => verRegistro(k) }, t))) : null,
    l.length ? l.slice(0, 80).map(x => el('div.regi.' + x.c, {}, el('div.regc', {}, el('b', {}, TIPOS_REG[x.c] ? TIPOS_REG[x.c][1] : x.c), el('span', {}, cuandoR(x)), x.n > 1 ? el('span', {}, `${x.n} veces`) : null), el('p', {}, x.m), el('p.sub', {}, [x.d, x.x, x.v && `versión ${x.v}`].filter(Boolean).join(', ')))) : el('p', {}, 'No hay nada anotado.'), l.length > 80 ? el('p.sub', {}, `Se ven los últimos 80. En el archivo van los ${r.l.length}.`) : null);
  const archivo = () => guardarArchivo(new Blob(['\ufeff' + textoRegistro(r)], { type: 'text/plain' }), `registro-${PERFIL.id}-${iso(new Date())}.txt`), b = el('button.btn.peligro', { type: 'button', onclick: intentar(async () => { if (!seguro) { seguro = true; b.textContent = 'Tocar otra vez para borrar'; return; } Registro.borrar(); await api('registro', 'DELETE'); $('dialog').close(); avisar('Listo, el registro quedó vacío.'); if (S.vista === 'ajustes') verAjustes(); }) }, 'Borrar');
  ventana('Registro de errores', 'Se guardan 60 días en este equipo. No lleva nombres, mails ni datos de los partes.', cuerpo, [r.l.length ? el('button.btn.p', { type: 'button', onclick: intentar(archivo) }, window.API_PROPIA ? 'Enviar' : 'Guardar archivo') : null, r.l.length ? b : null]);
}
const probarMapa = () => new Promise(si => { const t = Date.now(), i = new Image(), fin = ok => { clearTimeout(r); si({ n: 'Mapa de fondo', ok, ms: Date.now() - t, m: ok ? '' : 'No se pudo bajar. Los límites y los puntos se ven igual.' }); }, r = setTimeout(() => fin(false), 15000); i.onload = () => fin(true); i.onerror = () => fin(false); i.src = `https://tile.openstreetmap.org/7/42/78.png?p=${t}`; });
async function probarConexion() {
  const c = el('div.reg', {}, el('p', {}, 'Probando...')); ventana('Prueba de conexión', null, c); const [a, m] = await Promise.all([api('conexion', 'POST', {}).catch(e => [{ n: 'Prueba', ok: false, m: e.message }]), probarMapa()]), l = [...a, m];
  c.replaceChildren(...l.map(x => el('div.regi.' + (x.ok ? 'bien' : 'falla'), {}, el('div.regc', {}, el('b', {}, x.n), el('span', {}, x.ok ? `Funciona${x.ms ? `, ${(x.ms / 1000).toFixed(1).replace('.', ',')} s` : ''}` : 'No responde')), x.m ? el('p', {}, x.m) : null)));
  l.filter(x => !x.ok).forEach(x => Registro.anotar('conexion', 'prueba', `${/^Lector/.test(x.n) ? 'Lector de la casilla' : x.n}: ${x.m || 'no responde'}`));
}
function cajaFallas(sec) {
  const p = el('p', {}, 'Buscando...'); todoRegistro().then(r => { const l = r.l.filter(x => Date.now() - x.t < 7 * 864e5), k = Object.keys(TIPOS_REG).map(c => [l.filter(x => x.c === c).reduce((a, x) => a + x.n, 0), TIPOS_REG[c][0].toLowerCase()]).filter(x => x[0]); p.textContent = k.length ? `En los últimos 7 días: ${k.map(x => `${x[1]} ${x[0]}`).join(', ')}.` : 'Sin errores en los últimos 7 días.'; });
  return sec('Registro de errores', p, el('p.sub', {}, 'Anota fallas, cierres inesperados, cortes de conexión y problemas al leer los mails. No lleva datos de los partes.'), el('div.linea', {}, el('button.btn.p', { type: 'button', onclick: intentar(() => verRegistro()) }, 'Ver el registro'), el('button.btn', { type: 'button', onclick: intentar(probarConexion) }, 'Probar la conexión')));
}
