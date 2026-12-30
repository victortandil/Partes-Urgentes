'use strict';
// Novedades desde el último ingreso: compara lo que hay ahora con lo que había. Guarda solo huellas cortas, sin nombres ni datos.
TRAZOS.novedades = 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4';
let guardaNov = { leer: () => { try { return JSON.parse(localStorage.getItem('novedades')); } catch { return null; } }, poner: x => { try { localStorage.setItem('novedades', JSON.stringify(x)); } catch { /* sin lugar */ } } }, cargandoHistoria = () => !S.est.lectura;
const huella = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
const CAT_N = [['hechos', 'Hechos (delitos)'], ['infrac', 'Infracciones'], ['otras', 'Otras intervenciones'], ['alertas', 'Alertas de control'], ['radios', 'Radiogramas'], ['cumpl', 'Cumplimientos y planillas'], ['moviles', 'Planillas de móviles'], ['docs', 'Órdenes, C.O.P. y D.M.P.T.'], ['agenda', 'Agenda']];
let NOV = null, NOV_T = 0, NOV_M = '', NOV_X = null;
async function todoNov() { // cada cosa con su categoría, su fecha y cómo se muestra
  const l = [], pon = (cat, k, f, ver) => l.push({ cat, h: huella(cat + '|' + k), f: f || '', ver }), R = await traerRecursos(); await traerDocs().catch(() => { });
  for (const h of S.hechos) pon({ D: 'hechos', I: 'infrac', O: 'otras' }[clase(h)], kH(h) + h.fecha, h.recibido || h.fecha, () => parteV(h));
  for (const r of R.radios) pon('radios', [r.cpr, r.nro, r.fecha, r.recibido].join('|'), r.recibido, () => renglon([r.tipo, r.nro ? 'N° ' + r.nro : ''].filter(Boolean).join(' '), [r.cpr && nomDep(r.cpr), fch(r.fecha), r.cuerpo.replace(/\s+/g, ' ').slice(0, 100), casillaT(origenA(r.nombre, r.recibido))].filter(Boolean).join('. '), null, () => verRadio(r)));
  for (const e of R.entregas) pon('cumpl', [e.cpr, e.nombre, e.recibido].join('|'), e.recibido, () => renglon(e.nombre, [`${nomDep(e.cpr)}, ${fch(e.recibido.slice(0, 10))}`, casillaT(origenA(e.nombre, e.recibido))].filter(Boolean).join('. '), null, () => { S.rec.c = e.cpr; S.rec.v = 'resumen'; S.rec.q = ''; ir('recursos'); }));
  for (const p of PLAN || []) pon('moviles', p.cpr + p.fecha, p.recibido || p.fecha, () => { const n = p.moviles.filter(salio).length; return renglon(`CPR ${p.cpr}, ${fch(p.fecha)}`, `${n} ${n === 1 ? 'móvil' : 'móviles'} en recorrida`, null, () => ir('moviles')); });
  for (const o of DOCS ? DOCS.values() : []) if (['OS', 'COP', 'DM'].includes(o.t) && !o.error) pon('docs', [o.t, o.nro, o.am].join('|'), o.rec, () => o.t === 'DM' ? renglon('D.M.P.T. ' + o.nro, o.rec ? fch(o.rec) : '', null, () => informe('t', o.nro)) : renglon(nomO(o), (o.tit || '').slice(0, 110), null, () => informe(o.t === 'COP' ? 'k' : 'o', o.t === 'COP' ? o.nro : `${o.nro}|${o.am}`)));
  try { for (const e of await traerAgenda()) pon('agenda', [e.tit, e.f, e.baja].join('|'), e.f, () => filaE(e)); } catch { /* sin permiso */ }
  if (gestiona()) try { for (const a of (await traerControl()).l) if (a.peso < 3 && !(a.f_ && a.f_.campo)) pon('alertas', a.id, a.f, () => renglon(a.tit, `CPR ${a.cpr}. ${PESO[a.peso]}`, a.peso === 1 ? etR('Alta', true) : null, () => verAlerta(a))); } catch { /* todavía no hay con qué cruzar */ }
  return l;
}
async function contarNov(ingreso) {
  if (!S.u || !$('#marco')) return; if (NOV_X) return NOV_X; return NOV_X = (async () => {
    const marca = S.marca, t = await todoNov(), hs = new Set(t.map(x => x.h)); let g = guardaNov.leer(); const ahora = Date.now(); if (!g || !Array.isArray(g.v) || !g.ok && cargandoHistoria()) { guardaNov.poner(g = { v: [...hs], n: [], t: ahora, d: ahora, ok: !cargandoHistoria() }); }
    const reciente = (x, d) => x.cat === 'agenda' || !x.f || x.f.slice(0, 10) >= iso(mas(new Date(d), x.cat === 'alertas' ? -15 : -2)); // al leer más meses entran cosas viejas: no son novedades
    const ya = new Set(g.v), por = new Map(t.map(x => [x.h, x])), nn = t.filter(x => !ya.has(x.h) && reciente(x, g.t)).map(x => x.h), viejas = g.n.filter(h => hs.has(h) && reciente(por.get(h), g.d)); if (!g.ok) nn.length = 0; if (nn.length && !viejas.length) g.d = g.t; g = { ...g, ok: true, n: [...viejas, ...nn], v: [...hs] }; if (!document.hidden) g.t = ahora; guardaNov.poner(g); NOV = { ...g, todo: t }; NOV_M = marca; chipNov(); if (S.vista === 'novedades' && nn.length) verNovedades(false, true);
  })().catch(e => console.warn('novedades: ' + e.message)).finally(() => { NOV_X = null; });
}
const cuandoN = t => { const d = new Date(t), n = Math.round((dia(iso(new Date())) - dia(iso(d))) / 864e5), h = d.toTimeString().slice(0, 5); return n === 0 ? `las ${h}` : n === 1 ? `ayer a las ${h}` : `el ${fch(iso(d)).slice(0, 5)} a las ${h}`; };
let CERRO_N = 0, CERRO_T = 0;
function chipNov() {
  const m = flota(); let c = $('#chipnov'); const n = NOV ? NOV.n.length : 0; document.querySelectorAll('.nnov').forEach(x => { x.textContent = n || ''; x.hidden = !n; }); if (!m || !n || S.vista === 'novedades' || n <= CERRO_N || Date.now() - CERRO_T < 36e5) { if (c) c.remove(); return; }
  const tx = `${n} ${n === 1 ? 'novedad' : 'novedades'}`; if (c && c.dataset.n === tx) return; if (c) c.remove(); c = el('div', { id: 'chipnov', role: 'status', 'data-n': tx }, el('button.ir', { onclick: () => ir('novedades') }, ico('novedades'), el('b', {}, tx), el('span', {}, 'desde ' + cuandoN(NOV.d))), el('button.x', { 'aria-label': 'Cerrar el aviso', onclick: () => saca() }, ico('cerrar'))); const saca = () => { CERRO_N = n; CERRO_T = Date.now(); c.remove(); }; quitable(c, saca); m.prepend(c);
}
async function verNovedades(entrar, suma) { // suma: llegó algo con la página abierta, no borra lo que se está leyendo
  const v = $('#vista'); if (!NOV) { v.replaceChildren(el('div.vacio', {}, 'Buscando novedades...')); await contarNov(); if (S.vista !== 'novedades') return; } if (!NOV) { v.replaceChildren(el('div.vacio', {}, 'Todavía no hay datos para comparar.')); return; }
  if (suma && NOV.u) NOV = { ...NOV, n: [...new Set([...NOV.u, ...NOV.n])], d: NOV.ud || NOV.d };
  const nuevas = NOV.n.length > 0, set = new Set(nuevas ? NOV.n : NOV.u || []), l = NOV.todo.filter(x => set.has(x.h)), desde = nuevas ? NOV.d : NOV.ud, caja = ([k, t]) => { const x = l.filter(y => y.cat === k).sort((a, b) => b.f.localeCompare(a.f)); return x.length ? el('section.caja.seccion', {}, secV(t, x.map(y => y.ver()), 15)) : null; };
  v.replaceChildren(el('div.pag', { style: 'max-width:820px' }, el('h2.s', {}, !l.length ? 'Sin novedades' : `${l.length} ${l.length === 1 ? 'novedad' : 'novedades'} desde ${cuandoN(desde)}`), !l.length ? el('p.sub', {}, 'Acá aparece todo lo que llegue mientras la app esté cerrada o minimizada.') : !nuevas ? el('p.sub', {}, 'Ya vistas. No llegó nada después.') : null, CAT_N.map(caja)));
  if (nuevas) { guardaNov.poner({ ...guardaNov.leer(), u: NOV.n, ud: NOV.d, n: [] }); NOV = { ...NOV, u: NOV.n, ud: NOV.d, n: [] }; CERRO_N = 0; chipNov(); }
}
let OCULTA_N = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) { OCULTA_N = Date.now(); const g = guardaNov.leer(); if (g && g.v) { g.t = OCULTA_N; guardaNov.poner(g); if (NOV) NOV.t = OCULTA_N; } return; } if (Date.now() - OCULTA_N > 60000) CERRO_N = 0; setTimeout(() => contarNov(), 1200); });
AL_ARMAR.push(() => { chipNov(); if (NOV_M !== S.marca || !NOV) { clearTimeout(NOV_T); NOV_T = setTimeout(() => contarNov(), NOV ? 1500 : 2500); } });
