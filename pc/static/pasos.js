'use strict';
// Volver: un solo recorrido para el botón Volver, el Atrás del teléfono y las páginas. Cada ventana recuerda la que tapó, y cada página la anterior.
let CLAVE_V = '', DEJO = null, PAG_A = null; const PASOS = [];
// al abrir una ventana sobre otra, guarda la de abajo. Si la nueva ya estaba en el recorrido, se vuelve a ella en vez de sumarla otra vez
function pasoVentana(d, t, sub) {
  const k = CLAVE_V || t + '|' + (sub || ''), a = d._; CLAVE_V = ''; let ant = null;
  if (a) { for (let x = a, n = 0; x; x = x.ant, n++) if (x.k === k) { d._ = { k, ant: x.ant }; return x.ant; } const f = d.querySelector('.db form'); ant = f || d.querySelector('video') ? a.ant : { ...a, n: [...d.childNodes], y: d.querySelector('.db').scrollTop }; }
  d._ = { k, ant }; return ant;
}
function volverVentana() { const d = $('dialog'), a = d && d._ && d._.ant; if (!a) { if (d) d.close(); return; } if (d.querySelector('video')) { d.close(); return; } d.replaceChildren(...a.n); d._ = { k: a.k, ant: a.ant }; d.querySelector('.db').scrollTop = a.y; }
// una ventana que se cierra para ir a otra página se reabre al volver
function dejaVentana(d) { const t = d.querySelector('.dt h2'); DEJO = d._ && t && t.textContent !== 'Más' && !d.querySelector('video, .db form') ? { v: { ...d._, n: [...d.childNodes], y: d.querySelector('.db').scrollTop }, t: Date.now() } : null; }
// ---------------------------------------------------------------- páginas, con sus pestañas y filtros
const PARTES_S = ['loc', 'ctl', 'rec', 'rad', 'ven', 'mov', 'per', 'age', 'dat', 'vis', 'gui'], CLAVES_S = ['c', 'v', 't', 'ver', 'id'];
const fotoPag = () => ({ vista: S.vista, sub: Object.fromEntries(PARTES_S.filter(k => S[k]).map(k => [k, Object.fromEntries(CLAVES_S.filter(x => x in S[k] && typeof S[k][x] !== 'object').map(x => [x, S[k][x]]))])) });
const mismaPag = (a, b) => a.vista === b.vista && JSON.stringify(a.sub) === JSON.stringify(b.sub);
function darPaso() { // anota la página que se deja, si cambió algo
  if (!S.u) return; const n = fotoPag(), v = $('#vista'); if (!PAG_A) { PAG_A = n; return; } if (mismaPag(PAG_A, n)) return;
  if (n.vista === 'inicio') PASOS.length = 0; else { PASOS.push({ ...PAG_A, y: PAG_A.y || 0, v: DEJO && Date.now() - DEJO.t < 200 ? DEJO.v : null }); if (PASOS.length > 40) PASOS.shift(); } DEJO = null; PAG_A = n;
}
function volverPagina() {
  const p = PASOS.pop(); if (!p) { if (S.vista === 'inicio') return false; ir('inicio'); PASOS.length = 0; return true; }
  for (const [k, x] of Object.entries(p.sub)) Object.assign(S[k], x); PAG_A = { vista: p.vista, sub: p.sub }; ir(p.vista); PAG_A = fotoPag();
  let n = 0; const baja = () => { const v = $('#vista'); if (S.vista !== p.vista || !v) return; if (p.y && v.scrollHeight >= p.y + v.clientHeight) v.scrollTop = p.y; else if (p.y && n++ < 20) setTimeout(baja, 100); }; baja();
  if (p.v) { ventana('', null, []); const d = $('dialog'); d.replaceChildren(...p.v.n); d._ = { k: p.v.k, ant: p.v.ant }; d.querySelector('.db').scrollTop = p.v.y; } return true;
}
// las pestañas y los filtros cambian sin pasar por ir(): se miran después de cada toque
for (const t of ['click', 'change']) addEventListener(t, () => { const v = $('#vista'); if (PAG_A && v && t === 'click') PAG_A.y = v.scrollTop; }, true);
for (const t of ['click', 'change']) document.addEventListener(t, () => setTimeout(darPaso, 0));
let CIERRA_FOTO = null;
function atrasDeTodo() { // el Atrás del teléfono: hace lo mismo que el botón Volver
  if (CIERRA_FOTO) { CIERRA_FOTO(); return true; } const d = $('dialog'); if (d && d.open) { d._ && d._.ant ? volverVentana() : d.close(); DEJO = null; return true; } if (!S.u) return false; if ($('#bbus')) { cerrarBusqueda(true); return true; } if (S.ubicar) { S.ubicar = null; pintar(true); return true; } return volverPagina();
}
