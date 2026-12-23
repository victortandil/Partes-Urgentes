'use strict';
// App del celular: baja de Firebase la copia cifrada que sube la PC, la abre con la clave del QR
// y manda de vuelta las correcciones. En el teléfono los datos quedan guardados cifrados.
const N = window.Nativo || null, EN_PRUEBA = N ? N.prueba() : !!window.__prueba;
const VERSION_APP = N ? N.version() : '0.0.0', REPO = 'victortandil/Partes-Urgentes';
const guardado = { leer: k => N ? N.leer(k) : localStorage.getItem('s-' + k), poner: (k, v) => N ? N.guardar(k, v) : v === null ? localStorage.removeItem('s-' + k) : localStorage.setItem('s-' + k, v) };
const M = { cfg: null, k: null, man: null, tz: new Map(), cola: [], hechos: [], correos: [], fichas: {}, base: { cprs: [], tipos: [], contravenciones: [] }, marca: 1, red: 'inicio', error: '', bien: 0 };

// ---------------------------------------------------------------- cifrado, igual que nube.py
const enc = new TextEncoder(), dec = new TextDecoder();
const aB64 = b => { let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(t); };
const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const junto = (a, t) => { const b = enc.encode(t), r = new Uint8Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; };
const sha = b => crypto.subtle.digest('SHA-256', b);
const pasar = async (b, f) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(f)).arrayBuffer());
async function llave(c) {
  const k = deB64(c); if (k.length !== 32) throw new Error('El código no es válido.');
  const aes = await crypto.subtle.importKey('raw', await sha(junto(k, '|cifrado')), 'AES-GCM', false, ['encrypt', 'decrypt']), mac = await crypto.subtle.importKey('raw', await sha(junto(k, '|nombres')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return {
    sala: hex(await sha(junto(k, '|sala'))), nombre: async x => hex(await crypto.subtle.sign('HMAC', mac, enc.encode(x))).slice(0, 24),
    cerrar: async (o, uso) => { const n = crypto.getRandomValues(new Uint8Array(12)), z = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: n, additionalData: enc.encode(uso) }, aes, await pasar(enc.encode(JSON.stringify(o)), new CompressionStream('gzip')))), r = new Uint8Array(12 + z.length); r.set(n); r.set(z, 12); return aB64(r); },
    abrir: async (s, uso) => { const b = deB64(s); return JSON.parse(dec.decode(await pasar(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: enc.encode(uso) }, aes, b.subarray(12))), new DecompressionStream('gzip')))); }
  };
}

// ---------------------------------------------------------------- guardado en el teléfono (siempre cifrado)
const G = {
  db: null,
  async abrir() { this.db = await new Promise((ok, mal) => { const r = indexedDB.open('partes-celular', 1); r.onupgradeneeded = () => r.result.createObjectStore('c'); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); }); },
  op(modo, f) { return new Promise((ok, mal) => { const t = this.db.transaction('c', modo), r = f(t.objectStore('c')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => mal(t.error || new Error('No hay lugar en el teléfono.')); }); },
  poner(k, v) { return this.op('readwrite', s => s.put(v, k)); }, leer(k) { return this.op('readonly', s => s.get(k)); }, sacar(k) { return this.op('readwrite', s => s.delete(k)); }, vaciar() { return this.op('readwrite', s => s.clear()); }
};

// ---------------------------------------------------------------- Firebase
class SinRed extends Error {}
const F = {
  token: null, vence: 0,
  async http(metodo, url, datos) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 40000);
    try { const r = await fetch(url, { method: metodo, body: datos === undefined ? undefined : JSON.stringify(datos), headers: datos === undefined ? {} : { 'Content-Type': 'application/json' }, signal: c.signal, cache: 'no-store' }); return [r.status, await r.json().catch(() => null)]; }
    catch { throw new SinRed('Sin conexión a internet.'); } finally { clearTimeout(t); }
  },
  async entrar() {
    if (this.token && Date.now() < this.vence) return;
    const k = '?key=' + encodeURIComponent(M.cfg.k), a = EN_PRUEBA && M.cfg.a, re = guardado.leer('renovar');
    if (re) { const [c, r] = await this.http('POST', (a || 'https://securetoken.googleapis.com') + '/v1/token' + k, { grant_type: 'refresh_token', refresh_token: re }); if (c === 200) { this.token = r.id_token; this.vence = Date.now() + 3e6; guardado.poner('renovar', r.refresh_token); return; } }
    const [c, r] = await this.http('POST', (a || 'https://identitytoolkit.googleapis.com') + '/v1/accounts:signUp' + k, { returnSecureToken: true });
    if (c !== 200) throw new Error('Firebase no permitió entrar. Revisar en la PC, Ajustes, Celulares.');
    this.token = r.idToken; this.vence = Date.now() + 3e6; guardado.poner('renovar', r.refreshToken);
  },
  async hacer(metodo, ruta, datos) {
    for (let i = 0; ; i++) {
      await this.entrar(); const [c, r] = await this.http(metodo, `${M.cfg.u}/p/${M.k.sala}/${ruta}.json?auth=${this.token}`, datos);
      if (c === 200 || c === 204) return r; if (c === 401 && !i) { this.vence = 0; continue; }
      throw new Error(c === 401 || c === 403 ? 'Firebase rechazó el acceso. Revisar en la PC, Ajustes, Celulares.' : `Firebase respondió con un error (${c}).`);
    }
  }
};

