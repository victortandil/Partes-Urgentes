'use strict';
// Órdenes de servicio, C.O.P., D.M.P.T., vademécum, artículos de ley y códigos CIE-10: se reconocen en cualquier texto y se abren al tocarlos.
// La casilla se consulta con el mismo lector de Google; acá se interpreta y se guarda solo lo que hace falta.
const Citas = (() => {
  const NUM = '(?:N(?:RO|UMERO)?[.°º: ]*)*', rom = s => { const v = { I: 1, V: 5, X: 10 }; let n = 0; for (let i = 0; i < s.length; i++) n += v[s[i]] < (v[s[i + 1]] || 0) ? -v[s[i]] : v[s[i]]; return n; }, am = s => !s ? 0 : /^\d/.test(s) ? +s : rom(s), a2 = s => String(s).slice(-2);
  const OS = `(?:\\bO\\.? ?S\\b\\.?|\\bORD(?:EN(?:ES)?)?\\.? ?(?:DE )?(?:SERV[A-Z]{0,7}|SCIO)\\b\\.?|\\bO\\. ?(?:DE )?SCIO\\b\\.?)[\\s:]*${NUM}((?:[0O]{2}\\s*-\\s*)?\\d{1,4})\\s*[/-]\\s*(20\\d\\d|\\d\\d)\\b(?:[\\s,.;(-]*(?:AMPLIACION|AMPLIATORIA|AMPL|AMP|AML)[\\s.:]*${NUM}(\\d{1,2}|[IVX]{1,5})\\b)?`;
  const osN = n => { const p = /^[0O]{2}\s*-\s*(\d+)/.exec(n); return p ? '00-' + p[1].padStart(3, '0') : +n; }; // la Superintendencia numera 00-046/26: no es la 46 de un CPR
  const COP = `(?:\\bC\\. ?O\\. ?P\\b\\.?|\\bCOP\\b\\.?)[\\s:"“”]*(?:SECRETARIA[\\s:.]*)?${NUM}(?!20\\d\\d\\s*[/-]\\s*20\\d\\d)(\\d{1,4} ?[.-]? ?L\\.? ?O\\b\\.?|(?:\\d\\d|IC) ?- ?\\d{1,4}|\\d{3,4})\\s*[/-]\\s*(20\\d\\d|\\d\\d)\\b`, copId = (n, a) => { const lo = /^(\d+)\W*L/.exec(n), p = /^(?:(\d\d|IC)\W*-\W*)?(\d+)$/.exec(n.trim()); return (lo ? `${+lo[1]}-LO` : p ? `${p[1] ? p[1] + '-' : ''}${String(+p[2]).padStart(3, '0')}` : n.replace(/\s/g, '')) + '/' + a2(a); }, DM = `(?:\\bD\\. ?M\\. ?P\\. ?T\\b\\.?|\\bDMPT\\b)[\\s:_]*${NUM}(\\d{2,5})(?:\\s*/\\s*(20\\d\\d|\\d\\d))?\\b`, CIE = '\\bCIE\\b(?: ?-? ?10)?[\\s:.\\-–"“(]{0,8}([A-TV-Z]) ?(\\d\\d)(?:\\.?(\\d))?\\b';
  const L_NOR = `\\b(?:LEY|DECRETO[\\s-]+LEY|DEC\\.?[\\s-]*LEY)\\b\\s*(?:DE TRANSITO|NACIONAL|PROVINCIAL|RURAL|NAC\\.|PCIAL\\.|PROV\\.)?[\\s:]*${NUM}(\\d{1,2}[.,]?\\d{3})\\b`;
  const anioR = m => `R${+m[1]}/${m[2].length === 2 ? (+m[2] > 40 ? '19' : '20') + m[2] : m[2]}`;
  const LEYES = [[new RegExp(L_NOR, 'g'), m => m[1].replace(/\D/g, '')], [new RegExp(`\\bRES(?:OLUCION|OLUC|OL)?\\b[.\\s]*(?:DEL?\\s+)?(?:SE\\.?NA\\.?SA\\.?)?\\s*${NUM}(\\d{2,4})\\s*[/-]\\s*(20\\d\\d|\\d\\d)\\b`, 'g'), anioR], [new RegExp(`\\bSE\\.?NA\\.?SA\\.?\\s+${NUM}(\\d{2,4})\\s*[/-]\\s*(20\\d\\d|\\d\\d)\\b`, 'g'), anioR], [new RegExp(`\\b(?:DECRETO|DTO|DEC)\\b\\.?\\s*(?:REGLAMENTARIO|REG\\.?|SENASA|NACIONAL|PROVINCIAL)?\\s*${NUM}(\\d{1,2}\\.?\\d{3}|\\d{2,4})\\s*/\\s*(\\d{2,4})\\b`, 'g'), m => `D${m[1].replace(/\D/g, '')}/${a2(m[2])}`], [/\bC\.? ?P\.? ?P\b|CODIGO PROCESAL|CODIGO DE PROCEDIMIENTO/g, () => '11922'], [/\bC\.? ?P\b(?!\.? ?[RP0-9])|CODIGO PENAL/g, () => '11179'], [/CODIGO RURAL/g, () => '10081'], [new RegExp(`\\b(?:ORDENANZAS?\\b\\.?\\s*(?:MUNICIPAL(?:ES)?|MINUCIPAL|MUNIC\\.?|MPAL\\.?|MUN\\.?|LOCAL)?|ORD\\b\\.?\\s*(?:MUNICIPAL|MINUCIPAL|MUNIC\\.?|MPAL\\.?|MUN\\.?))[\\s:]*${NUM}(\\d{1,2}[.,]\\d{3}|\\d{2,5})(?:\\s*[/-]\\s*(20\\d\\d|\\d\\d))?\\b`, 'g'), m => `O${m[1].replace(/\D/g, '')}${m[2] ? '/' + a2(m[2]) : ''}`], [/CODIGO (?:DE FALTAS |CONTRAVENCIONAL )MUNICIPAL/g, () => 'OCFM'], [/CODIGO DE FALTAS(?! MUNICIPAL)/g, () => '8031'], [/LEY DE TRANSITO/g, () => '24449'], [/CODIGO ALIMENT\w*(?: ARGENTINO)?|\bC ?\. ?A ?\. ?A\b|\bCAA\b/g, () => '18284']];
  const leyEn = (q, ult) => { let r = null; for (const [rx, f] of LEYES) for (const m of q.matchAll(rx)) if (!r || (ult ? m.index > r.i : m.index < r.i)) r = { i: m.index, k: f(m) }; return r && r.k; };
  const leyesDe = q => LEYES.flatMap(([rx, f]) => [...q.matchAll(rx)].map(f));
  // Incisos: se escriben de muchas formas ("A""C", A y C, A-C, AC, A C, con o sin comillas ni la palabra inciso). Devuelve cada letra con su lugar
  const QI = '["“”\'´)(]', RX_INC = /\s*,?\s*(?:INC(?:ISO)?S?|INCIS|INSC|ICN)\b[.:\s-]*/y, NO_PEG = /^(?:DEL?|EL|EN|AL|AP|ART|ES|LO|LOS|NO|SU|DR|SR|IPP|LEY|RES|DEC|MOD|AMP|INF|CP|CPR)$/;
  const finL = (q, f) => !/^(?:\.[A-Z]\b|\.\s[A-Z]\b[.\s]{1,2}[A-Z]\b|[°º]|\/(?!\s*["“”'´(]?[A-ZÑ]\b))/.test(q.slice(f, f + 6)); // no es C.P.R., N° ni S/
  function letras(q, p, con) { // con: ya se leyó la palabra inciso
    const l = []; let conj = false;
    for (;;) {
      const r = q.slice(p, p + 60), k = new RegExp(`^(${QI}*)\\s*(?:([A-ZÑ]{1,4})|(\\d{1,2}))(?![A-ZÑ\\d])\\s?(${QI}*)`).exec(r); if (!k) break;
      const ab = /["“”'´(]/.test(k[1]), cierra = /["“”'´)]/.test(k[4]), f = p + k[0].replace(/\s+$/, '').length, sig = q.slice(f, f + 14), t = k[2];
      if (k[3]) { if (l.length ? !ab : !con) break; l.push({ x: k[3], i: p, f }); if (!ab) break; p = f; }
      else if (t.length === 1) {
        if (!finL(q, f) && !(con && !l.length && q[f] === '.')) break; const pal = /^[AEYO]$/.test(t), suelta = !(ab || cierra);
        if (suelta && l.length && pal && !(t === 'A' && conj && !/^\s+(?:LAS?|LOS|EL|UN|SU|SUS|CARGO)\b/.test(sig))) break;
        if (!l.length && !con && suelta && (/^[EYO]$/.test(t) || t === 'A' && /^\s+(?:LA|DE)\b/.test(sig) || !/^\s*(?:[,;]|Y\s+["“]?[A-ZÑ]\b|(?:DE\s+)?(?:LA\s+)?(?:LEY|RES|DEC))/.test(sig))) break; l.push({ x: t, i: p + k[0].indexOf(k[1] || t), f }); p = f;
      } else { // letras pegadas: AC, ABC. "AY 289" es A y el artículo 289
        if (!con && !ab) break; const y = /Y$/.test(t) && /^\s*(?:\d|ART)/.test(sig) && !cierra, z = y ? t.slice(0, -1) : t; if (NO_PEG.test(t) || !finL(q, f) || [...z].some((c, j) => j && c <= z[j - 1])) break;
        const i0 = p + k[0].indexOf(t); [...z].forEach((c, j) => l.push({ x: c, i: j ? i0 + j : p, f: j === z.length - 1 && !y ? f : i0 + j + 1 })); p = l[l.length - 1].f; if (y) break;
      }
      const s = /^(?:\s*,?\s*AP(?:ARTADO)?S?\b[.\s]*\d+(?:\s*(?:,|Y)\s*\d+)*(?=[\s,;\/Y-]*INC))?([\s,;.\/&-]*(?:\b[YE]\b(?=\s*["“”'´(]?\s*(?:INC(?:ISO)?S?\b|[A-ZÑ]{1,3}\b)))?\s*)((?:INC(?:ISO)?S?\b[.:\s-]*)?)/.exec(q.slice(p, p + 60)); if (/\n/.test(s[1]) && !s[2]) break; conj = /[,;\/&YE-]/.test(s[1]) || !!s[2]; if (/^\.\s*$/.test(s[1]) && !s[2] && !/^\s*[A-ZÑ]\.?\s*(?:,|Y\b|(?:DE\s+)?(?:LA\s+)?(?:LEY|RES|DEC))/.test(q.slice(p + s[0].length, p + s[0].length + 20))) break; if (s[2]) con = true; p += s[0].length;
    } return l;
  }
  // artículos citados, con la ley a la que pertenecen: la que se nombra enseguida o, si no, la anterior
  function* articulos(q) {
    const n = '(\\d{1,3})(?:[.,]\\d{1,2})?\\s?[°º]?(?:\\s*(BIS|TER|QUATER))?\\b(?!\\s*/)';
    for (const m of q.matchAll(/\bART(?:ICULOS?|S)?\b[.\s]*(?:N(?:RO)?[.°º ]*)?(?=\d)/g)) {
      let p = m.index + m[0].length, ini = m.index; const l = []; for (const rx = new RegExp(n, 'y'); ;) {
        rx.lastIndex = p; const x = rx.exec(q); if (!x) break; p += x[0].length; RX_INC.lastIndex = p; const w = RX_INC.exec(q), sep = w ? w[0] : /^\s*,?\s*/.exec(q.slice(p, p + 6))[0], ls = letras(q, p + sep.length, !!w), o = { n: x[1], b: x[2] || '' }; // uno por inciso
        if (!ls.length) l.push({ ...o, i: ini, f: p - (/\s*$/.exec(x[0])[0].length), inc: '' }); ls.forEach((y, j) => l.push({ ...o, i: j ? y.i : ini, f: y.f, inc: y.x })); if (ls.length) p = ls[ls.length - 1].f;
        const s = /^\s*(?:,|;|\/|\bY\b|\bE\b|-|Y(?=\s*\d))\s*(?=\d)/.exec(q.slice(p, p + 8)); if (!s) break; p += s[0].length; ini = p;
      }
      if (!l.length) continue; if (!l[0].inc) { const a = /(\d[\s,]*)?\b(INC(?:ISO)?S?\b[.:\s-]*)([^\n]{1,40}?)\s+DEL?\s+(?:EL\s+)?$/.exec(q.slice(Math.max(0, m.index - 60), m.index)); if (a && !a[1]) { const z = letras(a[3] + ' ', 0, true); if (z.length && z[z.length - 1].f >= a[3].trim().length) l.splice(0, 1, ...z.map(y => ({ ...l[0], inc: y.x }))); } } // "incisos A y C del art. 40"
      const sig = q.slice(p, p + 170).split(/\.\s*\n|\bIPP\b/)[0], k = leyEn(sig) || leyEn(q.slice(Math.max(0, m.index - 70), m.index), true); if (k) for (const x of l) yield { ...x, k };
    }
  }
  function* todas(q) {
    for (const m of q.matchAll(new RegExp(OS, 'g'))) yield { i: m.index, f: m.index + m[0].length, t: 'o', id: `${osN(m[1])}/${a2(m[2])}|${am(m[3])}` };
    for (const m of q.matchAll(new RegExp(COP, 'g'))) yield { i: m.index, f: m.index + m[0].length, t: 'k', id: copId(m[1], m[2]) };
    for (const m of q.matchAll(new RegExp(DM, 'g'))) yield { i: m.index, f: m.index + m[0].length, t: 't', id: `${+m[1]}${m[2] ? '/' + a2(m[2]) : ''}` };
    for (const m of q.matchAll(new RegExp(CIE, 'g'))) yield { i: m.index, f: m.index + m[0].length, t: 'x', id: m[1] + m[2] + (m[3] || '') };
    for (const a of articulos(q)) yield { i: a.i, f: a.f, t: 'l', id: [a.k, a.n + (a.b ? ' ' + a.b : ''), a.inc].join('|') };
  }
  const uno = (rx, s) => { const m = new RegExp(rx).exec(mayus(s)); return m; };
  return { todas, articulos, leyesDe, leyDe: q => leyEn(q), os: s => { const m = uno(OS, s); return m && { nro: `${osN(m[1])}/${a2(m[2])}`, am: am(m[3]) }; }, cop: s => { const m = uno(COP, s); return m && copId(m[1], m[2]); }, copId };
})();
const cprEn = s => Recursos.cprDe(s), DIAS_S = ['DOMINGO', 'LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO'];

// ---------------------------------------------------------------- de cada documento, lo que sirve
const Papel = (() => {
  const una = s => (s || '').replace(/\s+/g, ' ').trim(), tras = (t, rx, max) => { const m = rx.exec(t); return m ? una(m[1]).slice(0, max) : ''; };
  // "de las 08:00 horas del sábado 10 a las 08:00 horas del martes 13 de octubre": el primer día va sin mes, y si es mayor que el último es del mes anterior
  const SEM = '(?:DIA )?(?:(?:LUNES|MARTES|MIERCOLES|JUEVES|VIERNES|SABADO|DOMINGO),? )?', RX_DES = new RegExp(`\\bDEL? ${SEM}(\\d{1,2})[°º]?,? (?:A|HASTA) (?:LAS )?\\d{1,2}(?:[:.]\\d\\d)? ?(?:HORAS|HS|H)?\\.? DEL? ${SEM}(\\d{1,2})[°º]? DEL? [A-Z]`);
  const desdeSin = (q, fin) => { const m = RX_DES.exec(q.replace(/\s+/g, ' ')); if (!m || !fin || +m[2] !== +fin.slice(8)) return ''; const f = new Date(+fin.slice(0, 4), +fin.slice(5, 7) - 1 - (+m[1] > +m[2] ? 1 : 0), +m[1]); return iso(f); };
  function rango(t, rec) { // desde y hasta cuándo rige
    const q = mayus(t), F = Agenda.fechas(t, rec).map(x => x.f).sort(); if (!F.length) return ['', '']; const d = /\b(?:DEL?|DESDE EL)(?: DIA)? (\d{1,2})[°º]? (?:AL?|HASTA EL)(?: DIA)? \d{1,2}[°º]? DE /.exec(q); if (d) return [F[0].slice(0, 8) + d[1].padStart(2, '0'), F[F.length - 1]]; return [desdeSin(q, F[0]) || F[0], F[F.length - 1]];
  }
  function orden(t, asunto, rec) {
    const k = Citas.os(t.slice(0, 700)) || Citas.os(asunto); if (!k) return null; t = t.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n'); const q = mayus(t), i = q.search(/TIEMPO DE EJECUCION|\nFECHA\s*:/), j = i < 0 ? -1 : q.slice(i).search(/\n(?:\d+\. ?)?(?:AMBITO|SITUACION)/), blo = i < 0 ? t.slice(0, 1500) : t.slice(i, j < 0 ? i + 500 : i + j), [a, b] = rango(blo, rec), amb = tras(t, /[ÁA]MBITO[^:\n]{0,20}:\s*\n?([^\n]{3,300})/i, 300), cs = Lector_CPRS.filter(c => new RegExp('\\b' + mayus(c) + '\\b').test(q)), lugs = [];
    for (const m of t.matchAll(/^C\.? ?P\.? ?R\.? ?([^:\n]{3,40}):\s*([^\n]{6,500})/gim)) { const c = cprEn(m[1]); if (c) lugs.push({ cpr: c, lug: una(m[2]) }); }
    return { t: 'OS', nro: k.nro, am: k.am, tit: tras(t, /MOTIVO\s*:?\s*([\s\S]{5,900}?)\n(?:TIEMPO|FECHA|HORARIO|[ÁA]MBITO)/i, 900).replace(/^["“]|["”][\s.-]*$/g, ''), a, b, hora: (/HORARIO\s*:\s*\n?(?!\s*(?:Fecha|\u00c1mbito))([^\n]{4,90})/i.exec(blo.replace(/HORARIO:\s*\n\s*Fecha/i, 'Fecha')) || [0, ''])[1].trim(), amb, cprs: /TOTALIDAD|TODOS LOS/.test(mayus(amb || t.slice(0, 2500))) ? ['*'] : cs, medios: tras(t, /PERSONAL Y MEDIOS AFECTADOS\s*:?\s*([\s\S]{5,600}?)(?:\n(?:\d+\. ?)?PERSONAL Y MEDIOS SOL|\nPresentaci|\nJEFE)/i, 500), lugs, texto: t.slice(0, 16000), cron: [], gente: [] };
  }
  function anexo(o, hojas) { // cronograma por día de la semana y personal designado
    for (const h of hojas || []) { let c = null, p = null, d = ''; for (const f of h.f) {
      const q = f.map(x => mayus(x).trim()), i = rx => q.findIndex(x => rx.test(x)); if (i(/^DEPENDENCIA/) >= 0 && i(/^HORA/) >= 0 && i(/^LUGAR/) >= 0) { c = { f: i(/^FECHA|^DIA/), d: i(/^DEPENDENCIA/), h: i(/^HORA/), l: i(/^LUGAR/), m: i(/^MOVIL/) }; p = null; continue; } if (i(/^LEGAJO/) >= 0 && i(/^DESTINO OPERATIVO|^PRESENTACION/) >= 0) { p = { l: i(/^LEGAJO/), n: i(/^APELLIDO/), j: i(/^JERARQ/), de: i(/^DESTINO PROPIO|^DEPENDENCIA/), a: i(/^DESTINO OPERATIVO|^PRESENTACION/) }; c = null; continue; }
      if (c) { const s = c.f >= 0 ? q[c.f] || '' : ''; if (s) { const w = DIAS_S.findIndex(x => s.startsWith(x)); d = w >= 0 ? w : Agenda.fechas(f[c.f], Date.now()).map(x => x.f)[0] || (/^20\d\d-\d\d-\d\d$/.test(f[c.f]) ? f[c.f] : d); } const k = cprEn(f[c.d] || ''); if (k && d !== '' && (f[c.l] || f[c.h])) o.cron.push({ d, cpr: k, h: una(f[c.h]), lug: una(f[c.l]), mov: una(f[c.m]), dto: (/\(\s*([^)]+)\)/.exec(f[c.d]) || [0, ''])[1].trim() }); }
      if (p && f[p.l]) { const k = cprEn(f[p.de] || ''); if (k) o.gente.push({ cpr: k, legajo: soloNum(f[p.l]), nombre: una(f[p.n]), jer: una(f[p.j]), a: una(f[p.a]) }); }
    } } return o;
  }
  // D.M.P.T.: cada movimiento con legajo, a dónde y desde dónde
  function dmpt(t, nombre) {
    const q = t.replace(/[ \t]+/g, ' '), n = /D\.? ?M\.? ?P\.? ?T\.?[ _]*(?:N[^\d]{0,3})?(\d{2,5})/i.exec(q) || /DMPT[_ -]*(\d{2,5})/i.exec(nombre), f = /(\d{2})\/(\d{2})\/(20\d\d)/.exec(q); if (!n || !f) return null; const mov = [];
    for (const m of q.matchAll(/\n\s*\d{1,3}\s+([^\n]{3,60}?)\s+Legajo\s*:?\s*([\d.]+)\s*\n\s*([^\n]{4,80})\n([\s\S]{0,400}?)(?=\n\s*\d{1,3}\s+[^\n]{3,60}?\s+Legajo|\nCUMPLIMIENTO|$)/gi)) { const a = /(?:^|\n)\s*A:\s*([^\n]+)/.exec('\n' + m[4]), de = /(?:^|\n)\s*DE:\s*([^\n]+)/.exec('\n' + m[4]); mov.push({ jer: una(m[1]), legajo: soloNum(m[2]), nombre: una(m[3]), a: a ? una(a[1]) : '', de: de ? una(de[1]) : '' }); }
    return { t: 'DM', nro: `${+n[1]}/${f[3].slice(-2)}`, f: `${f[3]}-${f[2]}-${f[1]}`, mov, texto: t.slice(0, 6000) };
  }
  // vademécum: entidades y datos del partido. No se guarda la nómina del personal ni los CUIT
  const G = [['partido', 'El partido', /^(?:DATOS DEL PARTIDO|SUPERFICIE|CANTIDAD DE (?:CABEZAS|KM)|LA POBLACION|POBLACION|CARACTERISTICAS|LOCALIDADES QUE|COMO LLEGAR|DISTANCIAS)/], ['policia', 'Dependencias policiales', /^DEPENDENCIAS POLICIALES/], ['muni', 'Municipio', /^(?:AUTORIDADES (?:DEL PARTIDO|MUNICIPALES)|PALACIO MUNICIPAL|(?:HONORABLE )?CON[CS]EJO DELIB|DELEGACION(?:ES)? MUNI)/], ['just', 'Justicia', /^(?:AUTORIDADES (?:DEL PODER )?JUDICIAL|AUTORIDADES JUDIC|AYUDANTIA|FISCALIA|JUZGADO)/], ['salud', 'Salud y emergencias', /^(?:HOSPITAL|BOMBEROS|CENTROS? (?:DE SALUD|ASIST)|DEFENSA CIVIL|EMERGENCIAS)/], ['esc', 'Escuelas', /^(?:AUTORIDADES ESCOLARES|ESCUELAS)\b/], ['med', 'Medios de prensa', /^MEDIOS PERIOD/], ['post', 'Postas y puestos', /^(?:UBICACION DE )?POSTAS? RURAL/], ['prod', 'Campo, comercio y producción', /^(?:SOCIEDAD RURAL|OFICINA DE (?:SENASA|GUIAS)|ASOCIACION DE PROD|FABRICAS?|CONSIGNATARIOS|FIRMAS QUE|HARAS Y|CRIADORES|CABANAS|PLANTAS? CEREAL|ESTABLECIMIENTOS HAB|APLICADORES|TRANSPORTES HAB|CARNICERIAS|FRIGORIFICOS|CAMARAS? FRIG|COMERCIOS|VEHICULOS? HAB|MATADEROS|FERIAS Y|REMATES)/], ['', '', /^(?:NOMINA|LISTADO|PERSONAL|JEFES DE COMANDO|CUERPO DE BAQ|MOVILIDAD|LOGISTICA|EQUIPOS DE COM|RESENA|HISTORIA|FOTOGRAF|PLACA|INDICE|UBICACION:|APTITUD|MOBILIARIO|PROVISION|SERVICIO DE INTERNET|ESTADO GENERAL|PRINCIPAL PROB|RECORRIDAS|DATOS DEL COMANDO|AMBITO DE RESP|INFORME OFICINA|MEDIOS DE COMUNICACION|MAPAS?\b|CORRESPONSALES|JERARQUIA)/]];
  function vademecum(t) {
    const r = [], sinCuit = s => una(s.replace(/\b\d{2}-?\d{8}-?\d\b,?/g, '')).replace(/[\s.\-–]+$/, ''); let g = '', e = null; const nuevo = (tt, d) => { e = { g, t: tt.slice(0, 160), d: d ? [d.slice(0, 500)] : [] }; r.push(e); };
    for (const l0 of t.split('\n')) {
      const l = sinCuit(l0), q = mayus(l).replace(/^[\s\-–•"“]+/, ''); if (l.length < 3 || /^\(?(?:CON RESP|RESPECTO|ORALES)/.test(q) || /\bNO EXISTEN?\b/.test(q)) continue; const alta = l === l.toUpperCase(), h = l.length < 170 && (alta || /:$/.test(l0.trim())) ? G.find(x => x[2].test(q)) : null;
      if (h) { g = h[0]; e = null; if (g && (/\d{5}|TITULAR|PRESIDENTE \w|JEFE \w/.test(q) || ['just', 'muni', 'prod', 'salud'].includes(g) && /:$|JUZGADO|FISCAL|SENASA|GUIAS|HOSPITAL|BOMBEROS|SOCIEDAD|PALACIO|DELEGACION/.test(q) && !/^AUTORIDADES|^CONSIGNATARIOS|^FIRMAS|^CARNICERIAS|^CRIADORES|^PLANTAS|^FABRICAS?|^ESTABLEC|^APLICADORES|^TRANSPORTES|^HARAS/.test(q))) partir(l); continue; } if (!g) continue;
      if (g === 'partido') { if (!e) nuevo('', ''); if (e.d.length < 14) e.d.push(l.slice(0, 700)); continue; }
      if (alta && !/^(?:TEL|TE|CEL|MAIL|CORREO|DOMICILIO|DIRECCION|CALLE|AVENIDA|JEFE|TITULAR|PRESIDENTE|DIRECTOR|CONTACTO|SR\b|SRA\b|DR|DELEGAD|PARAJE|SITO|INTERNO)/.test(q)) partir(l); else if (e) { if (e.d.length < 12) e.d.push(l.slice(0, 500)); } else nuevo(l, '');
    }
    function partir(l) { const m = /^(.{4,90}?)(?:\s*:\s*|\s*[-–]\s*(?=TITULAR|TITTULAR|GERENTE|RESPONSABLE|REPRESENTANTE|PRESIDENTE|TEL|SITO|SITA|CALLE|AVENIDA|RUTA|AV\.|DIRECTORA?|JEFE)|,\s*(?=UBICAD|SIT[OA])|\s+(?=SIT[OA] EN))(.*)$/i.exec(l); if (m) nuevo(m[1], m[2]); else nuevo(l, ''); }
    return r.filter(x => x.t || x.d.length).filter((x, i, a) => !(x.t && !x.d.length && x.t.length < 9)).slice(0, 400);
  }
  return { desdeSin, orden, anexo, dmpt, vademecum, G };
})();
const Lector_CPRS = CPRS_P;

// texto de un PDF hecho por computadora (los D.M.P.T. lo son); un PDF escaneado no tiene texto
async function pdfTexto(b) {
  const s = new TextDecoder('latin1').decode(b), r = [], win = new TextDecoder('windows-1252');
  for (let p = 0; (p = s.indexOf('stream', p)) >= 0;) {
    if (s.slice(p - 3, p) === 'end') { p += 6; continue; } let i = p + 6; if (s[i] === '\r') i++; if (s[i] === '\n') i++; const f = s.indexOf('endstream', i); if (f < 0) break; const cab = s.slice(Math.max(0, p - 300), p); p = f + 9; if (/\/Subtype ?\/Image/.test(cab.slice(cab.lastIndexOf('obj'))) || !/FlateDecode/.test(cab.slice(cab.lastIndexOf('obj')))) continue;
    let c; try { const lee = new Blob([b.subarray(i, f)]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(), tr = []; for (;;) { let x; try { x = await lee.read(); } catch { break; } if (x.done) break; tr.push(x.value); } c = new TextDecoder('latin1').decode(new Uint8Array(await new Blob(tr).arrayBuffer())); } catch { continue; } if (!/T[jJ]/.test(c)) continue;
    const l = []; let x = 0, y = 0; for (const m of c.matchAll(/(-?[\d.]+) (-?[\d.]+) T[dD]\b|1 0 0 1 (-?[\d.]+) (-?[\d.]+) Tm|((?:\((?:\\.|[^\\()])*\)|\[(?:\\.|[^\]\\])*\]) ?T[jJ])/g)) { if (m[1]) { x = +m[1]; y = +m[2]; } else if (m[3]) { x = +m[3]; y = +m[4]; } else { const tx = [...m[5].matchAll(/\(((?:\\.|[^\\()])*)\)/g)].map(z => z[1].replace(/\\(\d{3}|.)/g, (q, d) => d.length === 3 ? String.fromCharCode(parseInt(d, 8)) : { n: '\n', r: '', t: ' ' }[d] ?? d)).join(''); l.push({ x, y, t: win.decode(Uint8Array.from(tx, ch => ch.charCodeAt(0) & 255)) }); } }
    const ren = []; for (const z of l) { const u = ren.find(q => Math.abs(q.y - z.y) < 2); if (u) u.l.push(z); else ren.push({ y: z.y, l: [z] }); } r.push(ren.sort((q, z) => z.y - q.y).map(q => q.l.sort((u, w) => u.x - w.x).map(u => u.t).join(' ').trim()).join('\n'));
  }
  return r.join('\n');
}

// ---------------------------------------------------------------- lectura y guardado
let DOCS = null, leyendoD = null; const TIPO_D = { OS: 'ord', COP: 'cop', VAD: 'vad', DM: 'vad' }, NOM_D = { OS: 'órdenes de servicio', COP: 'C.O.P.', VAD: 'vademécum', DM: 'D.M.P.T.', HD: 'hechos del año anterior', AF: 'personal afectado a operativos', AFE: 'listados enviados', AFD: 'listados enviados' };
// avance de una tanda larga, con el tiempo según el ritmo de esa misma tanda
function avanceD(t, n, tot, h0, hech = n) { if (tot < 12 || n >= tot) return franja('fdocs', ''); const dt = (Date.now() - h0) / 1000, x = textoLee([n, tot, dt > 30 && hech > 4 ? Math.round((tot - n) * dt / hech) : null]); franja('fdocs', { ...x, t: x.t.replace('de los mails', `de ${NOM_D[t]}`) }); }
async function traerDocs(de) { if (DOCS && !de) return DOCS; DOCS = gestiona() ? new Map((await api('documentos')).map(x => [x.k, x])) : new Map(); return DOCS; }
const guardaD = async (k, d) => { const x = { ...d, k }; await api('documentos', 'PUT', { clave: k, datos: x }); DOCS.set(k, x); };
const COMILLAS = l => l.map(x => `subject:"${x}"`).join(' ');
const FUENTES_D = [['OS', '{subject:"orden de servicio" subject:"orden scio" subject:"orden de scio" subject:"o.scio" subject:"o.s" filename:"orden de servicio" "tiempo de ejecucion" "personal y medios afectados"} has:attachment', 380], ['COP', `{${COMILLAS(['cop', 'c.o.p', 'c. o. p', 'volante'])} filename:cop filename:volante "centro de operaciones policiales"} has:attachment -in:sent`, 200], ['VAD', '{filename:vademecum filename:vademecun subject:"vademecum" subject:"vademecun"} has:attachment', 400], ['DM', '{filename:dmpt subject:dmpt} has:attachment -in:sent', 420], ['HD', '{subject:"hechos delictivos" filename:"hechos delictivos"} has:attachment', 800]];
// qué mails tienen algo para leer: en los vademécum llegaban en la fila los cumplimientos que traen un Excel con ese nombre
const ES_VADE = (q, asunto) => /\.(?:DOCX?|PDF)$/.test(q) && !/CARATULA|RADIOGRAMA/.test(q) && (/VADEMEC/.test(q) || /VADEMEC/.test(asunto) && !/RADIOGRAMA|\bRAD\b/.test(asunto)), sirveD = (t, m) => m.adj.some(a => t === 'VAD' ? ES_VADE(mayus(a), mayus(m.asunto)) : /\.(docx?|xlsx?|pdf)$/i.test(a));
const conText = (id, n) => api('texto', 'POST', { id, n });
async function procesar(t, m) {
  const adj = m.adj.map((a, n) => ({ a, n, q: mayus(a) })), rec = m.fecha, base = { mid: m.id, rec: iso(new Date(rec)), asunto: m.asunto };
  if (t === 'OS' || t === 'COP') {
    let o = null, hj = []; for (const x of adj) { if (/\.DOCX?$/.test(x.q) && !o && !/RADIOGRAMA/.test(x.q)) { const r = await conText(m.id, x.n); if (!r.texto) continue; o = Papel.orden(r.texto, t === 'OS' ? m.asunto : '', rec); if (o && t === 'COP' && Citas.cop(r.texto.slice(0, 600))) o = null; if (!o) { const n = Citas.cop(r.texto.slice(0, 700)) || Citas.cop(m.asunto) || (/(\d\d-\d{3,4})/.exec(x.a) ? /(\d\d-\d{3,4})/.exec(x.a)[1] + '/' + String(new Date(rec).getFullYear()).slice(-2) : ''); if (n) { const tx = r.texto.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n'), f = Agenda.fechas(tx.slice(0, 2500), rec).map(z => z.f).sort(); o = { t: 'COP', nro: n, am: 0, tit: (/["“]([^"”]{5,160})["”]/.exec(m.asunto + ' ' + tx.slice(0, 900)) || [0, ''])[1] || m.asunto.replace(/^(?:fwd?|rv|re)\s*:\s*/i, ''), a: f[0] || '', b: f[f.length - 1] || '', hora: '', amb: '', cprs: Lector_CPRS.filter(c => new RegExp('\\b' + mayus(c) + '\\b').test(mayus(tx))), medios: '', lugs: [], texto: tx.slice(0, 16000), cron: [], gente: [] }; } } if (o) { o.n = x.n; o.archivo = x.a; } } else if (/\.XLSX?$/.test(x.q)) hj.push(x); }
    if (!o) return; for (const x of hj) { const r = await conText(m.id, x.n); if (r.hojas) Papel.anexo(o, r.hojas); } const k = `${o.t}|${o.nro}|${o.am}`, ya = DOCS.get(k); if ((o.t !== 'OS' || esOrdenS(o.texto)) && (!ya || ya.rec <= base.rec)) await guardaD(k, { ...o, ...base, adj: m.adj });
  } else if (t === 'VAD') {
    for (const x of adj) if (ES_VADE(x.q, mayus(m.asunto))) { const c0 = cprEn(m.asunto + ' ' + x.a) || cprEn(m.de), y0 = c0 && DOCS.get('VAD|' + c0); if (y0 && (y0.ent || []).length && y0.per && y0.pz && y0.rec >= base.rec) continue; // ya está ese, o uno más nuevo del mismo CPR: no se baja
      const r = await conText(m.id, x.n), c = c0 || cprEn(m.asunto + ' ' + x.a) || cprEn(m.de) || (r.texto ? cprEn(r.texto.slice(0, 600)) : r.b64 ? cprEn((await LeePdf.leer(bytes64(r.b64))).slice(0, 30).map(l => l.t || l.c.join(' ')).join(' ')) : ''), k = 'VAD|' + c, ya = DOCS.get(k); if (!c || ya && ya.ent && ya.rec > base.rec) continue; const lv = await lineasVade(r); if (lv.error) { if (!ya || !ya.ent) await guardaD(k, { t: 'VAD', cpr: c, ...base, n: x.n, archivo: x.a, error: lv.error }); continue; } await guardarVade(c, base, x.n, x.a, lv.l, lv.viejo); }
  } else if (t === 'HD') {
    for (const x of adj) if (/\.XLSX?$/.test(x.q)) { const r = await conText(m.id, x.n); if (r.hojas) await guardarAnual(r.hojas, { ...base, n: x.n, archivo: x.a }); }
  } else for (const x of adj) { // cada D.M.P.T. una sola vez
    const n = /DMPT[_ -]*(\d{2,5})/.exec(x.q); if (!n || !/\.PDF$/.test(x.q) || [...DOCS.values()].some(d => d.t === 'DM' && d.arch === x.q.replace(/\s*\(\d+\)/, ''))) continue; const r = await conText(m.id, x.n); if (!r.b64) continue; const d = Papel.dmpt(await pdfTexto(Uint8Array.from(atob(r.b64), c => c.charCodeAt(0))), x.a); if (d) await guardaD('DM|' + d.nro, { ...d, ...base, n: x.n, archivo: x.a, arch: x.q.replace(/\s*\(\d+\)/, '') });
  }
}
const ESPERA_D = { ms: 3e5 }, conPlazo = (p, ms) => { let r, van = 0; const paso = Math.min(1000, ms / 5); return Promise.race([p, new Promise((_, no) => { r = setInterval(() => { if (typeof SIN !== 'undefined' && SIN.pausa) return; if ((van += paso) >= ms) no(new Error('Tardó demasiado.')); }, paso); })]).finally(() => clearInterval(r)); }; // la espera que pide Google no cuenta
// se corre sola después de abrir y cada seis horas; lo ya visto no se vuelve a bajar
function leerDocs(ya) {
  if (leyendoD) return leyendoD; if (S.est.pausa || !S.u || !gestiona() || (S.est.lector_version || 1) < 4 || !S.est.correo_listo) return Promise.resolve(false);
  return leyendoD = (async () => {
    let hubo = false; try {
      await traerDocs(); for (const [t, q, max] of FUENTES_D) { if (S.est.pausa) break; if (tiposNo().has(TIPO_D[t])) continue;
        const mk = 'META|' + t, me = (y => y && (t !== 'VAD' || y.v >= 9) && (t !== 'AF' || y.v >= 8) && (t !== 'OS' || y.v >= 4) && (t !== 'COP' || y.v >= 5) ? y : { t: 'META', vistos: [] })(DOCS.get(mk)); // la nómina y los puestos de los vademécum antes no se guardaban: se vuelven a mirar una vez
         if (!ya && me.ult && Date.now() - me.ult < 6 * 36e5) continue; const vistos = new Set(me.vistos), dias = me.ult ? Math.min(max, Math.ceil((Date.now() - me.ult) / 864e5) + 4) : max, cola = []; let pag = null, v = 0, previos = 0;
        do { const r = await api('mails', 'POST', { q: `${q} newer_than:${dias}d`, pag }); for (const m of r.mails) if (!vistos.has(m.id)) cola.push(m); else if (sirveD(t, m)) previos++; pag = r.pag; if (S.est.pausa) break; } while (pag && ++v < (t === 'OS' || t === 'COP' ? 40 : 6));
        // cada mail queda anotado apenas se termina. El que falla o se corta tres veces se saltea, para que no trabe a los demás
        const fa = { ...me.fa }, sirve = cola.filter(m => sirveD(t, m) || !vistos.add(m.id)).sort((a, b) => b.fecha - a.fecha), tot = previos + sirve.length, guarda = ult => guardaD(mk, { t: 'META', vistos: [...vistos].slice(-4000), ult, v: 9, ...(Object.keys(fa).length ? { fa, pq: { ...Object.fromEntries(Object.entries(me.pq || {}).filter(([k]) => fa[k])), ...porque } } : {}) }), h0 = Date.now(); let hech = 0, red = null, corte = null; const porque = {};
        for (const m of sirve) {
          if (tiposNo().has(TIPO_D[t]) || S.est.pausa) break; avanceD(t, previos + hech, tot, h0, hech); hech++; const van = fa[m.id] || 0; if (van >= 3) { delete fa[m.id]; vistos.add(m.id); Registro.anotar('lectura', NOM_D[t], `No se pudo leer después de tres intentos: se saltea.${me.pq && me.pq[m.id] ? ' ' + me.pq[m.id] : ''}`, m.asunto); if (t === 'VAD') avisar(`No se pudo leer el vademécum "${m.asunto}". Se puede cargar a mano desde el CPR, en Entidades.`, 9000, 'mal'); continue; }
          fa[m.id] = van + 1; await guarda(me.ult || 0); // si la app se cierra en el medio, el intento ya quedó contado
          try { await conPlazo(procesar(t, m), ESPERA_D.ms); hubo = true; red = null; delete fa[m.id]; vistos.add(m.id); } catch (e) {
            console.warn('documentos: ' + m.asunto + ': ' + e.message); porque[m.id] = String(e.message).slice(0, 160); const sin = e.tipo === 'red' || /conexi[oó]n|no responde/i.test(e.message), para = ['tope', 'clave', 'pausa'].includes(e.tipo); if (para || sin && red) { if (van) fa[m.id] = van; else delete fa[m.id]; if (red && !para) { if (red[1]) fa[red[0]] = red[1]; else delete fa[red[0]]; } hech--; corte = e; break; } red = sin ? [m.id, van] : null; } // dos seguidos sin conexión no es culpa del archivo
          await guarda(me.ult || 0);
        }
        avanceD(t, 1, 0); if (corte) { await guarda(me.ult || 0); throw corte; } if (hech < sirve.length || S.est.pausa) { await guarda(me.ult || 0); continue; } await guarda(Object.keys(fa).length ? me.ult || 0 : Date.now());
      }
    } catch (e) { console.warn('documentos: ' + e.message); if (ya) throw e; } finally { leyendoD = null; franja('fdocs', ''); } if (hubo && ['agenda', 'localidades', 'servicios', 'inicio', 'datos'].includes(S.vista) && !$('dialog')) pintar(false); return hubo;
  })();
}
setInterval(() => { if (!document.hidden && S.u) leerDocs(); }, 9e5);
AL_ARMAR.push(() => { if (leerDocs.puesto) return; leerDocs.puesto = true; setTimeout(() => leerDocs(), window.__prueba ? 1e9 : 25000); });

// ---------------------------------------------------------------- leyes: el texto oficial, bajado de la página del Estado y guardado
const GBA = 'https://normas.gba.gob.ar/documentos/', INFO = 'https://servicios.infoleg.gob.ar/infolegInternet/anexos/', ARG = 'https://www.argentina.gob.ar/normativa/nacional/norma-';
const LEYES = { 'D532/09': ['Decreto 532/09, Anexo V, de faltas de tránsito de la Provincia', 'https://normas.gba.gob.ar/documentos/B3yPzhj0.html'], 18284: ['Código Alimentario (Ley 18.284)', 'https://www.argentina.gob.ar/normativa/nacional/ley-18284-21841/texto'], 24449: ['Ley 24.449, de Tránsito', INFO + '0-4999/818/texact.htm'], 11179: ['Código Penal', INFO + '15000-19999/16546/texact.htm'], 23737: ['Ley 23.737, de Estupefacientes', INFO + '0-4999/138/texact.htm'], 22421: ['Ley 22.421, de Conservación de la Fauna', 'https://www.cms.int/sites/default/files/document/cms_nlp_arg_ley_22421_1981.pdf'], 27330: ['Ley 27.330, de Carreras de Perros', 'https://www.argentina.gob.ar/normativa/nacional/ley-27330-268503/texto'], 14346: ['Ley 14.346, de Maltrato Animal', INFO + '150000-154999/153011/norma.htm'], 8031: ['Decreto-Ley 8.031/73, Código de Faltas', GBA + 'ZBOPDhkV.html'], 10081: ['Decreto-Ley 10.081/83, Código Rural', GBA + '0Y6brfdx.html'], 8785: ['Decreto-Ley 8.785/77, de Faltas Agrarias', GBA + 'yBeE1F7B.html'], 10891: ['Ley 10.891, Guía Única de Traslado', GBA + '0XR8LCaB.html'], 11922: ['Código Procesal Penal de la Provincia', GBA + 'V9OGJUPx.html'], 13982: ['Ley 13.982, del Personal de las Policías', GBA + '0vlPrFeB.html'], 'D1050/09': ['Decreto 1.050/09, reglamentario de la Ley 13.982', GBA + '7DnLACZ6.html'], 'R503/2022': ['Resolución SENASA 503/2022', ARG + '370218/texto'], 'R723/2025': ['Resolución SENASA 723/2025', ARG + '417744/texto'], 'R806/2025': ['Resolución SENASA 806/2025', 'https://www.boletinoficial.gob.ar/detalleAviso/primera/333235/20251022'] };
const nomLey = k => LEYES[k] ? LEYES[k][0] : /^O/.test(k) ? Ordenanzas.nom(k) : /^R/.test(k) ? `Resolución ${k.slice(1)}` : /^D/.test(k) ? `Decreto ${k.slice(1)}` : `Ley ${k.replace(/\B(?=(\d{3})+$)/g, '.')}`;
const Ley = (() => {
  function texto(h) { const t = h.replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, '').replace(/[\r\n\t]+/g, ' ').replace(/<br[^>]*>|<\/(?:p|div|li|tr|h\d|table)>/gi, '\n').replace(/<[^>]+>/g, ''); return new DOMParser().parseFromString(t.replace(/</g, '&lt;'), 'text/html').documentElement.textContent.replace(/[ \u00a0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim(); }
  function articulo(t, n) { // el artículo entero, hasta el siguiente
    const rx = /(?:^|\n)\s*["“]?\s*ART(?:[IÍ]CULO|\.)\s*(\d{1,3})\s*[°ºª]?\s*(BIS|TER|QU[AÁ]TER|QUINQUIES)?\b\s*[°ºª]?(?=[\s.:,\-—–(])/gi, m = [...t.matchAll(rx)], q = n.split(' '), r = m.map((x, i) => ({ n: +x[1] + (x[2] ? ' ' + mayus(x[2]) : ''), x: t.slice(x.index, i + 1 < m.length ? m[i + 1].index : x.index + 6000).trim() })).filter(x => x.n === +q[0] + (q[1] ? ' ' + q[1] : '')); if (!r.length) return ''; const a = r.find(x => x.x.length > 45) || r[0];
    return a.x.replace(/\n(?:(?:T[IÍ]TULO|CAP[IÍ]TULO|SECCI[OÓ]N|LIBRO)\b[\s\S]*)$/i, '').trim();
  }
  const partes = (a, inc) => { const l = a.split('\n'); if (!inc) return l.map(x => [x, false]); const rx = new RegExp(`^(?:INC(?:ISO)?\\.?\\s*)?["“]?${inc}["”]?\\s?(?:\\)|\\.-|\\.|-|º|°)`, 'i'), sig = /^(?:INC(?:ISO)?\.?\s*)?["“]?(?:[a-zñ]|\d{1,2})["”]?\s?(?:\)|\.-|\.\s|-)/i; let on = false; return l.map(x => { if (rx.test(x.trim())) on = true; else if (sig.test(x.trim())) on = false; return [x, on]; }); };
  return { texto, articulo, partes };
})();
const decodW = r => { const b = Uint8Array.from(atob(r.b64), c => c.charCodeAt(0)), ini = new TextDecoder('latin1').decode(b.subarray(0, 3000)), cs = (/charset=["']?([\w-]+)/i.exec(r.tipo || '') || /charset=["']?([\w-]+)/i.exec(ini) || [0, ''])[1]; let t; try { t = new TextDecoder(cs || 'utf-8', { fatal: !cs }).decode(b); } catch { t = new TextDecoder('windows-1252').decode(b); } return t; };
async function textoLey(k) {
  const D = await traerDocs(), c = D.get('LEY|' + k); if (c && Date.now() - c.cuando < 60 * 864e5) return c.texto; const r = await api('web', 'POST', { u: LEYES[k][1] }); const t = r.b64 ? Ley.texto(decodW(r)) : ''; if (t.length < 800) { if (c) return c.texto; throw new Error('La página de la ley no respondió.'); }
  if (gestiona()) await guardaD('LEY|' + k, { t: 'LEY', texto: t.slice(0, 900000), cuando: Date.now() }); return t;
}
// artículos del Código Alimentario: su número no es el de la ley 18.284, que tiene pocos artículos y otro contenido
const ART_AP = { '18284|6 BIS': ['Prohíbe tener, hacer circular o vender alimentos alterados, contaminados, adulterados, falsificados o mal rotulados. Prevé multa, prohibición de venta y comiso.', 'https://www.argentina.gob.ar/anmat/codigoalimentario', 'Capítulo I, Disposiciones generales', 'Código Alimentario Argentino'],
  '18284|13': ['Los comercios y fábricas de alimentos necesitan la autorización de la autoridad sanitaria del lugar para instalarse y funcionar.', 'https://www.argentina.gob.ar/sites/default/files/capitulo_ii_establecactualiz_2025-04.pdf', 'Capítulo II, Fábricas y comercios', 'Código Alimentario Argentino'],
  '18284|15': ['Prohíbe elaborar, fraccionar, manipular, guardar o vender alimentos fuera de los establecimientos habilitados por la autoridad sanitaria.', 'https://www.argentina.gob.ar/sites/default/files/capitulo_ii_establecactualiz_2025-04.pdf', 'Capítulo II, Fábricas y comercios', 'Código Alimentario Argentino'],
  '18284|248': ['La carne fresca que se vende después de 24 horas de la faena tiene que estar en cámara, a no más de 5 °C, limpia y sellada por la inspección sanitaria. Hay que reservar las partes que llevan el sello.', 'https://www.argentina.gob.ar/anmat/codigoalimentario', 'Capítulo VI, Alimentos cárneos', 'Código Alimentario Argentino'],
  '18284|250': ['Define la carne abombada: la que empezó a descomponerse en la superficie y perdió los caracteres de la carne fresca.', 'https://www.argentina.gob.ar/anmat/codigoalimentario', 'Capítulo VI, Alimentos cárneos', 'Código Alimentario Argentino'],
  '18284|253': ['Prohíbe vender o usar en preparados la carne de animales enfermos y la carne abombada.', 'https://www.argentina.gob.ar/anmat/codigoalimentario', 'Capítulo VI, Alimentos cárneos', 'Código Alimentario Argentino'],
  '18284|21': ['Es el art. 21 del Código Alimentario Argentino, no de la ley. En resumen: quien está o puede estar en contacto con alimentos donde se elaboran, guardan, transportan o venden tiene que tener el carnet de manipulador, que se obtiene con un curso aprobado y vale en todo el país. Desde el 3/8/2026 no vence (Decreto 697/2026).', 'https://servicios.infoleg.gob.ar/infolegInternet/resaltaranexos/320000-324999/322624/norma.htm'],
  'D4238/68|28.2': ['Todo vehículo que carga o descarga productos de origen animal en un establecimiento con inspección nacional tiene que estar habilitado por SENASA.', 'https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-711-2022-374271/texto', 'Resolución SENASA 711/2022, que actualizó el capítulo', 'Decreto 4238/68, transporte de alimentos', 'Numeral'],
  'D4238/68|28.5': ['El vehículo tiene que llevar la documentación oficial que acredita su habilitación, y el transportista la muestra cuando se la piden.', 'https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-711-2022-374271/texto', 'Resolución SENASA 711/2022, que actualizó el capítulo', 'Decreto 4238/68, transporte de alimentos', 'Numeral'],
  'D4238/68|28.7': ['Cuánto dura la habilitación: tres años con aislamiento y equipo de frío o calor, dos con aislamiento y refrigerantes, y uno en las categorías C y D.', 'https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-711-2022-374271/texto', 'Resolución SENASA 711/2022, que actualizó el capítulo', 'Decreto 4238/68, transporte de alimentos', 'Numeral'],
  'D4238/68|28.8': ['El vehículo habilitado tiene que llevar atrás y en los dos costados, en letras de 8 centímetros o más, la leyenda de transporte de productos alimenticios con su número de SENASA. No vale para camiones de hacienda en pie.', 'https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-711-2022-374271/texto', 'Resolución SENASA 711/2022, que actualizó el capítulo', 'Decreto 4238/68, transporte de alimentos', 'Numeral'] };
async function verArticulo(id) {
  if (/^O/.test(id)) return Ordenanzas.ver(id);
  const ap = ART_AP[id.split('|').slice(0, 2).join('|')]; if (ap) return ventana((ap[4] || 'Artículo') + ' ' + id.split('|')[1], ap[3] || 'Código Alimentario Argentino', [el('p', {}, ap[0]), enlaceV('Texto oficial', ap[2] || 'Resolución Conjunta 12/2019, en Infoleg', ap[1])], []);
  const [k, n, inc] = id.split('|'), L = LEYES[k], tit = `Artículo ${n.toLowerCase()}${inc ? `, inciso ${inc.toLowerCase()}` : ''}`, cont = el('div', {}, el('p.sub', {}, L ? 'Buscando el texto...' : 'El texto de esta norma no está incorporado a la app.')), busca = `https://www.google.com/search?q=${encodeURIComponent(`${nomLey(k)}${/^R/.test(k) ? ' SENASA' : ' Argentina'} artículo ${n} texto`)}`;
  const en = S.hechos.filter(h => [...Citas.todas(mayus(textoH(h)))].some(c => c.t === 'l' && c.id.startsWith(k + '|' + n + '|')));
  ventana(tit, nomLey(k), [cont, el('p', {}, el('a.vin', { href: L ? L[1] : busca, target: '_blank', rel: 'noopener noreferrer' }, L ? 'Ver la norma completa en la página oficial' : 'Buscar la norma en internet')), partesV(en)], pieInf());
  if (!L) return; try { const a = Ley.articulo(await textoLey(k), n); if (!cont.isConnected) return; cont.replaceChildren(a ? el('div.rel.ley', {}, Ley.partes(a, inc).map(([x, on]) => el(on ? 'mark' : 'span', {}, x + '\n'))) : el('p', {}, 'No se encontró ese artículo en el texto actualizado de la norma. Puede haber sido derogado o estar mal citado en el parte.')); } catch (e) { cont.replaceChildren(el('p', {}, `${e.message} Se puede abrir en la página oficial.`)); }
}
// ---------------------------------------------------------------- códigos CIE-10
let CIEL = null;
async function cie() { if (!CIEL) CIEL = new Map((await (await fetch('/static/cie.txt')).text()).trim().split('\n').map(l => l.split('\t'))); return CIEL; }
const cieT = c => c.length > 3 ? c.slice(0, 3) + '.' + c.slice(3) : c;
async function verCie(c) {
  const m = await cie(), a = m.get(c), p = m.get(c.slice(0, 3)), sub = [...m].filter(([k]) => k.length === 4 && k.startsWith(c.slice(0, 3)) && k !== c);
  ventana('CIE-10 ' + cieT(c), a || p || 'Código no encontrado', [el('dl', {}, parV('Significado', a || (p ? 'El código exacto no figura en la lista' : 'No figura en la lista: puede estar mal escrito')), parV('Grupo', c.length > 3 && p && `${c.slice(0, 3)}, ${p}`)), secV(c.length > 3 ? 'Otros del mismo grupo' : 'Códigos de este grupo', sub.map(([k, d]) => renglon(cieT(k), d, null, () => informe('x', k)))), el('p.sub', {}, 'Clasificación Internacional de Enfermedades, décima revisión. Es dato de salud: se ve solo en este teléfono y no va en los informes de control.')], [null]);
}

// ---------------------------------------------------------------- fichas de órdenes, C.O.P. y D.M.P.T.
const nomO = o => `${o.t === 'COP' ? 'C.O.P.' : 'O.S.'} ${o.nro === 'S/N' ? 'sin número' : o.nro}${o.am ? ` ampl. ${o.am}` : ''}`, rige = o => o.a ? o.b && o.b !== o.a ? `${fch(o.a)} a ${fch(o.b)}` : fch(o.a) : '';
const originalD = o => o.mid && o.archivo ? el('div', {}, el('p', {}, el('button.btn', { style: 'height:auto;padding:8px 14px;overflow-wrap:anywhere', onclick: intentar(() => verAdjunto({ id: o.mid, asunto: o.asunto }, o.n)) }, o.archivo)), origenEn(() => origenM(o))) : null;
const citada = (t, id) => S.hechos.filter(h => (h._c || (h._c = [...Citas.todas(mayus(textoH(h)))].map(c => c.t + c.id))).includes(t + id));
const falta = (txt, q) => [el('p', {}, txt), S.est.lector_version >= 4 ? null : el('p.sub', {}, 'Para leerlas hay que actualizar el lector de Google, en Ajustes.')];
async function verDocumento(t, id) {
  const D = await traerDocs(); if (t === 'x') return verCie(id); if (t === 'l') return verArticulo(id);
  if (t === 't') {
    const o = id.includes('/') ? D.get('DM|' + id) : [...D.values()].filter(d => d.t === 'DM' && d.nro.startsWith(id + '/')).sort((a, b) => b.f.localeCompare(a.f))[0], tr = (REC.traslado || []).filter(x => x.dmpt && x.dmpt.replace(/^0+/, '').startsWith(id.split('/')[0])), nom = 'D.M.P.T. ' + (o ? o.nro : id);
    return ventana(nom, o ? fch(o.f) : 'Movimiento de personal', [o ? secV('Movimientos', o.mov.map(m => renglon(`${m.nombre}`, `${m.jer}, Leg. ${m.legajo}. De ${m.de || 'sin dato'} a ${m.a || 'sin dato'}`, null, () => informe('p', m.legajo)))) : falta('Este despacho todavía no está leído. Se puede buscar en los mails.'), o && !o.mov.length ? el('div.rel', {}, o.texto) : null, o ? null : secV('En las planillas', tr.map(x => renglon(x.nombre, `De ${x.de} a ${x.a}${x.f ? ', ' + fch(x.f) : ''}`, null, () => informe('p', x.legajo)))), o ? originalD(o) : null], [...pieInf(), el('button.btn', { onclick: () => buscarMails(`dmpt ${id.split('/')[0]}`) }, 'Buscar en los mails')]);
  }
  const T = t === 'o' ? 'OS' : 'COP', [nro, am] = id.split('|'), fam = [...D.values()].filter(d => d.t === T && d.nro === nro).sort((a, b) => b.am - a.am), o = D.get(`${T}|${nro}|${+am || 0}`) || (!+am && fam[0]), hs = citada(t, id), nom = nomO({ t: T, nro, am: +am || 0 });
  if (!o) return ventana(nom, T === 'OS' ? 'Orden de servicio' : 'Centro de Operaciones Policiales', [falta(fam.length ? 'Esa ampliación no está entre los mails leídos. Hay otras de la misma orden:' : 'No está entre los mails leídos. Puede tener más de un año o no haber llegado a esta casilla.'), secV('Misma orden', fam.map(x => renglon(nomO(x), rige(x), null, () => informe(t, T === 'OS' ? `${x.nro}|${x.am}` : x.nro)))), partesV(hs)], [...pieInf(), el('button.btn', { onclick: () => buscarMails(nro) }, 'Buscar en los mails')]);
  if (T === 'OS') return fichaOS(o); const hoy = iso(new Date()), ver = cprsVer(), cr = o.cron.filter(c => ver.includes(c.cpr)), porC = ver.map(c => [c, cr.filter(x => x.cpr === c)]).filter(x => x[1].length), nd = d => typeof d === 'number' ? DIAS_S[d].slice(0, 1) + DIAS_S[d].slice(1).toLowerCase() : fch(d), lista = l => { const m = new Map(); for (const x of l) { const k = [x.h, x.lug, x.dto].join('|'), y = m.get(k) || { x, d: [] }; if (!y.d.includes(x.d)) y.d.push(x.d); m.set(k, y); } return [...m.values()].map(({ x, d }) => renglon(x.lug || 'Sin lugar', [x.h, d.length === 7 ? 'todos los días' : d.map(nd).join(', '), x.dto, x.mov].filter(Boolean).join('. '), enMapa('Mapa', x.lug, x.cpr, null, null, '.btn'))); };
  ventana(nomO(o), o.a && o.a <= hoy && o.b >= hoy ? 'Vigente' : o.a > hoy ? 'Todavía no empezó' : o.b ? 'Terminada' : '', [el('dl', {}, parV('Rige', rige(o)), parV('Horario', o.hora), parV('Alcance', o.cprs.includes('*') ? 'Todos los CPR' : o.cprs.map(c => 'CPR ' + c).join(', ')), parV('Medios', o.medios), parV('Llegó el', fch(o.rec))), o.tit ? [el('h3', {}, 'Motivo'), el('div.rel', {}, conVinculos(o.tit, ''))] : null,
    porC.map(([c, l]) => secV('Operativos ' + nomDep(c), lista(l), 8)), secV('Lugares indicados', o.lugs.filter(x => ver.includes(x.cpr)).map(x => renglon(x.lug, nomDep(x.cpr)))), secV('Personal designado', o.gente.filter(x => ver.includes(x.cpr)).map(x => renglon(x.nombre, [x.jer, 'Leg. ' + x.legajo, nomDep(x.cpr), 'a ' + x.a].join(', '), null, () => informe('p', x.legajo)))),
    el('details', {}, el('summary', {}, 'Texto completo'), el('div.rel', {}, conVinculos(o.texto, ''))), originalD(o), secV('Otras ampliaciones', fam.filter(x => x !== o).map(x => renglon(nomO(x), rige(x), null, () => informe(t, T === 'OS' ? `${x.nro}|${x.am}` : x.nro)))), partesV(hs)], pieInf());
}

// ---------------------------------------------------------------- operativos: los informados y los que ordena el cronograma vigente
function vigentesEn(f) { // de cada orden mensual vale la última ampliación recibida que cubre esa fecha
  const m = new Map(); for (const o of DOCS ? DOCS.values() : []) if (['OS', 'COP'].includes(o.t) && o.a && o.a <= f && (o.b || o.a) >= f) { const k = o.t + o.nro, y = m.get(k); if (!y || o.am > y.am) m.set(k, o); } return [...m.values()];
}
function operativosDe(desde, hasta, cpr) {
  const r = [], ver = cpr ? [cpr] : cprsVer(), R = REC, v = new Set(); for (const x of R.operHist || []) if (x.fecha && x.fecha >= desde && x.fecha <= hasta && ver.includes(x.cpr)) { const k = [x.cpr, x.fecha, x.lugar, x.horario, x.movil].join('|'); if (v.has(k)) continue; v.add(k); r.push({ cpr: x.cpr, f: x.fecha, h: x.horario || '', lug: x.lugar || '', mov: x.movil || '', quien: x.quien || '', lat: x.lat, lon: x.lon, de: 'planilla' }); }
  for (let d = dia(desde); iso(d) <= hasta; d = mas(d, 1)) { const f = iso(d), w = d.getDay(); for (const o of vigentesEn(f)) for (const c of o.cron) if ((c.d === w || c.d === f) && ver.includes(c.cpr)) r.push({ cpr: c.cpr, f, h: c.h, lug: c.lug, mov: c.mov, dto: c.dto, quien: '', de: 'orden', o }); }
  for (const x of r) { const s = R.radios.find(y => y.tipo === 'Operativo suspendido' && y.cpr === x.cpr && y.fecha === x.f); if (s) x.susp = s; } const h0 = h => (/(\d{1,2})[:.](\d\d)/.exec(h) || [0, '99', '99']).slice(1).map(z => z.padStart(2, '0')).join(':'); return r.sort((a, b) => (a.f + h0(a.h) + a.cpr).localeCompare(b.f + h0(b.h) + b.cpr));
}
const filaO = (x, conC) => renglon(x.lug || 'Sin lugar', [conC && nomDep(x.cpr), x.h && x.h.toLowerCase(), x.dto, x.mov && (/^\d{4,5}$/.test(soloNum(x.mov)) && soloNum(x.mov).length === soloNum(x.mov.slice(0, 7)).length ? roTxt(soloNum(x.mov)) : x.mov), x.quien, x.de === 'orden' ? `según ${nomO(x.o)}` : 'informado'].filter(Boolean).join('. '), x.susp ? etR('Hay suspensión', true) : null, () => verOperativo(x));
function verOperativo(x) {
  const pl = (PLAN || []).filter(p => p.cpr === x.cpr && p.fecha === x.f)[0], sal = pl ? pl.moviles.filter(salio) : [], ro = soloNum(x.mov).length === 5 ? soloNum(x.mov) : '';
  ventana(x.lug || 'Operativo', `${nomDep(x.cpr)}, ${fch(x.f)}`, [el('dl', {}, parV('Horario', x.h && x.h.toLowerCase()), parV('Lugar', x.lug && enMapa(x.lug, x.lug, x.cpr, x.lat, x.lon)), parV('Destacamento', x.dto), parV('Móvil', ro ? vin('m', ro, roTxt(ro)) : x.mov), parV('A cargo', x.quien && conVinculos(x.quien, x.cpr)), parV('Lo ordena', x.o && vin(x.o.t === 'COP' ? 'k' : 'o', x.o.t === 'COP' ? x.o.nro : `${x.o.nro}|${x.o.am}`, nomO(x.o))), parV('Fuente', x.de === 'orden' ? 'Cronograma de la orden. No confirma que se haya hecho' : 'Planilla del CPR')),
    x.susp ? el('div.ojo', {}, el('p', { style: 'margin:0 0 8px' }, 'Ese día el CPR informó un operativo suspendido.'), el('button.btn', { onclick: () => verRadio(x.susp) }, 'Ver radiograma')) : null, secV('Móviles que salieron ese día', sal.map(m => renglon(roTxt(m.ro), m.choferes.map(chF).join(', '), null, () => informe('m', m.ro)))), !pl && x.f <= iso(new Date()) ? el('p.sub', {}, 'No hay planilla diaria de ese CPR para esa fecha.') : null]);
}
function diasO(l, conC) { const m = new Map(); for (const x of l) m.set(x.f, [...(m.get(x.f) || []), x]); const hoy = iso(new Date()); return [...m].map(([f, v]) => { const n = faltanD(f); return el('section.caja.seccion', {}, el('h2', {}, `${f === hoy ? 'Hoy, ' : n === 1 ? 'Mañana, ' : ''}${dia(f).toLocaleDateString('es-AR', { weekday: 'long' })} ${fch(f)}`, el('span.et', {}, String(v.length))), v.map(x => filaO(x, conC))); }); }
