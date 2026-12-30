'use strict';
// Análisis: hechos posiblemente relacionados, delitos contra horarios de operativos, noticias contra partes y resumen semanal.
// Todo son comparaciones de lo que llegó a la casilla: sirven para saber qué mirar, no prueban nada.
const RASGOS = [['vacunos', /\b(?:VACUN|BOVIN|TERNER|NOVILL|VAQUILL|VACAS?\b|TOROS?\b|TORITO)/, 1], ['ovinos', /\b(?:OVIN|OVEJ|CORDER|CAPON(?:ES)?\b|BORREG|CARNEROS?\b)/, 1.25], ['porcinos', /\b(?:PORCIN|CERDOS?\b|LECHON|CHANCH)/, 1.25], ['equinos', /\b(?:EQUIN|CABALLOS?\b|YEGUAS?\b|POTRILL|POTROS?\b|PETISOS?\b)/, 1.25],
  ['faena en el lugar', /\bFAENA|\bVISCERAS|\bOSAMENTA|\bTRIPAS\b/, 1.5], ['alambrado cortado', /\bCORT\w*[^.;]{0,40}ALAMBR|ALAMBR\w*[^.;]{0,40}\b(?:CORTAD|VIOLENTAD|ROTOS?\b|DANAD)/, 1.5], ['candado o cadena violentados', /\b(?:CANDADO|CADENA)S?\b[^.;]{0,50}(?:CORT|VIOLENT|ROT|FORZ|FALTA)|(?:CORT|VIOLENT|ROMP|ROTUR|FORZ)\w*[^.;]{0,30}\b(?:CANDADO|CADENA)/, 1.5], ['huellas de vehículo', /\bHUELLAS?\b[^.;]{0,50}(?:RODAD|VEHIC|NEUMAT|CUBIERTA|CAMIONETA|MOTO)/, 1], ['disparos o arma de fuego', /\bDISPARO|\bARMAS? DE FUEGO|\bVAINAS? (?:SERVIDA|DE )|\bBALAZO/, 1.5], ['perros', /\b(?:PERROS?|GALGOS?|JAURIA)\b/, 1],
  ['cables', /\bCABLES?\b|\bCABLEADO/, 2], ['antena, GPS o monitor', /\bANTENAS?\b|\bGPS\b|\bBANDERILLERO|\bMONITOR(?:ES)?\b/, 2], ['combustible', /\bGAS ?OIL|\bCOMBUSTIBLE|\bNAFTA\b/, 1.5], ['agroquímicos o semillas', /\bAGROQUIMIC|\bGLIFOSATO|\bHERBICIDA|\bFERTILIZANT|\bSEMILLAS?\b/, 2], ['herramientas', /\bHERRAMIENTAS?\b|\bAMOLADORA|\bTALADRO|\bSOLDADORA/, 1], ['motosierra', /\bMOTOSIERRA/, 1.5], ['baterías', /\bBATERIAS?\b/, 1.5], ['panel solar', /\bPANEL(?:ES)? SOLAR/, 2], ['grupo electrógeno', /\bGRUPO ELECTROGENO|\bGENERADOR/, 2], ['boyero eléctrico', /\bBOYERO|\bELECTRIFICADOR/, 2], ['montura o recado', /\bMONTURAS?\b|\bRECADOS?\b|\bAPERO/, 2], ['garrafas', /\bGARRAFA/, 1.5], ['bomba de agua', /\bBOMBAS? (?:DE AGUA|SUMERGIBLE|ELECTRIC)/, 2], ['ruedas o cubiertas', /\bSUSTRA\w*[^.;]{0,60}\b(?:RUEDAS?|CUBIERTAS?)\b/, 1.5]];
