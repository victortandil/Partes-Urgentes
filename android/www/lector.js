'use strict';
// Lector de partes en el navegador. Usa las mismas reglas que lector.py (reglas.js se genera desde ahí).
window.Lector = (() => {
  const R = window.REGLAS;
  const ASCII = /^[\x00-\x7f]*$/, norm = s => { if (ASCII.test(s)) return s.toUpperCase(); let o = ''; for (let i = 0; i < s.length; i++) { if (s.charCodeAt(i) < 128) { o += s[i].toUpperCase(); continue; } const b = s[i].normalize('NFD')[0].toUpperCase(); o += b.length === 1 ? b : s[i]; } return o; };
  class NoLegible extends Error {}

  // ---------------------------------------------------------- texto de archivos
  async function inflar(b) { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
  // Lector de XML propio, con lo justo para Word y Excel: el del navegador no existe fuera de la pantalla, y este trabajo se hace aparte para no trabarla
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }, sinEnt = s => s.includes('&') ? s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (m, d, h, n) => d || h ? String.fromCodePoint(Math.min(0x10ffff, d ? +d : parseInt(h, 16))) : ENT[n] === undefined ? m : ENT[n]) : s;
  class Nodo {
    constructor(q, a, pa) { const i = q.indexOf(':'); this.q = q; this.localName = i < 0 ? q : q.slice(i + 1); this.a = a; this.ns = pa ? pa.ns : {}; this.children = []; this.m = null; this.tx = ''; if (a.includes('xmlns')) { this.ns = { ...this.ns }; for (const x of this.attributes) if (x.name === 'xmlns') this.ns[''] = x.value; else if (x.name.startsWith('xmlns:')) this.ns[x.name.slice(6)] = x.value; } }
    get namespaceURI() { const i = this.q.indexOf(':'); return this.ns[i < 0 ? '' : this.q.slice(0, i)] || null; }
    get attributes() { const r = []; for (const m of this.a.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) { const i = m[1].indexOf(':'); r.push({ name: m[1], localName: i < 0 ? m[1] : m[1].slice(i + 1), value: sinEnt(m[2] === undefined ? m[3] : m[2]) }); } return r; }
    getAttribute(n) { const x = this.attributes.find(y => y.name === n); return x ? x.value : null; }
    get textContent() { return this.m ? this.m.map(x => typeof x === 'string' ? x : x.textContent).join('') : this.children.length ? this.children.map(x => x.textContent).join('') : this.tx; }
    getElementsByTagNameNS(_, t) { const r = [], v = n => { for (const h of n.children) { if (h.localName === t) r.push(h); v(h); } }; v(this); return r; }
  }
  function arbol(s, mal) {
    const malo = () => { throw new NoLegible(mal); }, rx = /<(?:!--[\s\S]*?--|!\[CDATA\[([\s\S]*?)\]\]|\?[\s\S]*?\?|![^>]*|\/\s*([^\s>]+)\s*|([^\s>\/!?]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?))>/g; let n = null, raiz = null, p = 0, m; s = s.replace(/\r\n?/g, '\n');
    const pon = t => { if (!n) { if (t.trim()) malo(); return; } if (n.children.length && !n.m) { if (!t.trim()) return; n.m = [n.tx, ...n.children]; } if (n.m) n.m.push(t); else n.tx += t; };
    while ((m = rx.exec(s))) {
      if (m.index > p) { const t = s.slice(p, m.index); if (t.includes('<')) malo(); pon(sinEnt(t)); } p = rx.lastIndex;
      if (m[3]) { if (!n && raiz) malo(); const h = new Nodo(m[3], m[4], n); if (n) { if (n.m) n.m.push(h); else if (n.tx.trim()) n.m = [n.tx, ...n.children, h]; n.children.push(h); } else raiz = h; if (!m[5]) { h.pa = n; n = h; } }
      else if (m[2]) { if (!n || n.q !== m[2]) malo(); const h = n; n = n.pa; h.pa = null; } else if (m[1] !== undefined) pon(m[1]);
    }
    if (!raiz || n || s.slice(p).trim()) malo(); return raiz;
  }
  async function zip(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let f = b.length - 22;
    while (f >= 0 && v.getUint32(f, true) !== 0x06054b50) f--;
    if (f < 0) throw new NoLegible('El archivo Word está dañado.');
    const r = {}; let p = v.getUint32(f + 16, true);
    for (let i = v.getUint16(f + 10, true); i > 0; i--) {
      const met = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), real = v.getUint32(p + 24, true), ln = v.getUint16(p + 28, true), pos = v.getUint32(p + 42, true);
      const nombre = new TextDecoder().decode(b.subarray(p + 46, p + 46 + ln));
      r[nombre] = async () => { if (real > 3e7) throw new NoLegible('El archivo es demasiado grande.'); const i0 = pos + 30 + v.getUint16(pos + 26, true) + v.getUint16(pos + 28, true), d = b.subarray(i0, i0 + tam); return met ? inflar(d) : d; };
      p += 46 + ln + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return r;
  }
  function unirCeldas(c) {
    c = c.map(x => x.trim()).filter(Boolean); if (!c.length) return '';
    return c.slice(1).reduce((r, x) => r + (r.includes(':') ? ' ' : ': ') + x, c[0]);
  }
  function bloques(el, sal, unir = unirCeldas) {
    for (const h of el.children) {
      const t = h.localName;
      if (t === 'Fallback') continue;
      if (t === 'p') { const pa = [], ca = []; parrafo(h, pa, ca); sal.push(pa.join(''), ...ca); }
      else if (t === 'tbl') for (const f of h.getElementsByTagNameNS('*', 'tr')) sal.push(unir([...f.children].filter(x => x.localName === 'tc').map(tc => { const s = []; bloques(tc, s); return s.filter(x => x.trim()).join('\n'); })));
      else bloques(h, sal, unir);
    }
  }
  function parrafo(el, pa, ca) {
    for (const h of el.children) {
      const t = h.localName;
      if (t === 'Fallback' || t === 'del' || t === 'instrText') continue;
      if (t === 't' && !(h.namespaceURI || '').includes('drawingml')) pa.push(h.textContent); else if (t === 'tab' && el.localName === 'r') pa.push(' '); else if (t === 'br' || t === 'cr') pa.push('\n');
      else if (t === 'txbxContent') bloques(h, ca); else parrafo(h, pa, ca);
    }
  }
  async function docx(b) {
    const z = await zip(b), xml = async n => { return arbol(new TextDecoder().decode(await z[n]()), 'El archivo Word está dañado.'); };
    if (!z['word/document.xml']) throw new NoLegible('El archivo no es un documento de Word.');
    const c = [], e = []; bloques(await xml('word/document.xml'), c);
    for (const n of Object.keys(z)) if (/^word\/header\d*\.xml$/.test(n)) bloques(await xml(n), e);
    return [c.join('\n'), e.join('\n')];
  }
  function cfb(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), u4 = p => v.getUint32(p, true), ss = 1 << v.getUint16(30, true), ms = 1 << v.getUint16(32, true), corte = u4(56);
    const sec = n => (n + 1) * ss, FIN = 0xFFFFFFFA, dif = []; let i;
    for (i = 0; i < 109; i++) { const s = u4(76 + 4 * i); if (s < FIN) dif.push(s); }
    for (let s = u4(68), g = 0; s < FIN && g < 1000; g++) { for (i = 0; i < ss / 4 - 1; i++) { const x = u4(sec(s) + 4 * i); if (x < FIN) dif.push(x); } s = u4(sec(s) + ss - 4); }
    const fat = []; dif.forEach(s => { for (let k = 0; k < ss / 4; k++) fat.push(sec(s) + 4 * k + 4 <= b.length ? u4(sec(s) + 4 * k) : 0xFFFFFFFF); });
    const cadena = (ini, t, leer, tam) => { const r = []; for (let s = ini, g = 0; s < FIN && g < 2e5; s = t[s], g++) r.push(leer(s)); const o = new Uint8Array(r.reduce((a, x) => a + x.length, 0)); let p = 0; r.forEach(x => { o.set(x, p); p += x.length; }); return tam === undefined ? o : o.subarray(0, tam); };
    const grande = (ini, tam) => cadena(ini, fat, s => b.subarray(sec(s), sec(s) + ss), tam);
    const dir = grande(u4(48)), dv = new DataView(dir.buffer, dir.byteOffset, dir.byteLength), ent = {};
    for (let p = 0; p + 128 <= dir.length; p += 128) { const l = dv.getUint16(p + 64, true); if (l > 2) ent[new TextDecoder('utf-16le').decode(dir.subarray(p, p + l - 2))] = [dv.getUint32(p + 116, true), dv.getUint32(p + 120, true)]; }
    const mfb = grande(u4(60)), mv = new DataView(mfb.buffer, mfb.byteOffset, mfb.byteLength), mf = Array.from({ length: mfb.length / 4 | 0 }, (_, k) => mv.getUint32(4 * k, true)), mini = ent['Root Entry'] ? grande(ent['Root Entry'][0]) : new Uint8Array();
    return n => { const e = ent[n]; if (!e) throw new NoLegible('El Word antiguo está dañado.'); return e[1] < corte ? cadena(e[0], mf, s => mini.subarray(s * ms, s * ms + ms), e[1]) : grande(e[0], e[1]); };
  }
  function crudo(b) {
    const f = cfb(b), wd = f('WordDocument'), w = new DataView(wd.buffer, wd.byteOffset, wd.byteLength), fl = w.getUint16(10, true);
    if (fl & 0x100) throw new NoLegible('El Word está protegido con contraseña.');
    const tb = f(fl & 0x200 ? '1Table' : '0Table'), ccp = w.getInt32(0x4C, true), fc = w.getUint32(0x1A2, true), cl = tb.subarray(fc, fc + w.getUint32(0x1A6, true)), c = new DataView(cl.buffer, cl.byteOffset, cl.byteLength);
    let i = 0; while (i < cl.length && cl[i] === 1) i += 3 + c.getUint16(i + 1, true);
    if (i >= cl.length || cl[i] !== 2) throw new NoLegible('Formato de Word antiguo no reconocido.');
    const n = (c.getUint32(i + 1, true) - 4) / 12 | 0, p = i + 5; let t = '';
    for (let k = 0; k < n; k++) {
      const pos = c.getUint32(p + 4 * (n + 1) + 8 * k + 2, true), car = c.getUint32(p + 4 * k + 4, true) - c.getUint32(p + 4 * k, true);
      if (pos & 0x40000000) { const a = (pos & 0x3FFFFFFF) >>> 1; t += new TextDecoder('windows-1252').decode(wd.subarray(a, a + car)); } else t += new TextDecoder('utf-16le').decode(wd.subarray(pos, pos + 2 * car));
    }
    t = t.slice(0, ccp).replace(/\x13[^\x14\x15]*\x14?/g, '').replace(/\x15/g, '').replace(/[\r\x0b\x0c]/g, '\n'); return t;
  }
  function doc(b) {
    let t = crudo(b); t = t.split('\x07\x07').map(x => { if (!x.includes('\x07')) return x; const q = x.split('\x07'), k = q[0].lastIndexOf('\n') + 1; return q[0].slice(0, k) + unirCeldas([q[0].slice(k), ...q.slice(1)]); }).join('\n');
    return [t.replace(/[\x00-\x08\x0e-\x1f]/g, ''), ''];
  }
  function rtf(b) {
    const t = new TextDecoder('windows-1252').decode(b), fuera = /^(?:fonttbl|colortbl|stylesheet|info|pict|listtable|listoverridetable|generator|rsidtbl|themedata|header\w?|footer\w?|fldinst)$/, pila = []; let o = '', salta = false, uc = 1, com = 0;
    for (const m of t.matchAll(/\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n])/gi)) {
      if (m[5] === '{') pila.push([salta, uc]); else if (m[5]) [salta, uc] = pila.pop() || [false, 1];
      else if (m[4] === '*' || m[1] && fuera.test(m[1])) salta = true; else if (salta) continue;
      else if (m[1]) { if (m[1] === 'u') { o += String.fromCharCode(m[2] & 65535); com = uc; } else if (m[1] === 'uc') uc = +m[2]; else if (/^(?:par|line|row|sect)$/.test(m[1])) o += '\n'; else if (/^(?:tab|cell)$/.test(m[1])) o += ' '; else { const k = { lquote: '‘', rquote: '’', ldblquote: '“', rdblquote: '”', endash: '–', emdash: '—' }[m[1]]; if (k) o += k; } }
      else if (m[3]) { if (com) com--; else o += new TextDecoder('windows-1252').decode(new Uint8Array([parseInt(m[3], 16)])); }
      else if (m[4]) { if (m[4] === '~') o += ' '; else if ('\\{}'.includes(m[4])) o += m[4]; } else if (m[6]) { if (com) com--; else o += m[6]; }
    }
    return [o, ''];
  }
  async function texto(b) {
    const m = [...b.subarray(0, 5)].map(x => String.fromCharCode(x)).join(''); let r;
    try {
      if (m.startsWith('PK')) r = await docx(b); else if (m.startsWith('\xd0\xcf')) r = doc(b); else if (m === '{\\rtf') r = rtf(b);
      else throw new NoLegible(m.startsWith('%PDF') ? 'Es un PDF: hay que cargarlo a mano.' : 'El archivo no es un documento de Word.');
    } catch (e) { throw e instanceof NoLegible ? e : new NoLegible('El archivo Word está dañado o no se pudo abrir.'); }
    return r.map(s => s.replace(/\u2028/g, '\n').replace(/[ \t\u00a0\u200b]+/g, ' ').trim());
  }

  // ---------------------------------------------------------- etiquetas
  const SEP = '[ .\\-]*:', re = (s, f = '') => new RegExp(s, f);
  function limpiar(v) {
    v = (v || '').replace(/…+|\.{3,}/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[\s:.,;\-–—*•]+/, '').replace(/[\s:;,\-–—*•]+$/, '').replace(/[\s.\-–—]*\.$/, '');
    if (v.startsWith('(') && v.endsWith(')')) v = v.slice(1, -1).trim();
    v = v.replace(/^\(([^()]*)\)[\s.\-–]*$/, '$1').trim();
    return /^(?:(?:NO\s+(?:SE\s+)?(?:REGISTRAN?|POSEE|HAY|HUBO|CONSTAN?|APORTAN?)|NEGATIVO|SIN\s+NOVEDAD|NINGUN[OA]?S?|N\/?C|S\/?D|[-.\s/]*)[\s.\-–]*)$/.test(norm(v)) ? '' : v;
  }
  const compilar = o => Object.entries(o).map(([k, rx]) => [k, re(`(?<![A-Z0-9])(?:${rx})${SEP}`, 'g')]);
  const GEN = compilar(R.general), PER = compilar(R.persona), sin = (l, ...k) => l.filter(x => !k.includes(x[0])), solo = (l, ...k) => l.filter(x => k.includes(x[0]));
  const SEC = R.secciones.map(([t, rx]) => [t, re(`^[\\W_\\d]*(${rx})${t === 'firma' || rx === 'SINTESIS' ? '\\b[ .:\\-]*' : ['confeccion', 'personal', 'persona'].includes(t) ? '[ .\\-]*(?::|\\n|$)' : SEP}`, 'gm')]);
  function campos(t, et) {
    const n = norm(t), h = [], e = []; let fin = -1;
    for (const [c, rx] of et) for (const m of n.matchAll(rx)) h.push([m.index, m.index + m[0].length, c]);
    h.sort((a, b) => a[0] - b[0] || b[1] - a[1] || (a[2] < b[2] ? -1 : 1));
    for (const x of h) if (x[0] >= fin) { e.push(x); fin = x[1]; }
    return e.map((x, i) => [x[2], t.slice(x[1], i + 1 < e.length ? e[i + 1][0] : t.length)]);
  }
  function secciones(t) {
    const n = norm(t), c = [], r = []; let pos = 0, act = 'general', tit = '';
    for (const [k, rx] of SEC) for (const m of n.matchAll(rx)) if (m[0].length) c.push([m.index, m.index + m[0].length, k, m[1]]);
    c.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    for (const [i, f, k, x] of c) { if (i < pos) continue; r.push([act, tit, t.slice(pos, i)]); [act, tit, pos] = [k, x, f]; }
    r.push([act, tit, t.slice(pos)]); return r;
  }

  // ---------------------------------------------------------- interpretación
  const MES = {}; 'ENERO FEBRERO MARZO ABRIL MAYO JUNIO JULIO AGOSTO SEPTIEMBRE OCTUBRE NOVIEMBRE DICIEMBRE'.split(' ').forEach((m, i) => { MES[m] = i + 1; }); MES.SETIEMBRE = 9;
  const f2 = n => String(n).padStart(2, '0'), hoy = () => { const d = new Date(); return `${d.getFullYear()}-${f2(d.getMonth() + 1)}-${f2(d.getDate())}`; };
  const anio2 = s => s.replace(/\b2\.0(\d\d)\b/g, '20$1');
  function fecha(s) {
    const n = norm(s || '').replace(/\b2\.0(\d\d)\b/g, ' 20$1').replaceAll('/ 20', ' /20').replaceAll('- 20', ' -20');
    let m = /(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4}|\d{2})(?!\d)/.exec(n), d, me, a;
    if (m) [d, me, a] = [+m[1], +m[2], +m[3]];
    else { m = re(`(\\d{1,2})\\s+(?:DIAS\\s+)?(?:DEL?\\s+)?(?:MES\\s+DE\\s+)?(${Object.keys(MES).join('|')})\\s+(?:DEL?\\s+)?(?:ANO\\s+)?(\\d{4}|\\d{2})`).exec(n); if (!m) return [null, 0]; [d, me, a] = [+m[1], MES[m[2]], +m[3]]; }
    if (a < 100) a += a <= new Date().getFullYear() % 100 + 1 ? 2000 : 1900;
    const x = new Date(a, me - 1, d); if (a < 1 || x.getMonth() !== me - 1 || x.getDate() !== d) return [null, 0];
    return [`${a}-${f2(me)}-${f2(d)}`, m.index + m[0].length];
  }
  function hora(s) {
    const n = norm(s || ''); let m = /(?<![\d/])([01]?\d|2[0-3])\s*[:.]\s*([0-5]\d)(?![\d/])/.exec(n) || /(?<![\d/])([01]\d|2[0-3])([0-5]\d)\s*(?:HS|HORAS)/.exec(n);
    if (m) { let h = +m[1]; if (h < 12 && /^\s*(?:HS\.?\s*)?P\.?\s?M\b/.test(n.slice(m.index + m[0].length))) h += 12; return `${f2(h)}:${m[2]}`; }
    m = /(?<![\d/])([01]?\d|2[0-3])\s*(?:HS|HORAS)/.exec(n); return m ? f2(+m[1]) + ':00' : null;
  }
  function coordenadas(s) {
    const n = norm(s || '').replace(/[−–]/g, '-').replace(/[´’′]/g, "'").replace(/[″”“]|''/g, '"').replace(/º/g, '°'), p = [], num = x => parseFloat(x.replace(',', '.'));
    const g = [...n.matchAll(/(\d{2})\s*°\s*(\d{1,2}(?:[.,]\d+)?)\s*'?\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*"?)?/g)].map(m => +m[1] + num(m[2]) / 60 + num(m[3] || '0') / 3600); if (g.length >= 2) p.push([g[0], g[1]]);
    const d = [...n.matchAll(/(?<![\d.,])-?\s?(\d{2})\s*[.,]\s?(\d{3,})/g)].map(m => +`${m[1]}.${m[2]}`); for (let i = 0; i + 1 < d.length; i++) p.push([d[i], d[i + 1]]);
    if (!p.length) { const j = [...n.matchAll(/(?<![\d.,])-?\s?(\d{2})\s*[.,]?\s?(\d{4,})/g)].map(m => +`${m[1]}.${m[2]}`); if (j.length >= 2) p.push([j[0], j[1]]); }
    for (let [a, b] of p) { if (a >= 56 && a <= 64 && b >= 33 && b <= 42) [a, b] = [b, a]; if (a >= 33 && a <= 42 && b >= 56 && b <= 64) return [-(+a.toFixed(6)), -(+b.toFixed(6))]; }
    return null;
  }
  const CPR = Object.entries(R.cpr).map(([c, rx]) => [c, re(`(?:C\\.?\\s?P\\.?\\s?R\\.?|(?:COMANDO|PATRULLA)S?\\s+(?:DE\\s+)?(?:PREVENCION\\s+)?RURAL)[\\s.\\-]*(?:DE\\s+)?${rx}\\b`)]);
  function detectarCpr(...ts) { for (const t of ts) { const n = norm(t || ''); for (const [c, rx] of CPR) if (rx.test(n)) return c; } return null; }
  const TIPOS = R.tipos.map(([n, s, rx, c]) => [n, s, re(rx), c]), regla = Object.fromEntries(TIPOS.map(t => [t[0], t[2]]));
  function clasificar(...ts) {
    const todo = norm(ts.map(t => t || '').join(' '));
    if (regla['Animales sueltos'].test(todo)) return 'Animales sueltos';
    if (todo.replaceAll('.', '').includes('8031') && !regla['Ingreso a campo (delito)'].test(todo) && regla['Ingreso a campo sin permiso'].test(todo) && !regla['Maltrato animal'].test(todo)) return 'Ingreso a campo sin permiso';
    for (const t of ts) { const n = norm(t || ''); for (const [k, , rx] of TIPOS) if (k !== 'Ingreso a campo sin permiso' && rx.test(n)) return k; }
    return 'Otros';
  }
  const ROM = ['', ...'I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX'.split(' ')];
  function cuartelRomano(s) { const n = norm(s), m = /\b([IVX]+)\b/.exec(n) || /\b(\d{1,2})\b/.exec(n); return !m ? '' : /^\d/.test(m[1]) && +m[1] < ROM.length ? ROM[+m[1]] : m[1]; }
  function titulo(s) { s = limpiar(s); if (!s) return ''; if (s === s.toUpperCase() && s !== s.toLowerCase()) s = s.toLowerCase(); return s.split(/\s+/).map((w, i) => i && ['de', 'del', 'la', 'las', 'los', 'y'].includes(w) ? w : w[0].toUpperCase() + w.slice(1)).join(' '); }
  function personaLibre(rol, tx) {
    const t = limpiar(tx); if (t.length < 5) return null; const n = norm(t), p = { rol };
    let m = /D\.?\s?N\.?\s?I\.?\D{0,8}(\d{1,2}\.?\d{3}\.?\d{3})/.exec(n); if (m) p.dni = m[1].replaceAll('.', '');
    m = /\(?(\d{1,2})\)?\s*ANOS|\((\d{1,2})\)/.exec(n); if (m) p.edad = m[1] || m[2];
    m = /(?:DOMICILI\w*|\bDD[OA]\b\.?|\bDOMIC\.)\s*(?:REAL\s*)?(?:EN\b|:)?\s*([^,;\n]+)/.exec(n); if (m) { const k = m.index + m[0].length; p.domicilio = limpiar(t.slice(k - m[1].length, k)); }
    m = /^[^,;(\d\n]+/.exec(t); p.nombre = limpiar(m ? m[0].split(/\bD\.?N\.?I/i)[0] : '');
    return p.nombre.length > 4 && p.nombre.length < 80 ? p : null;
  }
  // el nombre pegado al título ("Datos de imputados: PEREZ JUAN - Nacionalidad: ...") o sin dos puntos ("1-Nombre del infractor PEREZ JUAN")
  const NO_NOM = /\b(?:DATOS|NOMBRES?|APELLIDOS?|NACIONALIDAD|EDAD|DOMICILIO|LOCALIDAD|PARTIDO|OCUPACION|DOCUMENTO|IMPUTAD\w*|VICTIMAS?|DENUNCIANTES?|INFRACTOR\w*|TESTIGOS?|CAUSANTES?|IGNORAD\w*|DESCONOC\w*|NO|SIN|SE|HECHO|ARGENTIN\w*|PERSONAS?|OTROS?|CPR|LEY|ART\w*)\b/, ROLES_T = R.rol.map(x => x[1]).join('|');
  const ANTES_NOM = /^[\s\S]*\b(?:CIUDADAN[OA]S?|SR|SRA|SENOR|SENORA|MASCULINO|FEMENINO|QUIEN|CONDUCTOR\w*|CHOFER|IDENTIFICAD\w*|LLAMARSE|POR|CON|QUE|SER|AL?|EL|LLAMAD[OA]|JOVEN|MENOR|MAYOR|INFRACTOR\w*|IMPUTAD[OA]|DENUNCIANTE|PRODUCTOR|PROPIETARI[OA]|TITULAR|ENCARGAD[OA]|APREHENDID[OA])\b[\s.,:]*/;
  const esNombre = s => { const n = norm(s), w = n.match(/[A-Z']+/g) || []; return w.length > 1 && w.length < 7 && w.filter(x => x.length > 2).length > 1 && !/[^A-Z' .,\-]/.test(n.trim()) && !NO_NOM.test(n); };
  const RX_ROT = re(`^[\\s\\d.\\-)*•]*(NOMBRES?(?:\\s+Y\\s+APELLIDOS?)?\\s+(?:DEL?|DE\\s+LA)\\s+(?:${ROLES_T})[A-Z]*\\s*[:.]?)?[ \\t:.\\-]*([A-Z][A-Z' .,]{4,60}?)[\\s.,;\\-–—]*(?=(?:NACIONALIDAD|(?:C\\.?U\\.?I\\.?[TL]\\.?\\s*/\\s*)?D\\.?\\s?N\\.?\\s?I|C\\.?U\\.?I\\.?[TL]|EDAD|FECHA\\s+DE\\s+NAC|F(?:EC)?\\.?\\s?NAC)[^:\\n]{0,25}:)`, 'gm');
  function conRotulo(t) { const n = norm(t); let r = '', pos = 0; for (const m of n.matchAll(RX_ROT)) if (esNombre(m[2])) { const i = m.index + m[0].indexOf(m[2], (m[1] ? m[0].indexOf(m[1]) + m[1].length : 0)); r += t.slice(pos, m.index) + '\nNombre: ' + t.slice(i, i + m[2].length) + '\n'; pos = m.index + m[0].length; } return r + t.slice(pos); }
  function nombrePorDni(t, d) { // si el formulario trae el DNI y no el nombre, el relato suele decirlo
    if (!/^\d{7,8}$/.test(d || '')) return ''; const n = norm(t);
    for (const m of n.matchAll(re(`(?<!\\d)${d.slice(0, -6)}\\.?\\s?${d.slice(-6, -3)}\\.?\\s?${d.slice(-3)}(?!\\d)`, 'g'))) {
      const i0 = Math.max(0, m.index - 130), a = /([A-Z][A-Z' ,]{4,90}?)[\s,.\-(]*(?:\(?\d{1,2}\)?\s*(?:ANOS)?)?[\s,.\-)]*(?:D\.?\s?N\.?\s?I\.?|DOCUMENTO)[\s:.]*(?:N(?:RO|UMERO)?[\s:.°º]*)?$/.exec(n.slice(i0, m.index)); if (!a) continue;
      let s = t.slice(i0 + a.index, i0 + a.index + a[1].length); const c = ANTES_NOM.exec(norm(s)); s = limpiar(c ? s.slice(c[0].length) : s); const may = /(?:[A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ']+[ ,]+)+[A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ']+$/.exec(s); if (may && (!esNombre(s) || may[0].length < s.length)) s = may[0]; if (esNombre(s)) return s;
    } return '';
  }
  function personas(tit, t) {
    t = conRotulo(t);
    const rol = (R.rol.find(([, rx]) => re(rx).test(tit)) || ['Otro'])[0], cs = campos(t, PER); let ps = [], a = null;
    for (let [c, v] of cs) {
      v = limpiar(v.split('\n')[0]); if (c[0] === '_') continue;
      if (!a || c === 'nombre' && 'nombre' in a) { a = { rol }; ps.push(a); }
      if (c === 'dni') { let d = v.replace(/\D/g, ''); if (d.length === 11 && ['20', '23', '24', '27'].includes(d.slice(0, 2))) d = d.slice(2, 10).replace(/^0+/, ''); if (d.length >= 6 && d.length <= 9) v = d; }
      else if (c === 'edad') v = (/\d{1,3}/.exec(v) || [''])[0]; else if (c === 'nacimiento') v = fecha(v)[0] || v;
      if (v && !(c in a)) a[c] = v;
    }
    ps = ps.filter(p => p.nombre || p.dni);
    if (!ps.length && !(cs.length && t.trim().slice(0, 25).includes(':'))) { const l = personaLibre(rol, t); if (l) ps = [l]; }
    return ps;
  }
  const TEL = /(?:TEL(?:EFONO|F)?S?|CEL(?:ULAR)?|ABONADO|CONTACTO)\b[\s.:°º]*(?:N(?:RO)?[.°º\s]*)?(?:\+?54\s?9?\s?)?(\(?0?\d{2,4}\)?[\s\-]*(?:15[\s\-]*)?\d[\d\s\-]{4,10}\d)|(?<![\d./\-])(\(?0?2\d{2,3}\)?[\s\-]{1,3}(?:15[\s\-]?)?\d{6,7})(?![\d/])/g;
  function telefonos(t, ps) {
    const n = norm(t), h = [...n.matchAll(TEL)].map(m => [m.index, (m[1] || m[2]).replace(/\D/g, '').replace(/^0+/, '')]).filter(x => x[1].length >= 8 && x[1].length <= 12); if (!h.length) return;
    const an = []; ps.forEach((p, i) => {
      const d = p.dni || ''; if (/^\d{7,8}$/.test(d)) for (const m of n.matchAll(re(`${d.slice(0, -6)}\\.?\\s?${d.slice(-6, -3)}\\.?\\s?${d.slice(-3)}`, 'g'))) an.push([m.index, i]);
      const w = (norm(p.nombre || '').match(/[A-Z]{3,}/g) || []).slice(0, 2); if (w.length === 2) for (const m of n.matchAll(re(`\\b(?:${w[0]}\\W+(?:\\w+\\W+)?${w[1]}|${w[1]}\\W+(?:\\w+\\W+)?${w[0]})\\b`, 'g'))) an.push([m.index, i]);
    });
    for (const [pos, tel] of h) { const c = an.filter(([a]) => pos - a >= -60 && pos - a <= 160).map(([a, i]) => [a <= pos ? pos - a : (a - pos) * 2, i]).sort((x, y) => x[0] - y[0] || x[1] - y[1]); if (c.length && !ps[c[0][1]].telefono) ps[c[0][1]].telefono = tel; }
    const v = ps.filter(p => ['Víctima', 'Denunciante'].includes(p.rol)); if (v.length === 1 && new Set(h.map(x => x[1])).size === 1 && !ps.some(p => p.telefono)) v[0].telefono = h[0][1];
  }
  const quitar = (s, izq, der = izq) => s.replace(re(`^[${izq}]+`), '').replace(re(`[${der}]+$`), '');
  // una orden de servicio también trae IPP, fiscalía y relato: se la reconoce por los títulos que un parte nunca tiene
  const esOrden = n => new Set((n.match(/TIEMPO\s+DE\s+EJECUCION|AMBITO\s+JURISDICCIONAL|PERSONAL\s+Y\s+MEDIOS\s+(?:AFECTADOS|SOLICITADOS)|INSTRUCCIONES\s+DE\s+COORDINACION|DISPOSICION\s+OPERATIVA|JEFE\s+DEL\s+SERVICIO|SUPERVISOR(?:ES)?\s+DEL?\s+(?:SERVICIO|OPERATIVO)|AMBITO\s+DE\s+RESPONSABILIDAD|PRESENTE\s+ORDEN\s+DE\s+SERV/g) || []).map(x => x.replace(/\s+/g, ' '))).size >= 3;
  // un renglón largo de elementos sigue siendo la lista y no el relato: empieza con una cantidad y no cuenta nada
  const esLista = x => { const q = norm(x); return /^[^A-Z0-9_]*(?:\d{1,4}|UNA?|UNO|DOS|TRES|CUATRO|CINCO|SEIS|VARI[OA]S)\b/.test(q) && !/\b(?:QUE|SE|FUE|FUERON|QUIEN|REFIERE|MANIFIESTA|DENUNCIA|CONSTATA|HS|HORAS)\b/.test(q); };
  function parte(tx, cab = '', archivo = '', asunto = '', cprMail = null) {
    let t = tx.replace(/(?:principio|final) del formulario/gi, '').replace(/^(\W*(?:nombres? y apellidos?|apellidos? y nombres?)(?:\s*\/\s*raz[oó]n social)?)[ \t]+(?=[^:\n]+$)/gim, '$1: ').replace(/^(\W*ocupaci[oó]n)[ \t]+(?=[^:\n]+$)/gim, '$1: ').replace(/^(\W*domicilio[^\n]*?)[ \t]*\n\W*altura\s*:\s*(\d{1,5})\W*$/gim, '$1 $2').replace(/\n\s*\n+/g, '\n').trim();
    const d = {}, L = { sustraidos: '', secuestrados: '', sintesis: '', personal: '', confeccion: '', firma: '' }, av = [], suel = []; let ps = [];
    Object.keys(R.general).forEach(k => { d[k] = []; });
    for (const [k, tit, c] of secciones(t)) {
      if (k === 'general' || k === 'persona') { let et = GEN; if (k === 'persona') { ps = ps.concat(personas(tit, c)); et = sin(GEN, 'localidad', 'partido', 'lugar', 'ocurrido', 'hora'); } for (const [q, v] of campos(c, et)) d[q].push(v); }
      else if (k === 'ampliacion' || k === 'controlados') suel.push(`${tit[0].toUpperCase() + tit.slice(1).toLowerCase()}: ${quitar(c, ' :.\\-\\n')}`);
      else {
        let v = quitar(c.replace(/[ \t]*\n\s*/g, '\n'), ' \\n:.\\-');
        if (k === 'sustraidos' || k === 'secuestrados') {
          for (const [q, x] of campos(c, solo(GEN, 'calificacion', 'modalidad', 'coordenadas'))) d[q].push(x);
          const lar = v.split('\n').filter(x => x.length > 220 && !esLista(x));
          if (lar.length) { L.sintesis = (L.sintesis + '\n' + lar.join('\n')).trim(); v = v.split('\n').filter(x => !lar.includes(x)).join('\n'); }
          v = v.split('\n').map(limpiar).filter(x => x && !/^(?:geolocali|imputados?\s*\()/i.test(x)).join('\n');
        }
        L[k] = (L[k] + '\n' + v).trim();
      }
    }
    const g = c => d[c].map(limpiar).find(Boolean) || '';
    for (const p of ps) if (!p.nombre) { const x = nombrePorDni(t, p.dni); if (x) p.nombre = x; }
    telefonos(t, ps);
    if (!L.sintesis) { const l = t.split('\n').filter(p => p.length > 250); if (l.length) { L.sintesis = l.reduce((a, b) => b.length > a.length ? b : a).trim(); av.push('La síntesis no tenía título: se tomó el párrafo más largo'); } }
    L.sintesis = [L.sintesis, ...suel].filter(Boolean).join('\n\n');
    const n = norm(t), fu = [g('nro_pu'), g('nro_asignado')]; let m = /(?:P\.?\s?U\.?|PARTE\s+URGENTE)[^\d\n]{0,12}(\d{1,7}\s*[/\-]\s*\d{2,4})/.exec(n), nro = null, anio = null; if (m) fu.push(m[1]);
    const fn = fu.map(f => /(?<!\d)(\d{1,7})\s*(?:[/\-]\s*(\d{4}|\d{2}))?(?!\d)/.exec(f)), dos = [0, 1].map(i => fn[i] ? +fn[i][1] : null), sup = !!dos[1] && dos[0] > 9999, ns = fn.filter(x => x && !(sup && +x[1] === dos[0])).map(x => [+x[1], x[2] ? +x[2] + (x[2].length === 2 ? 2000 : 0) : null]);
    if (ns.length) { [nro, anio] = ns[0]; anio = anio || (ns.find(x => x[1]) || [])[1] || null; if (new Set(ns.map(x => x[0])).size > 1) av.push('El número de parte no coincide dentro del documento'); } else av.push('Falta el número de parte');
    const toco = anio2(d.ocurrido[0] || ''); let periodo = '', [fe, fin] = fecha(toco), ho = fe ? hora(norm(toco).slice(fin)) : null;
    ho = ho || hora((d.hora[0] || '') + (d.hora.length ? ' hs' : ''));
    if (fe) { const o = fecha(toco.slice(fin))[0]; if (o && o !== fe) periodo = limpiar(toco); }
    const tcon = anio2(d.conocimiento[0] || ''), [cf, cfin] = fecha(tcon), ch = cf ? hora(norm(tcon).slice(cfin)) : null;
    if (!fe && cf) { fe = cf; ho = ho || ch; av.push('Sin fecha del hecho: se usó la de toma de conocimiento'); } else if (!fe) av.push('Falta la fecha del hecho');
    if (fe && cf && (fe > cf || fe === cf && (ho || '') > (ch || '99'))) av.push('La fecha del hecho es posterior a la toma de conocimiento');
    if (fe && fe > hoy()) av.push('La fecha del hecho es futura');
    if (fe && anio && ![anio, anio - 1].includes(+fe.slice(0, 4))) av.push('El año del hecho no coincide con el del parte');
    anio = anio || (fe ? +fe.slice(0, 4) : null);
    const le = d.coordenadas.map(coordenadas).filter(Boolean); let co = le[0] || null;
    if (le.slice(1).some(([a, b]) => Math.abs(a - co[0]) + Math.abs(b - co[1]) > .05)) av.push('El parte trae dos ubicaciones distintas: se usó la primera');
    if (!co) co = coordenadas((t.match(/(?:maps\S*|coordenadas?[^\n]{0,80})/gi) || []).join(' '));
    if (!co) av.push('Sin coordenadas: hay que ubicarlo en el mapa'); else if (!(co[0] >= -38.6 && co[0] <= -35.4 && co[1] >= -61.9 && co[1] <= -57.9)) av.push('Las coordenadas caen fuera de la zona: verificar');
    let cpr = detectarCpr(t.split('\n').slice(0, 12).join('\n'), g('dependencia'), cab, L.firma, t), otro = null;
    if (!cpr) { m = /COMANDO\s+DE\s+PREVENCION\s+RURAL\s+([A-Z][A-Z ]+)/.exec(n); otro = m && !cprMail ? m[1].trim() : null; cpr = cprMail || detectarCpr(asunto, archivo); av.push('El CPR no figura en el parte' + (cpr ? ': se dedujo del mail' : '')); }
    else if (cprMail && cprMail !== cpr) av.push(`El mail salió de CPR ${cprMail} pero el parte dice CPR ${cpr}`);
    let calif = g('calificacion'); if (/^(?:DELITO |HECHO )?(?:PENAL|CONTRAVENCIONAL|CONTRAVENCION)$/.test(norm(calif))) { const q = /[“"]([^”"\n]{4,120})[”"]/.exec(g('extracto')); if (q) calif = limpiar(q[1]); else if (/\bINF\w*\W+ART/i.test(g('extracto'))) calif = limpiar(g('extracto').replace(/^.*?\bCC?AR?\.?\s*(?=INF)/i, '')); }
    const ext = limpiar(g('extracto').replace(/^(?:C\.?P\.?R\.?[^:\n]{0,30}|C?CC?AR?)\s*:[.\s]*/i, '').replace(/^C\.?P\.?R\.?\s[^:\n“"]{0,40}?\bCC?AR?\.?\s*(?=[“"]|INF)/i, '').replace(/\b(?:I?PP\W{0,3})?\d\d-\d\d-\d{5,6}-\d\d(?:\/\d\d)?/gi, '')), tp = clasificar(calif, ext, g('modalidad')), tipo = tp === 'Otros' && norm(g('juzgado') + g('ministerio')).includes('SENASA') ? 'Infracción SENASA' : tp === 'Otros' && re(R.papeles).test(norm(L.sintesis)) && !re(R.penal).test(norm(calif + '\n' + ext)) ? 'Infracción de tránsito' : tp === 'Robo' && !/CAPTURA|COMPARENDO|PEDIDO|HALLAZGO|REQUISITORIA/.test(norm(calif + '\n' + ext)) && (regla['Robo calificado'].test(norm('ROBO ' + g('modalidad'))) || [GRV[0][2], GRV[1][2], ROBO_L].some(x => x.test(norm(L.sintesis || '')))) ? 'Robo calificado' : tp;
    if (tipo === 'Otros') av.push('No se pudo clasificar el tipo de hecho');
    const ip = /\d{2}\s?-\s?\d{2}\s?-\s?\d{5,6}\s?-\s?\d{2}(?:\s?\/\s?\d{2})?/.exec(t), zn = norm(g('zona')), zona = /(?:SUB|SEMI|PERI)\s*-?URB/.test(zn) ? 'Suburbana' : zn.includes('RURAL') ? 'Rural' : zn.includes('URBAN') ? 'Urbana' : '';
    const lo = d.localidad.map(titulo).filter(Boolean); let partido = titulo(g('partido')), cu = cuartelRomano(g('cuartel'));
    if (!cu) { m = /(?:CUARTEL|CTEL\.?)\s+(?:(?:NRO|N)\s*[.°º]*\s*)?([IVXL]+|\d{1,2})\b/.exec(n); cu = m ? cuartelRomano(m[1]) : ''; }
    else { const o = new Set([...norm(L.sintesis).matchAll(/\b(?:CUARTEL|CTEL\.?)\s+(?:(?:NRO|N)\s*[.°º]*\s*)?([IVXL]+|\d{1,2})\b/g)].map(x => cuartelRomano(x[1])).filter(Boolean)); if (o.size === 1 && !o.has(cu)) av.push(`El cuartel no coincide: ${cu} en los datos y ${[...o][0]} en el relato`); }
    let lugar = g('lugar'), loc = lo.length ? lo[lo.length - 1] : ''; const ciu = [partido, cpr || '', ...PERFIL.cprs, 'BENITO JUAREZ'].map(norm);
    if (ciu.includes(norm(lugar)) && loc && !ciu.includes(norm(loc))) [lugar, loc] = [d.localidad.length < 2 ? g('localidad') : limpiar(d.localidad[d.localidad.length - 1]), titulo(lugar)];
    if (norm(partido) === 'BENITO JUAREZ') partido = 'Benito Juárez'; if (['BENITO JUAREZ', 'BTO. JUAREZ'].includes(norm(loc))) loc = 'Benito Juárez';
    const escl = /ESCLARECID/.test(n) && !/(?:NO|SIN|A)\s+(?:SER\s+)?ESCLARECID/.test(n) ? 'Sí' : ''; if (!L.sintesis) av.push('Falta la síntesis del hecho');
    const ns2 = norm(L.sintesis), dnis = new Set(ps.map(p => p.dni));
    for (const p of ps) {
      const ap = /[A-Z]{4,}/.exec(norm(p.nombre || '')); if (!ap || !/^\d{7,8}$/.test(p.dni || '')) continue;
      const o = [...ns2.matchAll(re(`\\b${ap[0]}\\b[^.;\\n]{0,60}?D\\.?\\s?N\\.?\\s?I\\.?\\D{0,8}(\\d{1,2}\\.?\\d{3}\\.?\\d{3})(?!\\d)`, 'g'))].map(m => m[1].replaceAll('.', ''));
      if (o.length && !o.includes(p.dni) && !dnis.has(o[0])) av.push(`El DNI de ${p.nombre} no coincide: ${p.dni} en los datos y ${o[0]} en el relato`);
    }
    const una = s => s.replace(/\s+/g, ' ').trim();
    const r = { cpr, nro, anio, extracto: ext, tipo, fecha: fe, hora: ho, fecha_conocimiento: [cf, ch].filter(Boolean).join(' '), lugar, localidad: loc, partido, cuartel: cu, lat: co ? co[0] : null, lon: co ? co[1] : null, jurisdiccion: g('jurisdiccion'), juzgado: g('juzgado') || g('ministerio'), fiscalia: g('fiscalia'), calificacion: calif, ipp: ip ? ip[0].replace(/\s/g, '') : '', modalidad: g('modalidad'), zona, periodo, esclarecido: escl, sustraidos: L.sustraidos, secuestrados: L.secuestrados, sintesis: L.sintesis, personal: una(L.personal), confeccion: una(L.confeccion), firma: una(L.firma) };
    const lei = ['nro', 'fecha', 'calificacion', 'sintesis', 'lugar', 'extracto', 'ipp', 'fiscalia'].filter(k => r[k]).length, par = lei >= 4 || lei >= 2 && /PARTE\s+URGENTE|P\.\s?U\./.test(n);
    const orden = esOrden(n); return { datos: r, personas: ps, avisos: av, es_parte: par && !otro && !orden, orden, nros: dos };
  }
  // ---------------------------------------------------------- planilla diaria de móviles y choferes (control A.V.L.)
  const ESTADOS = [['radiado', /RADIAD/], ['combustible', /\bRAC\b|RACIONAM|COMBUSTIBLE/], ['mecanica', /MECANIC|TALLER|REPARACI|ROTO\b|AVERIAD/], ['personal', /FALTA\s+DE\s+(?:PERSONAL|CHOFER)|SIN\s+(?:PERSONAL|CHOFER)/], ['puesto', /PUESTO|VIGILANCIA|CUSTODIA/], ['recorre', /RECORRID/], ['gto', /\bG\.?\s?T\.?\s?O\b/], ['sin_avl', /NO\s+POSEE/], ['base', /\bBASE\b/]];
  const MOVIL = /^[\W_]*(?:[RI]\.?\s?O\b\.?[ \t]*(?:N(?:RO)?\b)?[ \t.°ºª:]*(\d{2})[. ]?(\d{3})(?!\d)|DOM(?:INIO)?\b[ \t.:]*([A-Z]{2,3}[ ]?\d{3}[ ]?[A-Z]{0,2})\b)([^\n]*)$/gm, LEGAJO = /LEG(?:AJO)?[ .,:]*(?:N(?:RO)?\b)?[ .,:°ºª]*(\d{3}\.?\d{3})(?!\d)/g;
  const entero = s => { const d = (s || '').replace(/\D/g, ''); return d && d.length < 9 ? +d : null; }, sinPar = s => s.replace(/\([^)]*\)/g, ' ');
  function choferes(t) {
    const n = norm(t), ms = [...n.matchAll(LEGAJO)], r = []; let pos = 0;
    ms.forEach((m, i) => {
      const f = m.index + m[0].length, grado = quitar(limpiar(sinPar(t.slice(pos, m.index))), ' .,'), resto = t.slice(f, i + 1 < ms.length ? ms[i + 1].index : t.length), c = i + 1 < ms.length ? /[/;]|\s-\s|\s+Y\s+/.exec(norm(resto)) : null;
      pos = f + (c ? c.index + c[0].length : resto.length); const nom = quitar(titulo(quitar(sinPar(c ? resto.slice(0, c.index) : resto).replace(/\s+/g, ' '), ' .,\\-–')), ' .,');
      r.push({ grado: grado.replace(/\s+/g, ' ').toUpperCase().slice(0, 40), legajo: m[1].replaceAll('.', ''), nombre: nom.slice(0, 80) });
    }); return r;
  }
  function planilla(tx, cab = '', recibido = null) {
    const t = tx.replace(/\n\s*\n+/g, '\n').replace(/[ \t]+/g, ' ').trim(), n = norm(t), co = /INFORME\s+DIARIO/.exec(n), arr = co ? t.slice(0, co.index) : t, na = norm(arr), mv = new Map(), av = [];
    for (const m of na.matchAll(MOVIL)) {
      const ro = m[1] ? m[1] + m[2] : m[3].replaceAll(' ', ''), fin = m.index + m[0].length, det = limpiar(arr.slice(fin - m[4].length, fin)), est = (ESTADOS.find(([, rx]) => rx.test(norm(det))) || [''])[0], ge = choferes(det), lu = ge.length ? null : /\(([^)]{3,30})\)/.exec(det);
      if (!mv.has(ro)) mv.set(ro, { ro, estado: '', choferes: [], lugar: '', detalle: '' }); const x = mv.get(ro);
      if (lu && !/RADIAD|TALLER|BASE/.test(norm(lu[1]))) x.lugar = titulo(lu[1]);
      if (ge.length) { x.choferes = ge; x.estado = 'recorre'; x.detalle = ''; } else if (!x.choferes.length) { x.estado = est || x.estado; x.detalle = est === 'recorre' || est === 'radiado' ? '' : det.slice(0, 80); }
    }
    if (!mv.size || !/EFECTIVOS|MOVILES|A\.?\s?V\.?\s?L/.test(n)) return null; const cpr = detectarCpr(arr, cab); if (!cpr) return null;
    const dato = rx => { const m = re(rx + '[^\\S\\n]*[:.]*[^\\S\\n]*(\\d[\\d.]*)').exec(na); return m ? entero(m[1]) : null; };
    const efectivos = dato('CANTIDAD DE EFECTIVOS(?: DE SERVICIO)?'); let sup = dato('SUPERFICIE A RECORRER[^:\\n]*'), rec = dato('MOVILES EN RECORRIDA'), km = dato('KILOMETROS RECORRIDOS[^:\\n]*'), tot = null;
    const fi = co ? re(`^\\W*${R.cpr[cpr]}\\b:?[^\\S\\n]*(\\d[^\\n]*)$`, 'm').exec(n.slice(co.index)) : null;
    if (fi) {
      const v = (fi[1].match(/\d[\d.]*/g) || []).map(entero), i = v.findIndex(x => x && x >= 100000);
      if (i >= 0) { sup = sup || v[i]; if (i === 2) { tot = v[1]; if (rec === null) rec = v[0]; else if (rec !== v[0]) { av.push(`Dice ${rec} móviles en recorrida arriba y ${v[0]} en el cuadro`); if (v[0] === [...mv.values()].filter(x => x.estado === 'recorre').length) rec = v[0]; } } if (km === null && i + 1 < v.length) km = v[i + 1]; }
    }
    const fs = []; let resto = arr.slice(0, /COMANDO|$/.exec(na).index).replace(/[ª°º]/g, ' '); while (fs.length < 2) { const [f, fin] = fecha(resto); if (!f) break; fs.push(f); resto = resto.slice(fin); }
    const dia = s => Date.UTC(+s.slice(0, 4), s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5, cerca = f => { if (!recibido) { const d = dia(fs[fs.length - 1]) - dia(f); return d >= 0 && d <= 2; } const d = dia(recibido) - dia(f); return d >= -1 && d <= 3; };
    let fe = fs.find(cerca) || null; if (fe && fe !== fs[0]) av.push('La fecha de inicio es de otra planilla: se usó la de cierre'); else if (!fe) { fe = recibido ? recibido.slice(0, 10) : null; av.push(fs.length && fe ? 'La fecha de la planilla no es la del mail: se usó la del mail' : 'La planilla no tiene fecha: se usó la del mail'); }
    return fe ? { cpr, fecha: fe, efectivos, superficie: sup, recorren: rec, total: tot || mv.size, km, moviles: [...mv.values()], avisos: av } : null;
  }
  const tablas = async b => { if (b[0] !== 0x50 || b[1] !== 0x4b) return ''; const z = await zip(b), s = []; if (!z['word/document.xml']) return ''; bloques(arbol(new TextDecoder().decode(await z['word/document.xml']()), 'El archivo Word está dañado.'), s, c => c.map(x => x.replace(/\s+/g, ' ').trim()).join('\t')); return s.join('\n'); };
  const GRV = R.graves.map(([k, n, a, b]) => [k, new RegExp(a), new RegExp(b)]), POLI_ = new RegExp(R.policia), ROBO_L = new RegExp(R.robo_l);
  function graves(d, ps = []) { // por qué un parte es grave, igual que en la PC
    const cab = norm(['calificacion', 'extracto', 'modalidad'].map(k => d[k] || '').join('\n')), rel = norm(d.sintesis || ''), r = GRV.filter(([, a, b]) => a.test(cab) || b.test(rel)).map(x => x[0]).filter(k => k !== 'robo' || (d.tipo || '').startsWith('Robo') || /ROBO|ASALTO/.test(cab)), pol = ps.filter(p => { const o = norm(p.ocupacion || ''); return POLI_.test(o) && !/RETIRAD|JUBILAD|\bEX\b/.test(o); });
    if (d.tipo === 'Robo calificado' && !r.includes('robo')) r.unshift('robo'); if (pol.length && d.tipo === 'Siniestro vial' && !r.includes('accidente')) r.push('accidente'); if (pol.some(p => p.rol === 'Imputado') && !r.includes('denunciado')) r.push('denunciado'); return r;
  }
  const filas = async b => { // las tablas como filas de celdas, con las vacías en su lugar
    let f = []; try { if (b[0] === 0x50) f = (await tablas(b)).split('\n').filter(x => x.includes('\t')).map(x => x.split('\t')); else if (b[0] === 0xd0) { let previa = false; for (const x of crudo(b).split('\x07\x07')) { const c = x.split('\x07'); if (c.length > 1) { const a = c[0].replace(/^\n+|\n+$/g, ''); f.push([previa && a.length < 120 ? a : a.slice(a.lastIndexOf('\n') + 1), ...c.slice(1)]); } previa = c.length > 1; } } } catch { return []; }
    return f.map(x => x.map(c => c.replace(/[\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200)).slice(0, 14)).filter(x => x.some(Boolean)).slice(0, 300);
  };
  // listados de la Coordinación: si nombra a un solo CPR es de ese; si reúne a varios, cada fila dice de cuál es
  const varios = h => { const v = new Set(); for (const y of h) for (const f of y.f) { const q = norm(f.join(' ')).replace(/\./g, ' '); if (/\b(?:C ?P ?R|CDO|CMDO|COMANDO|PREV\w*|RURAL)\b/.test(q)) for (const [c, , rx] of ORDEN_CPR) if (rx.test(q)) v.add(c); } return [...v]; };
  return { varios, arbol, graves, texto, tablas, filas, parte, planilla, norm, detectarCpr, NoLegible, zip, cfb, tipos: R.tipos.map(t => [t[0], t[1]]), contravenciones: R.tipos.filter(t => t[3]).map(t => t[0]), otras: R.tipos.filter(t => t[3] === null).map(t => t[0]), cprs: PERFIL.cprs };
})();
