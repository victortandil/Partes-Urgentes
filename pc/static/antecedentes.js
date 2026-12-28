'use strict';
// Quien ya tiene antecedentes y fue identificado, infraccionado o visto cerca del hecho en los días previos.
// Antecedente: el que se cargó a mano con su constancia, el que dice el texto de un parte, figurar como imputado en un delito, o caza e ingreso a campos.
const DIAS_P = 15, KM_P = 25, RX_CAZA = /\bCAZA\b|\bCAZADOR|\bCAZANDO|\bCACERIA|\bGALGO|ANIMALES SILVESTRES/, RX_INGRESO = /INVASION DE (?:PROPIEDAD|CAMPO|PREDIO)|VIOLACION DE DOMICILIO|USURPACION|INGRES\w*[^.\n]{0,50}\b(?:SIN (?:LA )?(?:DEBIDA )?(?:AUTORIZACION|PERMISO|CONSENTIMIENTO)|ILEGAL|NO AUTORIZAD)|MERODE/, RX_VISTO = /MEROD|\bVISTO|VIERON|OBSERV|AVIST|CIRCULA|DESPLAZ|RONDA/;
let ANTE = null, ANTE_F = '{}'; const claveA = k => 'A|' + k;
async function traerAnte() { const [, f] = await Promise.all([traerPersonas(), api('fichas')]); ANTE_F = JSON.stringify(Object.fromEntries(Object.entries(f).filter(([k]) => k.startsWith('A|')))); return ante(); }
const porCaza = h => { const t = mayus([h.tipo, h.extracto, h.calificacion, h.modalidad, contrav(h) ? h.sintesis : ''].filter(Boolean).join('. ')); return RX_CAZA.test(t) ? 'caza' : RX_INGRESO.test(t) ? 'ingreso a campos' : ''; };
// "posee antecedentes" cerca del nombre; no vale si dice que no los tiene
function diceAnte(h, nk, solo) {
  const t = mayus(textoH(h)), w = nk.split(' ').filter(x => x.length > 2), i = solo ? 0 : w.length ? t.indexOf(w[0]) : -1; if (i < 0) return false; const z = solo ? t : t.slice(i, i + 350);
  return /\b(?:POSEE|REGISTRA|TIENE|CON|CUENTA CON|FRONDOSOS?|VARIOS|NUMEROSOS)\s+(?:[A-Z]+\s+){0,3}?ANTECEDENTES\b/.test(z) && !/\b(?:NO|SIN|CARECE)\s+(?:[A-Z]+\s+){0,3}?ANTECEDENTES\b/.test(z);
}
function ante() {
  if (!PERS) return null; if (ANTE && ANTE.de === S.hechos && ANTE.p === PERS && ANTE.f === ANTE_F) return ANTE; const F = JSON.parse(ANTE_F), H = new Map(S.hechos.map(h => [h.id, h])), G = new Map(), nomDni = new Map();
  for (const p of menciones()) if (/^\d+$/.test(p.k)) { const n = nombreK(p.nombre); if (n.split(' ').length > 1) nomDni.set(n, nomDni.has(n) && nomDni.get(n) !== p.k ? '' : p.k); }
  for (const p of menciones()) { const h = H.get(p.hecho_id); if (!h) continue; const k = nomDni.get(p.k) || p.k, g = G.get(k) || { k, n: '', ap: new Map(), mal: new Set() }; G.set(k, g); if ((p.nombre || '').length > g.n.length) g.n = p.nombre; if (['Víctima', 'Denunciante', 'Testigo'].includes(p.rol)) g.mal.add(h.id); else g.ap.set(h.id, { h, rol: p.rol, nom: k !== p.k || !/^\d+$/.test(k) }); }
  const imps = new Map(); for (const g of G.values()) for (const [id, a] of g.ap) if (a.rol === 'Imputado') imps.set(id, (imps.get(id) || 0) + 1);
  const m = new Map(); for (const g of G.values()) {
    let mano = null; try { mano = JSON.parse((F[claveA(g.k)] || {}).campo || 'null'); } catch { mano = null; } if (mano && mano.no) continue; const c = []; if (mano && mano.si) c.push({ t: 'Cargado a mano: ' + (mano.fuente || 'sin constancia') });
    for (const a of g.ap.values()) { const z = porCaza(a.h); if (a.rol === 'Imputado' && esDelito(a.h)) c.push({ t: `Imputado en ${a.h.tipo.toLowerCase()}, ${pu(a.h)}`, h: a.h }); else if (a.rol === 'Imputado' && z) c.push({ t: `Antecedente por ${z}, ${pu(a.h)}`, h: a.h }); if (diceAnte(a.h, nombreK(g.n), imps.get(a.h.id) === 1)) c.push({ t: `Tiene antecedentes según el ${pu(a.h)}`, h: a.h }); }
    if (c.length) m.set(g.k, { ...g, c });
  }
  // también cuenta si el relato lo nombra aunque no figure entre las personas
  const T = S.hechos.map(h => [h, mayus(textoH(h)).replace(/(\d)[.,](?=\d{3})/g, '$1')]); const NP_ = new Map(); for (const p of menciones()) nombreK(p.nombre).split(' ').slice(1).forEach(x => NP_.set(x, (NP_.get(x) || new Set()).add(p.k)));
  const PAL = new Map(), DIG = new Map(), mete = (m, k, i) => { const l = m.get(k); if (!l) m.set(k, [i]); else if (l[l.length - 1] !== i) l.push(i); }; T.forEach(([, t], i) => { for (const x of t.match(/\w+/g) || []) mete(PAL, x, i); for (const x of t.match(/\d+/g) || []) mete(DIG, x, i); }); // índice de palabras: no hace falta recorrer todos los partes por cada persona
  // alcanza con apellido y primer nombre; si lo primero parece un nombre de pila, hacen falta los tres
  for (const g of m.values()) { const w = nombreK(g.n).split(' ').filter(x => x.length > 2), pila_ = w.length > 2 && [...(NP_.get(w[0]) || [])].some(k => k !== g.k), rx = w.length < 2 ? null : pila_ ? new RegExp(`\\b${w[0]}\\W{1,3}${w[1]}\\W{1,3}${w[2]}\\b|\\b${w[2]}\\W{1,3}${w[0]}\\W{1,3}${w[1]}\\b`) : new RegExp(`\\b${w[0]}\\W{1,3}${w[1]}\\b|\\b${w[1]}\\b(?:\\W{1,3}${w[2] || w[1]})?\\W{1,3}${w[0]}\\b`), dn = /^\d+$/.test(g.k) ? new RegExp(`(?<!\\d)${g.k}(?!\\d)`) : null;
    for (const [h, t] of [...new Set([...(rx && PAL.get(w[0]) || []), ...(dn && DIG.get(g.k) || [])])].sort((a, b) => a - b).map(i => T[i])) if (!g.ap.has(h.id) && !g.mal.has(h.id)) { const d = dn && t.includes(g.k) && dn.test(t), i = rx && t.includes(w[0]) ? t.search(rx) : -1; if (d || i >= 0) g.ap.set(h.id, { h, rol: '', nom: !d, visto: RX_VISTO.test(t.slice(Math.max(0, (i >= 0 ? i : t.search(dn)) - 160), (i >= 0 ? i : t.search(dn)) + 200)) }); } }
  ANTE = { de: S.hechos, p: PERS, f: ANTE_F, m, por: new Map() }; return ANTE;
}
const cuandoH = h => +dia(h.fecha) + (/^\d\d?:\d\d/.test(h.hora || '') ? (+h.hora.split(':')[0] * 60 + +h.hora.split(':')[1].slice(0, 2)) * 6e4 : 0);
const mismaZona = (a, b) => { if (a.lat !== null && b.lat !== null) { const d = km([a.lat, a.lon], [b.lat, b.lon]); return d <= KM_P ? { d } : null; } const q = c => a[c] && mayus(a[c]) === mayus(b[c]); return q('partido') && (q('cuartel') || q('localidad')) ? { d: null } : null; };
// lo que hubo antes de un hecho
function previosA(h) {
  const A = ante(); if (!A || !h || !h.fecha || !esDelito(h)) return []; if (A.por.has(h.id)) return A.por.get(h.id); const rep = kH(h), r = [];
  if (!A.dias) { A.dias = new Map(); for (const g of A.m.values()) for (const a of g.ap.values()) if (a.h.fecha) { const l = A.dias.get(a.h.fecha) || []; if (!l.length) A.dias.set(a.h.fecha, l); l.push([g, a]); } } // por día, para mirar solo los que cuentan
  const d0 = dia(h.fecha), cerca = []; for (let i = 0; i <= DIAS_P; i++) { const l = A.dias.get(iso(mas(d0, -i))); if (l) cerca.push(...l); }
  for (const [g, a] of cerca) { const x = a.h; if (x.id === h.id || !x.fecha || kH(x) === rep) continue; const n = Math.round((dia(h.fecha) - dia(x.fecha)) / D1); if (n < 0 || n > DIAS_P || n === 0 && !(/^\d/.test(h.hora || '') && /^\d/.test(x.hora || '') && cuandoH(x) < cuandoH(h))) continue; const z = mismaZona(h, x); if (!z) continue;
    const c = g.c.filter(y => !y.h || y.h.id !== h.id); if (!c.length) continue; r.push({ g, x, n, d: z.d, c, nom: a.nom, propio: g.ap.has(h.id) && g.ap.get(h.id).rol === 'Imputado', q: contrav(x) ? a.rol ? 'se le labró una infracción' : a.visto ? 'fue visto, según una infracción' : 'aparece nombrado en una infracción' : a.rol === 'Imputado' ? esDelito(x) ? 'fue imputado en otro hecho' : 'fue identificado' : a.visto ? 'fue visto, según el parte' : 'aparece nombrado en el parte' }); }
  r.sort((a, b) => b.propio - a.propio || a.n - b.n || (a.d ?? 99) - (b.d ?? 99)); A.por.set(h.id, r); return r;
}
const cuantoAntes = n => n === 0 ? 'el mismo día, antes del hecho' : n === 1 ? 'el día anterior' : `${n} días antes`, distT = d => d === null ? 'en la misma zona' : d < 1 ? 'a menos de 1 km' : `a ${Math.round(d)} km`;
const textoPrev = p => `${p.g.n || 'DNI ' + p.g.k} ${p.q} ${cuantoAntes(p.n)}, ${distT(p.d)}`;
const NOTA_P = 'Es un dato para prevenir o investigar: haber estado en la zona no prueba que haya participado.';
const renPrev = p => renglon(textoPrev(p), `${pu(p.x)}, ${fch(p.x.fecha)}${p.x.hora ? ' ' + p.x.hora : ''}. ${p.x.tipo}${p.x.lugar ? ', ' + p.x.lugar : ''}. ${unico(p.c.map(c => c.t)).slice(0, 3).join('. ')}.${p.nom ? ' Coincide el nombre, sin DNI: puede ser un homónimo.' : ''}`, p.propio ? etR('Imputado acá', true) : null, () => ficha(p.x.id));
function bloquePrevios(h) { const l = previosA(h); return l.length ? el('div.ojo.previos', {}, el('b', {}, 'Con antecedentes, cerca y en los días previos'), l.slice(0, 8).map(renPrev), l.length > 8 ? el('p.sub', {}, `Y ${l.length - 8} más.`) : null, el('p.sub', { style: 'margin:8px 0 0' }, NOTA_P)) : null; }
function vistaPrevios(ver, lim) {
  const l = unaVez(S.hechos.filter(h => ver.includes(h.cpr) && h.fecha && h.fecha >= lim && esDelito(h))).map(h => ({ h, p: previosA(h) })).filter(x => x.p.length), G = new Map(); for (const x of l) for (const p of x.p) { const g = G.get(p.g.k) || { g: p.g, hs: new Set() }; g.hs.add(x.h); G.set(p.g.k, g); } const rep = [...G.values()].filter(x => x.hs.size > 1).sort((a, b) => b.hs.size - a.hs.size);
  return [rep.length ? cajaP('Se repiten antes de más de un hecho', rep.slice(0, 20).map(x => renglon(x.g.n || 'DNI ' + x.g.k, unico(x.g.c.map(c => c.t)).slice(0, 2).join('. '), `${x.hs.size} hechos`, () => informe('d', x.g.k)))) : null, cadaCpr(ver, c => { const m = l.filter(x => x.h.cpr === c).sort((a, b) => b.h.fecha.localeCompare(a.h.fecha)); return m.length ? m.slice(0, 40).map(x => el('div.vitem', {}, el('button.vin', { type: 'button', onclick: () => ficha(x.h.id) }, `${x.h.tipo}, ${pu(x.h)}, ${fch(x.h.fecha)}`), x.p.slice(0, 5).map(renPrev))) : el('p.sub', {}, 'Ninguno en este período.'); }), el('p.sub', {}, `Busca hasta ${DIAS_P} días antes y ${KM_P} km alrededor. Si falta la ubicación, compara partido y cuartel o localidad. ${NOTA_P} La app no consulta antecedentes penales: usa lo que dicen los partes y lo que se carga a mano en la ficha de cada persona.`)];
}
// en la ficha de la persona: de qué antes, y cargar o quitar el antecedente con su constancia
function bloqueAnte(k) {
  const A = ante(), g = A && A.m.get(k); if (!A) return null; const hs = g ? S.hechos.filter(h => esDelito(h) && previosA(h).some(p => p.g.k === k)) : [];
  return [g ? el('section.vsec', {}, el('h3', {}, 'Antecedentes'), unico(g.c.map(c => c.t)).map(t => { const c = g.c.find(x => x.t === t); return renglon(t, c.h ? fch(c.h.fecha) : '', null, c.h ? () => ficha(c.h.id) : null); })) : null, hs.length ? [secV('Estuvo cerca en los días previos a', unaVez(hs).map(h => parteV(h))), el('p.sub', {}, NOTA_P)] : null];
}
async function editarAnte(k, nombre) {
  let j = {}; try { j = JSON.parse(((await api('fichas'))[claveA(k)] || {}).campo || '{}') || {}; } catch { j = {}; } const est = el('select', {}, opciones([['', 'Según los partes'], ['si', 'Tiene antecedentes'], ['no', 'No tener en cuenta']], j.si ? 'si' : j.no ? 'no' : '')), fu = el('input', { value: j.fuente || '', maxlength: 300, placeholder: 'Por ejemplo: informe de antecedentes del 10/12' });
  ventana('Antecedentes', nombre || k, el('div', { style: 'display:grid;gap:12px' }, el('label.c', {}, 'Situación', est), el('label.c', {}, 'De dónde surge', fu), el('p.sub', { style: 'margin:0' }, '"No tener en cuenta" sirve si fue sobreseído, si es un homónimo o si no corresponde: deja de aparecer en los hechos.')), [el('button.btn.p', { onclick: intentar(async () => { if (est.value === 'si' && !fu.value.trim()) throw new Error('Falta indicar de dónde surge.'); await api('fichas', 'PUT', { clave: claveA(k), datos: { campo: est.value ? JSON.stringify({ [est.value]: 1, fuente: fu.value.trim(), f: iso(new Date()) }) : '', nota: '', telefono: '', lat: null, lon: null } }); await traerAnte(); CTL = null; $('dialog').close(); avisar('Guardado.'); informe('d', k); }) }, 'Guardar')]);
}
