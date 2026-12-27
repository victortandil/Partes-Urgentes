'use strict';
// App del celular: lee la casilla por su cuenta, con el lector instalado en la cuenta de Google,
// interpreta los partes en el teléfono y los guarda cifrados. No depende de la PC ni de otro servidor.
const N = window.Nativo || null, EN_PRUEBA = N ? N.prueba() : !!window.__prueba;
const VERSION_APP = N ? N.version() : '0.0.0', REPO = 'victortandil/Partes-Urgentes', VERSION = 3; // VERSION: del lector de partes
const guardado = { leer: k => N ? N.leer(k) : localStorage.getItem('s-' + k), poner: (k, v) => N ? N.guardar(k, v) : v === null ? localStorage.removeItem('s-' + k) : localStorage.setItem('s-' + k, v) };
const esperar = ms => new Promise(r => setTimeout(r, ms));
let VIN = null; // vínculo con el lector: dirección, clave, nombre y casilla
const CAMPOS = ['cpr', 'nro', 'anio', 'extracto', 'tipo', 'fecha', 'hora', 'fecha_conocimiento', 'lugar', 'localidad', 'partido', 'cuartel', 'lat', 'lon', 'jurisdiccion', 'juzgado', 'fiscalia', 'calificacion', 'ipp', 'modalidad', 'zona', 'periodo', 'esclarecido', 'sustraidos', 'secuestrados', 'sintesis', 'personal', 'confeccion', 'firma'];

// ---------------------------------------------------------------- guardado en el teléfono, siempre cifrado
const enc = new TextEncoder(), dec = new TextDecoder();
const aB64 = b => { let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(t); };
const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const BD = {
  db: null, k: null, mac: null, fallo: false, cola: Promise.resolve(), mem: { docs: new Map(), mails: new Map(), edits: new Map(), meta: new Map() },
  async abrir() {
    let c = guardado.leer('disco'); if (!c) { c = aB64(crypto.getRandomValues(new Uint8Array(32))); guardado.poner('disco', c); this.nueva = true; }
    const b = deB64(c); this.k = await crypto.subtle.importKey('raw', b, 'AES-GCM', false, ['encrypt', 'decrypt']); this.mac = await crypto.subtle.importKey('raw', b, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    this.db = await new Promise((ok, mal) => { const r = indexedDB.open('partes', 1); r.onupgradeneeded = () => Object.keys(this.mem).forEach(s => r.result.createObjectStore(s)); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
    if (this.nueva) { await this.vaciar(...Object.keys(this.mem)); return; }
    for (const s of Object.keys(this.mem)) for (const x of await this.op(s, 'readonly', t => t.getAll())) try { const { k, v } = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: x.n, additionalData: enc.encode(s) }, this.k, x.z))); this.mem[s].set(k, v); } catch (e) { console.warn('registro ilegible en ' + s); }
  },
  op(s, modo, f) { return new Promise((ok, mal) => { const t = this.db.transaction(s, modo), r = f(t.objectStore(s)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => mal(t.error || new Error('No hay lugar')); }); },
  // en orden: dos cambios seguidos del mismo dato no se pueden cruzar
  escribir(f) { return this.cola = this.cola.then(f).catch(e => { console.warn(e); if (!this.fallo) { this.fallo = true; avisar('No se pudo guardar en el teléfono. Puede que no quede lugar libre.', 9000); } }); },
  async clave(s, k) { return hex(await crypto.subtle.sign('HMAC', this.mac, enc.encode(s + '|' + k))); },
  poner(s, k, v) { this.mem[s].set(k, v); const t = JSON.stringify({ k, v }); this.escribir(async () => { const n = crypto.getRandomValues(new Uint8Array(12)), z = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: n, additionalData: enc.encode(s) }, this.k, enc.encode(t)), id = await this.clave(s, k); await this.op(s, 'readwrite', o => o.put({ n, z }, id)); }); },
  async vaciar(...ss) { await this.cola; for (const s of ss) { this.mem[s].clear(); await this.op(s, 'readwrite', o => o.clear()); } }
};

