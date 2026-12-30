'use strict';
// Imputados y aprehendidos según lo que dice el parte. Notificado del art. 60 del CPP o de la formación de causa: imputado. Aprehendido: cuenta como aprehendido aunque después recupere la libertad
// se calcula al mostrar, así vale también para los partes ya leídos
const CAUSA60 = new RegExp([
  // "notifico a ambos ciudadanos del art. n° 60", "not. art 60", "notificación art 1 y 60 cpp"
  /\bNOTIF\w*\b(?:(?!\bO\.? ?S\b|ORDEN DE SERV|\bRUTA|\bR\.? ?[PN]\b|\bLEY\b|\bDEC)[^\n]){0,150}?\bART\w*\.?[^\n\d]{0,10}(?:\d{1,3}[^\n\d\/]{1,6}){0,3}60\b/, /\bNOT\b\.?[^\n\d]{0,25}(?:\d{1,3}[^\n\d\/]{1,6}){0,2}60\b/, /\bNOTIF\w*\.?[^\n\d]{0,14}60\b/, /\bART\w*\.?[^\n\d]{0,8}(?:\d{1,3}[^\n\d\/]{1,6}){0,2}60\b[^\n\d]{0,8}\bC\.? ?P\.? ?P/
].map(r => `(?:${r.source}(?! ?(?:\\/|KM|KIL|MTS|METROS|ANOS|HS|HA\\b|%|[.,]\\d|(?:DE LA |DEL )?(?:LEY|DEC|DTO))))`).join('|') + /|\b(?:NOTIF\w*|NOT\.?)\b[^\n]{0,60}\bFORMACION (?:DE )?(?:LA )?(?:PRESENTE )?CAUSA|\b(?:EN )?(?:CALIDAD DE|COMO) IMPUTAD[OA]S?\b/.source, 'g');
const APREHE = /\b(?:APREH\w*|APR(?:EEN|EN|HEN|HEEN|EHN)(?:DID[OA]S?|[SC]ION(?:ES)?)|INMEDIATA DETENCION|QUEDA(?:N|NDO)? DETENID[OA]S?)\b\.?/g, NO_AP = /\b(?:NO|SIN|NI|EVIT\w*|INTENT\w*|TENTATIVA|FINES?|ORDEN(?:ES)? DE|PEDIDO|SOLICIT\w*|POSIBLE|PROCURA\w*|TENDIENTE\w*|LOGRAR|OBJETO DE|IMPID\w*)\b[^.;\n]{0,32}$/;
const NUM_AP = { UN: 1, UNO: 1, UNA: 1, DOS: 2, TRES: 3, CUATRO: 4, CINCO: 5, SEIS: 6, SIETE: 7, OCHO: 8, NUEVE: 9, DIEZ: 10 }, GENTE_AP = '(?:MENOR|MASC|FEM|PERSONA|SUJETO|CIUDADAN|INDIVIDUO|HOMBRE|MUJER|INVOLUCRAD|CAZADOR|MORADOR|CAUSANTE|IMPUTAD|JOVEN|MAYOR|DELINCUENTE|MALVIVIENTE)', VAL_AP = x => NUM_AP[x] || +x || 0;
const DOC_AP = new WeakMap(); function situPenal(h) { // {im, ap, lib, not, frases}
  const ya = DOC_AP.get(h), t = mayus([h.extracto, h.calificacion, h.modalidad, h.sintesis].filter(Boolean).join('\n')); if (ya && ya.t === t) return ya; const im0 = +h.imputados0 || (h.personas ? h.personas.filter(p => p.rol === 'Imputado').length : 0), r = { t, im: im0, ap: 0, lib: false, not: false, cerca: '' };
  for (const m of t.matchAll(CAUSA60)) { if (/\b(?:NO SE|SIN)\s*$/.test(t.slice(Math.max(0, m.index - 10), m.index))) continue; r.not = true; r.cerca += ' ' + t.slice(m.index, m.index + m[0].length + 80).split('\n')[0]; if (!im0) r.im = Math.max(r.im, /\bAMB[OA]S\b|\bL[OA]S (?:CIUDADAN|IMPUTAD|CAUSANT|MISM|INVOLUCR|MENCIONAD)/.test(m[0] + t.slice(m.index + m[0].length, m.index + m[0].length + 40)) ? 2 : 1); }
  for (const m of t.matchAll(APREHE)) {
    const a = t.slice(Math.max(0, m.index - 60), m.index), d = t.slice(m.index + m[0].length, m.index + m[0].length + 110).split('\n')[0]; if (NO_AP.test(a) || /^\s*[:(]?\s*(?:NO\b|SIN\b|NEGATIV|0\b|-+\s*$)/.test(d)) continue;
    const n = (new RegExp(`^\\s*(?:A |DE |DEL )?\\(?(\\d{1,2}|[A-Z]+)\\)?(?: \\(\\d{1,2}\\))? ${GENTE_AP}`).exec(d) || [])[1], n2 = (/(?:^|[^\dA-Z.\/])(\d{1,2}|[A-Z]+)\)?\s*(?:PERSONAS |MASCULINOS |MENORES )?$/.exec(a) || [])[1], k = VAL_AP(n) || (/^APREHENDID[OA]S?$/.test(m[0]) ? VAL_AP(n2) : 0);
    const c = k > 0 && k < 31 ? k : /^[^.;\n]{0,30}\b(?:AMB[OA]S|LA PAREJA)\b/.test(d) || /\bAMB[OA]S\b[^.;\n]{0,25}$/.test(a) ? 2 : /ID[OA]S$/.test(m[0]) || /^\s*(?:DE |A )?(?:L[OA]S|EST[OA]S|DICH[OA]S)\b/.test(d) ? Math.max(2, im0) : 1; r.ap = Math.max(r.ap, c); r.cerca += ' ' + a.slice(-25) + m[0] + d;
  }
  if (r.ap) { r.im = Math.max(r.im, r.ap); r.lib = /\b(?:LIBERTAD|LIBERAD[OA]S?|LIBERACION|EXCARCEL\w*)\b/.test(t) || /\bART\w*\.? ?(?:N\S* ?)?161\b/.test(t); } DOC_AP.set(h, r); return r;
}
const apDe = h => situPenal(h).ap, imDe = h => esDelito(h) || situPenal(h).not || apDe(h) ? situPenal(h).im : 0, sumaAp = l => l.reduce((s, h) => s + apDe(h), 0), sumaIm = l => l.reduce((s, h) => s + imDe(h), 0), conAp = l => l.filter(apDe);
function imputar(l) { for (const h of l) { if (h.imputados0 === undefined) h.imputados0 = +h.imputados || 0; const s = regla(situPenal, h); if (s && s.im > h.imputados0) h.imputados = s.im; } return l; } // lo usan las cuentas que miran si hay imputado
const textoAp = h => { const s = situPenal(h); return s.ap ? `${s.ap}${s.lib ? '. El parte también habla de libertad' : ''}` : ''; };
function apreP(h, p) { // si esa persona es una de las aprehendidas
  const s = situPenal(h); if (!s.ap || p.rol !== 'Imputado') return false; const n = h.personas.filter(x => x.rol === 'Imputado').length; if (s.ap >= n) return true; const w = mayus(p.nombre || '').match(/[A-ZÑ]{4,}/g) || []; return w.length > 0 && s.cerca.includes(w[0]);
}
const verAp = (l, sub) => verLista('Aprehendidos', `${sub ? sub + '. ' : ''}${sumaAp(l)} en ${conAp(l).length} ${conAp(l).length === 1 ? 'parte' : 'partes'}`, conAp(l).map(h => renglon(`${h.tipo}, ${pu(h)}`, `CPR ${h.cpr}, ${fch(h.fecha)}. ${h.lugar || h.localidad || ''}`, etR(apDe(h) === 1 ? '1 aprehendido' : `${apDe(h)} aprehendidos`), () => ficha(h.id))));
