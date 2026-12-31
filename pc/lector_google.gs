/**
 * Lector de SIPRE Gestión
 * Va dentro de la cuenta de Gmail de la sub coordinación. Solo lee: no puede enviar, mover ni borrar mails.
 * Entrega únicamente los mails con adjuntos Word, PDF o Excel, y el texto de invitaciones, reuniones y actos para la agenda.
 * De los enviados, solo los que llevan esos mismos adjuntos: cumplimientos y radiogramas propios.
 * De las órdenes y radiogramas, quién contestó en el mismo mail.
 * Cuando alguien busca desde la app, los mails que coinciden y el adjunto que elija abrir, de cualquier tipo.
 * Solo se los entrega a quien tenga la clave de la app.
 * Lleva la lista de los equipos que entran con esa clave: nombre, versión, casillas que leen y última vez.
 */
const HUELLA = '__HUELLA__';
const BUSCAR = x => 'has:attachment {filename:doc filename:docx filename:rtf filename:pdf' + (x ? ' filename:xls filename:xlsx' : '') + '} -in:sent after:';
const EVENTOS = '-in:sent -subject:radiograma {subject:invitacion subject:invita subject:invitamos subject:foro subject:reunion subject:acto subject:ceremonia subject:aniversario subject:jornada subject:convocatoria subject:citacion subject:evento subject:desfile subject:agasajo subject:reprogramacion "lo invita" "los invita" "se invita" "adjunta invitacion" "agrado de invitar"} after:';
const ORDENES = ['in:sent {subject:rad subject:radiograma subject:stud subject:solicitud subject:nota subject:orden "acuse recibo"} after:', '-in:sent from:{czsro coordinacion} {"acuse recibo" "acuse de recibo" "con termino"} after:'];
const ES_EVENTO = /INVIT|FORO|REUNION|ACTO|CEREMONIA|ANIVERSARIO|JORNADA|CONVOCA|CITACION|EVENTO|DESFILE|AGASAJO|REPROGRAMA/;

function doGet() {
  return ContentService.createTextOutput('Lector de SIPRE Gestión en marcha.');
}

function doPost(e) {
  let r, quien = '';
  try {
    const p = JSON.parse(e.postData.contents);
    quien = String(p.e || '');
    const h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(p.k || '')).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
    if (h !== HUELLA) { r = { error: 'clave' }; anotar('mal'); }
    else if (p.t === 'equipos') r = equipos(p);
    else if (p.t === 'quien') { r = { casilla: Gmail.Users.getProfile('me').emailAddress, version: 5 }; if (p.eq) r.eq = equipos(p); }
    else if (p.t === 'listar') r = listar(p);
    else if (p.t === 'datos') r = { mails: ids(p, 50).map(datos) };
    else if (p.t === 'bajar') r = bajar(p);
    else if (p.t === 'textos') r = { mails: ids(p, 20).map(texto).filter(Boolean) };
    else if (p.t === 'hilos') r = { hilos: ids(p, 20).map(hilo) };
    else if (p.t === 'buscar') r = buscar(p);
    else if (p.t === 'adjunto') r = adjunto(p);
    else r = { error: 'pedido' };
  } catch (x) {
    r = { error: 'gmail', detalle: String((x && x.message) || x).slice(0, 300) };
  }
  if (!r.error && !(r.eq || /^[0-9a-f]{16}$/.test(quien))) anotar('sin');
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

// Cuándo fue la última vez que alguien entró sin identificarse ('sin') o con una clave equivocada ('mal'). Se anota cada cinco minutos como mucho y nunca frena la lectura.
function anotar(k) {
  try {
    const c = CacheService.getScriptCache();
    if (c.get(k)) return;
    c.put(k, '1', 300);
    PropertiesService.getScriptProperties().setProperty(k, String(Date.now()));
  } catch (x) { /* es un dato de más */ }
}