// ------------------------------------------------------------ armar los hechos
let HECHOS = [], PENDIENTES = [], PLANILLAS = [], marca = 1;
const numero = id => parseInt(id.slice(-12), 16);
function mismoHecho(h, d, ps) {
  if (h.ipp && d.ipp) return h.ipp.slice(-15) === d.ipp.slice(-15);
  const comun = ps.some(p => p.dni && h.personas.some(q => q.dni === p.dni));
  if (h.fecha && d.fecha && h.fecha !== d.fecha) return comun && h.tipo === d.tipo;
  return comun || h.tipo === d.tipo && h.hora === d.hora;
}
// cuando mejora el lector de partes, vuelve a interpretar el texto ya guardado, sin bajar nada
async function releer() {
  const l = [...BD.mem.docs].filter(([, x]) => x.r && x.v !== VERSION); if (!l.length) return; let t = performance.now();
  for (const [k, x] of l) { if (x.r.es_parte || x.texto) try { x.plan = Lector.planilla(x.texto, x.cab, x.hora || x.fecha); x.r = x.plan ? NADA : Lector.parte(x.texto, x.cab, x.archivo, x.asunto, x.cprMail); } catch (e) { console.error(e); } x.v = VERSION; BD.poner('docs', k, x); if (performance.now() - t > 40) { await esperar(0); t = performance.now(); } }
  mostrar();
}
function armar() {
  const l = [], por = new Map(); PENDIENTES = []; PLANILLAS = [];
  for (const [k, x] of [...BD.mem.docs].sort((a, b) => a[1].recibido - b[1].recibido || (a[0] < b[0] ? -1 : 1))) {
    const res = BD.mem.edits.has('R|' + k); if (x.error) { if (x.importa && !res) PENDIENTES.push({ ...x, id: k, detalle: x.error }); continue; }
    if (x.plan) { PLANILLAS.push({ ...x.plan, recibido: x.hora || x.fecha, nombre: x.archivo }); continue; }
    if (!x.r.es_parte) { if (x.importa && !res) PENDIENTES.push({ ...x, id: k, detalle: 'El documento no parece un parte urgente' }); continue; }
    const d = x.r.datos, ps = x.r.personas, av = [...x.r.avisos], a = { hash: k, nombre: x.archivo, recibido: x.fecha, url: x.url };
    const clave = d.cpr && d.nro && d.anio ? `${d.cpr}|${d.nro}|${d.anio}` : null, ig = clave && por.get(clave) || [], v = ig.find(h => mismoHecho(h, d, ps));
    if (v) {
      v.archivos.unshift(a); if (CAMPOS.every(c => (d[c] || null) === (v[c] || null))) continue;
      for (const c of CAMPOS) if (d[c] !== null && d[c] !== '' && d[c] !== undefined && !['cpr', 'nro', 'anio'].includes(c) && !(c === 'tipo' && d[c] === 'Otros')) v[c] = d[c];
      if (ps.length) v.personas = ps.map(p => ({ ...p }));
      v.avisos = [...new Set([...av.filter(t => !(v.lat !== null && t.startsWith('Sin coordenadas'))), 'Llegó otra versión de este parte y se actualizaron los datos: verificar'])]; continue;
    }
    if (ig.length) av.push(`El CPR ya usó el número ${d.nro} para otro hecho (${ig[0].tipo}, ${(ig[0].fecha || '').split('-').reverse().join('/')})`);
    const h = { ...d, id: numero(x.mid) * 8 + x.i, clave: k, personas: ps.map(p => ({ ...p })), avisos: av, archivos: x.url ? [a] : [] };
    l.push(h); if (clave) por.set(clave, [...ig, h]);
  }
  for (const [k, e] of BD.mem.edits) { // correcciones hechas en este dispositivo
    if (e.nulo || e.resuelto || /^F\|/.test(k)) continue;
    let h = l.find(x => x.clave === k); if (!h && e.nuevo) { h = { id: e.id, clave: k, personas: [], avisos: [], archivos: [], ...Object.fromEntries(CAMPOS.map(c => [c, c === 'lat' || c === 'lon' ? null : ''])) }; l.push(h); }
    if (!h) continue; if (e.borrado) { l.splice(l.indexOf(h), 1); continue; }
    const n = h.archivos.length; Object.assign(h, e.datos); if (e.personas) h.personas = e.personas;
    if (e.visto !== undefined) h.avisos = n > e.visto ? h.avisos.filter(t => t.startsWith('Llegó')) : []; else if (h.lat !== null) h.avisos = h.avisos.filter(t => !t.includes('oordenadas'));
  }
  HECHOS = l; for (const h of l) h.estado = h.avisos.length ? 'revisar' : 'ok';
}

