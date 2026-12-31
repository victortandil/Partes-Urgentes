'use strict';
// Informe a medida: un tilde en cada renglón de Estadísticas. Se pueden juntar renglones de distintas tarjetas, solapas y períodos, y salen en un solo PDF
const ELEG = new Map(); // clave: { sec, per, t, v, x, head, row }
const ctxE = () => { // en qué solapa y con qué filtros se tildó
  const [a, b] = rango(), cmp = S.dat.v === 'cmp', tab = cmp ? VISTAS_G.find(x => x[0] === S.dat.t)[1] : 'Partes', per = cmp && S.dat.t === 'tpo' ? 'Últimos 12 meses' : a ? `Del ${fch(a)} al ${fch(b || iso(new Date()))}` : 'Todo lo leído';
  const f = cmp ? [['tpo', 'hora'].includes(S.dat.t) ? { I: 'infracciones', D: 'hechos (delitos)' }[S.dat.c] : '', S.dat.t === 'fren' && S.dat.fc ? nomDep(S.dat.fc) : ''] : [{ D: 'hechos (delitos)', I: 'infracciones', O: 'otras intervenciones', '': 'todos los partes' }[S.f.clase], S.f.tipo, S.f.cpr && nomDep(S.f.cpr), S.f.q && `búsqueda "${S.f.q}"`]; return { tab, per: [per, ...f].filter(Boolean).join(', ') };
};
const txE = n => { if (!n) return ''; const c = n.cloneNode(true); c.querySelectorAll('.selc,.promt,svg,canvas').forEach(x => x.remove()); for (const x of c.querySelectorAll('*')) if (x.nextSibling) x.after(' '); return c.textContent.replace(/\s+/g, ' ').replace(/ ([,.;:)])/g, '$1').trim(); };
function leeE(n) { const d = datoE(n), g = regla(() => n.matches('.kpi') ? (a => a && { k: 'anillos', i: a })(itemAnillo(n)) : n.matches('.barra') ? { k: 'barras', i: itemBarra(n) } : n.matches('.apil') && n.querySelector('button') ? { k: 'apil', i: itemApil(n) } : n.matches('.ley tr') ? { k: 'torta', i: itemTorta(n), tot: [...n.closest('table').rows].reduce((s, r) => s + itemTorta(r).v, 0) } : n.matches('.calor tr') ? { k: 'calor', i: itemCalor(n, n.closest('table').rows[0]) } : null); return g ? { ...d, g } : { ...d, g: null }; }
function datoE(n) { // el nombre y el valor de un renglón, según qué sea
  if (n.matches('.kpi')) { const s = n.querySelector('strong'); return { t: txE(n.children[0]), v: s.dataset.n || txE(s), x: txE([...n.querySelectorAll('.sub')].pop()).replace(/\. Ver$/, '') }; }
  if (n.matches('.barra')) { const p = n.closest('.parc'); return { t: (p ? txE(p.querySelector('b')) + ': ' : '') + txE(n.children[0]), v: txE(n.querySelector('.p')) }; }
  if (n.matches('tr')) { const T = n.closest('table'), h = T.rows[0], cs = [...n.cells].map(txE), head = h.querySelector('th') && h !== n ? [...h.cells].map(txE) : null; return head ? { t: cs[0], head, row: cs } : { t: cs[0], v: cs[1] + (cs[2] ? ` (${cs[2]})` : '') }; }
  if (n.matches('.apil')) { const p = n.closest('.parn'), d = n.querySelector('[role=img]') || n; return { t: txE(p ? p.querySelector('b') : n.querySelector('b')) || 'Total', v: d.getAttribute('aria-label') || txE(n) }; }
  if (n.matches('.rfila')) { const b = n.querySelector('b') || n.querySelector('span'), d = n.querySelector(':scope > .rder, :scope > .et'), s = n.querySelector('.sub'); return { t: txE(b), v: d ? txE(d) : s ? txE(s) : '', x: d && s ? txE(s) : '' }; }
  const b = n.querySelector('b'); return { t: txE(b), v: txE(n).slice(txE(b).length).replace(/^[\s:]+/, '') };
}
// los gráficos no tienen renglones: el tilde del título lleva sus números
function graficoE(s) {
  const c = s.querySelector('.cols'), m = s.querySelector('.matriz'), l = [...s.querySelectorAll('svg.lineas')], pr = s.querySelector('.promt');
  if (l.length) return l.map(x => { const h = x.closest('.minis > div'); return { t: h ? txE(h.querySelector('h3')) : 'Gráfico', v: 'gráfico', g: { k: 'svg', i: x } }; });
  return [...(c ? itemsCols(c).map(i => ({ t: i.t, v: String(i.v), g: { k: 'cols', i, pie: pr ? pr.textContent : '' } })) : []), ...(m ? itemsMatriz(m).map(i => ({ t: i.t, head: ['', ...i.head.map(x => x + ' hs')], row: [i.t, ...i.v.map(String)], g: { k: 'calor', i } })) : [])];
}
const RENG_E = '.kpi,.barra,.rfila,.parn .apil,.caja > .apil,table tr,.caja > p:has(> b:first-child)';
function tildeE(nom, on, f) { return el('label.selc', { title: 'Incluir en el informe', onclick: e => e.stopPropagation() }, el('input', { type: 'checkbox', checked: on, 'aria-label': `Incluir en el informe: ${nom}`, onchange: e => { f(e.target.checked); pintaE(); } })); }
function decoraE() {
  const v = $('#vista'); if (!v || S.vista !== 'datos' || !v.querySelector('.pag')) return; const C = ctxE(), ya = new Map();
  for (const s of v.querySelectorAll('.kpis,section.caja,details.fuentes')) {
    const h = s.querySelector(':scope > h2'), sec = s.matches('.kpis') ? 'Totales' : s.matches('details') ? txE(s.querySelector('summary')) : txE(h); if (!sec || /^Cómo se calcula/.test(sec)) continue;
    const base = [C.tab, C.per, sec].join('|'), pon = (k, d, on) => on ? ELEG.set(k, { sec, tab: C.tab, per: C.per, ...d, ...(d.g && d.g.k === 'svg' ? { g: { k: 'svg', i: svgP(d.g.i) } } : {}) }) : ELEG.delete(k), fs = [];
    for (const n of s.querySelectorAll(RENG_E)) {
      if (n.matches('tr') && n.querySelector('th') || n.matches('p') && n.querySelector('b').previousSibling && !n.querySelector('b').previousSibling.matches?.('.selc') || n.matches('.apil[role=img]') && s.querySelector('.rfila')) continue; const d = leeE(n); if (!d.t && !d.v) continue; let k = base + '|' + d.t; const r = (ya.get(k) || 0) + 1; ya.set(k, r); if (r > 1) k += '|' + r; fs.push([k, n]);
      if (ELEG.has(k)) ELEG.set(k, { ...ELEG.get(k), ...d }); if (n.dataset.sel) { const i = n.dataset.sel === 'td' ? n.querySelector('.selc input') : n.parentNode.querySelector(':scope > .selc input'); if (i) i.checked = ELEG.has(k); continue; }
      const or = fs.length, t = tildeE(d.t, ELEG.has(k), on => pon(k, { ...leeE(n), or }, on)); if (n.matches('tr')) { n.dataset.sel = 'td'; n.cells[0].prepend(t); } else { n.dataset.sel = 'w'; const w = el('div.selr' + (n.matches('.kpi') ? '.selk' : ''), {}); n.replaceWith(w); w.append(t, n); }
    }
    if (!h) continue; const g = fs.length ? null : () => graficoE(s), gk = d => base + '|' + d.t; if (!fs.length && !g().length) continue; const todos = () => fs.length ? fs.every(([k]) => ELEG.has(k)) : g().every(d => ELEG.has(gk(d)));
    const i0 = h.querySelector('.selc input'); if (i0) i0.checked = todos(); else h.prepend(tildeE('toda la tarjeta ' + sec, todos(), on => { if (g) g().forEach((d, or) => pon(gk(d), { ...d, or }, on)); else for (const n of s.querySelectorAll('[data-sel]')) { const i = n.dataset.sel === 'td' ? n.querySelector('.selc input') : n.parentNode.querySelector(':scope > .selc input'); if (i && i.checked !== on) { i.checked = on; i.dispatchEvent(new Event('change')); } } }));
  }
  barraSel();
}
function pintaE() { if (pintaE.t) return; pintaE.t = requestAnimationFrame(() => { pintaE.t = 0; regla(decoraE); }); }
function barraSel() {
  const p = $('#vista .pag'); let b = $('#selbar'); if (!ELEG.size) { if (b) b.remove(); return; } const n = ELEG.size, tx = innerWidth < 760 ? `${n} ${n === 1 ? 'elegido' : 'elegidos'}` : `${n} ${n === 1 ? 'renglón elegido' : 'renglones elegidos'}`; if (b && b.parentNode === p && b === p.lastElementChild) { const t = b.querySelector('b'); if (t.textContent !== tx) t.textContent = tx; return; } if (b) b.remove();
  p.append(el('div', { id: 'selbar', role: 'status' }, el('b', {}, tx), el('button.btn.p', { onclick: () => verE() }, 'Ver informe'), el('button.btn', { onclick: () => { ELEG.clear(); pintaE(); } }, 'Quitar')));
}
const gruposE = () => { const g = new Map(); for (const [k, x] of ELEG) { const c = [x.tab, x.per, x.sec].join('|'); if (!g.has(c)) g.set(c, { sec: x.sec, tab: x.tab, per: x.per, l: [] }); g.get(c).l.push([k, x]); } for (const x of g.values()) x.l.sort((a, b) => (a[1].or || 0) - (b[1].or || 0)); return [...g.values()]; };
function bloquesE() {
  const G = gruposE(), un = new Set(G.map(g => g.per)).size === 1, r = [], rep = contar(G, g => g.sec).filter(x => x[1] > 1).map(x => x[0]);
  for (const g of G) {
    r.push(['h2', g.sec + (rep.includes(g.sec) && !un ? `, ${g.per.split(', ')[0].toLowerCase()}` : '')]); if (!un) r.push(['nota', `${g.per}.`]); const G2 = new Map(); for (const [, x] of g.l) if (x.g) { const c = x.g.k + (x.g.k === 'svg' ? x.t : x.g.i.head ? x.g.i.head.join() : ''); G2.set(c, [...(G2.get(c) || []), x]); }
    for (const l of G2.values()) { const z = l[0].g, d = l.map(x => x.g.i); if (z.k === 'svg') { if (l[0].t !== 'Gráfico') r.push(['h3', l[0].t]); r.push(['graf', d[0]]); continue; } if (z.k === 'torta') { const re = z.tot - d.reduce((s, x) => s + x.v, 0); if (re > 0) d.push({ t: 'Los que no se eligieron', v: re, x: `${re.toLocaleString('es-AR')} (${pctG(re, z.tot)} %)`, c: GRIS_P }); } r.push(['graf', { k: z.k, d, pie: d.length > 1 ? z.pie : '' }]); }
    g.l = g.l.filter(([, x]) => !x.g || x.g.k === 'anillos'); const kv = g.l.filter(([, x]) => !x.row).map(([, x]) => x), T = new Map(); for (const [, x] of g.l) if (x.row) { const c = x.head.join('|'); T.set(c, [...(T.get(c) || [x.head]), x.row]); }
    for (const x of kv.filter(y => String(y.v).length > 60)) r.push(['p', `${x.t}: ${x.v}`]); const c = kv.filter(y => String(y.v).length <= 60); if (c.length) { const con = c.some(x => x.x); r.push(['tabla', [['Dato', 'Valor', ...(con ? ['Detalle'] : [])], ...c.map(x => [x.t, String(x.v), ...(con ? [x.x || ''] : [])])]]); } for (const f of T.values()) r.push(...partirT(f));
  }
  if ([...ELEG.values()].some(x => x.row && x.row.some(c => /\([+-]\d+ %\)/.test(c)))) r.push(['nota', 'Los porcentajes con signo indican cuánto cambió contra el período anterior de la misma duración.']); if ([...ELEG.values()].some(x => x.row && x.row.some(c => /\(antes \d+\)/.test(c)))) r.push(['nota', '"Antes" es la cantidad del período anterior de la misma duración.']); r.push(['nota', 'Los números salen de lo que cada CPR informó a la casilla.']); return { r, per: un && G.length ? G[0].per : '' };
}
function verE(tit) {
  const G = gruposE(); if (!G.length) { const d = $('dialog'); if (d) d.close(); return avisar('No hay renglones elegidos.'); } const un = new Set(G.map(g => g.per)).size === 1, inp = el('input', { type: 'text', value: tit || 'Informe estadístico', 'aria-label': 'Título del informe', maxlength: 90, style: 'width:100%' });
  ventana('Informe a medida', un ? G[0].per : `${ELEG.size} renglones de ${G.length} tarjetas`, [el('label', {}, el('b', {}, 'Título'), inp), G.map(g => [el('h3', {}, g.sec), un ? null : el('p.sub', {}, `${g.tab}. ${g.per}`), g.l.map(([k, x]) => el('div.elr', {}, el('span', {}, el('b', {}, x.t), x.row ? el('span.sub', {}, x.row.slice(1).map((c, i) => c ? `${x.head[i + 1]} ${c}` : '').filter(Boolean).join('. ')) : x.x ? el('span.sub', {}, x.x) : null), x.row ? null : el('span.elv', {}, String(x.v)), el('button.btn', { type: 'button', 'aria-label': `Sacar ${x.t}`, onclick: () => { ELEG.delete(k); pintaE(); const t = inp.value; $('dialog').close(); if (ELEG.size) verE(t); } }, 'Sacar')))]), el('p.sub', {}, 'Para sumar más, cerrar y tildar en otra tarjeta u otra solapa: lo elegido no se pierde. Si se cambia el período, cada grupo conserva el suyo.')],
    [el('button.btn.p', { onclick: intentar(async () => { const b = bloquesE(); await sacarPdf(inp.value.trim() || 'Informe estadístico', b.per, b.r); }) }, ico('pdf'), textoPdf()), el('button.btn', { onclick: () => { ELEG.clear(); pintaE(); $('dialog').close(); } }, 'Quitar todo')]);
}
AL_ARMAR.push(() => { const v = $('#vista'); if (!v || v.mirE) return; v.mirE = new MutationObserver(() => { if (S.vista === 'datos') pintaE(); }); v.mirE.observe(v, { childList: true, subtree: true }); });
