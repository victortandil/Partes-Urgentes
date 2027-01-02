'use strict';
// Un operativo, un lugar. El mismo operativo suele venir escrito de varias formas ("Ruta 30 y Ruta 74", "Ruta 74 y Camino a las Numancias"):
// se junta si es del mismo CPR, a la misma hora y en lugares que coinciden o están cerca. Vale el que nombra un cruce de rutas o una rotonda
const APODO_R = { Tandil: [[/NUMANCIA/, 30]] }; // caminos que en esa zona son una ruta con otro nombre
const CERCA_OP = 3, CERCA_CONJ = 1.5; // km
function rutasOp(c, lug) {
  const q = mayus(lug || ''), r = new Set(); for (const m of q.matchAll(/(?:\bRUTAS?|\bRTA\.?|\bAUTOV\w*|\bR\.? ?[NP]\.?)\s*(?:NAC\w*\.?|PROV\w*\.?|PCIAL\.?)?\s*(?:N(?:RO|UMERO)?[.°º\s]*)?(\d{1,3})(?![\d.,:])(?:\s*(?:Y|E|\/|-|CON)\s*(\d{1,3})(?![\d.,:]))?/g)) { r.add(+m[1]); if (m[2]) r.add(+m[2]); }
  for (const [rx, n] of APODO_R[c] || []) if (rx.test(q)) r.add(n); return r;
}
const valeOp = x => { const q = mayus(x.lug || ''), n = rutasOp(x.cpr, x.lug).size; return (n > 1 ? 4 : n ? 1 : 0) + (/ROTONDA|INTERSEC|CRUCE|EMPALME|TREBOL/.test(q) ? 2 : 0) + (x.lugP && !x.lugP.base ? 1.5 : 0) + (x.lugP && !x.lugP.base && !x.lugP.de ? .5 : 0) - (/NUMANCIA|CAMINO|BAJADA/.test(q) ? .3 : 0); };
function mismoSitioOp(a, b) {
  if (a.f !== b.f) return false; const A = a.fr || [], B = b.fr || []; if (A.length && B.length && !pisan(A, B)) return false; const pa = a.lugP && !a.lugP.base && a.lugP.p, pb = b.lugP && !b.lugP.base && b.lugP.p, d = pa && pb ? km(pa, pb) : null;
  if (a.cpr !== b.cpr) return d !== null && d < CERCA_CONJ; if (d !== null && d < CERCA_OP) return true; if (d !== null && d > 15) return false;
  const ra = rutasOp(a.cpr, a.lug), rb = rutasOp(b.cpr, b.lug), todas = (x, y) => [...x].every(z => y.has(z)); if (lugK(a.lug) && lugK(a.lug) === lugK(b.lug)) return true; return ra.size > 1 && rb.size > 1 && todas(ra, rb) && todas(rb, ra);
}
// lo que se sabe de cada móvil: el número interno, quién va o cuántos son
const conDatosB = x => x.de === 'conj' || !!roB(x) || !!x.quien;
function agrupaB(l) {
  const G = [], por = new Map(); for (const x of l) {
    if (x.de === 'conj') { const k = (x.o.k || x.o.nro) + '|' + x.f; x.gk = k; por.set(k, [...(por.get(k) || []), x]); continue; }
    const van = G.filter(g => g.some(y => mismoSitioOp(x, y))); if (!van.length) { G.push([x]); continue; } van[0].push(x); for (const g of van.slice(1)) { van[0].push(...g); G.splice(G.indexOf(g), 1); }
  }
  const sale = []; for (const g of G) {
    const mejor = [...g].sort((a, b) => valeOp(b) - valeOp(a) || (a.de === 'planilla' ? -1 : 1))[0], nombres = [...new Map(g.map(x => [lugK(x.lug), x.lug])).values()].filter(n => n && lugK(n) !== lugK(mejor.lug)), con = new Map(), s = g.map(x => x.s).find(Boolean), todosS = g.every(x => x.s), o = g.map(x => x.o).find(Boolean);
    for (const x of g) if (conDatosB(x)) { const ro = roB(x), k = ro || 'q' + lugK(x.quien), y = con.get(k); if (!y) con.set(k, x); else con.set(k, { ...y, quien: y.quien || x.quien, o: y.o || x.o, s: y.s || x.s }); }
    const q = con.size ? [...con.values()] : [{ ...(g.find(x => x.de === 'planilla') || g.find(x => x.o) || g[0]), s: con.size ? undefined : s }]; const gk = `${mejor.cpr}|${mejor.f}|${lugK(mejor.lug)}|${mejor.h}`; // el radiograma que suspendió una de las formas de escribirlo vale para el operativo
    sale.push(...q.map(x => ({ ...x, lug: mejor.lug, lugP: mejor.lugP, gk, ...(nombres.length ? { nombres } : {}), o: x.o || o, ...(todosS && !x.s ? { s } : {}), h: x.h || mejor.h })));
  }
  return [...[...por.values()].flat(), ...sale];
}
// uno por operativo, para el mapa de toda la zona: [todos los móviles del operativo]
const gruposOp = l => [...l.reduce((m, x) => m.set(x.gk, [...(m.get(x.gk) || []), x]), new Map()).values()].map(g => [...g].sort((a, b) => !!a.s - !!b.s || aPieB(a) - aPieB(b)));
const nomOp = g => { const r = [...new Set(g.map(roB).filter(Boolean))]; return g[0].de === 'conj' ? `${g[0].x.tipo}${g[0].lug ? ' en ' + g[0].lug : ''}` : g[0].lug || (r.length ? r.map(roTxt).join(', ') : 'Operativo'); };
const subOp = g => { const r = [...new Set(g.map(roB).filter(Boolean))].map(roTxt), c = [...new Set(g.map(x => x.cpr))]; return [c.map(nomDep).join(', '), g[0].h && g[0].h.toLowerCase(), r.length ? r.join(', ') : ''].filter(Boolean).join(', '); };
