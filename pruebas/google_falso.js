// Imita lo justo de Google: corre el lector de verdad (pc/lector_google.gs) con un Gmail inventado, y responde con la misma redirección que usa Apps Script.
const http = require('http'), vm = require('vm'), crypto = require('crypto');
let WEB = {}, CTX = null, MAILS = [], salida = new Map(), cuenta = { listar: 0, datos: 0, bajar: 0 }, modo = '';
const firmados = b => [...b].map(x => x > 127 ? x - 256 : x);
const Gmail = { Users: {
  Threads: { get: (yo, h) => ({ messages: MAILS.filter(m => (m.hilo || m.id) === h).sort((a, b) => a.fecha - b.fecha).map(m => ({ id: m.id, internalDate: String(m.fecha), snippet: m.texto || '', payload: { headers: [{ name: 'From', value: m.de }] } })) }) },
  getProfile: () => ({ emailAddress: process.argv[3] || 'casilla@ejemplo.test' }),
  Messages: {
    list(yo, o) {
      if (/filename:dmpt|filename:vademecum|subject:"(?:cop|orden de servicio)"/.test(o.q)) { const rx = /dmpt/.test(o.q) ? /dmpt/i : /vademecum/.test(o.q) ? /vademecum/i : /"cop"/.test(o.q) ? /c\.? ?o\.? ?p\b/i : /orden (de )?(scio|servicio)/i, l = MAILS.filter(m => !m.env && m.adj.length && (rx.test(m.asunto) || m.adj.some(a => rx.test(a.nombre)))); return { messages: l.length ? l.map(m => ({ id: m.id })) : undefined }; }
      if (!/after:/.test(o.q)) { const w = [...o.q.matchAll(/"([^"]+)"/g)].map(m => m[1].toLowerCase()), pal = w.length ? w : [o.q.toLowerCase()]; return { messages: MAILS.filter(m => pal.some(p => (m.asunto + ' ' + (m.texto || '')).toLowerCase().includes(p))).slice(0, 20).map(m => ({ id: m.id })) }; }
      const d = +/after:(\d+)/.exec(o.q)[1], h = /before:(\d+)/.exec(o.q); const env = /\} in:sent after:/.test(o.q), ag = /^-in:sent -subject:radiograma \{subject:invitacion /.test(o.q); if (!ag && !/^(?:in:sent \{subject:rad |-in:sent from:\{(?:czsro coord|superint))/.test(o.q) && !/^has:attachment (?:\{filename:doc |after:\d+ before:\d+$)/.test(o.q) || o.maxResults > 500) throw new Error('consulta rara ' + o.q);
      if (modo === 'sinordenes' && /^(?:in:sent \{subject:rad |-in:sent from)/.test(o.q)) throw new Error('Gmail no acepta esa consulta');
      const ex = [...o.q.matchAll(/filename:(\w+)/g)].map(m => '.' + m[1]), oe = o.q.startsWith('in:sent {subject:rad '), or = /^-in:sent from:\{(?:czsro coord|superint)/.test(o.q), l = MAILS.filter(m => oe ? m.env && /^rad/i.test(m.asunto) && m.fecha / 1000 >= d : or ? /coordinacion/.test(m.de) && /acuse/i.test(m.asunto) && m.fecha / 1000 >= d : (!!m.env === env || !ex.length && !ag) && (ag ? /invit|foro|reuni/i.test(m.asunto + (m.texto || '')) : m.adj.some(a => !ex.length || ex.some(e => a.nombre.endsWith(e)))) && m.fecha / 1000 >= d && (!h || m.fecha / 1000 < +h[1])).sort((a, b) => b.fecha - a.fecha), i = +(o.pageToken || 0), n = 15; // páginas chicas, para probar la paginación
      return { messages: l.length ? l.slice(i, i + n).map(m => ({ id: m.id })) : undefined, nextPageToken: i + n < l.length ? String(i + n) : undefined };
    },
    get(yo, id, o) {
      const m = MAILS.find(x => x.id === id); if (!m) throw new Error('Requested entity was not found.');
      const headers = [['From', m.de], ['Subject', m.asunto], ['Message-ID', `<${m.mid || m.id}@ejemplo.test>`]].map(([name, value]) => ({ name, value }));
      if (o.format === 'metadata') return { id, threadId: m.hilo || id, internalDate: String(m.fecha), payload: { headers: [...headers, { name: 'To', value: m.para || '' }] } };
      return { id, snippet: m.texto || '', internalDate: String(m.fecha), payload: { mimeType: 'multipart/mixed', filename: '', headers, parts: [{ mimeType: 'text/plain', filename: '', body: { size: 3, data: firmados(Buffer.from(m.texto || 'hola')) } }, ...m.adj.map((a, i) => ({ mimeType: a.nombre.endsWith('pdf') ? 'application/pdf' : 'application/octet-stream', filename: a.nombre, body: { attachmentId: String(i), size: a.b64.length } }))] } };
    },
    Attachments: { get(yo, id, i) { return { data: firmados(Buffer.from(MAILS.find(x => x.id === id).adj[+i].b64, 'base64')) }; } } // Apps Script entrega bytes con signo
  }
} };
const Utilities = { DigestAlgorithm: { SHA_256: 1 }, computeDigest: (a, s) => firmados(crypto.createHash('sha256').update(s, 'utf8').digest()), newBlob: d => ({ getDataAsString: () => Buffer.from(d.map(x => x & 255)).toString('utf8') }), base64Encode: d => Buffer.from(d.map(x => x & 255)).toString('base64') };
const ContentService = { MimeType: { JSON: 'application/json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) };
const PROPS = new Map(), PropertiesService = { getScriptProperties: () => ({ getProperty: k => PROPS.has(k) ? PROPS.get(k) : null, setProperty: (k, v) => { PROPS.set(k, String(v)); }, deleteProperty: k => { PROPS.delete(k); }, getProperties: () => Object.fromEntries(PROPS) }) }, CacheService = { getScriptCache: () => ({ get: () => null, put() { } }) };
http.createServer((q, r) => {
  let c = []; q.on('data', x => c.push(x)); q.on('end', () => {
    const b = Buffer.concat(c).toString('utf8'), fin = (n, t, h = {}) => { r.writeHead(n, { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json', ...h }); r.end(t); };
    if (q.url === '/codigo') { CTX = vm.createContext({ Gmail, Utilities, ContentService, PropertiesService, CacheService }); vm.runInContext(b, CTX); return fin(200, '{}'); }
    if (q.url === '/paginas') { WEB = JSON.parse(b); return fin(200, '{}'); }
    if (q.url.startsWith('/web?')) { const u = new URL(q.url, 'http://x').searchParams.get('u'), k = Object.keys(WEB).find(x => u.replace("news.google", "bing").includes(x)); if (k && WEB[k].startsWith('b64:')) return fin(200, Buffer.from(WEB[k].slice(4), 'base64'), { 'Content-Type': 'image/png' }); return fin(k ? 200 : 404, k ? WEB[k] : '', { 'Content-Type': 'text/html' }); }
    if (q.url === '/mails') { MAILS = JSON.parse(b); return fin(200, '{}'); }
    if (q.url === '/mas') { MAILS.push(...JSON.parse(b)); return fin(200, '{}'); }
    if (q.url === '/modo') { modo = b; return fin(200, '{}'); }
    if (q.url === '/cuenta') { const t = JSON.stringify(cuenta); cuenta = { listar: 0, datos: 0, bajar: 0 }; return fin(200, t); }
    if (q.url.startsWith('/eco')) { const t = salida.get(q.url); salida.delete(q.url); return fin(t ? 200 : 404, t || ''); }
    if (q.url === '/exec' && q.method === 'POST') {
      if (modo === 'ingreso') return fin(200, '<html>accounts.google.com</html>', { 'Content-Type': 'text/html' }); if (modo === 'caido') return fin(500, 'x');
      if (!/^text\/plain/.test(q.headers['content-type'] || '')) return fin(400, 'x'); const t = JSON.parse(b).t; if (t in cuenta) cuenta[t]++; if (modo === 'lento' && t === 'bajar') { const h = Date.now() + 350; while (Date.now() < h); } // para que la lectura dure
      const fr = /^(minuto|dia):(\d+)$/.exec(modo); if (fr && (t === 'datos' || t === 'bajar') && +fr[2] > 0) { modo = `${fr[1]}:${fr[2] - 1}`; const k = '/eco?' + crypto.randomUUID(); salida.set(k, JSON.stringify({ error: 'gmail', detalle: fr[1] === 'dia' ? 'Service invoked too many times for one day: gmail.' : "API call to gmail.users.messages.get failed with error: Quota exceeded for quota metric 'Queries' and limit 'Queries per minute per user'" })); return fin(302, '', { Location: k }); }
      CTX.pedido = b; const o = vm.runInContext('doPost({ postData: { contents: pedido } })', CTX).t, k = '/eco?' + crypto.randomUUID(); salida.set(k, o); return fin(302, '', { Location: k });
    }
    fin(404, '');
  });
}).listen(+process.argv[2], '0.0.0.0');