// ---------------------------------------------------------------- lectura de la casilla
const SIN = { estado: 'inicio', error: '', sinred: false };
let corriendo = null;
class Corte extends Error { constructor(t, tipo) { super(t); this.tipo = tipo; } }
async function pedir(t, d) {
  let ult = new Corte('Google no responde en este momento. La lectura sigue desde donde quedó.');
  for (let i = 0; i < 3; i++) {
    if (i) await esperar(EN_PRUEBA ? 400 : 2500 * i); if (!VIN) throw new Corte('Lectura detenida.');
    const c = new AbortController(), r = setTimeout(() => c.abort(), 330000); let j;
    try { const x = await fetch(VIN.u, { method: 'POST', body: JSON.stringify({ k: VIN.k, t, ...d }), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: c.signal, cache: 'no-store', credentials: 'omit' }); j = await x.json(); }
    catch (e) { ult = navigator.onLine === false || e instanceof TypeError ? new Corte('Sin conexión con Google.', 'red') : new Corte('El lector de la casilla respondió algo inesperado. Revisarlo desde la PC, Ajustes, Casilla de Gmail.'); continue; } finally { clearTimeout(r); }
    if (j.error === 'clave') throw new Corte('clave', 'clave');
    if (j.error) { const m = String(j.detalle || ''); if (/too many times|quota|limit/i.test(m)) throw new Corte('Google limitó las lecturas por hoy. Sigue sola más tarde.'); console.warn('lector: ' + m); ult = new Corte('Gmail respondió con un error. Se vuelve a intentar en la próxima lectura.'); continue; }
    return j;
  }
  throw ult;
}
// por la casilla también pasan planillas, radiogramas y mails de otras dependencias
const RUIDO = /PLANIL|CHOFER|\bAVL\b|\bALV\b|RADIOGRAMA|\bRAD\b|CIRCULAR|ORDEN DE SERVICIO|SUSPEN|(?:BAJA|SALIDA|VIAJE)\s+(?:DE\s+)?MOVIL|\bJPK\b|\bRAT\b/, PLANILLA = /PLANIL|CHOFER|\bAVL\b|\bALV\b|MOVILES/, SENAL = /\bP\.?\s?U\b|PARTE\s+URG|INFRAC|ABIGEATO|HURTO|\bROBO|ILICITO|DENUNCIA/;
function interesa(m) {
  const x = /^\s*"?([^"<]*)"?\s*<([^>]+)>/.exec(m.de) || [0, '', m.de], de = x[2].trim().toLowerCase(), q = Lector.norm(x[1] + ' ' + de).replaceAll('.', ''), a = Lector.norm(m.asunto);
  if (de === (VIN.c || '').toLowerCase()) return null; const cpr = !/CPR|PREVENCION RURAL/.test(q) ? null : /AZUL/.test(q) ? 'Azul' : /JUAREZ/.test(q) ? 'Juárez' : /RAUCH/.test(q) ? 'Rauch' : /FLORES/.test(q) ? 'Las Flores' : /TANDIL/.test(q) ? 'Tandil' : null;
  return SENAL.test(a) || cpr && (!RUIDO.test(a) || PLANILLA.test(a) && m.fecha > Date.now() - 100 * 864e5) ? { de, cpr } : null;
}
const seg = d => Math.floor(+d / 1000);
// repaso: mails ya vistos que la versión anterior salteaba y ahora pueden traer una planilla de móviles
const saltado = m => m.nada || m.listo && m.cpr && !SENAL.test(Lector.norm(m.asunto || ''));
async function listar(desde, hasta, repaso) {
  let pag; do {
    const p = await pedir('listar', { desde: seg(desde), hasta: hasta ? seg(hasta) : null, pag }), nuevos = p.ids.filter(i => !BD.mem.mails.has(i) || repaso && saltado(BD.mem.mails.get(i))), g = []; for (let i = 0; i < nuevos.length; i += 50) g.push(nuevos.slice(i, i + 50));
    for (const ids of g) for (const m of (await pedir('datos', { ids })).mails) { const x = interesa(m); BD.poner('mails', m.id, x ? { listo: false, cpr: x.cpr, asunto: m.asunto, de: x.de, fecha: new Date(m.fecha).toISOString() } : { listo: true, nada: true }); }
    pag = p.pag; barra();
  } while (pag);
}
const NADA = { es_parte: false, datos: {}, personas: [], avisos: [] }, horaMail = f => { const d = new Date(f); return `${iso(d)} ${d.toTimeString().slice(0, 5)}`; };
async function anotar(mid, m, adj) {
  const pdf = adj.filter(a => a.pdf), word = adj.filter(a => !a.pdf); let i = 0;
  for (const a of word.length ? word : pdf) {
    const nom = a.nombre, rot = Lector.norm(m.asunto + ' ' + nom), x = { mid, i: Math.min(i, 7), archivo: nom, asunto: m.asunto, de: m.de, cprMail: m.cpr, url: '', recibido: +new Date(m.fecha) || 0, fecha: iso(new Date(m.fecha)), importa: /\bP\.?\s?U\b|PARTE\s+URG/.test(rot) && !RUIDO.test(rot) };
    if (a.pdf) x.error = 'Llegó en PDF: hay que cargarlo a mano'; else if (a.error) x.error = a.error;
    else try { [x.texto, x.cab] = await Lector.texto(deB64(a.b64)); x.hora = horaMail(m.fecha); x.plan = Lector.planilla(x.texto, x.cab, x.hora); x.r = x.plan ? NADA : Lector.parte(x.texto, x.cab, nom, m.asunto, m.cpr); x.v = VERSION; if (!x.plan && !x.r.es_parte && !x.importa) x.texto = x.cab = ''; } catch (e) { x.error = e.message; }
    if (!x.error || x.importa) BD.poner('docs', `${mid}#${i}`, x); i++;
  }
  BD.poner('mails', mid, { ...m, listo: true });
}
const faltan = () => [...BD.mem.mails].filter(([, m]) => !m.listo).sort((a, b) => a[1].fecha < b[1].fecha ? 1 : -1);
async function vaciarCola() {
  const cola = faltan(), libre = new Map(cola); let t = Date.now(), n = 0;
  const obrero = async () => {
    for (let g; (g = [...libre.keys()].slice(0, 6)).length;) {
      const m = new Map(g.map(i => [i, libre.get(i)])); g.forEach(i => libre.delete(i));
      const r = (await pedir('bajar', { ids: g })).mails; if (!r.length) throw new Corte('El lector no entregó los adjuntos. Se vuelve a intentar en la próxima lectura.');
      for (const x of r) { await anotar(x.id, m.get(x.id), x.adj); m.delete(x.id); n++; } m.forEach((v, k) => libre.set(k, v)); barra();
      if (n < 20 || Date.now() - t > 12000) { t = Date.now(); mostrar(); }
    }
  };
  await Promise.all([obrero(), obrero(), obrero()]);
}
function mostrar() { armar(); marca++; if (!$('#marco')) return; if (S.ubicar || $('dialog') || (document.activeElement && document.activeElement.closest('#filtros'))) return; S.marca = String(marca); refrescar(true).then(() => { if ($('#filtros')) filtros(); }); }
const MESN = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const mesesLeer = () => { const h = new Date(); return Array.from({ length: 12 }, (_, i) => new Date(h.getFullYear(), h.getMonth() - i, 1)); }, claveMes = d => `mes-${d.getFullYear()}-${d.getMonth()}`;
function sincronizar() {
  if (corriendo) return corriendo; if (!VIN) return Promise.resolve(0);
  return corriendo = (async () => {
    SIN.error = ''; SIN.mes = null; SIN.estado = 'leyendo'; barra(); const antes = new Set(HECHOS.map(h => h.id)), h = new Date(), ult = BD.mem.meta.get('ultima'); if (N) N.despierto(true);
    try {
      if (!ult) BD.poner('meta', 'planillas', 1);
      await listar(ult ? ult - 3 * 864e5 : mesesLeer()[0]); await vaciarCola();
      if (!BD.mem.meta.has('planillas')) { await listar(Date.now() - 100 * 864e5, null, true); await vaciarCola(); BD.poner('meta', 'planillas', 1); }
      for (const d of mesesLeer()) { // de lo más nuevo a lo más viejo; cada mes completo se anota y no se vuelve a leer
        if (BD.mem.meta.has(claveMes(d))) continue; SIN.mes = d; barra(); await listar(d, new Date(d.getFullYear(), d.getMonth() + 1, 1)); await vaciarCola(); BD.poner('meta', claveMes(d), 1);
      }
      BD.poner('meta', 'ultima', +h); SIN.estado = 'listo';
    } catch (e) {
      if (e.tipo === 'clave') { await bloquear(); return 0; }
      if (!(e instanceof Corte)) console.error(e); SIN.estado = e.tipo === 'red' ? 'sinred' : 'error'; SIN.error = e instanceof Corte ? e.message : 'La lectura se cortó. Se vuelve a intentar en la próxima.';
    } finally { corriendo = null; if (N) N.despierto(false); }
    if (VIN) mostrar(); barra(); return HECHOS.filter(x => !antes.has(x.id)).length;
  })();
}
const horaDe = t => t ? `${fch(iso(new Date(t)))} ${new Date(t).toTimeString().slice(0, 5)}` : '';
function barra() {
  if (!$('#marco')) return; const f = faltan().length, u = BD.mem.meta.get('ultima'), nm = mesesLeer().filter(d => !BD.mem.meta.has(claveMes(d))).length;
  if (SIN.estado === 'leyendo') return franja('fred', u && !nm && !f ? 'Buscando partes nuevos...' : `Leyendo ${SIN.mes ? MESN[SIN.mes.getMonth()] : 'los últimos partes'}: ${HECHOS.length} hechos cargados${f ? `, ${f} mails en cola` : ''}.${nm ? ` Faltan ${nm} ${nm === 1 ? 'mes' : 'meses'}. No cerrar la app.` : ''}`);
  if (SIN.estado === 'sinred') return franja('fred', u ? `Sin conexión. Partes al ${horaDe(u)}.` : 'Sin conexión.', el('button.btn', { onclick: intentar(() => actualizarPartes()) }, 'Reintentar'));
  franja('fred', SIN.estado === 'error' ? SIN.error : '', SIN.estado === 'error' ? el('button.btn', { onclick: intentar(() => actualizarPartes()) }, 'Reintentar') : null);
}
actualizarPartes = async () => { const n = await sincronizar(); if (!VIN) return; if (SIN.error) throw new Error(SIN.error); avisar(n ? n === 1 ? 'Llegó 1 parte nuevo.' : `Llegaron ${n} partes nuevos.` : 'No hay partes nuevos.'); };
AL_ARMAR.push(barra);

