'use strict';
// Los gráficos de la pantalla, dibujados dentro del PDF con sus colores: tortas, barras, columnas, tramos, mapas de calor y líneas
// Un gráfico es { k: 'torta'|'barras'|'cols'|'apil'|'calor'|'anillos'|'svg', d: [...] } y se puede armar con todos los renglones o solo con los elegidos
const AZUL_P = [.16, .4, .68], GRIS_P = [.72, .75, .79];
function colorP(n, p = 'backgroundColor') { // el color como se ve, sobre fondo blanco
  if (!n || !n.isConnected) return AZUL_P; const s = getComputedStyle(n), t = s[p], m = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?/.exec(t), q = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?/.exec(t), c = m ? m.slice(1, 4).map(Number) : q ? q.slice(1, 4).map(x => x / 255) : null; if (!c) return AZUL_P;
  const a = +((m || q)[4] ?? 1) * +(p === 'backgroundColor' ? s.opacity : p === 'fill' ? s.fillOpacity : s.strokeOpacity); return c.map(x => +(x * a + 1 - a).toFixed(3));
}
const numP = t => +String(t || '').replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '') || 0;
// ---- leer un renglón o un gráfico de la pantalla
const itemTorta = tr => { const c = [...tr.cells].map(x => txE(x)); return { t: c[0], v: numP(c[1]), x: `${c[1]} (${c[2]})`, c: colorP(tr.querySelector('i')) }; };
const itemBarra = b => { const i = b.querySelector('.p i'), p = b.closest('.parc'), s = p ? txE(b.children[0]) : ''; return { t: p ? txE(p.querySelector('b')) : txE(b.children[0]), s, v: i ? parseFloat(i.style.width) || 0 : null, x: txE(b.querySelector('.p')), c: colorP(i) }; };
const itemApil = a => { const p = a.closest('.parn'), b = p ? p.querySelector('b') : a.querySelector('b'); return { t: b ? txE(b) : 'Total', seg: [...a.querySelectorAll('button')].map(x => { const z = /^(.*?): ([\d.]+)/.exec(x.title || '') || [0, '', 0]; return { n: z[1], v: numP(z[2]), c: colorP(x) }; }) }; };
const itemsCols = n => [...n.children].filter(x => x.matches('div')).map(x => { const z = /^(.*): (\d+)$/.exec(x.title || ''); return z ? { t: z[1].replace(/^(\d\d\/\d\d)\/\d{4}$/, '$1'), v: +z[2] } : null; }).filter(Boolean);
const itemsMatriz = m => { const k = [...m.children], r = [], head = k.slice(1, 9).map(x => x.textContent); for (let i = 9; i + 8 < k.length; i += 9) r.push({ t: k[i].textContent, head, v: k.slice(i + 1, i + 9).map(x => +x.textContent || 0), junto: 1 }); return r; };
const itemCalor = (tr, h) => ({ t: txE(tr.cells[0]), head: [...h.cells].slice(1).map(x => txE(x)), v: [...tr.cells].slice(1).map(x => numP(txE(x))) });
const itemAnillo = k => { const a = k.querySelector('.anillo text'); return a ? { t: txE(k.children[0]), p: parseInt(a.textContent) || 0 } : null; };
function svgP(s) { // las líneas de tiempo: se copian los trazos
  const vb = s.viewBox.baseVal, p = []; for (const n of s.querySelectorAll('path,rect,circle,text')) {
    const c = n.getAttribute('class') || '', g = (a) => +n.getAttribute(a); if (/zona|mk/.test(c)) continue;
    if (n.tagName === 'text') p.push({ q: 't', x: g('x'), y: g('y'), t: n.textContent, a: /ey/.test(c) ? 1 : /ex/.test(c) ? .5 : 0, n: /eti/.test(c) });
    else if (n.tagName === 'circle') p.push({ q: 'c', x: g('cx'), y: g('cy'), r: g('r'), c: colorP(n, 'fill') }); else if (n.tagName === 'rect') p.push({ q: 'd', d: `M${g('x')} ${g('y')}H${g('x') + g('width')}V${g('y') + g('height')}H${g('x')}Z`, f: [.93, .945, .96] });
    else if (/ban/.test(c)) p.push({ q: 'd', d: n.getAttribute('d'), f: colorP(n, 'fill') }); else if (n.getAttribute('d')) p.push({ q: 'd', d: n.getAttribute('d'), s: /gr/.test(c) ? [.85, .87, .9] : colorP(n, 'stroke'), w: /gr/.test(c) ? .6 : 1.8, g: /pr/.test(c) });
  } return { k: 'svg', w: vb.width, h: vb.height, p };
}
// un nodo de la pantalla que es un gráfico entero, o null
function grafP(n) {
  if (n.matches('.torta')) return { k: 'torta', d: [...n.querySelectorAll('.ley tr')].map(itemTorta) }; if (n.matches('svg.lineas')) return svgP(n);
  if (n.matches('.cols')) { const d = itemsCols(n); return d.length ? { k: 'cols', d } : null; } if (n.matches('.matriz')) return { k: 'calor', d: itemsMatriz(n) };
  if (n.matches('.evb')) return { k: 'cols', bajo: 1, d: [...n.children].map(s => ({ t: s.lastChild.textContent, x: txE(s.querySelector('em')), v: parseFloat(s.querySelector('i').style.height) || 0 })) };
  if (n.matches('table.calor')) return { k: 'calor', d: [...n.rows].slice(1).map(r => itemCalor(r, n.rows[0])) }; if (n.matches('.barra')) return { k: 'barras', d: [itemBarra(n)] }; if (n.matches('.parc')) return { k: 'barras', d: [...n.querySelectorAll('.barra')].map(itemBarra) };
  if (n.matches('.parn')) return { k: 'apil', d: [itemApil(n.querySelector('.apil'))] }; if (n.matches('.apil') && n.querySelector('button')) return { k: 'apil', d: [itemApil(n)] }; return null;
}
// ---- dibujar
const legAp = d => { const m = new Map(); for (const r of d) for (const s of r.seg) m.set(s.n, s.c); return [...m]; }, serB = d => { const m = new Map(); for (const x of d) if (x.s) m.set(x.s, x.c); return m.size > 1 ? [...m] : []; };
function altoG(g) {
  const n = (g.d || []).length; return g.k === 'torta' ? Math.max(138, n * 16 + 14) : g.k === 'barras' ? n * 15 + 12 + (serB(g.d).length ? 18 : 0) : g.k === 'cols' ? g.bajo ? 86 : 150 : g.k === 'apil' ? n * 20 + 32 : g.k === 'calor' ? n * 17 + 38 : g.k === 'anillos' ? 92 : g.k === 'svg' ? 499 * g.h / g.w > 260 ? 268 : 499 * g.h / g.w + 8 : 40;
}
function arcoP(cx, cy, r, a, b) { // arco con curvas, en grados de reloj
  const n = Math.max(1, Math.ceil((b - a) / .8)), p = x => [cx + r * Math.sin(x), cy + r * Math.cos(x)], f = x => x.toFixed(2); let s = ''; for (let i = 0; i < n; i++) { const u = a + (b - a) * i / n, v = a + (b - a) * (i + 1) / n, k = 4 / 3 * Math.tan((v - u) / 4) * r, P = p(u), Q = p(v); s += `${f(P[0] + k * Math.cos(u))} ${f(P[1] - k * Math.sin(u))} ${f(Q[0] - k * Math.cos(v))} ${f(Q[1] + k * Math.sin(v))} ${f(Q[0])} ${f(Q[1])} c `.replace(' c ', ' c\n'); } return [p(a).map(f).join(' '), s.replace(/ c\n/g, ' c\n')];
}
function dibujaG(g, P) { // P: { op, txt, MX, W, y } con y como borde superior; devuelve cuánto ocupó
  const { op, MX, W } = P, y = P.y, rg = c => c.map(x => x.toFixed(3)).join(' '), T = (x, yy, t, tam, neg, c, a = 0) => { const z = pdfLimpio(t); P.txt(x - a * PDF_A(z, tam, neg), yy, z, tam, neg, c); }, caja = (x, yy, w, h, c) => op(`${rg(c)} rg ${x.toFixed(1)} ${yy.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`), corta = (t, an, tam, neg) => { t = pdfLimpio(t); if (PDF_A(t, tam, neg) <= an) return t; while (t.length > 2 && PDF_A(t + '...', tam, neg) > an) t = t.slice(0, -1); return t + '...'; };
  const curva = (x, yy, r, a, b, c, dentro) => { const [i, s] = arcoP(x, yy, r, a, b); op(`${rg(c)} rg ${dentro ? `${x.toFixed(2)} ${yy.toFixed(2)} m ${i} l` : `${i} m`} ${s.replace(/ c\n/g, ' c ')} h f`); }, ley = (l, yy) => { let x = MX; for (const [n, c] of l) { caja(x, yy, 8, 8, c); T(x + 12, yy + .5, n, 8.5, false, 's'); x += PDF_A(pdfLimpio(n), 8.5) + 28; } }, d = g.d, H = altoG(g);
  if (g.k === 'torta') {
    const t = d.reduce((s, x) => s + x.v, 0) || 1, r = 58, cx = MX + 72, cy = y - H / 2; let a = 0; for (const x of d) { if (!x.v) continue; const b = a + 2 * Math.PI * x.v / t; curva(cx, cy, r, a, b, x.c, true); a = b; } a = 0;
    if (d.filter(x => x.v).length > 1) for (const x of d) { if (!x.v) continue; op(`1 1 1 RG 1.4 w ${cx} ${cy.toFixed(1)} m ${(cx + r * Math.sin(a)).toFixed(1)} ${(cy + r * Math.cos(a)).toFixed(1)} l S`); a += 2 * Math.PI * x.v / t; } curva(cx, cy, 30, 0, 2 * Math.PI, [1, 1, 1]); T(cx, cy - 5, t.toLocaleString('es-AR'), 14, true, 't', .5);
    let yy = cy + d.length * 8 - 11; for (const x of d) { caja(MX + 162, yy, 9, 9, x.c); T(MX + 178, yy + .5, corta(x.t, W - 270, 10), 10, false, 't'); T(MX + W, yy + .5, x.x, 10, true, 't', 1); yy -= 16; }
  } else if (g.k === 'barras') {
    const s = serB(d); let yy = y - 6; if (s.length) { ley(s, yy - 9); yy -= 18; } const an = Math.min(170, Math.max(...d.map(x => PDF_A(pdfLimpio(x.t), 9.5))) + 10), lv = Math.max(...d.map(x => PDF_A(pdfLimpio(x.x), 9.5, true))) + 8, mx = Math.max(1e-9, ...d.map(x => x.v || 0)); let ant = '';
    for (const x of d) { if (!s.length || x.t !== ant) T(MX, yy - 10.5, corta(x.t, an - 6, 9.5), 9.5, false, 't'); ant = x.t; const w = x.v ? Math.max(1.5, (W - an - lv) * x.v / mx) : 0; if (w) caja(MX + an, yy - 12, w, 9.5, x.c); T(MX + an + (w ? w + 5 : 0), yy - 10.5, x.x, 9.5, x.v !== null, x.v === null ? 's' : 't'); yy -= 15; }
  } else if (g.k === 'cols') {
    const b = y - H + 20, h = H - 38, mx = Math.max(1, ...d.map(x => x.v)), p = Math.min(60, W / d.length), w = Math.min(34, p * .74), cada = Math.ceil(Math.max(...d.map(x => PDF_A(pdfLimpio(x.t), 7.5))) / (p - 2)), tam = p < 13 ? 5.5 : p < 18 ? 6.5 : 8.5; op(`0.75 0.78 0.83 RG 0.6 w ${MX} ${b.toFixed(1)} m ${(MX + p * d.length).toFixed(1)} ${b.toFixed(1)} l S`);
    d.forEach((x, i) => { const c = MX + p * (i + .5), v = h * x.v / mx; if (x.v) caja(c - w / 2, b, w, Math.max(1, v), AZUL_P); if (x.v || x.x) T(c, b + v + 3, x.x || String(x.v), tam, false, 't', .5); if (!(i % cada)) T(c, b - 11, x.t, 7.5, false, 's', .5); }); if (g.pie) T(MX + W, y - 8, g.pie, 8.5, false, 's', 1);
  } else if (g.k === 'apil') {
    ley(legAp(d), y - 16); let yy = y - 28; const an = Math.min(150, Math.max(...d.map(x => PDF_A(pdfLimpio(x.t), 9.5))) + 10); for (const x of d) { const t = x.seg.reduce((s, z) => s + z.v, 0); T(MX, yy - 11, corta(x.t, an - 6, 9.5), 9.5, false, 't'); let q = MX + an; const L = W - an - 34; for (const z of x.seg) { const w = L * z.v / (t || 1); caja(q, yy - 15, Math.max(.8, w - .8), 13, z.c); const n = String(z.v); if (w > PDF_A(n, 8, true) + 5) { const os = z.c[0] * .3 + z.c[1] * .59 + z.c[2] * .11 < .55; P.op(`BT /F2 8 Tf ${os ? '1 1 1' : '0.1 0.13 0.18'} rg ${(q + w / 2 - PDF_A(n, 8, true) / 2).toFixed(1)} ${(yy - 11.3).toFixed(1)} Td (${n}) Tj ET`); } q += w; } T(MX + W, yy - 11, t ? t.toLocaleString('es-AR') : 'Sin datos', 9.5, true, 't', 1); yy -= 20; }
  } else if (g.k === 'calor') {
    const h = d[0].head, an = Math.min(110, Math.max(...d.map(x => PDF_A(pdfLimpio(x.t), 9))) + 8), w = (W - an) / h.length, todo = Math.max(1, ...d.flatMap(x => x.v)); h.forEach((t, i) => { const l = pdfLimpio(t).split(' '), r = ['']; for (const z of l) { const u = r[r.length - 1]; if (u && PDF_A(u + ' ' + z, 7.5) > w - 3) r.push(z); else r[r.length - 1] = u ? u + ' ' + z : z; } r.slice(0, 3).reverse().forEach((z, j) => T(MX + an + w * (i + .5), y - 28 + j * 8.5, corta(z, w - 2, 7.5), 7.5, false, 's', .5)); }); let yy = y - 33;
    for (const x of d) { const mx = x.junto ? todo : Math.max(1, ...x.v); T(MX, yy - 12, corta(x.t, an - 4, 9), 9, false, 't'); x.v.forEach((v, i) => { const k = v ? .12 + .6 * v / mx : .03; caja(MX + an + w * i + .7, yy - 16, w - 1.4, 15.5, AZUL_P.map(c => c * k + 1 - k)); T(MX + an + w * (i + .5), yy - 11.5, v ? v.toLocaleString('es-AR') : '', 9, false, 't', .5); }); yy -= 17; }
  } else if (g.k === 'anillos') d.forEach((x, i) => { const cx = MX + 45 + i * 120, cy = y - 38; curva(cx, cy, 27, 0, 2 * Math.PI, [.89, .91, .94]); if (x.p) curva(cx, cy, 27, 0, 2 * Math.PI * Math.min(100, x.p) / 100, AZUL_P, true); curva(cx, cy, 19, 0, 2 * Math.PI, [1, 1, 1]); T(cx, cy - 4, x.p + ' %', 11, true, 't', .5); T(cx, y - 80, x.t, 9, false, 's', .5); });
  else if (g.k === 'svg') {
    const k = Math.min(W / g.w, 260 / g.h), X = x => (MX + x * k).toFixed(1), Y = v => (y - 4 - v * k).toFixed(1); for (const e of g.p) {
      if (e.q === 't') T(MX + e.x * k, y - 4 - e.y * k, e.t, Math.min(8.5, 11.5 * k), e.n, e.n ? 't' : 's', e.a); else if (e.q === 'c') curva(MX + e.x * k, y - 4 - e.y * k, 2.2, 0, 2 * Math.PI, e.c);
      else { let u = 0, v = 0; const s = [...e.d.matchAll(/([MLHVZ])([^MLHVZ]*)/g)].flatMap(([, c, a]) => { const n = (a.match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number); if (c === 'Z') return ['h']; if (c === 'H') { u = n[0]; return [`${X(u)} ${Y(v)} l`]; } if (c === 'V') { v = n[0]; return [`${X(u)} ${Y(v)} l`]; } const r = []; for (let i = 0; i + 1 < n.length; i += 2) { u = n[i]; v = n[i + 1]; r.push(`${X(u)} ${Y(v)} ${c === 'M' && !i ? 'm' : 'l'}`); } return r; }).join(' '); if (s) op(e.f ? `${rg(e.f)} rg ${s} f` : `q ${e.g ? '[3 3] 0 d' : ''} 1 J 1 j ${rg(e.s)} RG ${e.w} w ${s} S Q`); }
    } }
  return H;
}