function rasgosDe(h) {
  if (h._r) return h._r; const t = mayus([h.modalidad, h.extracto, h.sustraidos, h.sintesis].filter(Boolean).join('. ')), r = [];
  for (const [n, rx] of RASGOS) for (const m of t.matchAll(new RegExp(rx.source, 'g'))) if (!/\b(?:NO|SIN|NI|NINGUN\w*|TAMPOCO|NEGATIV\w*)\b[^.;,]{0,28}$/.test(t.slice(Math.max(0, m.index - 45), m.index))) { r.push(n); break; } return h._r = r;
}
const PESO_R = new Map(RASGOS.map(r => [r[0], r[2]])), cosasR = new Set(RASGOS.slice(4).map(r => r[0]));
let PARE = null;
function gentePorHecho() { // quién aparece en cada hecho: solo con documento, para no unir homónimos
  if (PARE && PARE.de === S.hechos && PARE.ps === menciones()) return PARE; const im = new Map(), vi = new Map(), m2 = (m, k, v) => m.has(k) ? m.get(k).add(v) : m.set(k, new Set([v]));
  for (const p of menciones()) if (/^\d{6,}$/.test(p.k)) m2(p.rol === 'Imputado' ? im : vi, p.hecho_id, p.k); return PARE = { de: S.hechos, ps: menciones(), im, vi };
}
function compararH(a, b) { // null si no hay motivo; si no, puntaje y motivos
  const P = gentePorHecho(), mot = [], comun = (x, y) => x && y && [...x].find(k => y.has(k)), dd = Math.abs(dia(a.fecha) - dia(b.fecha)) / D1; let s = 0, duro = false;
  const im = comun(P.im.get(a.id), P.im.get(b.id)), pt = patentesH(a).find(k => patentesH(b).includes(k)); if (im) { duro = true; s += 4; mot.push('el mismo imputado'); } if (pt) { duro = true; s += 4; mot.push(`el vehículo ${pt}`); } if (comun(P.vi.get(a.id), P.vi.get(b.id))) { s += 1; mot.push('la misma persona como damnificada o denunciante'); }
  let cerca = 0; if (sinRep(a) && sinRep(b)) { const d = km([a.lat, a.lon], [b.lat, b.lon]); if (d > 60 && !duro) return null; cerca = d <= 5 ? 2 : d <= 12 ? 1.5 : d <= 25 ? .75 : 0; if (cerca) mot.push(`a ${d < 1 ? 'menos de 1 km' : kmT(d)}`); } else if (a.cpr === b.cpr && a.cuartel && a.cuartel === b.cuartel && plano(a.localidad) === plano(b.localidad)) { cerca = 1; mot.push(`cuartel ${a.cuartel}`); }
  if (dd > 90 && !duro) return null; s += cerca + (dd <= 10 ? 1.5 : dd <= 30 ? 1 : dd <= 90 ? .5 : 0); mot.push(dd ? `${Math.round(dd)} ${dd === 1 ? 'día' : 'días'} de diferencia` : 'el mismo día');
  const ra = rasgosDe(a).filter(x => rasgosDe(b).includes(x)), rs = ra.reduce((t, x) => t + PESO_R.get(x), 0); s += Math.min(3, rs) + (a.tipo === b.tipo ? .5 : 0); mot.push(...ra);
  return duro || cerca && rs >= 1 && s >= 4.75 ? { s, mot, duro, ra } : null;
}
const hechosD = lim => unaVez(S.hechos.filter(h => h.cpr && esDelito(h) && h.fecha && h.fecha >= lim && h.fecha <= iso(new Date())));
function parecidosA(id) { const h = S.hechos.find(x => x.id === id); if (!h || !h.fecha || !esDelito(h)) return []; return hechosD(iso(mas(dia(h.fecha), -365))).filter(x => kH(x) !== kH(h)).map(x => ({ h: x, ...compararH(h, x) })).filter(x => x.s).sort((a, b) => b.s - a.s).slice(0, 8); }
function gruposH(ver, lim) {
  const l = hechosD(lim), v = new Map(l.map(h => [h, new Map()])), libres = new Set(l), g = []; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const c = compararH(l[i], l[j]); if (c) { v.get(l[i]).set(l[j], c); v.get(l[j]).set(l[i], c); } }
  for (;;) { let m = null, k = 0; for (const h of libres) { const s = [...v.get(h)].filter(x => libres.has(x[0])).reduce((t, x) => t + x[1].s, 0); if (s > k) { k = s; m = h; } } if (!m) break; const hs = [m, ...[...v.get(m).keys()].filter(x => libres.has(x))]; hs.forEach(h => libres.delete(h)); if (!hs.some(h => ver.includes(h.cpr))) continue;
    const cs = hs.slice(1).map(h => v.get(m).get(h)); g.push({ m, hs: [...hs].sort((a, b) => b.fecha.localeCompare(a.fecha)), v: v.get(m), duro: cs.some(c => c.duro), s: Math.max(...cs.map(c => c.s)), ras: contar(hs.flatMap(rasgosDe), x => x).filter(x => x[1] > 1).map(x => x[0]), cprs: unico(hs.map(h => h.cpr)) }); }
  return g.sort((a, b) => b.hs.length - a.hs.length || b.s - a.s);
}
const lugarG = g => contar(g.hs, h => h.localidad || h.partido || h.cpr)[0], tituloG = g => `${g.hs.length} hechos, ${(lugarG(g) || ['sin localidad'])[0]}`;
function verGrupo(g) {
  const ub = g.hs.filter(sinRep), p = ub.length ? [ub.reduce((s, h) => s + h.lat, 0) / ub.length, ub.reduce((s, h) => s + h.lon, 0) / ub.length] : null;
  ventana(tituloG(g), 'CPR ' + g.cprs.join(', '), [el('p.sub', {}, `Se comparan con el ${pu(g.m)}. Coinciden en datos de los partes: no prueba que sean los mismos autores.`), secV('Hechos', [g.m, ...g.hs.filter(h => h !== g.m)].map(h => parteV(h, h === g.m ? '' : 'coincide: ' + g.v.get(h).mot.join(', '))), 20)], [...pieInf(), p ? el('button.btn.p', { onclick: () => { $('dialog').close(); CENTRO = [p, 11]; S.foco = { p, txt: tituloG(g) }; ir('mapa'); } }, 'Ver en el mapa') : null].filter(Boolean));
}
const filaG = g => renglon(tituloG(g), [`CPR ${g.cprs.join(', ')}`, `Del ${fch(g.hs[g.hs.length - 1].fecha)} al ${fch(g.hs[0].fecha)}`, g.ras.length ? 'En común: ' + g.ras.join(', ') : ''].filter(Boolean).join('. '), g.duro ? etR('Imputado o vehículo repetido', true) : g.cprs.length > 1 ? etR('Entre partidos', true) : null, () => verGrupo(g));
function vistaGrupos(ver, lim) {
  const g = gruposH(ver, lim); return [g.length ? el('section.caja.seccion', {}, secV('Hechos posiblemente relacionados', g.map(filaG), 20)) : el('div.vacio', {}, 'No hay hechos que coincidan lo suficiente en este período.'), el('p.sub', {}, 'Compara distancia, días, tipo de hecho, animales, elementos y forma de ingreso, y si se repite un imputado o un vehículo. Depende de cómo se redactó cada parte: puede unir hechos ajenos y no ver otros.')];
}