// ------------------------------------------------------------ lo que la pantalla le pide al servidor
const falla = t => { throw new Error(t); };
function limpiarEntrada(d) {
  const o = {}; for (const c of CAMPOS) if (c in d) { let x = typeof d[c] === 'string' ? d[c].trim() : d[c]; if (['lat', 'lon', 'nro', 'anio'].includes(c)) { x = x === '' || x === null ? null : Number(String(x).replace(',', '.')); if (Number.isNaN(x)) falla(c === 'lat' || c === 'lon' ? 'Las coordenadas no son válidas.' : 'El número y el año van solo con números.'); } o[c] = x; }
  if (o.lat != null && !(o.lat < -21 && o.lat > -56) || o.lon != null && !(o.lon < -53 && o.lon > -74)) falla('Las coordenadas van con signo menos, por ejemplo -37.47 y -58.83.'); if ('lat' in o && (o.lat === null) !== (o.lon === null)) falla('Faltan la latitud o la longitud.');
  return o;
}
window.API_PROPIA = async (ruta, metodo, d) => {
  const [a, id, sub] = ruta.split('/');
  if (ruta === 'estado') { const u = BD.mem.meta.get('ultima'); return { instalado: true, local: true, demo: false, version: VERSION_APP, usuario: { id: 1, usuario: VIN.n, nombre: VIN.n, rol: 'coordinacion', cpr: null }, cprs: Lector.cprs, tipos: Lector.tipos, contravenciones: Lector.contravenciones, marca: String(marca), correo_listo: true, pendientes: HECHOS.filter(h => h.estado === 'revisar').length + PENDIENTES.length, lectura: SIN.error ? { ok: false, error: SIN.error, cuando: '' } : u ? { ok: true, cuando: `${iso(new Date(u))} ${new Date(u).toTimeString().slice(0, 5)}` } : null }; }
  if (a === 'hechos') {
    if (!id && metodo === 'GET') return HECHOS.map(h => ({ ...h, imputados: h.personas.filter(p => p.rol === 'Imputado').length, gente: h.personas.map(p => `${p.nombre || ''} ${p.dni || ''}`).join(' ') })).sort((x, y) => (y.fecha || '9').localeCompare(x.fecha || '9') || (y.hora || '').localeCompare(x.hora || ''));
    if (!id) { const o = limpiarEntrada(d); if (!o.cpr || !o.fecha || !o.tipo) falla('Completar al menos CPR, fecha y tipo de hecho.'); if (o.nro && !o.anio) o.anio = +o.fecha.slice(0, 4); const n = Date.now(); BD.poner('edits', 'manual-' + n, { nuevo: true, id: n, datos: o, personas: d.personas, visto: 0 }); armar(); marca++; return { id: n }; }
    const h = HECHOS.find(x => x.id === Number(id)) || falla('No se encontró.');
    if (metodo === 'GET') return JSON.parse(JSON.stringify(h));
    const e = BD.mem.edits.get(h.clave) || { datos: {} };
    if (metodo === 'DELETE') { if (e.nuevo) BD.poner('edits', h.clave, { nulo: true }); else BD.poner('edits', h.clave, { ...e, borrado: true }); } else { const o = limpiarEntrada(d), n = { ...e, datos: { ...e.datos, ...Object.fromEntries(Object.entries(o).filter(([k, v]) => (v || null) !== (h[k] || null) || k in e.datos)) } }; if (d.personas) n.personas = d.personas; if (d.confirmar) n.visto = h.archivos.length; BD.poner('edits', h.clave, n); }
    armar(); marca++; return {};
  }
  if (ruta === 'planillas') return JSON.parse(JSON.stringify(PLANILLAS));
  if (ruta === 'personas') return HECHOS.flatMap(h => h.personas.map(p => ({ ...p, hecho_id: h.id })));
  if (ruta === 'fichas') { if (metodo === 'GET') return Object.fromEntries([...BD.mem.edits].filter(([k, e]) => k.startsWith('F|') && !e.nulo).map(([k, e]) => [k.slice(2), e.datos])); BD.poner('edits', 'F|' + d.clave, { datos: d.datos }); return {}; }
  if (ruta === 'subir') {
    const r = []; for (const f of d.getAll('archivos')) {
      const b = new Uint8Array(await f.arrayBuffer()), hx = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16), k = hx + '#0', ya = BD.mem.docs.has(k), hoy = new Date();
      try { const [texto, cab] = await Lector.texto(b), plan = Lector.planilla(texto, cab); if (plan) { BD.poner('docs', k, { mid: hx, i: 0, archivo: f.name, asunto: '', cprMail: null, url: '', recibido: +hoy, fecha: iso(hoy), hora: horaMail(+hoy), importa: false, texto, cab, plan, r: NADA, v: VERSION }); armar(); r.push({ archivo: f.name, resultado: ya ? 'repetido' : 'planilla', detalle: `Móviles de CPR ${plan.cpr} del ${fch(plan.fecha)}` }); continue; } const p = Lector.parte(texto, cab, f.name); if (!p.es_parte) { r.push({ archivo: f.name, resultado: 'no_es_parte', detalle: 'No tiene los datos de un parte urgente' }); continue; } BD.poner('docs', k, { mid: hx, i: 0, archivo: f.name, asunto: '', cprMail: null, url: '', recibido: +hoy, fecha: iso(hoy), importa: false, texto, cab, r: p, v: VERSION }); BD.poner('mails', hx, { listo: true, manual: true, fecha: iso(hoy) }); armar(); const h = HECHOS.find(x => x.clave === k) || HECHOS.find(x => x.nro === p.datos.nro && x.cpr === p.datos.cpr && mismoHecho(x, p.datos, p.personas)); r.push({ archivo: f.name, resultado: ya ? 'repetido' : h && h.clave !== k ? 'actualizado' : 'nuevo', detalle: p.avisos.join('; '), id: h && h.id }); }
      catch (e) { r.push({ archivo: f.name, resultado: 'sin_leer', detalle: e.message }); }
    } marca++; return r;
  }
  if (ruta === 'exportar') {
    const s = new Set(d.ids), col = ['cpr', 'nro', 'anio', 'fecha', 'hora', 'tipo', 'esclarecido', 'extracto', 'calificacion', 'modalidad', 'lugar', 'localidad', 'partido', 'cuartel', 'zona', 'lat', 'lon', 'ipp', 'juzgado', 'fiscalia', 'sustraidos', 'secuestrados', 'sintesis'];
    const c = x => { x = x === null || x === undefined ? '' : typeof x === 'number' ? String(x).replace('.', ',') : /^[=+\-@\t\r]/.test(x) ? "'" + x : String(x); return /[;"\n\r]/.test(x) ? `"${x.replaceAll('"', '""')}"` : x; };
    return new Blob(['\ufeff' + [col.concat('imputados').join(';'), ...HECHOS.filter(h => s.has(h.id)).sort((x, y) => (x.fecha || '').localeCompare(y.fecha || '')).map(h => [...col.map(k => c(h[k])), c(h.personas.filter(p => p.rol === 'Imputado').map(p => `${p.nombre || ''} DNI ${p.dni || ''}`).join('; '))].join(';'))].join('\r\n')], { type: 'text/csv' });
  }
  if (a === 'correos') {
    if (sub) { BD.poner('edits', 'R|' + decodeURIComponent(id), { resuelto: true }); armar(); marca++; return {}; }
    return [...PENDIENTES.map(x => ({ id: encodeURIComponent(x.id), de: x.de, asunto: x.asunto, fecha: x.fecha, archivo: x.archivo, tiene: false, resultado: 'sin_leer', detalle: x.detalle, pendiente: 1 })), ...[...BD.mem.docs.values()].sort((x, y) => y.recibido - x.recibido).slice(0, 100).map(x => ({ fecha: x.fecha, de: x.de || 'Cargado a mano', archivo: x.archivo, resultado: x.error ? 'sin_leer' : x.r.es_parte ? 'nuevo' : 'no_es_parte' }))];
  }
  falla('No disponible en el celular.');
};


// ---------------------------------------------------------------- vincular
const portada = (...h) => $('#app').replaceChildren(el('div.acc', {}, paisaje(), el('header', {}, escudo(), el('h1', {}, 'Partes Urgentes'), el('div.sub', {}, 'Sub Coordinación Zonal de Seguridad Rural Tandil')), el('div.vinc', {}, h)));
function bienvenida(txt) {
  const err = el('div.err', { role: 'alert' }), probar = async t => { err.textContent = ''; try { await vincularCon(t); } catch (e) { err.textContent = e.message; } };
  const f = el('form', { hidden: true, style: 'display:grid;gap:10px', onsubmit: e => { e.preventDefault(); probar(new FormData(f).get('codigo')); } }, el('label.c', {}, 'Código', el('textarea', { name: 'codigo', required: true, rows: 4, autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false' })), el('button.btn.p', {}, 'Vincular'));
  portada(txt ? el('p', {}, el('b', {}, txt)) : null, el('p', {}, 'En la PC de la sub coordinación, abrir Ajustes, Celulares, y tocar "Vincular un celular". Se hace una sola vez.'), el('button.btn.p', { type: 'button', onclick: intentar(() => escanear(probar)) }, 'Escanear el código'), el('button.btn', { type: 'button', onclick: () => { f.hidden = false; f.querySelector('textarea').focus(); } }, 'Pegar el código'), f, err);
}
let CAM = null;
const cortarCamara = () => { if (CAM) { CAM.getTracks().forEach(t => t.stop()); CAM = null; } };
async function escanear(listo) {
  if (N && !await new Promise(ok => { window.__camara = ok; N.pedirCamara(); })) throw new Error('Falta el permiso de la cámara. También se puede pegar el código.');
  let s; try { s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } } }); } catch { throw new Error('No se pudo abrir la cámara. También se puede pegar el código.'); }
  CAM = s; const v = el('video', { playsinline: true, muted: true }); v.muted = true; v.srcObject = s;
  const d = ventana('Escanear el código', 'Apuntar al cuadro que muestra la PC', el('div.camara', {}, v)); d.addEventListener('close', cortarCamara, { once: true }); await v.play();
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  const mirar = () => {
    if (CAM !== s) return;
    if (v.videoWidth) { const k = Math.min(1, 900 / Math.min(v.videoWidth, v.videoHeight)), l = Math.min(v.videoWidth, v.videoHeight), t = Math.round(l * k); c.width = c.height = t; g.drawImage(v, (v.videoWidth - l) / 2, (v.videoHeight - l) / 2, l, l, 0, 0, t, t); const q = jsQR(g.getImageData(0, 0, t, t).data, t, t, { inversionAttempts: 'dontInvert' }); if (q && q.data.startsWith('PU2.')) { d.close(); listo(q.data); return; } }
    setTimeout(mirar, 120);
  }; mirar();
}
async function vincularCon(t) {
  t = String(t).replace(/\s+/g, ''); if (t.startsWith('PU1.')) throw new Error('Ese código es de una versión anterior. Actualizar la app de la PC y mostrar uno nuevo.');
  let j; try { if (!t.startsWith('PU2.')) throw 0; j = JSON.parse(dec.decode(deB64(t.slice(4).replace(/-/g, '+').replace(/_/g, '/')))); } catch { throw new Error('Ese código no es de Partes Urgentes o está incompleto.'); }
  if (!(EN_PRUEBA || /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+\/|macros\/(u\/\d+\/)?)s\/[\w-]{20,}\/exec$/.test(j.u)) || !/^[\w-]{40,60}$/.test(j.k)) throw new Error('El código no es válido.');
  const cas = String(j.c || ''); if (BD.mem.meta.has('casilla') && BD.mem.meta.get('casilla') !== cas) await BD.vaciar('docs', 'mails', 'edits', 'meta'); BD.poner('meta', 'casilla', cas);
  VIN = { u: j.u, k: j.k, n: String(j.n || 'Celular').slice(0, 60), c: cas }; guardado.poner('vinculo', JSON.stringify(VIN)); S.vista = 'inicio'; armar(); await arrancar(); sincronizar();
}
function salir() { VIN = null; guardado.poner('vinculo', null); S.u = null; S.hechos = []; HECHOS = []; PENDIENTES = []; PLANILLAS = []; PLAN = null; if (MAPA) { MAPA.remove(); MAPA = null; } if ($('dialog')) $('dialog').remove(); }
// se cambió la clave desde la PC: no se muestra nada hasta volver a vincular; las correcciones quedan guardadas, cifradas
async function bloquear() { salir(); await BD.cola; bienvenida('Este celular fue desvinculado desde la PC.'); }