// Equipos con la clave. Cada uno avisa que está; acá solo se guarda lo que dice, y a los seis meses sin entrar se borra.
function equipos(p) {
  const g = PropertiesService.getScriptProperties(), h = Date.now(), e = p.eq || {}, t = (x, n) => String(x || '').slice(0, n), l = [];
  if (/^[0-9a-f]{16}$/.test(e.id)) {
    let a = {}; try { a = JSON.parse(g.getProperty('eq:' + e.id)) || {}; } catch (x) { /* es nuevo */ }
    g.setProperty('eq:' + e.id, JSON.stringify({ n: t(e.n, 60), t: e.t === 'cel' ? 'cel' : 'pc', v: t(e.v, 12), a: e.a ? 1 : 0, c: (e.c || []).slice(0, 12).map(x => t(x, 80)), p: a.p || h, u: h }));
  }
  const todo = g.getProperties();
  Object.keys(todo).filter(k => k.indexOf('eq:') === 0).forEach(k => {
    try { const x = JSON.parse(todo[k]); if (h - x.u > 180 * 864e5) g.deleteProperty(k); else { x.id = k.slice(3); l.push(x); } } catch (y) { g.deleteProperty(k); }
  });
  return { l: l.slice(0, 200), h: h, sin: Number(todo.sin) || 0, mal: Number(todo.mal) || 0 };
}

function ids(p, max) {
  return (p.ids || []).slice(0, max).filter(x => /^[0-9a-f]{6,24}$/.test(x));
}

function listar(p) {
  const o = { q: (p.agenda ? EVENTOS : p.ordenes ? ORDENES[p.ordenes === 'env' ? 0 : 1] : p.enviados ? BUSCAR(p.xls).replace('-in:sent', 'in:sent') : BUSCAR(p.xls)) + Math.floor(p.desde) + (p.hasta ? ' before:' + Math.floor(p.hasta) : ''), maxResults: 100 };
  if (p.pag) o.pageToken = String(p.pag);
  const l = Gmail.Users.Messages.list('me', o);
  return { ids: (l.messages || []).map(m => m.id), pag: l.nextPageToken || null };
}

function datos(id) {
  const m = Gmail.Users.Messages.get('me', id, { format: 'metadata', metadataHeaders: ['From', 'Subject', 'Message-ID'] }), c = {};
  ((m.payload && m.payload.headers) || []).forEach(h => { c[h.name.toLowerCase()] = h.value; });
  return { id: id, de: c.from || '', asunto: c.subject || '', mid: c['message-id'] || '', fecha: Number(m.internalDate) };
}

// Quién contestó una orden o un radiograma: remitente, fecha y el comienzo de cada respuesta del mismo hilo.
function hilo(id) {
  const x = Gmail.Users.Messages.get('me', id, { format: 'metadata', metadataHeaders: ['From', 'To', 'Cc', 'Subject'] });
  const cab = m => { const c = {}; ((m.payload && m.payload.headers) || []).forEach(h => { c[h.name.toLowerCase()] = h.value; }); return c; }, c = cab(x);
  const h = Gmail.Users.Threads.get('me', x.threadId, { format: 'metadata', metadataHeaders: ['From'] });
  return { id: id, hilo: x.threadId, asunto: c.subject || '', de: c.from || '', para: [c.to, c.cc].filter(Boolean).join(', ').slice(0, 4000), fecha: Number(x.internalDate), m: (h.messages || []).map(m => ({ id: m.id, de: cab(m).from || '', fecha: Number(m.internalDate), t: String(m.snippet || '').slice(0, 140) })) };
}

