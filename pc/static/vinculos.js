'use strict';
// Todo lo que tiene registro se puede tocar: personas, DNI, patentes, IPP, legajos, móviles, lugares y partes. Acá se reconocen y se arma lo vinculado.
// conserva el largo: las posiciones sirven para el texto original. Las letras con acento se resuelven una sola vez
const SIN_T = new Map(), sinT = c => { let b = SIN_T.get(c); if (b === undefined) { b = c.normalize('NFD')[0].toUpperCase(); if (b.length !== 1) b = c; SIN_T.set(c, b); } return b; }, mayus = s => (s || '').replace(/[a-z]+/g, x => x.toUpperCase()).replace(/[^\x00-\x7f]/g, sinT);
const soloNum = s => (s || '').replace(/\D/g, ''), nombreK = s => mayus(s).replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
// clave de una persona: el DNI y, si no hay, el nombre completo. Los menores y los anónimos no se vinculan
function personaK(p) { const d = soloNum(p.dni), n = nombreK(p.nombre); if (+p.edad && +p.edad < 18) return ''; return /^\d{6,9}$/.test(d) && !/^0+$/.test(d) ? d : n.length > 4 && n.includes(' ') && !ANON.test(n) ? n : ''; }
const ippK = s => { const m = /(\d{2})\s*-\s*(\d{2})\s*-\s*(\d{4,6})\s*-\s*(\d{2})/.exec(s || ''); return m ? `${m[1]}-${m[2]}-${m[3].padStart(6, '0')}-${m[4]}` : ''; };
const NO_PATENTE = /^(?:ART|LEY|RES|INC|DNI|LEG|CPR|NRO|DEC|EXP|SAN|DEL|POR|LAS|LOS|CON|UNA|UNO|KMS|HAS|RUT|TEL|CEL|CAL|PCI|COP|RAD|IPP|UFI|ORD|SUB|OFL|TTE|SGT|CAP|HOR|DIA|MES|FAX|INT|EST|LOT|HAB|CUE|CUI|CIE|DTE|DTA|RPA|MIL|ANO|MOD|TOT|CIR|SEC|SER)/;
// patentes: AB123CD y ABC123 sueltas; con espacios o de moto, solo si el texto dice dominio, patente o chapa
function* patentesEn(t) {
  const q = mayus(t), rx = /\b(?:([A-Z]{2}[ -]?\d{3}[ -]?[A-Z]{2})|([A-Z]\d{3}[A-Z]{3})|([A-Z]{3})(\d{3})|((?:DOMINIO|DOM|PATENTE|CHAPA(?:\s+PATENTE)?)(?:\s+COLOCAD[OA])?\s*[:.]?\s*(?:N[°ºRO.]*\s*)?["“]?)([A-Z]{3}[ -]?\d{3}|\d{3}[ -]?[A-Z]{3}|[A-Z]\d{3}[ -]?[A-Z]{3}))(?![A-Z0-9])/g;
  for (const m of q.matchAll(rx)) { if (m[3] && NO_PATENTE.test(m[3])) continue; if (m[1] && /^(?:AL|DE|EN|LA|EL|KM|RN|RP|NO|SE|YA) /.test(m[1])) continue; const v = m[6] || m[1] || m[2] || m[3] + m[4], i = m.index + (m[5] ? m[5].length : 0); yield { i, f: i + v.length, k: v.replace(/[^A-Z0-9]/g, '') }; }
}
const textoH = h => h._x || (h._x = [h.extracto, h.calificacion, h.sustraidos, h.secuestrados, h.sintesis, h.personal, h.confeccion, h.firma].filter(Boolean).join('\n'));
const patentesH = h => h._p || (h._p = [...new Set([...patentesEn(textoH(h))].map(x => x.k))]);
// texto corrido con todo lo reconocible convertido en enlaces. ps: personas de ese parte
function conVinculos(t, cpr, ps, per) {
  t = t || ''; const q = mayus(t), c = [], pon = (i, f, h) => { if (i >= 0 && f > i && !c.some(x => i < x.f && f > x.i)) c.push({ i, f, h }); }, cada = (rx, g, f) => { for (const m of q.matchAll(rx)) { const i = m.index + m[0].lastIndexOf(m[g]); f(i, i + m[g].length, m[g], m); } };
  for (const x of Citas.todas(q)) { const h = vin(x.t, x.id, t.slice(x.i, x.f)); if (x.t === 'l') h.classList.add('arti'); pon(x.i, x.f, h); }
  { let p = 0; for (const x of conLugares(t, cpr)) { const l = typeof x === 'string' ? x.length : x.textContent.length; if (typeof x !== 'string') pon(p, p + l, x); p += l; } }
  for (const x of guiasEn(t)) pon(x.i, x.f, vin('g', x.k, t.slice(x.i, x.f)));
  for (const x of domiciliosEn(t, cpr)) pon(x.i, x.f, enMapa(t.slice(x.i, x.f), x.q, x.c));
  cada(/\b(\d{2}\s?-\s?\d{2}\s?-\s?\d{4,6}\s?-\s?\d{2}(?:\/\d{2})?)/g, 1, (i, f, v) => pon(i, f, vin('i', ippK(v), t.slice(i, f))));
  for (const x of patentesEn(t)) pon(x.i, x.f, vin('v', x.k, t.slice(x.i, x.f)));
  cada(/\bLEG(?:AJO)?S?\b\.?\s*(?:N[°ºRO.]*)?\s*:?\s*(\d{2,3}[.,]?\d{3})\b/g, 1, (i, f, v) => pon(i, f, vin('p', soloNum(v), t.slice(i, f))));
  cada(/\bD\.?\s?N\.?\s?I\b\.?\s*(?:N[°ºRO.]*)?\s*:?\s*(\d{1,2}[.,]?\d{3}[.,]?\d{3})\b/g, 1, (i, f, v) => pon(i, f, vin('d', soloNum(v), t.slice(i, f))));
  cada(/(?:\bR\.?\s?O\b\.?|\bMOVIL(?:ES)?\b|\bORDEN\b)[^\d\n]{0,12}(\d{2}\.?\d{3})\b(?!\/)/g, 1, (i, f, v) => pon(i, f, vin('m', soloNum(v), t.slice(i, f))));
  for (const p of ps || []) { const k = personaK(p), n = mayus(p.nombre || '').trim(); if (k && n.length > 5) for (let i = q.indexOf(n); i >= 0; i = q.indexOf(n, i + n.length)) pon(i, i + n.length, vin('d', k, t.slice(i, i + n.length))); }
  for (const e of efectivos()) if (!e.dup && q.includes(e.a) && q.includes(e.b)) for (const m of q.matchAll(e.rx)) pon(m.index, m.index + m[0].length, vin('p', e.l, t.slice(m.index, m.index + m[0].length)));
  const ran = regla(rangosEn, t) || []; for (const x of ran) { const l = x.leg || regla(legNombre, x.w, cpr); if (l) pon(x.i, x.f, vin('p', l, t.slice(x.i, x.f))); else if (per) pon(x.i, x.f, vin('n', x.k + '|' + t.slice(x.i, x.f), t.slice(x.i, x.f))); }
  for (const x of c) if (x.h.dataset && (x.h.dataset.leg || per)) { const y = ran.find(r => r.i < x.f && x.i < r.f), k = x.h.dataset.leg && !/^(?:leg|\d)/i.test(x.h.textContent) && regla(deLeg, x.h.dataset.leg) || y && y.k; if (k && !x.h.querySelector('.ins')) x.h.prepend(insignia(k)); }
  c.sort((a, b) => a.i - b.i);
  { const ya = new Set(), v = c.filter(x => x.h.dataset && x.h.dataset.fn).map(x => [x.h, soloNum(x.h.dataset.leg)]); for (const [h, l] of [...v.filter(x => !/^(?:leg|\d)/i.test(x[0].textContent)), ...v.filter(x => /^(?:leg|\d)/i.test(x[0].textContent))]) { if (ya.has(l)) h.removeAttribute('data-fn'); else { ya.add(l); h.classList.add('vt'); } } } // la función, una vez por efectivo
  const r = []; let p = 0; for (const x of c) { r.push(t.slice(p, x.i), x.h); p = x.f; } r.push(t.slice(p)); return r;
}
// efectivos conocidos por las planillas, para reconocerlos por apellido y nombre
let EFE = null;
function efectivos() {
  if (!REC) return []; if (EFE && EFE.de === REC) return EFE; const m = new Map(), pon = (l, n, cpr) => { const w = nombreK(n).split(' ').filter(x => x.length > 2).slice(0, 2); if (l && w.length === 2 && !m.has(l)) m.set(l, { l, n, cpr, a: w[0], b: w[1], rx: new RegExp(`\\b${w[0]}\\b[^\\n,;:.]{0,22}\\b${w[1]}\\b|\\b${w[1]}\\b[^\\n,;:.]{0,22}\\b${w[0]}\\b`, 'g') }); };
  for (const x of [...REC.personal, ...REC.conducir, ...REC.licencia, ...REC.arma, ...REC.chaleco]) pon(x.legajo, x.nombre, x.cpr); for (const p of PLAN || []) for (const v of p.moviles) for (const c of [...v.choferes, ...v.antes]) pon(c.legajo, c.nombre, p.cpr);
  EFE = [...m.values()]; EFE.de = REC; { const c = new Map(); for (const e of EFE) { const k = [e.a, e.b].sort().join(' '); c.set(k, (c.get(k) || new Set()).add(legC(e.l))); } for (const e of EFE) e.dup = c.get([e.a, e.b].sort().join(' ')).size > 1; } return EFE; // dos personas con el mismo apellido y primer nombre: no se adivina cuál es
}
async function precargar() { try { await Promise.all([traerRecursos(), traerPersonas()]); } catch (e) { console.warn(e); } }
const menciones = () => PERS && PERS.todas || [];

// ---------------------------------------------------------------- piezas de los informes
const parV = (a, b) => b === null || b === undefined || b === '' || Array.isArray(b) && !b.length ? [] : [el('dt', {}, a), el('dd', {}, b)];
const unirV = l => l.flatMap((x, i) => i ? [', ', x] : [x]);
// lista con título y cantidad; las largas se abren con un botón
function secV(t, l, max = 6) {
  if (!l.length) return null; const caja = el('div', {}, l.slice(0, max)), mas = l.length > max ? el('button.btn', { type: 'button', style: 'margin-top:8px', onclick: () => { caja.append(...l.slice(max)); mas.remove(); } }, `Ver los ${l.length}`) : null;
  return el('section.vsec', {}, t ? el('h3', {}, t, el('span.et', {}, String(l.length))) : null, caja, mas);
}
const parteV = (h, extra) => conIcono(h, renglon(`${h.tipo}, ${pu(h)}`, [`${fch(h.fecha)}${h.hora ? ' ' + h.hora : ''}`, h.lugar, h.partido || h.localidad, h.cpr && 'CPR ' + h.cpr, extra, gestiona() && casillaT(origenH(h.id))].filter(Boolean).join(', '), null, () => ficha(h.id)));
const conIcono = (h, r) => { r.prepend(icoH(h, '.chi')); const de = distEnc(h); for (const x of [distDel(h), de, distQ(h)]) if (x) (r.querySelector('span:not([class])') || r).append(x); return r; };
function partesV(l, extra = () => '') { l = [...new Set(l)].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')); return [['D', 'Hechos (delitos)'], ['I', 'Infracciones'], ['O', 'Otras intervenciones']].map(([c, t]) => secV(t, l.filter(h => clase(h) === c).map(h => parteV(h, extra(h))))); }
function personasV(hs, menos, t = 'Personas en esos partes') { const s = new Set(hs.map(h => h.id)), m = new Map(); for (const p of menciones()) if (s.has(p.hecho_id) && p.k !== menos) { const x = m.get(p.k) || { p, r: new Set(), n: new Set() }; x.r.add(p.rol); x.n.add(p.hecho_id); m.set(p.k, x); } return secV(t, [...m.values()].sort((a, b) => b.n.size - a.n.size).map(x => renglon(x.p.nombre || 'DNI ' + x.p.dni, [[...x.r].join(' y '), x.p.dni && 'DNI ' + x.p.dni, x.n.size > 1 && `${x.n.size} partes en común`].filter(Boolean).join(', '), null, () => informe('d', x.p.k)))); }
const patentesV = (hs, menos) => { const m = new Map(); for (const h of hs) for (const k of patentesH(h)) if (k !== menos) m.set(k, (m.get(k) || 0) + 1); return secV('Patentes nombradas en esos partes', [...m].map(([k, n]) => renglon(k, `${n} ${n === 1 ? 'parte' : 'partes'}`, null, () => informe('v', k)))); };
const ippsV = (hs, menos) => { const m = new Map(); for (const h of hs) { const k = ippK(h.ipp); if (k && k !== menos) m.set(k, [...(m.get(k) || []), h]); } return secV('IPP', [...m].map(([k, l]) => renglon(k, unico(l.map(h => h.tipo)).join(', '), null, () => informe('i', k)))); };
const unico = l => [...new Set(l.filter(Boolean))];
const radiosV = f => secV('Radiogramas', (REC ? REC.radios : []).filter(f).map(r => renglon([r.tipo, r.nro ? 'N° ' + r.nro : ''].filter(Boolean).join(' '), `${fch(r.fecha)}. ${r.cuerpo.replace(/\s+/g, ' ').slice(0, 110)}`, null, () => verRadio(r))));
const PIE_V = 'Se arma con los partes, planillas y radiogramas cargados.';
const resumenV = l => { const n = c => l.filter(h => clase(h) === c).length; return [`${l.length} ${l.length === 1 ? 'parte' : 'partes'}`, n('D') && nombrar(n('D'), 'D'), n('I') && nombrar(n('I'), 'I'), n('O') && nombrar(n('O'), 'O')].filter(Boolean).join(', '); };

// ---------------------------------------------------------------- informes nuevos: persona, patente e IPP
const hechosDe = ids => S.hechos.filter(h => ids.has(h.id));
function informePersona(k) {
  const esDni = /^\d+$/.test(k); let ps = menciones().filter(p => p.k === k); const nombre = ps.map(p => p.nombre || '').sort((a, b) => b.length - a.length)[0] || '', nk = nombreK(nombre), sueltas = nk.includes(' ') ? menciones().filter(p => p.k !== k && nombreK(p.nombre) === nk && (!esDni || !/^\d+$/.test(p.k))) : [];
  const enTexto = esDni ? S.hechos.filter(h => new RegExp(`(?<!\\d)${k}(?!\\d)`).test(textoH(h).replace(/(\d)[.,](?=\d{3})/g, '$1'))) : [], tod = [...ps, ...sueltas], hs = unico([...hechosDe(new Set(tod.map(p => p.hecho_id))), ...enTexto]);
  if (!hs.length) { CLAVE_V = ''; return avisar('No hay más datos de esa persona.'); }
  const reg = PERS && [...PERS.v, ...PERS.i].find(x => x.k === k), u = c => unico(tod.map(p => p[c])), rol = h => unico(tod.filter(p => p.hecho_id === h.id).map(p => p.rol)).join(' y ') || 'nombrada en el texto', tel = unico([...(reg ? reg.tels : []), ...u('telefono')].map(t => t.trim())), tk = new Set(tel.map(t => soloNum(t).slice(-8)).filter(t => t.length > 6)), comparte = [...new Map(menciones().filter(p => p.k !== k && !sueltas.includes(p) && tk.has(soloNum(p.telefono).slice(-8))).map(p => [p.k, p])).values()], imp = tod.some(p => p.rol === 'Imputado');
  ventana(nombre || 'DNI ' + k, [esDni ? 'DNI ' + k : '', resumenV(hs)].filter(Boolean).join('. '), [
    el('dl', {}, parV('Figura como', unico(tod.map(p => p.rol)).join(', ')), parV('Apodo', u('apodo').join(', ')), parV('Teléfono', tel.flatMap(t => telefonos(t, hs[0].cpr))), parV('Domicilio', unirV(unico(tod.map(p => [p.domicilio, p.localidad].filter(Boolean).join(', '))).slice(0, 4).map(d => enMapa(d, d, '')))), parV('Nacimiento', u('nacimiento').map(fch).join(', ')), parV('Edad informada', u('edad').length ? u('edad').join(', ') + ' años' : ''), parV('Nacionalidad', u('nacionalidad').join(', ')), parV('Ocupación', u('ocupacion').join(', ')), parV('Campo', reg && reg.campo), parV('Observaciones', reg && reg.f.nota)),
    imp ? el('p.sub', {}, 'Figurar como imputado o infractor en un parte no implica condena.') : null, regla(bloqueAnte, k), regla(bloqueRed, k), partesV(hs, rol), ippsV(hs), patentesV(hs), personasV(hs, k), secV('Comparten el teléfono', comparte.map(p => renglon(p.nombre || 'DNI ' + p.dni, p.telefono, null, () => informe('d', p.k)))), radiosV(r => { const t = mayus(r.cuerpo); return esDni && t.replace(/(\d)\.(?=\d{3})/g, '$1').includes(k) || nk.includes(' ') && t.includes(nk); }),
    el('p.sub', {}, PIE_V + (sueltas.length || !esDni ? ' Algunos vínculos son por nombre, sin DNI: puede haber homónimos.' : ''))], [...pieInf(), reg ? el('button.btn', { onclick: () => persona(reg) }, 'Contacto y ubicación') : null, gestiona() ? el('button.btn', { onclick: intentar(() => editarAnte(k, nombre)) }, 'Antecedentes') : null]);
}
function informePatente(k) {
  const hs = S.hechos.filter(h => patentesH(h).includes(k)), lim = s => mayus(s).replace(/[^A-Z0-9]/g, ''), mv = REC && REC.movil.find(x => lim(x.dominio) === k), donde = h => { if (esDelito(h)) for (const [c, t] of [['sustraidos', 'sustraído'], ['secuestrados', 'secuestrado']]) if ([...patentesEn(h[c])].some(x => x.k === k)) return t; return ''; }, cerca = hs.map(h => { const t = textoH(h), x = [...patentesEn(t)].find(y => y.k === k); return x ? t.slice(Math.max(0, x.i - 90), x.f + 30).replace(/\s+/g, ' ').trim() : ''; }).filter(Boolean)[0];
  const pa = REC && (REC.auto || []).find(x => lim(x.dominio) === k);
  if (!hs.length && !mv && !pa) { CLAVE_V = ''; return avisar('No hay más datos de esa patente.'); }
  ventana('Patente ' + k, hs.length ? resumenV(hs) : mv ? 'Móvil policial' : 'Vehículo particular', [el('dl', {}, parV('Tipo de patente', regla(textoPat, k)), parV('Vehículo particular de', pa && vin('p', pa.legajo, `${pa.nombre}, ${[pa.marca, pa.modelo, pa.anio].filter(Boolean).join(' ')}`)), parV('Móvil policial', mv && vin('m', mv.ro, `${roTxt(mv.ro)}, ${[mv.marca, mv.modelo].filter(Boolean).join(' ')}`)), parV('En el parte dice', cerca && `...${cerca}...`)), regla(() => { for (const h of hs) { const b = bloqueFichaV(h, k); if (b) return b; } const x = mv || pa; return x ? bloqueFichaV(null, k, fichaTexto([x.marca, x.modelo].join(' '))) : null; }), mv || pa ? null : regla(consultasV, { pat: k }), partesV(hs, donde), ippsV(hs), personasV(hs), patentesV(hs, k), radiosV(r => [...patentesEn(r.cuerpo)].some(x => x.k === k)), el('p.sub', {}, PIE_V + ' Estar en el mismo parte no significa que el vehículo sea de esa persona.')], [...pieInf()]);
}
function informeIpp(k) {
  const hs = S.hechos.filter(h => ippK(h.ipp) === k || textoH(h).replace(/\s/g, '').includes(k)); if (!hs.length) { CLAVE_V = ''; return avisar('No hay más datos de esa IPP.'); }
  const u = c => unico(hs.map(h => h[c])).join('; '); ventana('IPP ' + k, resumenV(hs), [el('dl', {}, parV('Calificación', u('calificacion') || u('extracto')), parV('Fiscalía', u('fiscalia')), parV('Juzgado', u('juzgado')), parV('Esclarecido', u('esclarecido'))), partesV(hs), personasV(hs, '', 'Personas'), patentesV(hs), radiosV(r => r.cuerpo.replace(/\s/g, '').includes(k)), el('p.sub', {}, PIE_V)], [...pieInf(), botonS('i', k, 'IPP ' + k, unico(hs.map(h => pu(h))).join(', '))]);
}
// lo que se muestra al pie de cada parte
function vinculadoCon(h, ps) {
  const otros = S.hechos.filter(x => x.id !== h.id), ipp = ippK(h.ipp), r = [], usados = new Set(), pon = (t, l, extra) => { l = l.filter(x => !usados.has(x)); l.forEach(x => usados.add(x)); if (l.length) r.push(secV(t, l.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')).map(x => parteV(x, extra && extra(x))))); };
  if (ipp) pon('Partes con la misma IPP', otros.filter(x => ippK(x.ipp) === ipp));
  const ks = new Map(ps.map(p => [personaK(p), p.nombre]).filter(x => x[0])), m = new Map(); for (const p of menciones()) if (ks.has(p.k) && p.hecho_id !== h.id) m.set(p.hecho_id, unico([...(m.get(p.hecho_id) || []), ks.get(p.k) || p.nombre])); pon('Partes con las mismas personas', otros.filter(x => m.has(x.id)), x => m.get(x.id).join(', '));
  const pt = patentesH(h); if (pt.length) pon('Partes con la misma patente', otros.filter(x => patentesH(x).some(k => pt.includes(k))), x => patentesH(x).filter(k => pt.includes(k)).join(', '));
  if (h.lat !== null) { const rep = repetidas(), aca = [h.lat, h.lon]; if (!rep.has(h.lat + '|' + h.lon)) pon('Partes a menos de 2 km, últimos 12 meses', otros.filter(x => x.lat !== null && !rep.has(x.lat + '|' + x.lon) && x.fecha >= iso(mas(new Date(), -365)) && km(aca, [x.lat, x.lon]) < 2), x => { const d = km(aca, [x.lat, x.lon]); return d < .1 ? 'en el mismo lugar' : `a ${d.toFixed(1).replace('.', ',')} km`; }); }
  const pa = parecidosA(h.id), mp = new Map(pa.map(x => [x.h, x.mot])); pon('Hechos parecidos, posiblemente relacionados', pa.map(x => x.h), x => 'coincide: ' + mp.get(x).join(', '));
  const ro = new Set(), t = mayus(textoH(h)); for (const x of t.matchAll(/(?:\bR\.?\s?O\b\.?|\bMOVIL(?:ES)?\b|\bORDEN\b)[^\d\n]{0,12}(\d{2}\.?\d{3})\b(?!\/)/g)) ro.add(soloNum(x[1])); const le = new Map(); for (const x of t.matchAll(/\bLEG(?:AJO)?S?\b\.?\s*(?:N[°ºRO.]*)?\s*:?\s*(\d{2,3}[.,]?\d{3})\b/g)) le.set(soloNum(x[1]), ''); for (const y of regla(rangosEn, textoH(h)) || []) { const l = y.leg || regla(legNombre, y.w, h.cpr), g = l && (GENTE || []).find(z => legC(z.l) === l); if (l && ![...le.keys()].some(z => legC(z) === l)) le.set(l, g ? g.n : ''); } for (const e of efectivos()) if (le.has(e.l) || !e.dup && t.includes(e.a) && t.includes(e.b) && t.search(e.rx) >= 0) le.set(e.l, e.n);
  r.push(secV('Efectivos y móviles que intervinieron', [...[...le].map(([l, n]) => renglon(n || legT(l), n ? legT(l) : '', null, () => informe('p', l))), ...[...ro].map(x => renglon(roTxt(x), 'Móvil', null, () => informe('m', x)))]), patentesV([h]));
  return r.filter(Boolean);
}