// ---------------------------------------------------------------- datos a la vista
const vacio = x => x === null || x === undefined || x === '';
function armar() {
  M.hechos = []; const mapa = new Map();
  for (const [k, l] of M.tz) if (/^h/.test(k)) for (const h of l) { const c = { ...h, personas: h.personas.map(p => ({ ...p })), avisos: [...h.avisos] }; mapa.set(c.id, c); }
  M.fichas = { ...(M.tz.get('fichas') || {}) }; let cor = M.tz.get('correos') || []; if (M.tz.get('base')) M.base = M.tz.get('base');
  for (const o of M.cola) { // lo que todavía no confirmó la PC se muestra igual
    const [a, id] = o.ruta.split('/'), d = o.datos;
    if (a === 'fichas') M.fichas[d.clave] = d.datos;
    else if (a === 'correos') cor = cor.filter(x => x.id !== +id);
    else if (a === 'hechos') {
      let h = mapa.get(id ? +id : o.tmp);
      if (!id) { h = { id: o.tmp, avisos: [], personas: [], estado: 'ok', lat: null, lon: null }; mapa.set(h.id, h); }
      if (!h) continue; const { personas, confirmar, ...r } = d; Object.assign(h, r, { esperando: true }); if (personas) h.personas = personas;
      if (confirmar) h.avisos = []; else if (!vacio(r.lat)) h.avisos = h.avisos.filter(t => !t.includes('oordenadas')); h.estado = h.avisos.length ? 'revisar' : 'ok';
    }
  }
  M.correos = cor; M.hechos = [...mapa.values()]; M.marca++;
}
const fallar = t => { throw new Error(t); };
function limpiar(d) {
  const o = {};
  for (let [k, v] of Object.entries(d)) {
    if (['personas', 'confirmar', 'id'].includes(k)) continue; v = typeof v === 'string' ? v.trim() : v;
    if (k === 'lat' || k === 'lon') { v = vacio(v) ? null : parseFloat(String(v).replace(',', '.')); if (v !== null && (Number.isNaN(v) || (k === 'lat' ? !(v > -56 && v < -21) : !(v > -74 && v < -53)))) fallar('Las coordenadas están fuera de Argentina. Van con signo menos, por ejemplo -37.47 y -58.83.'); }
    else if (k === 'nro' || k === 'anio') { v = vacio(v) ? null : Number(v); if (v !== null && !Number.isInteger(v)) fallar('El número y el año del parte van solo con números.'); }
    else if (k === 'cpr' && !M.base.cprs.includes(v)) fallar('Elegir el CPR.'); else if (k === 'tipo' && !M.base.tipos.some(t => t[0] === v)) fallar('Elegir el tipo de hecho.');
    o[k] = v;
  }
  if (('lat' in o || 'lon' in o) && vacio(o.lat) !== vacio(o.lon)) fallar('Faltan la latitud o la longitud.');
  return o;
}
async function guardarCola() { await G.poner('cola', await M.k.cerrar(M.cola, 'cola')); }
async function mandar(metodo, ruta, datos, tmp) {
  const o = { id: Date.now().toString(36) + '-' + hex(crypto.getRandomValues(new Uint8Array(8))), hora: Date.now(), quien: M.cfg.n, metodo, ruta, datos }; if (tmp) o.tmp = tmp;
  M.cola.push(o); await guardarCola(); armar(); estadoArriba(); setTimeout(sincronizar, 0); return o;
}
const descargarCsv = ids => {
  const s = new Set(ids), col = ['cpr', 'nro', 'anio', 'fecha', 'hora', 'tipo', 'extracto', 'calificacion', 'modalidad', 'lugar', 'localidad', 'partido', 'cuartel', 'zona', 'esclarecido', 'lat', 'lon', 'ipp', 'juzgado', 'fiscalia', 'sustraidos', 'secuestrados', 'sintesis'];
  const c = x => { x = vacio(x) ? '' : typeof x === 'number' ? String(x).replace('.', ',') : /^[=+\-@\t\r]/.test(x) ? "'" + x : String(x); return /[;"\n\r]/.test(x) ? `"${x.replaceAll('"', '""')}"` : x; };
  return new Blob(['\ufeff' + [col.concat('imputados').join(';'), ...M.hechos.filter(h => s.has(h.id)).sort((x, y) => (x.fecha || '').localeCompare(y.fecha || '')).map(h => [...col.map(k => c(h[k])), c(h.personas.filter(p => p.rol === 'Imputado').map(p => `${p.nombre || ''} DNI ${p.dni || ''}`).join('; '))].join(';'))].join('\r\n')], { type: 'text/csv' });
};
window.API_PROPIA = async (ruta, metodo, d) => {
  const [a, id, sub] = ruta.split('/');
  if (ruta === 'estado') return { instalado: true, local: false, demo: false, version: VERSION_APP, usuario: { id: 0, usuario: M.cfg.n, nombre: M.cfg.n, rol: 'turno', cpr: null }, ...M.base, marca: String(M.marca), correo_listo: !!(M.man && M.man.correo), pendientes: M.hechos.filter(h => h.estado === 'revisar').length + M.correos.length, lectura: M.man && M.man.lectura };
  if (a === 'hechos') {
    if (metodo === 'GET' && !id) return M.hechos.map(h => ({ ...h, imputados: h.personas.filter(p => p.rol === 'Imputado').length, gente: h.personas.map(p => `${p.nombre || ''} ${p.dni || ''}`).join(' ') })).sort((x, y) => (y.fecha || '9').localeCompare(x.fecha || '9') || (y.hora || '').localeCompare(x.hora || '') || y.id - x.id);
    if (metodo === 'POST') { const o = limpiar(d); if (!o.cpr || !o.fecha || !o.tipo) fallar('Completar al menos CPR, fecha y tipo de hecho.'); if (o.nro && !o.anio) o.anio = +o.fecha.slice(0, 4); const tmp = -Date.now(); await mandar('POST', 'hechos', { ...o, personas: d.personas || [] }, tmp); return { id: tmp }; }
    const h = M.hechos.find(x => x.id === Number(id)) || fallar('Este parte ya no está. Puede que la PC lo haya actualizado: buscarlo en Hechos.');
    if (metodo === 'GET') return { ...JSON.parse(JSON.stringify(h)), archivos: [] };
    if (metodo !== 'PUT') fallar('Los partes se borran desde la PC.'); if (h.id < 0) fallar('Este parte todavía no llegó a la PC. Se puede corregir cuando lo confirme.');
    const o = limpiar(d), c = Object.fromEntries(Object.entries(o).filter(([k, v]) => (v || null) !== (h[k] || null))); // solo lo que cambió, para no pisar lo que se corrija en la PC
    if ('lat' in c || 'lon' in c) { c.lat = o.lat; c.lon = o.lon; }
    const igual = l => JSON.stringify(l.map(p => Object.fromEntries(Object.entries(p).filter(([, v]) => v).sort()))); if (d.personas && igual(d.personas) !== igual(h.personas)) c.personas = d.personas; if (d.confirmar) c.confirmar = true;
    if (Object.keys(c).length) await mandar('PUT', ruta, c); return {};
  }
  if (ruta === 'personas') return M.hechos.flatMap(h => h.personas.map(p => ({ ...p, hecho_id: h.id })));
  if (ruta === 'fichas') { if (metodo === 'GET') return JSON.parse(JSON.stringify(M.fichas)); await mandar('PUT', 'fichas', d); return {}; }
  if (ruta === 'exportar') return descargarCsv(d.ids);
  if (a === 'correos') { if (sub) { await mandar('POST', ruta, {}); return {}; } return M.correos.map(x => ({ ...x, tiene: false, detalle: x.detalle + '. El archivo se abre desde la PC.' })); }
  if (ruta === 'subir') {
    const r = []; for (const f of d.getAll('archivos')) { if (f.size > 4e6) { r.push({ archivo: f.name, resultado: 'sin_leer', detalle: 'Pesa más de 4 MB: cargarlo desde la PC.' }); continue; } await mandar('POST', 'subir', { nombre: f.name, b64: aB64(new Uint8Array(await f.arrayBuffer())) }); r.push({ archivo: f.name, resultado: 'enviado', detalle: 'La PC lo lee y en un momento aparece en Hechos.' }); } return r;
  }
  fallar('Esto se hace desde la PC.');
};

// ---------------------------------------------------------------- sincronización
let corriendo = null, otra = false;
function sincronizar() { if (corriendo) { otra = true; return corriendo; } corriendo = _sinc().finally(() => { corriendo = null; estadoArriba(); if (otra) { otra = false; sincronizar(); } }); return corriendo; }
async function _sinc() {
  if (!M.k) return;
  try {
    const x = await F.hacer('GET', 'x'); if (x) { let b = null; try { b = await M.k.abrir(x, 'x'); } catch { /* no lo escribió la PC */ } if (b && b.baja) return await olvidar('Este celular fue desvinculado desde la PC. Se borraron los datos que tenía.'); }
    for (const o of M.cola) if (!o.mandado || Date.now() - o.mandado > 600000) { const { mandado, tmp, ...s } = o; await F.hacer('PUT', 'c/' + o.id, await M.k.cerrar(s, 'c')); o.mandado = Date.now(); await guardarCola(); }
    const crudo = await F.hacer('GET', 'm'); let cambio = false;
    if (!crudo) throw new Error('La PC todavía no subió los partes.');
    const m = await M.k.abrir(crudo, 'm');
    if (!M.man || m.v > M.man.v) {
      const guardar = [];
      const uno = async k => { const r = await F.hacer('GET', 'd/' + await M.k.nombre(k)); if (!r) throw new Error('La PC está actualizando los datos.'); const v = await M.k.abrir(r.z, 'd/' + k); guardar.push([k, r, v]); };
      const falta = Object.keys(m.t).filter(k => m.t[k] !== (M.tz.get(k) && M.hu[k])), tot = falta.length; let n = 0; M.bajando = tot > 2 ? [0, tot] : null;
      const obrero = async () => { for (let k; (k = falta.pop());) { await uno(k); n++; if (M.bajando) { M.bajando[0] = n; estadoArriba(); } } };
      await Promise.all([obrero(), obrero(), obrero(), obrero()]); M.bajando = null;
      for (const [k, r, v] of guardar) { await G.poner('d|' + k, r); M.tz.set(k, v); M.hu[k] = r.h; cambio = true; }
      for (const k of [...M.tz.keys()]) if (!(k in m.t)) { M.tz.delete(k); delete M.hu[k]; await G.sacar('d|' + k); cambio = true; }
      const lect = JSON.stringify(m.lectura) !== JSON.stringify(M.man && M.man.lectura); M.man = m; await G.poner('m', crudo); cambio = cambio || lect;
      const hechas = new Map(m.hechas.map(h => [h.id, h.e])), antes = M.cola.length;
      for (const o of M.cola) if (hechas.get(o.id)) avisar('La PC no aceptó un cambio: ' + hechas.get(o.id), 10000);
      M.cola = M.cola.filter(o => !hechas.has(o.id)); if (M.cola.length !== antes) { await guardarCola(); cambio = true; }
    }
    M.red = 'bien'; M.error = ''; M.bien = Date.now(); if (cambio) { armar(); if ($('#marco')) await refrescar(false); else await arrancar(); }
    const v = JSON.stringify([M.cfg.n, VERSION_APP]); if (Date.now() - (M.saludo || 0) > 3600000 || M.saludoV !== v) { await F.hacer('PUT', 'e/' + M.cfg.d, await M.k.cerrar({ nombre: M.cfg.n, hora: Math.floor(Date.now() / 1000), version: VERSION_APP, equipo: N ? N.equipo() : 'Prueba' }, 'e')); M.saludo = Date.now(); M.saludoV = v; }
  } catch (e) { M.bajando = null; M.red = e instanceof SinRed ? 'sin' : 'mal'; M.error = e.message; if (!(e instanceof SinRed)) console.error(e); if (!$('#marco') && M.k) espera(); }
}
const horaDe = m => m ? `${fch(m.cuando.slice(0, 10))} ${m.cuando.slice(11, 16)}` : '';
function estadoArriba() {
  if (!$('#marco')) { if (M.k && !M.man && $('#espera')) $('#espera').textContent = M.error || (M.bajando ? `Bajando los partes: ${M.bajando[0]} de ${M.bajando[1]}` : 'Bajando los partes por primera vez...'); return; }
  const n = M.cola.length, viejo = M.man && Date.now() / 1000 - M.man.hora > 2400, b = el('button.btn', { onclick: intentar(async () => { M.saludo = 0; await sincronizar(); if (M.red === 'bien') avisar('Datos al día.'); }) }, 'Reintentar');
  const t = [M.red === 'sin' ? `Sin internet. Datos del ${horaDe(M.man)}.` : M.red === 'mal' ? M.error : viejo ? `La PC no manda datos desde el ${horaDe(M.man)}. Puede estar apagada.` : M.bajando ? `Bajando: ${M.bajando[0]} de ${M.bajando[1]}` : '', n ? (n === 1 ? 'Hay 1 cambio esperando que la PC lo reciba.' : `Hay ${n} cambios esperando que la PC los reciba.`) : ''].filter(Boolean).join(' ');
  franja('fred', t, M.red !== 'bien' || viejo ? b : null);
}
AL_ARMAR.push(estadoArriba);
async function olvidar(txt) {
  M.k = M.cfg = M.man = null; M.tz.clear(); M.hu = {}; M.cola = []; M.hechos = []; M.correos = []; M.fichas = {}; S.u = null; S.hechos = []; guardado.poner('vinculo', null); guardado.poner('renovar', null); F.token = null; await G.vaciar();
  if (MAPA) { MAPA.remove(); MAPA = null; } if ($('dialog')) $('dialog').remove(); bienvenida(txt);
}

// ---------------------------------------------------------------- vincular
const portada = (...h) => $('#app').replaceChildren(el('div.acc', {}, paisaje(), el('header', {}, escudo(), el('h1', {}, 'Partes Urgentes'), el('div.sub', {}, 'Sub Coordinación Zonal de Seguridad Rural Tandil')), el('div.vinc', {}, h)));
function espera() { portada(el('p', { id: 'espera', role: 'status' }, 'Bajando los partes por primera vez...'), el('button.btn', { onclick: intentar(sincronizar) }, 'Reintentar'), el('button.btn', { onclick: () => olvidar('') }, 'Usar otro código')); estadoArriba(); }
function bienvenida(txt) {
  const err = el('div.err', { role: 'alert' }), probar = async t => { err.textContent = ''; try { await vincularCon(t); } catch (e) { err.textContent = e.message; } };
  const f = el('form', { hidden: true, style: 'display:grid;gap:10px', onsubmit: e => { e.preventDefault(); probar(new FormData(f).get('codigo')); } }, el('label.c', {}, 'Código', el('textarea', { name: 'codigo', required: true, rows: 4, autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false' })), el('button.btn.p', {}, 'Vincular'));
  portada(txt ? el('p', {}, el('b', {}, txt)) : null, el('p', {}, 'En la PC de la sub coordinación, abrir Ajustes, Celulares, y tocar "Vincular un celular".'), el('button.btn.p', { type: 'button', onclick: intentar(() => escanear(probar)) }, 'Escanear el código'), el('button.btn', { type: 'button', onclick: () => { f.hidden = false; f.querySelector('textarea').focus(); } }, 'Pegar el código'), f, err);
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
    if (v.videoWidth) { const k = Math.min(1, 900 / Math.min(v.videoWidth, v.videoHeight)), l = Math.min(v.videoWidth, v.videoHeight), t = Math.round(l * k); c.width = c.height = t; g.drawImage(v, (v.videoWidth - l) / 2, (v.videoHeight - l) / 2, l, l, 0, 0, t, t); const q = jsQR(g.getImageData(0, 0, t, t).data, t, t, { inversionAttempts: 'dontInvert' }); if (q && q.data.startsWith('PU1.')) { d.close(); listo(q.data); return; } }
    setTimeout(mirar, 120);
  }; mirar();
}
async function vincularCon(t) {
  t = String(t).replace(/\s+/g, ''); let j; try { if (!t.startsWith('PU1.')) throw 0; j = JSON.parse(dec.decode(deB64(t.slice(4).replace(/-/g, '+').replace(/_/g, '/')))); } catch { throw new Error('Ese código no es de Partes Urgentes o está incompleto.'); }
  if (!(EN_PRUEBA || /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)?\.(firebaseio\.com|firebasedatabase\.app)$/.test(j.u)) || !/^AIza[\w-]{35}$/.test(j.k)) throw new Error('El código no es válido.');
  const k = await llave(j.c), cfg = { u: j.u, k: j.k, c: j.c, n: String(j.n || 'Celular').slice(0, 60), d: hex(crypto.getRandomValues(new Uint8Array(8))) }; if (EN_PRUEBA && j.a) cfg.a = j.a;
  await G.vaciar(); M.tz.clear(); M.hu = {}; M.man = null; M.cola = []; guardado.poner('renovar', null); guardado.poner('vinculo', JSON.stringify(cfg)); M.cfg = cfg; M.k = k; S.vista = 'inicio'; espera(); await sincronizar();
}

// ---------------------------------------------------------------- propio del teléfono
guardarArchivo = async (b, nombre) => { if (!N) { const a = el('a', { href: URL.createObjectURL(b), download: nombre }); a.click(); return; } if (!N.compartir(nombre, b.type || 'application/octet-stream', aB64(new Uint8Array(await b.arrayBuffer())))) throw new Error('No se pudo guardar el archivo.'); };
if (N) try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => N.copiar(t) } }); } catch { /* usa el del sistema */ }
const temaBase = aplicarTema; aplicarTema = () => { temaBase(); if (N) { const c = getComputedStyle(document.documentElement); N.barras(c.getPropertyValue('--sup').trim(), tema() === 'noche'); } };
window.__volver = () => { const d = $('dialog'); if (d) { d.close(); return true; } if (!S.u) return false; if (S.ubicar) { S.ubicar = null; pintar(true); return true; } if (S.vista !== 'inicio') { ir('inicio'); return true; } return false; };
verAjustes = () => {
  const sec = (t, ...h) => el('section.caja.seccion', {}, el('h2', {}, t), h), dos = (t, t2, f) => { const b = el('button.btn.peligro', { onclick: intentar(async () => { if (!b.dataset.ya) { b.dataset.ya = 1; b.textContent = t2; return; } await f(); }) }, t); return b; };
  $('#vista').replaceChildren(el('div.pag', { style: 'max-width:640px' }, sec('Este celular', el('p', {}, `Vinculado como ${M.cfg.n}.`), el('p.sub', {}, `${M.hechos.length} hechos. La PC mandó datos por última vez el ${horaDe(M.man)}. Se guardan cifrados en este teléfono y se pueden ver sin internet.`), el('div.linea', {}, el('button.btn.p', { onclick: intentar(async () => { await sincronizar(); if (M.red !== 'bien') throw new Error(M.error); avisar('Datos al día.'); verAjustes(); }) }, 'Actualizar datos'), dos('Desvincular', M.cola.length ? 'Tocar otra vez: se pierden cambios sin enviar' : 'Tocar otra vez: se borran los datos de acá', () => olvidar('Celular desvinculado.')))),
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

(async () => {
  aplicarTema(); S.f.per = 'anio'; M.hu = {};
  try { await G.abrir(); } catch { portada(el('p', {}, 'No se pudo abrir el espacio de guardado del teléfono. Puede que no quede lugar libre.')); return; }
  setInterval(() => { if (!document.hidden) sincronizar(); }, EN_PRUEBA ? 4000 : 45000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
  buscarVersion().catch(() => { });
  const v = guardado.leer('vinculo'); if (!v) { await G.vaciar(); bienvenida(''); return; }
  M.cfg = JSON.parse(v); M.k = await llave(M.cfg.c);
  try {
    const m = await G.leer('m'), c = await G.leer('cola'); if (c) M.cola = await M.k.abrir(c, 'cola');
    if (m) { const man = await M.k.abrir(m, 'm'); for (const k of Object.keys(man.t)) { const r = await G.leer('d|' + k); if (!r) { man.v = 0; continue; } M.tz.set(k, await M.k.abrir(r.z, 'd/' + k)); M.hu[k] = r.h; } M.man = man; }
  } catch (e) { console.error(e); M.man = null; M.tz.clear(); M.hu = {}; }
  if (M.man) { armar(); await arrancar(); } else espera();
  sincronizar();
})();