// Búsqueda pedida desde la app: asunto, remitente, fecha y nombres de los adjuntos.
function buscar(p) {
  const o = { q: String(p.q || '').slice(0, 300), maxResults: 20 };
  if (o.q.trim().length < 3) return { mails: [], pag: null };
  if (p.pag) o.pageToken = String(p.pag);
  const l = Gmail.Users.Messages.list('me', o);
  return { pag: l.nextPageToken || null, mails: (l.messages || []).map(x => {
    const m = Gmail.Users.Messages.get('me', x.id, { format: 'full' }), c = {};
    ((m.payload && m.payload.headers) || []).forEach(h => { c[h.name.toLowerCase()] = h.value; });
    return { id: m.id, de: c.from || '', asunto: c.subject || '', fecha: Number(m.internalDate), t: String(m.snippet || '').slice(0, 160), adj: partes(m.payload).map(a => a.filename) };
  }) };
}
function partes(x) { return (x.filename ? [x] : []).concat(...(x.parts || []).map(partes)); }
function adjunto(p) {
  const id = ids({ ids: [p.id] }, 1)[0], a = id && partes(Gmail.Users.Messages.get('me', id, { format: 'full' }).payload)[Number(p.n)];
  if (!a) return { nombre: '', b64: '' };
  if (a.body.size > 12e6) return { nombre: a.filename, b64: '', error: 'El archivo pesa demasiado.' };
  const d = a.body.data && a.body.data.length ? a.body.data : Gmail.Users.Messages.Attachments.get('me', id, a.body.attachmentId).data;
  return { nombre: a.filename, tipo: a.mimeType || '', b64: typeof d === 'string' ? d.replace(/-/g, '+').replace(/_/g, '/') : Utilities.base64Encode(d) };
}

// Texto de una invitación, reunión o acto. De cualquier otro mail no entrega nada.
function texto(id) {
  const m = Gmail.Users.Messages.get('me', id, { format: 'full' }), c = {}, adj = [], t = {};
  ((m.payload && m.payload.headers) || []).forEach(h => { c[h.name.toLowerCase()] = h.value; });
  const ver = x => {
    (x.parts || []).forEach(ver);
    const ty = x.mimeType || '';
    if (x.filename) { if (adj.indexOf(x.filename) < 0) adj.push(x.filename); return; }
    if ((ty !== 'text/plain' && ty !== 'text/html') || t[ty] || !x.body || !x.body.data) return;
    const d = x.body.data, b = Utilities.newBlob(typeof d === 'string' ? Utilities.base64DecodeWebSafe(d) : d);
    t[ty] = b.getDataAsString('UTF-8');
  };
  ver(m.payload);
  const s = t['text/plain'] || (t['text/html'] || '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<br[^>]*>|<\/(p|div|tr|li)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  if (!ES_EVENTO.test(((c.subject || '') + ' ' + s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase())) return null;
  return { id: id, de: c.from || '', asunto: c.subject || '', fecha: Number(m.internalDate), texto: s.slice(0, 6000), adj: adj };
}

// Entrega hasta ocho mails por vez; si pesan mucho corta antes, y la app pide el resto en otra vuelta.
function bajar(p) {
  const r = [], t = Date.now(), omitir = p.omitir ? new RegExp(p.omitir) : null, norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  let peso = 0;
  for (const id of ids(p, 8)) {
    if (r.length && (peso > 10e6 || Date.now() - t > 120000)) break;
    const adj = [];
    const ver = x => {
      (x.parts || []).forEach(ver);
      const n = x.filename || '', ty = x.mimeType || '', pdf = /\.pdf$/i.test(n) || ty === 'application/pdf';
      const xls = /\.xlsx?$/i.test(n) || /ms-excel|spreadsheetml/.test(ty);
      if (xls ? !p.xls || (omitir && omitir.test(norm(n))) : !pdf && !/\.(docx?|rtf)$/i.test(n) && !/msword|wordprocessingml/.test(ty)) return;
      const a = { nombre: n || 'parte.docx', pdf: pdf }, b = x.body || {};
      if (pdf && !p.pdf) { adj.push(a); return; }
      if (b.size > 12e6) { a.error = 'El adjunto pesa demasiado'; adj.push(a); return; }
      const d = b.data && b.data.length ? b.data : Gmail.Users.Messages.Attachments.get('me', id, b.attachmentId).data;
      a.b64 = typeof d === 'string' ? d.replace(/-/g, '+').replace(/_/g, '/') : Utilities.base64Encode(d);
      peso += a.b64.length;
      adj.push(a);
    };
    ver(Gmail.Users.Messages.get('me', id, { format: 'full' }).payload);
    r.push({ id: id, adj: adj });
  }
  return { mails: r };
}
