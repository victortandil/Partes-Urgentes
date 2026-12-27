/**
 * Lector de Partes Urgentes
 * Va dentro de la cuenta de Gmail de la sub coordinación. Solo lee: no puede enviar, mover ni borrar mails.
 * Entrega únicamente los mails con adjuntos Word, PDF o Excel, y solo a quien tenga la clave de la app.
 */
const HUELLA = '__HUELLA__';
const BUSCAR = x => 'has:attachment {filename:doc filename:docx filename:rtf filename:pdf' + (x ? ' filename:xls filename:xlsx' : '') + '} -in:sent after:';

function doGet() {
  return ContentService.createTextOutput('Lector de Partes Urgentes en marcha.');
}

function doPost(e) {
  let r;
  try {
    const p = JSON.parse(e.postData.contents);
    const h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(p.k || '')).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
    if (h !== HUELLA) r = { error: 'clave' };
    else if (p.t === 'quien') r = { casilla: Gmail.Users.getProfile('me').emailAddress, version: 2 };
    else if (p.t === 'listar') r = listar(p);
    else if (p.t === 'datos') r = { mails: ids(p, 50).map(datos) };
    else if (p.t === 'bajar') r = bajar(p);
    else r = { error: 'pedido' };
  } catch (x) {
    r = { error: 'gmail', detalle: String((x && x.message) || x).slice(0, 300) };
  }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function ids(p, max) {
  return (p.ids || []).slice(0, max).filter(x => /^[0-9a-f]{6,24}$/.test(x));
}

function listar(p) {
  const o = { q: BUSCAR(p.xls) + Math.floor(p.desde) + (p.hasta ? ' before:' + Math.floor(p.hasta) : ''), maxResults: 100 };
  if (p.pag) o.pageToken = String(p.pag);
  const l = Gmail.Users.Messages.list('me', o);
  return { ids: (l.messages || []).map(m => m.id), pag: l.nextPageToken || null };
}

function datos(id) {
  const m = Gmail.Users.Messages.get('me', id, { format: 'metadata', metadataHeaders: ['From', 'Subject', 'Message-ID'] }), c = {};
  ((m.payload && m.payload.headers) || []).forEach(h => { c[h.name.toLowerCase()] = h.value; });
  return { id: id, de: c.from || '', asunto: c.subject || '', mid: c['message-id'] || '', fecha: Number(m.internalDate) };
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
