'use strict';
// Los partes se escriben abreviados: qué quiere decir cada sigla, y los efectivos reconocidos por la jerarquía escrita delante del nombre
const SIGLAS = { ddo: 'domiciliado', dda: 'domiciliada', cca: 'comunica', arg: 'argentino', inst: 'instruido', emp: 'empleado', empl: 'empleado', solt: 'soltero', masc: 'masculino', fem: 'femenino', ctel: 'cuartel', cno: 'camino', dom: 'dominio o domicilio', amp: 'ampliación', ampl: 'ampliación', pdo: 'partido', loc: 'localidad', juzg: 'juzgado', vto: 'vencimiento', venc: 'vencido', veh: 'vehículo', dcia: 'denuncia', dcte: 'denunciante', secc: 'sección', jur: 'jurisdicción', prop: 'propietario', resp: 'responsable', depto: 'departamento', actuac: 'actuaciones', cert: 'certificado', desinf: 'desinfección', habil: 'habilitación', lic: 'licencia', acopl: 'acoplado', ident: 'identificado', proc: 'procedimiento', nac: 'nacional o nacido', prov: 'provincial o provincia', com: 'comunica', dut: 'documento único de traslado', gut: 'guía única de traslado', dte: 'documento de tránsito electrónico', scio: 'servicio', mdc: 'marco de comunicación' };
delete SIGLAS.com; delete SIGLAS.mdc; delete SIGLAS.proc;
function siglasEn(t) { const r = new Map(); for (const m of (t || '').matchAll(/(?<![\p{L}\d.@/])(\p{L}{3,6})(?![\p{L}\d@])/gu)) { const k = m[1].toLowerCase(); if (Object.hasOwn(SIGLAS, k)) r.set(k, SIGLAS[k]); } return [...r]; }
const notaSiglas = t => { const l = siglasEn(t); return l.length ? el('p.sub', {}, 'Abreviaturas: ' + l.map(([k, v]) => `${k}, ${v}`).join('; ') + '.') : null; };
// el mismo texto en mayúsculas con las abreviaturas que importan para saber qué falta se cometió
const LARGAS = [['CERT', 'CERTIFICADO'], ['DESINF', 'DESINFECCION'], ['HABIL', 'HABILITACION'], ['SANIT', 'SANITARIA'], ['VENC', 'VENCIDO'], ['VTO', 'VENCIMIENTO'], ['LIC', 'LICENCIA'], ['COND', 'CONDUCIR'], ['ACOPL', 'ACOPLADO'], ['REGL', 'REGLAMENTARIAS'], ['ANIM', 'ANIMALES'], ['VAC', 'VACUNOS'], ['TRANSP', 'TRANSPORTE'], ['VEH', 'VEHICULO'], ['AUT', 'AUTORIZACION'], ['PROP', 'PROPIETARIO']], LARGA_M = new Map(LARGAS), RX_LARGA = new RegExp(`\\b(${LARGAS.map(x => x[0]).join('|')})\\b\\.?(?=\\s|,|;|$)`, 'g');
const largo = q => q.replace(/\b(V|R|D)\.\s?(T|N)\.\s?(V|O|I)\b\.?(?=\s*(?:[,;:)]|\S))/g, (x, a, b, c) => /^(?:VTV|RTO|DNI)$/.test(a + b + c) ? a + b + c : x).replace(RX_LARGA, (_, k) => LARGA_M.get(k));
// ---------------------------------------------------------------- jerarquía y nombre
const NO_NOM = new Set('DE DEL LA LAS LOS EL EN Y E A AL CON POR QUE QUIEN SR SRA DR DRA JEFE JEFA CARGO CPR RO MOVIL ORDEN NRO SERVICIO GUARDIA ACTUANTE INTERVINIENTE INSTRUCTOR SECRETARIO ENCARGADO ENCARGADA NUMERARIO DESTINO TURNO OFICINA CHOFER ACOMPANANTE FIRMA FIRMADO FDO SELLO TITULAR INTERINO COMANDO PATRULLA RURAL SUPERINTENDENCIA COORDINADOR SUBCOORDINADOR DNI LEGAJO LEG CUARTO OPERATIVO'.split(' '));
// cada rango seguido de un nombre: { i, f, k (jerarquía), w (palabras del nombre) }
function rangosEn(t) {
  const q = mayus(t || ''), W = [...q.matchAll(/[A-Z0-9]+/g)].map(m => ({ s: m[0], i: m.index, f: m.index + m[0].length })), pega = (a, b) => /^[ \t.°º\-]{0,4}$/.test(q.slice(a.f, b.i)), r = [];
  for (let n = 0; n < W.length; n++) {
    let k = '', z = 0; for (let c = 5; c > 0 && !k; c--) { const s = W.slice(n, n + c); if (s.length < c || s.some((w, j) => j && !pega(s[j - 1], w))) continue; k = jerK(s.map(w => w.s).join(' ')); if (k) z = n + c; } if (!k) continue;
    let j = z; while (j < W.length && j < z + 9 && (/^(?:LEG|LEGAJO|LEGAJOS|LP|N|NRO|RO|EG|E|G|C|D|O|CDO|COMANDO|GENERAL|ESC)$/.test(W[j].s) || /^\d+$/.test(W[j].s)) && /^[^\n;,]{0,5}$/.test(q.slice(W[j - 1].f, W[j].i))) j++;
    const w = []; for (; j < W.length && w.length < 4; j++) { const x = W[j], sep = w.length || j > z ? q.slice(W[j - 1].f, x.i) : q.slice(W[z - 1].f, x.i); if (!/^[A-Z]{2,}$/.test(x.s) || NO_NOM.has(x.s) || GRADOS_N.has(x.s) || jerK(x.s)) break; if (w.length ? !(/^[ \t]{1,3}$/.test(sep) || w.length === 1 && /^,[ \t]?$/.test(sep)) : !/^[ \t.:()\-°º]{1,5}$/.test(sep)) break; w.push(x); }
    if (w.filter(x => x.s.length > 2).length > 1) { const m = /(?<![\d.,])(\d{2,3})[.,]?(\d{3})(?![.,]?\d)/.exec(q.slice(W[z - 1].f, w[0].i)); r.push({ i: w[0].i, f: w[w.length - 1].f, k, w: w.map(x => x.s), leg: m ? m[1] + m[2] : '' }); } n = z - 1;
  } return r;
}
const casiN = (a, b) => { if (a === b) return true; if (a.length < 6 || Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; const x = a.slice(i), y = b.slice(i); return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1); };
// el efectivo de las planillas que corresponde a ese nombre: mismo apellido y al menos otro nombre igual. Si hay dos posibles no se elige ninguno
function legNombre(w, cpr) {
  const L = new Map(); for (const g of GENTE || []) for (const n of [g.n, ...(g.nombres || [])]) L.set(g.l + '|' + n, { l: legC(g.l), n, cpr: g.cpr }); for (const e of efectivos()) L.set(e.l + '|' + e.n, { l: legC(e.l), n: e.n, cpr: e.cpr });
  const m = new Map(); for (const e of L.values()) { const p = nombreK(e.n).split(' ').filter(x => x.length > 2); if (p.length < 2 || !w.some(x => casiN(x, p[0])) || w.filter(x => x.length > 2 && p.some(y => casiN(x, y))).length < 2) continue; const v = w.filter(x => p.some(y => casiN(x, y))).length + (e.cpr === cpr ? .5 : 0); if (v > (m.get(e.l) || 0)) m.set(e.l, v); }
  const o = [...m].sort((a, b) => b[1] - a[1]); return o.length && (o.length < 2 || o[0][1] > o[1][1]) ? o[0][0] : '';
}
// quien aparece en un parte y no está en ninguna planilla
function informeNombrado(id) {
  const [k, n] = id.split('|'), w = nombreK(n).split(' ').filter(x => x.length > 2), hs = S.hechos.filter(h => { const t = mayus([h.personal, h.confeccion, h.firma, h.sintesis].filter(Boolean).join('\n')); return w.length > 1 && w.every(x => new RegExp(`\\b${x}\\b`).test(t)); }); ventana(n, nomJ[k] || 'Efectivo', [el('p', {}, 'No figura en las planillas de personal, armas, licencias ni móviles que recibió la app. Por eso no se le conoce legajo ni destino.'), partesV(hs)], [...pieInf()]);
}