// ---------------------------------------------------------------- horarios: cuándo pasan los hechos y cuándo hay operativos
const FRANJA = [['Madrugada', '0 a 6'], ['Mañana', '6 a 12'], ['Tarde', '12 a 18'], ['Noche', '18 a 24']], DIA_L = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'], uno = n => (Math.round(n * 10) / 10).toString().replace('.', ',');
// entre qué momentos pudo pasar; null si el parte no lo dice o el margen supera un día
function ventanaH(h) {
  if (!h.hora) return null; const a = aMs(h.fecha, h.hora), t = h.periodo || ''; if (!t.trim()) { const b = conoce(h); return b - a > 24 * H1 ? null : [a, a]; }
  const hs = [...t.matchAll(/(?<![\d/])(\d{1,2})[:.](\d\d)(?![\d/])/g)].map(m => `${m[1].padStart(2, '0')}:${m[2]}`).filter(x => x < '24:00'), fs = [...t.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4}|\d\d)\b/g)].map(m => `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`).sort(); if (hs.length < 2) return [a, a];
  const x = fs[0] || h.fecha, y = fs[fs.length - 1] || h.fecha, i = aMs(x, hs[0]); let f = aMs(y, hs[hs.length - 1]); if (f <= i && x === y) f += D1; return f > i && f - i <= 24 * H1 ? [i, f] : null;
}
function repartir(a, b, m, porHora) { // reparte entre día y franja; un hecho suma 1 en total, un operativo suma sus horas
  if (a === b) { const d = new Date(a); m[d.getDay()][Math.floor(d.getHours() / 6)] += 1; return; } const tot = b - a; for (let t = a; t < b;) { const d = new Date(t), f = Math.floor(d.getHours() / 6), s = Math.min(b, +new Date(d.getFullYear(), d.getMonth(), d.getDate(), (f + 1) * 6)); m[d.getDay()][f] += porHora ? (s - t) / H1 : (s - t) / tot; t = s; }
}
function horarios(ver, lim) {
  const cero = () => Array.from({ length: 7 }, () => [0, 0, 0, 0]), D = cero(), O = cero(), hs = hechosD(lim).filter(h => ver.includes(h.cpr)); let con = 0, ops = 0; for (const h of hs) { const v = ventanaH(h); if (v) { con++; repartir(v[0], v[1], D); } }
  for (const c of ver) for (const o of operativosDe(lim, iso(new Date()), c)) if (o.de === 'planilla') { const fr = franjas(o.f, o.h); if (fr.length) ops++; for (const [a, b] of fr) repartir(a, b, O, true); }
  const col = (m, f) => m.reduce((s, x) => s + x[f], 0), td = con, to = O.flat().reduce((a, b) => a + b, 0), fr = FRANJA.map(([n, r], f) => ({ n, r, d: col(D, f), o: col(O, f), pd: td ? 100 * col(D, f) / td : 0, po: to ? 100 * col(O, f) / to : 0 })); return { D, O, n: hs.length, con, ops, to, fr };
}
function vistaHorarios(ver, lim) {
  lim = [lim, iso(mas(new Date(), -120))].sort()[1]; const x = horarios(ver, lim); if (!x.con) return [el('section.caja.seccion', {}, el('h2', {}, 'Horarios'), el('p.sub', {}, 'En este período no hay hechos con un horario preciso para comparar.'))];
  const mx = Math.max(...x.D.flat()), pocos = x.con < 10, mal = x.to && !pocos ? x.fr.filter(f => f.pd - f.po >= 20) : [], orden = [1, 2, 3, 4, 5, 6, 0];
  return [el('section.caja.seccion', {}, el('h2', {}, 'Horarios'), mal.length ? el('div.ojo', {}, mal.map(f => el('p', { style: 'margin:0' }, `${f.n}: ${Math.round(f.pd)} % de los hechos y ${Math.round(f.po)} % de las horas de operativos.`))) : null, pocos ? el('p.sub', {}, `Hay solo ${x.con} ${x.con === 1 ? 'hecho' : 'hechos'} con horario preciso: es poco para sacar conclusiones.`) : null,
    el('table.hfr', {}, el('tr', {}, el('th', {}, 'Franja'), el('th.nn', {}, 'Hechos'), el('th.nn', {}, 'Horas de operativos')), x.fr.map(f => el('tr', {}, el('td', {}, `${f.n} (${f.r})`), el('td.nn', {}, `${uno(f.d)} (${Math.round(f.pd)} %)`), el('td.nn', {}, x.to ? `${uno(f.o)} (${Math.round(f.po)} %)` : 'Sin datos')))),
    el('h3', { style: 'margin-top:20px' }, 'Por día'), el('table.hcal', {}, el('tr', {}, el('th', {}, ''), FRANJA.map(f => el('th.nn', {}, f[0]))), orden.map(d => el('tr', {}, el('td', {}, DIA_L[d]), x.D[d].map((n, f) => el('td.nn', { style: n ? `background:color-mix(in srgb,var(--acento) ${Math.round(8 + 30 * n / mx)}%,transparent)` : '' }, el('b', {}, n ? uno(n) : '0'), ' ', el('span', { style: 'font-size:13px' }, `${uno(x.O[d][f])} h`)))))), el('p.sub', {}, 'Arriba, hechos. Abajo, horas de operativos informados.'),
    el('p.sub', {}, `Desde el ${fch(lim)}. ${x.con} de ${x.n} hechos tienen un horario dentro de un margen de un día; si pudo pasar en varias franjas, se reparte entre ellas. Se usan ${x.ops} operativos con horario en las planillas: las recorridas comunes no figuran.`))];
}