// ---------------------------------------------------------------- propio del teléfono
guardarArchivo = async (b, nombre) => { if (!N) { const a = el('a', { href: URL.createObjectURL(b), download: nombre }); a.click(); return; } if (!N.compartir(nombre, b.type || 'application/octet-stream', aB64(new Uint8Array(await b.arrayBuffer())))) throw new Error('No se pudo guardar el archivo.'); };
if (N) try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => N.copiar(t) } }); } catch { /* usa el del sistema */ }
const temaBase = aplicarTema; aplicarTema = () => { temaBase(); if (N) { const c = getComputedStyle(document.documentElement); N.barras(c.getPropertyValue('--sup').trim(), tema() === 'noche'); } };
window.__volver = () => { const d = $('dialog'); if (d) { d.close(); return true; } if (!S.u) return false; if (S.ubicar) { S.ubicar = null; pintar(true); return true; } if (S.vista !== 'inicio') { ir('inicio'); return true; } return false; };
verAjustes = () => {
  const sec = (t, ...h) => el('section.caja.seccion', {}, el('h2', {}, t), h), dos = (t, t2, f) => { const b = el('button.btn.peligro', { onclick: intentar(async () => { if (!b.dataset.ya) { b.dataset.ya = 1; b.textContent = t2; return; } await f(); }) }, t); return b; };
  const u = BD.mem.meta.get('ultima'), cor = [...BD.mem.edits.values()].filter(e => !e.nulo).length;
  $('#vista').replaceChildren(el('div.pag', { style: 'max-width:640px' }, sec('Casilla de la sub coordinación', el('p', {}, `${HECHOS.length} hechos leídos de ${VIN.c || 'la casilla'}.`), el('p.sub', {}, u ? `Última lectura: ${horaDe(u)}. Se actualiza cada vez que se abre la app.` : 'La primera lectura todavía no terminó.'), el('div.linea', {}, el('button.btn.p', { onclick: intentar(async () => { await actualizarPartes(); if (VIN && S.vista === 'ajustes') verAjustes(); }) }, 'Actualizar partes'))),
    sec('Este celular', el('p', {}, `Vinculado como ${VIN.n}.`), el('p.sub', {}, 'Los partes se guardan cifrados en este teléfono y se ven sin internet. Lo que se corrige acá queda solo en este celular.'), dos('Desvincular y borrar', cor ? `Tocar otra vez: se pierden ${cor} correcciones` : 'Tocar otra vez: se borran los datos de acá', async () => { salir(); if (corriendo) await corriendo; await BD.vaciar('docs', 'mails', 'edits', 'meta'); bienvenida('Celular desvinculado. Se borraron los datos.'); })),
    sec('Versión', el('p', {}, 'Versión ' + VERSION_APP), el('button.btn', { onclick: intentar(async () => { avisar(await buscarVersion() ? `Hay una versión nueva: ${NUEVA.v}.` : 'Es la última versión.'); }) }, 'Buscar actualización')), apariencia()));
};
let NUEVA = null, BAJA = '';
const nums = v => v.replace(/^v/, '').split('.').map(Number), mayor = (a, b) => { const x = nums(a), y = nums(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
async function buscarVersion() {
  let j; try { const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { cache: 'no-store' }); if (r.status === 404) return null; if (!r.ok) throw 0; j = await r.json(); } catch { throw new Error('No se pudo consultar GitHub. Probar más tarde.'); }
  const a = j.assets.find(x => x.name === 'Partes-Urgentes.apk'); NUEVA = a && mayor(j.tag_name, VERSION_APP) ? { v: j.tag_name.replace(/^v/, ''), url: a.browser_download_url, notas: j.body || '' } : null; avisoVersion(); return NUEVA;
}
function avisoVersion() {
  if (!NUEVA) return; if (BAJA) return franja('fversion', BAJA);
  franja('fversion', `Hay una versión nueva: ${NUEVA.v}.`, NUEVA.notas ? el('button.btn', { onclick: () => ventana('Novedades', 'Versión ' + NUEVA.v, el('div.rel', {}, NUEVA.notas.replace(/[*#]/g, ''))) }, 'Qué cambia') : null, el('button.btn.p', { id: 'bactualizar', onclick: () => { if (N) { BAJA = 'Bajando la versión nueva...'; avisoVersion(); N.instalar(NUEVA.url); } } }, 'Actualizar'));
}
AL_ARMAR.push(avisoVersion);
window.__aviso = (t, a) => { if (t === 'pct') BAJA = `Bajando la versión nueva: ${a} %`; else if (t === 'inst') BAJA = 'Instalando...'; else { BAJA = ''; if (t === 'error') avisar(a, 9000); } if ($('#marco')) avisoVersion(); };

// botón para buscar partes nuevos, siempre a mano en la cabecera
const marcoBase = marco; marco = () => { marcoBase(); $('.cab .esp').after(el('button.act', { 'aria-label': 'Actualizar partes', onclick: async e => { const b = e.currentTarget; b.classList.add('gira'); await intentar(actualizarPartes)(e); b.classList.remove('gira'); } }, svg('svg', { viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true' }, svg('path', { d: 'M20 11a8 8 0 1 0-2.3 6.7M20 4v7h-7', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })))); };

(async () => {
  aplicarTema(); S.f.per = 'anio';
  try { await BD.abrir(); } catch (e) { console.warn(e); portada(el('p', {}, 'No se pudo abrir el espacio de guardado del teléfono. Puede que no quede lugar libre.')); return; }
  setInterval(() => { if (!document.hidden) sincronizar(); }, EN_PRUEBA ? 15000 : 300000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - (BD.mem.meta.get('ultima') || 0) > 20000) sincronizar(); });
  buscarVersion().catch(() => { });
  let v = null; try { v = JSON.parse(guardado.leer('vinculo')); } catch { /* sin vincular */ }
  if (!v || !v.n || !v.k || !/^[\w-]{40,60}$/.test(v.k)) { bienvenida(v ? 'La app cambió: ahora cada celular lee la casilla por su cuenta. Hay que vincularlo de nuevo.' : ''); return; }
  VIN = v; armar(); await arrancar(); releer(); sincronizar();
})();
