// De qué mail salió cada archivo: quién lo mandó, cuándo y en qué casilla está. Con varias casillas conectadas también se dice en las listas.
let ORI = null, ORI_X = null;
const traerOri = () => ORI && ORI.marca === S.marca ? Promise.resolve(ORI) : ORI_X = ORI_X || (gestiona() ? api('origenes') : Promise.reject(new Error('sin permiso'))).then(r => { ORI = { cas: [], l: [], f: {}, h: {}, ...r, marca: S.marca, t: Date.now(), ya: ORI && ORI.ya }; return ORI; }).finally(() => { ORI_X = null; });
const casDe = g => { const i = String(g || '').indexOf(':'), t = i < 0 ? '' : String(g).slice(0, i); return ORI && ORI.cas.find(c => c.t === t) || null; };
const variasC = () => !!ORI && ORI.cas.length > 1;
const nomCas = c => c.o || c.c, casillasO = o => o ? [...new Map((o.g || []).map(casDe).filter(Boolean).map(c => [c.t, c])).values()] : [];
const enlaceMail = g => { const c = casDe(g); return `https://mail.google.com/mail/${c && c.c ? '?authuser=' + encodeURIComponent(c.c) : ''}#all/${String(g).replace(/^[^:]*:/, '')}`; };
const origenA = (nombre, rec) => ORI && ORI.l[ORI.f[`${nombre}|${String(rec || '').slice(0, 16)}`]] || null, origenH = id => ORI && (ORI.h[id] || []).length ? ORI.l[ORI.h[id][0]] : null, origenM = o => o && o.mid ? { d: o.de || '', a: o.asunto || '', f: o.rec || '', g: [o.mid] } : null;
// en una lista: solo la casilla, y solo si hay más de una
const casillaT = o => { if (!variasC()) return ''; const l = casillasO(o); return l.length ? `Casilla ${l.map(c => nomCas(c).replace(/@.*/, '')).join(' y ')}` : ''; };
// en una ficha: remitente, fecha, casilla y enlace al mail
function origenV(o) {
  if (!o) return null; const l = casillasO(o), de = String(o.d || '').replace(/"/g, '').replace(/<|>/g, m => m === '<' ? '(' : ')').trim(), f = /^\d{4}-\d\d-\d\d/.test(o.f || '') ? fch(o.f.slice(0, 10)) + (/\d\d:\d\d/.test(o.f) ? ' ' + /\d\d:\d\d/.exec(o.f)[0] : '') : '';
  if (!de && !l.length) return null; return el('div.origen', {}, de ? el('div', {}, `Lo mandó ${de}${f ? `, el ${f}` : ''}`) : f ? el('div', {}, `Mail del ${f}`) : null, o.a ? el('div', {}, `Asunto: ${o.a}`) : null, l.length ? el('div', {}, `Está en ${l.length > 1 ? 'las casillas' : 'la casilla'} ${l.map(c => c.o ? `${c.o} (${c.c})` : c.c).join(' y ')}`) : null,
    l.length ? el('div.linea', {}, l.map(c => el('a.vin', { href: enlaceMail(o.g.find(g => casDe(g) === c)), target: '_blank', rel: 'noopener noreferrer' }, l.length > 1 ? `Abrir en ${nomCas(c)}` : 'Abrir el mail en Gmail'))) : null);
}
// se completa solo cuando llega el dato: la ficha no espera
const origenEn = f => { const d = el('div'), pon = () => { const x = regla(() => origenV(f())); if (x) d.replaceChildren(x); }; pon(); if (!ORI || ORI.marca !== S.marca) traerOri().then(pon).catch(() => {}); return d; };
AL_ARMAR.push(() => { if (gestiona() && (!ORI || ORI.marca !== S.marca && Date.now() - ORI.t > 18e4)) traerOri().then(() => { if (variasC() && ['hechos', 'radios', 'servicios'].includes(S.vista) && !$('dialog') && !ORI.ya) { ORI.ya = 1; if (S.vista === 'hechos') verHechos(); } }).catch(() => {}); });
// ---------------------------------------------------------------- abrir el archivo original con la aplicación predeterminada del equipo
const MIMES = { doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', rtf: 'application/rtf', pdf: 'application/pdf', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }, tipoMime = (n, si) => MIMES[(/\.(\w+)\s*$/.exec(n) || [0, ''])[1].toLowerCase()] || si || 'application/octet-stream';
async function abrirDe(nombre, rec) { avisar('Abriendo el archivo...'); const r = await api('original', 'POST', { nombre, rec: String(rec || '') }); if (!r.b64) throw new Error(r.error || 'No se pudo bajar el archivo.'); await abrirArchivo(new Blob([Uint8Array.from(atob(r.b64), c => c.charCodeAt(0))], { type: tipoMime(r.nombre) }), r.nombre); }
// el nombre del archivo como enlace; sin permiso queda como texto
const archivoV = (nombre, rec) => nombre && gestiona() ? el('button.vin.arch', { type: 'button', title: 'Abrir el archivo', onclick: e => { e.stopPropagation(); intentar(() => abrirDe(nombre, rec))(e); } }, nombre) : nombre;
const tocaArch = (nombre, rec) => gestiona() ? intentar(() => abrirDe(nombre, rec)) : null;
const mandoT = o => !o ? '' : [String(o.d || '').trim() ? `Lo mandó ${o.d}` : 'Salió de esta casilla', casillaT(o)].filter(Boolean).join('. ');
async function bajarYabrir(url, nombre) { avisar('Abriendo el archivo...'); const r = await fetch(url); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo bajar el archivo.'); await abrirArchivo(new Blob([await r.arrayBuffer()], { type: tipoMime(nombre) }), nombre); }