// ---------------------------------------------------------------- noticias contra partes
const TEMA_N = [['ganado', /\b(?:ABIGEATO|CUATRERI?S?M?O?S?|VACUN[OA]S?|BOVIN\w+|VAQUILLONAS?|NOVILL\w+|TERNER\w+|OVIN\w+|OVEJAS?|CORDER\w+|LECHON\w*|PORCIN\w+|FAENA\w*|HACIENDA)\b/], ['caza', /\bCAZA(?:DOR\w*)?\b(?! DE TALENT)|\bFURTIV\w+/], ['robo', /\bROB(?:O|OS|AR|ARON|ADO|ADA|ADOS|ADAS|ABAN?)\b|\bHURT\w+|\bASALT\w+|\bSUSTRA\w+/], ['droga', /\bMARIHUANA|\bCOCAINA|\bESTUPEFAC\w+|\bDROGAS?\b/], ['fuego', /\bINCENDI\w+/]];
const CAMPO_N = /\b(?:RURAL(?:ES)?|CAMPOS?|ESTANCIAS?|TRANQUERA|SILO ?BOLSAS?|SILOS?|TRACTOR\w*|COSECHADORA|AGROPECUARI\w+|PARAJE|CHACRA|ALAMBRAD\w+|PRODUCTOR\w* AGRO\w*)\b/;
const temasN = t => TEMA_N.filter(x => x[1].test(t)).map(x => x[0]);
function ruralN(n) { const t = mayus(n.t + '. ' + n.d), k = temasN(t); return k.includes('ganado') || k.includes('caza') || k.length > 0 && CAMPO_N.test(t.replace(/CAMINOS? RURAL\w*|SOCIEDAD RURAL|EXPO ?RURAL/g, ' ')); }
const VAGO_N = /ESTABLEC|CAMINO|RURAL|PARTIDO|JURISD|INTERSEC|CUARTEL|CAMPO|KILOMET|CENTRO|BARRIO|AVENIDA|PROVINC|NACIONAL|LOCALIDAD|CERCANI|INMEDIAC|ESTACION|PUEBLO|CIUDAD|ESQUINA|ACCESO|SECCION|VECINAL|BUENOS|AIRES|DOMICILI|INTERIOR|PROPIEDAD|DENOMINAD|MISMO|PUBLIC/;
const CUANTOS_N = /(?<![\d.,/])(\d{1,3})\s+(?:\w+\s+){0,2}?(?:VACUN[OA]S?|BOVINOS?|VAQUILLONAS?|NOVILL\w+|TERNER\w+|VACAS|TOROS|OVINOS?|OVEJAS|CORDEROS?|CAPONES|CERDOS?|PORCINOS?|LECHON\w*|CABALLOS|YEGUAS|EQUINOS?|ANIMALES|CABEZAS|LIEBRES|GALGOS|SILO ?BOLSAS?|BATERIAS|RUEDAS)\b/g;
const NOMB_N = /(?:ESTABLECIMIENTO|ESTANCIA|CAMPO|CHACRA|PARAJE)(?: RURAL)?(?: DENOMINAD[OA])? ["“]?([A-Z][A-Z ]{4,30}?)["”]?(?=[,.;\n]| EN | UBICAD| SITO|$)/g;
function parteDeN(n, c) { // el parte que cuenta lo mismo que la noticia: mismo tema y al menos dos datos concretos en común (lugar, clase de animal, cantidad, nombre del campo)
  const t = mayus(n.t + '. ' + n.d), k = temasN(t); if (!k.length) return null; const f0 = iso(mas(new Date(n.f), -15)), f1 = iso(mas(new Date(n.f), 1)), nums = [...t.matchAll(CUANTOS_N)].map(m => +m[1]).filter(x => x > 1), ani = RASGOS.slice(0, 4).filter(r => r[1].test(t)).map(r => r[0]), camp = CAMPO_N.test(t) || k.includes('ganado') || k.includes('caza') || POLRUR.test(t); let mejor = null;
  for (const h of unaVez(S.hechos.filter(x => (x.cpr === c || x.partido && plano(x.partido) === plano(PARTIDO_G[c] || c)) && x.fecha && x.fecha >= f0 && x.fecha <= f1))) {
    const q = mayus([h.tipo, textoH(h), h.modalidad].join(' ')); if (!k.some(z => TEMA_N.find(y => y[0] === z)[1].test(q))) continue; let s = 1; const suyos = rasgosDe(h).filter(r => !cosasR.has(r)), rel = mayus([h.sustraidos, h.secuestrados, h.extracto, h.sintesis].join('\n'));
    if (ani.some(a => suyos.includes(a))) s++; else if (ani.length && suyos.length) continue; const hn = [...rel.matchAll(CUANTOS_N)].map(m => +m[1]); if (nums.some(z => hn.includes(z))) s++; else if (nums.length && hn.length) continue;
    const l = unico([h.localidad, ...(h.lugar || '').split(/[\s,.;"“”]+/)]).map(mayus).some(w => w.length > 5 && w !== mayus(c) && w !== mayus(PARTIDO_G[c] || c) && !VAGO_N.test(w) && new RegExp('\\b' + w.replace(/[^A-ZÑ0-9]/g, '.') + '\\b').test(t)), e = [...rel.matchAll(NOMB_N)].some(m => t.includes(m[1].trim())); if (l) s++; if (e) s += 2;
    if (s < 3 || !camp && !(l && s > 3)) continue; if (!mejor || s > mejor.s) mejor = { h, s, l: l || e };
  } return mejor;
}
const sinParteN = (l, c) => l.filter(n => ruralN(n) && !parteDeN(n, c));

// ---------------------------------------------------------------- resumen semanal
const semanas = () => { const h = new Date(), lu = mas(h, -((h.getDay() + 6) % 7)); return [['ult', 'Últimos 7 días', iso(mas(h, -6)), iso(h)], ...Array.from({ length: 8 }, (_, i) => { const a = mas(lu, -7 * (i + 1)); return [iso(a), `Semana del ${fch(iso(a)).slice(0, 5)} al ${fch(iso(mas(a, 6))).slice(0, 5)}`, iso(a), iso(mas(a, 6))]; })]; };
async function armarSemana(k, ver, C) {
  const [, nom, a, b] = semanas().find(s => s[0] === k) || semanas()[0], a0 = iso(mas(dia(a), -7)), b0 = iso(mas(dia(a), -1)), actual = b === iso(new Date()), en = (x, y) => unaVez(S.hechos.filter(h => ver.includes(h.cpr) && h.fecha && h.fecha >= x && h.fecha <= y)), H = en(a, b), P = en(a0, b0), del = H.filter(esDelito), ant = P.filter(esDelito), inf = H.filter(contrav), infA = P.filter(contrav);
  const conO = (S.est.lector_version || 1) >= 4, O = conO ? await traerOrdenes() : [], prensa = [], fallo = []; let ag = []; if (actual) { try { ag = (await traerAgenda()).filter(e => e.f >= b && e.f <= iso(mas(new Date(), 7)) && !e.baja); } catch { /* sin agenda */ } await Promise.all(ver.filter(c => Prensa.LUG[c]).map(async c => { try { prensa.push(...sinParteN((await Prensa.traer(c)).l, c).map(n => ({ n, c }))); } catch { fallo.push(c); } })); }
  const alt = C.l.filter(x => ver.includes(x.cpr) && x.peso === 1 && x.f >= a && x.f <= b && !(x.f_ && x.f_.campo === 'verificado')), ops = c => operativosDe(a, b, c).filter(o => o.de === 'planilla').length, deb = c => O.filter(o => o.propia && o.f <= b && o.f >= iso(mas(dia(b), -30)) && o.dias > 1 && debe(o).some(r => r.c === c)).length;
  const fil = ver.map(c => { const n = l => l.filter(h => h.cpr === c).length; return [c, n(del), n(ant), n(inf), n(infA), ops(c), conO ? deb(c) : null, alt.filter(x => x.cpr === c).length]; }), gr = gruposH(ver, iso(mas(dia(a), -90))).filter(g => g.hs.some(h => h.fecha >= a && h.fecha <= b) && g.hs.every(h => h.fecha <= b)), prox = actual ? ver.flatMap(c => operativosDe(iso(mas(new Date(), 1)), iso(mas(new Date(), 7)), c)).length : null;
  return { nom, a, b, actual, H, del, ant, inf, infA, fil, alt, gr, ag, prensa, fallo, prox, conO };
}
function bloquesSemana(x, n) {
  const dif = (p, q) => p === q ? 'igual que en la semana anterior' : `${Math.abs(p - q)} ${p > q ? 'más' : 'menos'} que en la semana anterior`, tot = i => x.fil.reduce((s, f) => s + (f[i] || 0), 0), t = v => v === null ? '-' : String(v), r = [['p', `Hechos: ${x.del.length}, ${dif(x.del.length, x.ant.length)}. Infracciones: ${x.inf.length}, ${dif(x.inf.length, x.infA.length)}. Aprehendidos: ${sumaAp(x.H)}${(z => z.length > 1 ? ` (${listaY(z)})` : z.length ? `, CPR ${z[0].replace(/ \d+$/, '')}` : '')(x.fil.map(f => [f[0], sumaAp(x.H.filter(h => h.cpr === f[0]))]).filter(y => y[1]).map(y => y.join(' ')))}.`]];
  r.push(['tabla', [['CPR', 'Hechos', 'Infrac.', 'Operat.', 'Sin resp.', 'Alertas'], ...[...x.fil, ...(x.fil.length > 1 ? [['Total', ...[1, 2, 3, 4, 5, 6, 7].map(i => i === 6 && !x.conO ? null : tot(i))]] : [])].map(f => [f[0], `${f[1]} (${f[2]})`, `${f[3]} (${f[4]})`, ...f.slice(5).map(t)])]]);
  const d = [...x.del].sort((a, b) => b.fecha.localeCompare(a.fecha)), li = (tt, l, f, m = n) => { if (l.length) r.push(['h3', tt], ...l.slice(0, m).map(y => ['li', '- ' + f(y)]), ...(l.length > m ? [['nota', `Y ${l.length - m} más en la app.`]] : [])); };
  li('Hechos de la semana', d, h => `${fch(h.fecha).slice(0, 5)}, CPR ${h.cpr}: ${h.tipo}, ${[h.lugar, h.localidad].filter(Boolean).join(', ').slice(0, 85) || 'sin lugar'} (${pu(h)}).${h.esclarecido ? ' Esclarecido.' : ''}`);
  li('Hechos posiblemente relacionados', x.gr, g => `${tituloG(g)}, CPR ${g.cprs.join(', ')}${g.ras.length ? ': ' + g.ras.join(', ') : ''} (${g.hs.slice(0, 4).map(pu).join(', ')}).`, Math.ceil(n / 2));
  li('Alertas de prioridad alta', contar(x.alt, y => `${TEMAS_C[y.t]}, CPR ${y.cpr}`), ([k, c]) => `${k}: ${c}.`, Math.ceil(n / 2)); li('Noticias de tema rural sin un parte parecido', x.prensa, y => `CPR ${y.c}: ${y.n.t.slice(0, 95)} (${y.n.m || 'sin medio'}).`, Math.ceil(n / 2));
  if (x.actual && (x.ag.length || x.prox)) { r.push(['h3', 'Próximos 7 días']); if (x.prox) r.push(['li', `- ${x.prox} ${x.prox === 1 ? 'operativo programado' : 'operativos programados'} en las órdenes leídas.`]); r.push(...x.ag.slice(0, 3).map(e => ['li', `- ${fch(e.f).slice(0, 5)}: ${e.tit || 'Evento'}.`])); }
  r.push(['nota', `Entre paréntesis, la semana anterior. Cuenta lo que llegó a la casilla hasta hoy: los partes de los últimos días pueden faltar. Operativos: los informados en planillas. Sin responder: órdenes de los últimos 30 días.${x.fallo.length ? ` No se pudieron consultar noticias de ${x.fallo.join(', ')}.` : ''}`]); return r;
}
async function pdfSemana(x, sub) { let b; for (let n = 9; n > 1; n--) { b = await pdfBlob('Resumen semanal', sub, bloquesSemana(x, n)); if (/\/Count 1>>/.test(await b.text())) break; } return b; }
async function vistaSemana(ver, C) {
  const M = S.ctl; M.sem = M.sem || 'ult'; const x = await armarSemana(M.sem, ver, C), sub = `${M.c ? 'CPR ' + M.c : 'Todos los CPR'}, del ${fch(x.a)} al ${fch(x.b)}`, dom = [], ul = () => { const u = dom[dom.length - 1]; if (u && u.matches('ul')) return u; const v = el('ul', { style: 'padding-left:20px;margin:6px 0' }); dom.push(v); return v; };
  for (const [t, v] of bloquesSemana(x, 9)) t === 'li' ? ul().append(el('li', { style: 'margin:4px 0' }, v.replace(/^- /, ''))) : dom.push(t === 'tabla' ? el('div.ancha', {}, el('table.hfr', {}, v.map((f, i) => el('tr', {}, f.map((c, j) => el((i ? 'td' : 'th') + (j ? '.nn' : ''), {}, c)))))) : t === 'h3' ? el('h3', {}, v) : el(t === 'nota' ? 'p.sub' : 'p', {}, v));
  return [el('div.linea.mfil', { style: 'margin:10px 0' }, el('select', { 'aria-label': 'Semana', onchange: e => { M.sem = e.target.value; verControl(false); } }, opciones(semanas().map(s => [s[0], s[1]]), M.sem)), el('button.btn.p', { onclick: intentar(async () => guardarArchivo(await pdfSemana(x, sub), nombrePdf('Resumen semanal'))) }, 'PDF')), el('section.caja.seccion', {}, el('h2', {}, 'Resumen semanal'), el('p.sub', {}, sub), dom)];
}
EXTRA_MAS.push(['Resumen semanal', 'Una página para compartir', 'M6 3h9l4 4v14H6zM9 11h7M9 14h7M9 17h4', () => { if (!gestiona()) return avisar('Disponible para la ' + PROPIA_M + '.'); S.ctl.v = 'semana'; ir('control'); }]);
