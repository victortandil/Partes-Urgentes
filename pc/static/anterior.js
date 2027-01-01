// Hechos del año anterior: sale del Excel "Hechos delictivos" que manda Operaciones. Se guarda solo fecha, CPR, delito y si está esclarecido: los nombres no
const FAM_A = [['Abigeato', /ABIG|CUATRER/], ['Robo', /\bROBO/], ['Hurto', /\bHURT/]], famA = t => (FAM_A.find(x => x[1].test(mayus(t))) || [''])[0];
const letrasA = s => mayus(s).replace(/[^A-Z]/g, '').split('').sort().join(''); // para nombres con letras cambiadas de lugar
const cprA = s => { const c = cprEn(s) || cprEn('CPR ' + s); if (c) return c; const k = letrasA(s); return S.est.cprs.find(x => letrasA(x) === k) || null; };
function leerAnual(hojas) {
  const f = []; let mal = 0, otros = 0; for (const h of hojas || []) {
    let c = null; for (const r of h.f) {
      const q = r.map(x => mayus(x).trim()); if (!c) { const i = rx => q.findIndex(x => rx.test(x)), a = { f: i(/^FECHA/), c: i(/^(?:CPR|C\.P\.R|DEPENDENCIA|COMANDO)/), t: i(/^(?:CARATUL|DELITO|TIPO|HECHO)/), e: i(/^ESCLAREC/) }; if (a.f >= 0 && a.c >= 0 && a.t >= 0) c = a; continue; }
      const t = q[c.t], m = /^(\d{4})-(\d\d)-(\d\d)/.exec(q[c.f] || '') || (x => x && [0, x[3].length === 2 ? '20' + x[3] : x[3], x[2].padStart(2, '0'), x[1].padStart(2, '0')])(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d\d)\b/.exec(q[c.f] || '')); if (!t || !q[c.c]) continue; if (!m) { mal++; continue; }
      const cp = cprA(q[c.c]), k = famA(t); if (!cp) { mal++; continue; } if (!k) { otros++; continue; } f.push([`${m[1]}-${m[2]}-${m[3]}`, cp, k, q[c.e] && q[c.e] !== 'NO' ? 1 : 0]);
    }
  }
  if (f.length < 5) return null; const an = contar(f, x => x[0].slice(0, 4))[0][0], l = f.filter(x => x[0].startsWith(an)); return { anio: +an, f: l, mal: mal + f.length - l.length, otros };
}
// si después mandan una lista más corta, por ejemplo de un solo CPR, no reemplaza a la completa
async function guardarAnual(hojas, base) { const x = leerAnual(hojas); if (!x) return null; const k = 'HD|' + x.anio, ya = DOCS.get(k); if (ya && (ya.f.length > x.f.length || ya.f.length === x.f.length && ya.rec > base.rec)) return ya; await guardaD(k, { t: 'HD', ...x, ...base }); return DOCS.get(k); }
async function elegirAnual() {
  const i = el('input', { type: 'file', accept: '.xls,.xlsx', onchange: intentar(async () => { const a = i.files[0]; if (!a) return; avisar('Leyendo...'); await traerDocs(); const b = new Uint8Array(await a.arrayBuffer()); let s = ''; for (let n = 0; n < b.length; n += 8192) s += String.fromCharCode(...b.subarray(n, n + 8192));
    const r = await api('texto', 'POST', { b64: btoa(s), nombre: a.name }); if (r.error) throw new Error(r.error); const x = await guardarAnual(r.hojas, { rec: iso(new Date()), archivo: a.name }); if (!x) throw new Error('No se reconoció la lista. Tiene que ser un Excel con las columnas fecha, CPR y caratulación.'); avisar(`Cargados ${x.f.length} hechos de ${x.anio}.`); S.dat.v = 'cmp'; S.dat.t = 'ant'; ir('datos'); }) }); i.click();
}
// los dos años con el mismo recorte: mismos días y mismos delitos
function datosA() {
  const l = [...(DOCS || new Map()).values()].filter(x => x.t === 'HD' && x.f).sort((a, b) => b.anio - a.anio); if (!l.length) return null;
  const A = l.find(x => x.anio === S.dat.an) || l[0], y = A.anio + 1, hoy = iso(new Date()), hd = hayDesde(''), ini = hd > `${y}-01-05` ? hd : `${y}-01-01`, fin = hoy < `${y}-12-31` ? hoy : `${y}-12-31`, en = (f, a) => f.slice(5) >= ini.slice(5) && f.slice(5) <= fin.slice(5) && f.startsWith(String(a));
  if (ini > fin) return { l, A, y, falta: true };
  const B = unaVez(S.hechos.filter(h => h.cpr && h.fecha && en(h.fecha, y) && famA(h.tipo))), V = A.f.filter(x => en(x[0], A.anio)); return { l, A, y, ini, fin, V, B, entero: ini.endsWith('-01-01') && fin.endsWith('-12-31') };
}
const varA = (a, b) => a === b ? 'igual' : a < 10 ? `${b > a ? '+' : '−'}${Math.abs(b - a)}` : `${b > a ? '+' : '−'}${Math.round(100 * Math.abs(b - a) / a)} %`;
function vistaAnterior() {
  const D = datosA(), boton = el('button.btn', { type: 'button', onclick: () => elegirAnual() }, 'Elegir el Excel'); if (!D) return el('section.caja', {}, el('h2', {}, 'Todavía no está la lista del año anterior'), el('p', {}, 'La app la busca sola en las casillas conectadas: es el Excel "Hechos delictivos del año" que manda Operaciones. Si está en otra casilla, se puede elegir el archivo.'), boton);
  if (D.falta) return el('section.caja', {}, el('h2', {}, `Todavía no se puede comparar ${D.A.anio} con ${D.y}`), el('p', {}, `No hay partes de ${D.y} leídos de corrido.`), boton);
  const { A, y, V, B } = D, a = String(A.anio), b = String(y), lee = S.est.carga || S.est.leyendo && S.est.leyendo[1] > 300, W = Math.round((dia(D.fin) - dia(D.ini)) / D1) + 1;
  const abre = (t, l) => l.length ? () => verNumero(`${t}, ${b}`, l, `Del ${fch(D.ini)} al ${fch(D.fin)}`) : null;
  const par = (tit, fl) => { const mx = Math.max(1, ...fl.flatMap(x => [x[1], x[2].length])), f = (nom, n, cl, al, t) => el(al ? 'button.barra' : 'div.barra', { title: `${t}, ${nom}: ${n}`, onclick: al }, el('span', {}, nom), el('span.p', {}, el('i' + cl, { style: `width:${n / mx * 80}%` }), String(n)));
    return el('section.caja', {}, el('h2', {}, tit), el('div.leyc', {}, el('span', {}, el('i.claro'), a), el('span', {}, el('i'), b)), fl.map(([t, n, l]) => el('div.parc', {}, el('b', {}, `${t} (${varA(n, l.length)})`), el('div', {}, f(a, n, '.claro', null, t), f(b, l.length, '', abre(t, l), t))))); };
  const ec = l => l.filter(h => h.esclarecido === 'Sí').length, cprs = S.est.cprs.filter(c => V.some(x => x[1] === c) || B.some(h => h.cpr === c)), meses = MES.map((m, i) => [m, String(i + 1).padStart(2, '0')]).filter(([, k]) => k >= D.ini.slice(5, 7) && k <= D.fin.slice(5, 7)), pc = (n, t) => t ? `${n} (${Math.round(100 * n / t)} %)` : '0';
  const ev = V.filter(x => x[3]).length, eb = ec(B), k = (t, v, x, al) => el(al ? 'button.kpi' : 'div.kpi', { type: al ? 'button' : null, onclick: al }, el('span', {}, t), el('strong', {}, v), el('small', {}, x));
  return [lee ? el('div.ojo', {}, el('b', {}, 'Todavía está leyendo la casilla'), el('p', {}, `Los números de ${b} van a subir hasta que termine.`)) : null,
    D.l.length > 1 ? el('div.clases', { role: 'group', 'aria-label': 'Año', style: 'padding:0;margin-bottom:12px' }, D.l.map(x => el('button', { 'aria-pressed': String(x === A), onclick: () => { S.dat.an = x.anio; pintar(true); } }, `${x.anio} y ${x.anio + 1}`))) : null,
    el('div.kpis', { style: 'margin-bottom:14px' }, k(`Hechos ${a}`, String(V.length), `${uno(V.length / W * 7)} por semana`), k(`Hechos ${b}`, String(B.length), `${varA(V.length, B.length)}, ${uno(B.length / W * 7)} por semana`, abre('Hechos', B)), k(`Esclarecidos ${a}`, pc(ev, V.length), 'según la lista de Operaciones'), k(`Esclarecidos ${b}`, pc(eb, B.length), 'según los partes', abre('Esclarecidos', B.filter(h => h.esclarecido === 'Sí')))),
    el('div.dos', {}, par('Por delito', FAM_A.map(([t]) => [t, V.filter(x => x[2] === t).length, B.filter(h => famA(h.tipo) === t)])), par('Por CPR', cprs.map(c => [c, V.filter(x => x[1] === c).length, B.filter(h => h.cpr === c)])), par('Por mes', meses.map(([m, q]) => [m, V.filter(x => x[0].slice(5, 7) === q).length, B.filter(h => h.fecha.slice(5, 7) === q)])), par('Abigeato por CPR', cprs.map(c => [c, V.filter(x => x[1] === c && x[2] === 'Abigeato').length, B.filter(h => h.cpr === c && famA(h.tipo) === 'Abigeato')]))),
    el('section.caja', { style: 'margin-top:14px' }, el('h2', {}, 'Cómo leerlo'), el('ul', {}, [`Se comparan los mismos días de los dos años: del ${fch(D.ini)} al ${fch(D.fin)}${D.entero ? '' : `, porque ${b} todavía no está completo en la app`}.`, 'Solo robo, hurto y abigeato, que son los delitos de la lista. Acá los robos calificados van junto con los demás robos, porque la lista no siempre los distingue. Los demás no se cuentan en ninguno de los dos años.', `${a} sale de una lista hecha a mano y ${b} de los partes urgentes. Parte de la diferencia puede ser la forma de contar, no más o menos delito.`, 'Con menos de diez casos se muestra la diferencia en cantidad: un porcentaje engañaría.', A.mal || A.otros ? `Quedaron afuera ${(A.mal || 0) + (A.otros || 0)} renglones de la lista, por fecha, CPR o delito que no se entienden.` : null].filter(Boolean).map(t => el('li', {}, t))), el('p.sub', {}, `Lista: ${A.archivo || 'Hechos delictivos ' + a}, recibida el ${fch(A.rec)}.`), gestiona() && A.n !== undefined ? originalD(A) : null, boton)];
}
EXTRA_MAS.push(['Comparar con el año anterior', 'Robos, hurtos y abigeatos, por CPR y mes', 'M5 20V10M10 20V6M15 20v-8M20 20V4', () => { if (!gestiona()) return avisar('Disponible para la ' + PROPIA + '.'); S.dat.v = 'cmp'; S.dat.t = 'ant'; ir('datos'); }]);
