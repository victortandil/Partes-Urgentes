'use strict';
// App del celular: lee la casilla por su cuenta, con el lector instalado en la cuenta de Google,
// interpreta los partes en el teléfono y los guarda cifrados. No depende de la PC ni de otro servidor.
const N = window.Nativo || null, NP = window.NativoPantalla || null, EN_PRUEBA = N ? N.prueba() : !!window.__prueba;
const VERSION_APP = N ? N.version() : '0.0.0', REPO = 'victortandil/Partes-Urgentes', VERSION = 12, VERSION_LECTOR = 4; // VERSION: del lector de partes
const guardado = { leer: k => N ? N.leer(k) : localStorage.getItem('s-' + k), poner: (k, v) => N ? N.guardar(k, v) : v === null ? localStorage.removeItem('s-' + k) : localStorage.setItem('s-' + k, v) };
const esperar = ms => new Promise(r => setTimeout(r, ms));
let VIN = null; // vínculo con el lector: dirección, clave, nombre y casilla. mas: las otras casillas de la dependencia
// ---- varias casillas: la primera guarda sus cosas como siempre; las demás llevan adelante una marca propia
// cómo figura este celular en la lista de equipos que entran a la casilla
const eqId = () => { let i = guardado.leer('equipo'); if (!/^[0-9a-f]{16}$/.test(i || '')) { i = [...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join(''); guardado.poner('equipo', i); } return i; };
async function equiposCel() { // avisa que está y trae la lista que lleva el lector de cada casilla
  const l = casillas(), eq = { id: eqId(), n: VIN.n, t: 'cel', v: VERSION_APP, a: !document.hidden, c: activas().map(b => b.c) }, r = [], viejos = [], fallas = [];
  await Promise.all(l.map(async b => { try { const q = await pedir('quien', { eq }, b); if (q.eq) r.push({ c: b.c, ...q.eq }); else viejos.push(b.c); } catch { fallas.push(b.c); } })); return { yo: eq.id, n: VIN.n, r, viejos, fallas };
}
let LEE = null; const casNo = () => { try { return new Set(JSON.parse(guardado.leer('casNo') || '[]')); } catch { return new Set(); } }, activas = () => { const n = casNo(), l = casillas().filter(b => !n.has(b.t)); return l.length ? l : casillas(); }; // las que se dejaron de leer siguen conectadas
const casillas = () => VIN ? [{ u: VIN.u, c: VIN.c || '', t: '', o: VIN.o || '' }, ...(VIN.mas || [])] : [];
const marcaCas = c => { let h = 2166136261; for (const x of String(c).toLowerCase()) h = Math.imul(h ^ x.charCodeAt(0), 16777619) >>> 0; return 'k' + h.toString(16).padStart(8, '0'); };
const MT = k => LEE && LEE.t ? LEE.t + '~' + k : k, mtDe = (b, k) => b.t ? b.t + '~' + k : k, esPropia = de => casillas().some(b => b.c && b.c.toLowerCase() === de), nomC = b => b.o ? `${b.o} (${b.c})` : b.c;
const faltaMes = d => activas().some(b => !BD.mem.meta.has(mtDe(b, claveMes(d))));
const CAMPOS = ['cpr', 'nro', 'anio', 'extracto', 'tipo', 'fecha', 'hora', 'fecha_conocimiento', 'lugar', 'localidad', 'partido', 'cuartel', 'lat', 'lon', 'jurisdiccion', 'juzgado', 'fiscalia', 'calificacion', 'ipp', 'modalidad', 'zona', 'periodo', 'esclarecido', 'sustraidos', 'secuestrados', 'sintesis', 'personal', 'confeccion', 'firma'];

// ---------------------------------------------------------------- guardado en el teléfono, siempre cifrado
const enc = new TextEncoder(), dec = new TextDecoder();
const aB64 = b => { let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(t); };
const deB64 = s => { if (Uint8Array.fromBase64) try { return Uint8Array.fromBase64(s); } catch { /* con otro relleno: como siempre */ } const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; };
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
let HECHOS = [], PENDIENTES = [], PLANILLAS = [], RECURSOS = { libros: [], radios: [] }, marca = 1;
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
  for (const [k, x] of l) { if (!x.libro && !x.radio && (x.r.es_parte || x.texto)) try { x.radio = Excel.radiograma(x.texto); x.plan = x.radio ? null : await Aparte.planilla(x.texto, x.cab, x.hora || x.fecha); x.r = x.radio || x.plan ? NADA : await Aparte.parte(x.texto, x.cab, x.archivo, x.asunto, x.cprMail); if (x.radio) x.texto = x.cab = ''; } catch (e) { console.error(e); } x.v = VERSION; BD.poner('docs', k, x); if (performance.now() - t > 40) { await esperar(0); t = performance.now(); } }
  mostrar();
}
// lo que la Coordinación mandó a la Superintendencia es la versión definitiva: se une con la del CPR y no cuenta como otro parte. Igual que en pc/app.py
const palabrasP = t => new Set(Lector.norm(t || '').match(/[A-Z0-9]{4,}/g) || []), parecidoP = (a, b) => { a = palabrasP(a); b = palabrasP(b); if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n); };
function porContenido(l, d, ps) {
  if (!d.fecha || !d.cpr) return null; const dn = new Set(ps.map(p => p.dni).filter(Boolean)); let mj = [0, null];
  for (const h of l) { if (h.cpr !== d.cpr || h.fecha !== d.fecha || h.superior && !h.solo) continue; const s = parecidoP(h.sintesis, d.sintesis), o = h.personas.map(p => p.dni).filter(Boolean), com = o.some(x => dn.has(x)), ipp = !!(h.ipp && d.ipp); if (ipp && h.ipp.slice(-15) !== d.ipp.slice(-15)) continue;
    const ig = h.tipo === d.tipo && (ipp || (h.hora || '') === (d.hora || '') && (com || !dn.size || !o.length) || com && s >= .4); const la = Math.min(palabrasP(h.sintesis).size, palabrasP(d.sintesis).size), re = s >= .7 && la >= 12 && (com || !dn.size || !o.length) || s >= .85 && la >= 25; if ((re || ig && (s >= .3 || !h.sintesis || !d.sintesis)) && s + .01 > mj[0]) mj = [s + .01, h]; }
  return mj[1];
}
function unirDefinitivos(l, por, defs) {
  for (const [k, x] of defs) {
    const d = { ...x.r.datos }, ps = x.r.personas, [pu_, dep] = x.r.nros || [d.nro, null], cuando = x.hora || x.fecha, a = { hash: k, nombre: x.archivo, recibido: x.fecha, mail: cuando, bajar: true, env: true }; let v = null;
    for (const n of new Set([dep, pu_, d.nro])) if (!v && n && d.cpr) v = (por.get(`${d.cpr}|${n}|${d.anio}`) || []).find(h => mismoHecho(h, d, ps));
    v = v || pu_ && l.find(h => h.superior && h.cpr === d.cpr && h.supN === `${pu_}|${d.anio}` && mismoHecho(h, d, ps)) || porContenido(l, d, ps); const marcaS = `${cuando}|${pu_ || d.nro || ''}|${d.anio || ''}`, sinN = t => !t.startsWith('El número de parte no coincide');
    if (v) {
      const tarde = !v.solo && v.archivos.some(q => !q.env && (q.mail || '') > cuando); v.archivos.unshift(a); v.superior = marcaS; v.supN = `${pu_}|${d.anio}`;
      if (!CAMPOS.every(c => (d[c] || null) === (v[c] || null))) { for (const c of CAMPOS) if (d[c] !== null && d[c] !== '' && d[c] !== undefined && !['cpr', 'nro', 'anio'].includes(c) && !(c === 'tipo' && d[c] === 'Otros')) v[c] = d[c]; if (ps.length) v.personas = ps.map(p => ({ ...p })); }
      v.avisos = x.r.avisos.filter(t => sinN(t) && !(v.lat !== null && t.startsWith('Sin coordenadas'))); if (tarde) v.avisos.push('El CPR mandó otra versión después de la enviada a la Superintendencia: comparar'); continue;
    }
    d.nro = dep || d.nro; const c = d.cpr && d.nro && d.anio ? `${d.cpr}|${d.nro}|${d.anio}` : null, h = { ...d, id: numero(x.mid) * 8 + x.i, clave: c && !por.has(c) ? c : k, personas: ps.map(p => ({ ...p })), avisos: x.r.avisos.filter(sinN), archivos: [a], recibido: cuando, superior: marcaS, supN: `${pu_}|${d.anio}`, solo: true };
    l.push(h); if (c) por.set(c, [...(por.get(c) || []), h]);
  }
}
function armar() {
  const l = [], por = new Map(), defs = []; PENDIENTES = []; PLANILLAS = []; RECURSOS = { libros: [], radios: [] }; const viejo = Date.now() - 130 * 864e5;
  for (const [k, x] of [...BD.mem.docs].sort((a, b) => a[1].recibido - b[1].recibido || (a[0] < b[0] ? -1 : 1))) {
    const res = BD.mem.edits.has('R|' + k); if (x.error) { if (x.importa && !res) PENDIENTES.push({ ...x, id: k, detalle: x.error }); continue; }
    if (x.libro || x.radio) { const b = { cpr: ES_COORD && x.libro && x.cprDoc || x.cprMail || x.cprDoc || null, recibido: x.hora || x.fecha, nombre: x.archivo, asunto: x.asunto || '', de: x.cprMail && x.de || '' }; if (x.recibido > (x.radio && (conPersonal() || VELOC.test(Lector.norm((x.asunto || '') + ' ' + x.archivo + ' ' + x.radio.slice(0, 1500)))) ? viejo - 270 * 864e5 : viejo)) x.libro ? RECURSOS.libros.push({ ...b, hojas: x.libro }) : RECURSOS.radios.push({ ...b, texto: x.radio }); continue; }
    if (x.plan) { PLANILLAS.push({ ...x.plan, recibido: x.hora || x.fecha, nombre: x.archivo }); continue; }
    if (!x.r.es_parte) { if (x.importa && !res && !x.r.orden) PENDIENTES.push({ ...x, id: k, detalle: 'El documento no parece un parte urgente' }); continue; }
    if (x.def) { defs.push([k, x]); continue; }
    const d = x.r.datos, ps = x.r.personas, av = [...x.r.avisos], a = { hash: k, nombre: x.archivo, recibido: x.fecha, mail: x.hora || x.fecha, bajar: !(BD.mem.mails.get(x.mid) || {}).manual };
    const clave = d.cpr && d.nro && d.anio ? `${d.cpr}|${d.nro}|${d.anio}` : null, ig = clave && por.get(clave) || [], v = ig.find(h => mismoHecho(h, d, ps));
    if (v) {
      v.archivos.unshift(a); if (CAMPOS.every(c => (d[c] || null) === (v[c] || null))) continue;
      for (const c of CAMPOS) if (d[c] !== null && d[c] !== '' && d[c] !== undefined && !['cpr', 'nro', 'anio'].includes(c) && !(c === 'tipo' && d[c] === 'Otros')) v[c] = d[c];
      if (ps.length) v.personas = ps.map(p => ({ ...p }));
      v.avisos = [...new Set([...av.filter(t => !(v.lat !== null && t.startsWith('Sin coordenadas'))), 'Llegó otra versión de este parte y se actualizaron los datos: verificar'])]; continue;
    }
    if (ig.length) av.push(`El CPR ya usó el número ${d.nro} para otro hecho (${ig[0].tipo}, ${(ig[0].fecha || '').split('-').reverse().join('/')})`);
    const h = { ...d, id: numero(x.mid) * 8 + x.i, clave: k, personas: ps.map(p => ({ ...p })), avisos: av, archivos: [a], recibido: x.hora || '' };
    l.push(h); if (clave) por.set(clave, [...ig, h]);
  }
  unirDefinitivos(l, por, defs);
  for (const [k, e] of BD.mem.edits) { // correcciones hechas en este dispositivo
    if (e.nulo || e.resuelto || /^F\|/.test(k)) continue;
    let h = l.find(x => x.clave === k); if (!h && e.nuevo) { h = { id: e.id, clave: k, personas: [], avisos: [], archivos: [], ...Object.fromEntries(CAMPOS.map(c => [c, c === 'lat' || c === 'lon' ? null : ''])) }; l.push(h); }
    if (!h) continue; if (e.borrado) { l.splice(l.indexOf(h), 1); continue; }
    const n = Math.max(0, h.archivos.length - 1); Object.assign(h, e.datos); if (e.personas) h.personas = e.personas;
    if (e.visto !== undefined) h.avisos = n > e.visto ? h.avisos.filter(t => t.startsWith('Llegó')) : []; else if (h.lat !== null) h.avisos = h.avisos.filter(t => !t.includes('oordenadas'));
  }
  HECHOS = l; for (const h of l) h.estado = h.avisos.length ? 'revisar' : 'ok';
}

// ---------------------------------------------------------------- lectura de la casilla
const SIN = { estado: 'inicio', error: '', sinred: false };
let corriendo = null;
class Corte extends Error { constructor(t, tipo) { super(t); this.tipo = tipo; } }
// Gmail permite 6000 unidades por minuto: listar gasta 5, los datos de un mail 20 y bajarlo con adjuntos unas 100. Se usa algo menos.
const RITMOS = new Map(), VENTANA = EN_PRUEBA ? 1200 : 62000, ritmoDe = t => { if (!RITMOS.has(t)) RITMOS.set(t, { tope: 4800, ventana: VENTANA, usos: [], turno: Promise.resolve() }); return RITMOS.get(t); }; // el límite es por cuenta
const gasto = (t, d) => t === 'datos' || t === 'textos' ? 20 * d.ids.length : t === 'hilos' ? 40 * d.ids.length : t === 'buscar' ? 405 : t === 'adjunto' ? 45 : t === 'bajar' ? 100 * d.ids.length : 5;
function cupo(n, RITMO) { // en fila, para que las descargas simultáneas no se pasen juntas
  return RITMO.turno = RITMO.turno.then(async () => {
    for (;;) { const h = Date.now(); RITMO.usos = RITMO.usos.filter(x => h - x[0] < RITMO.ventana); if (!RITMO.usos.length || RITMO.usos.reduce((a, x) => a + x[1], 0) + n <= RITMO.tope) break; await esperar(RITMO.usos[0][0] + RITMO.ventana - h + 50); }
    RITMO.usos.push([Date.now(), n]);
  });
}
async function pedir(t, d, b) { // con varias casillas, el identificador dice de cuál es
  const uno = d.id || d.ids && d.ids[0] || '', k = /^(k[0-9a-f]{8}):/.exec(uno); b = b || (k ? casillas().find(x => x.t === k[1]) : uno ? casillas()[0] : LEE || casillas()[0]); if (VIN && !b) throw new Corte('Esa casilla ya no está conectada en este equipo.');
  if (!b || !b.t) return pedirA(t, d, b); const sin = i => i.slice(b.t.length + 1), con = i => b.t + ':' + i, e = { ...d }; if (d.id) e.id = sin(d.id); if (d.ids) e.ids = d.ids.map(sin); const r = await pedirA(t, e, b);
  if (r.ids) r.ids = r.ids.map(con); if (r.mails) r.mails.forEach(m => { m.id = con(m.id); }); if (r.hilos) r.hilos.forEach(o => { o.id = con(o.id); o.hilo = con(o.hilo); }); return r;
}
// la pausa queda guardada en el teléfono: vale también para la lectura en segundo plano. No frena lo que se busca o se abre a mano
const pausada = () => { try { return JSON.parse(guardado.leer('pausaLee') || 'null'); } catch { return null; } }, sigueLee = () => { if (corriendo && pausada()) throw new Corte('La lectura está en pausa.', 'pausa'); };
async function pausarCel(si) {
  if (si) { const a = avanceCel(); guardado.poner('pausaLee', JSON.stringify({ x: a && a[1] ? a.slice(0, 2) : null })); barra(); return {}; }
  guardado.poner('pausaLee', null); S.est.pausa = null; if (corriendo) await corriendo.catch(() => { }); sincronizar(); barra(); return {};
}
async function pedirA(t, d0, b) {
  const { libre, ...d } = d0; // contar no hace fila detrás de las descargas: gasta muy poco
  let frenos = 0;
  let ult = new Corte('Google no responde en este momento. La lectura sigue desde donde quedó.');
  for (let i = 0; i < 3; i++) {
    sigueLee(); if (i) await esperar(EN_PRUEBA ? 400 : 2500 * i); if (!VIN) throw new Corte('Lectura detenida.'); if (libre) ritmoDe(b.t).usos.push([Date.now(), gasto(t, d)]); else await cupo(gasto(t, d), ritmoDe(b.t)); sigueLee();
    const c = new AbortController(), r = setTimeout(() => c.abort(), 330000); let j;
    try { const x = await fetch(b.u, { method: 'POST', body: JSON.stringify({ k: VIN.k, t, e: eqId(), ...d }), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: c.signal, cache: 'no-store', credentials: 'omit' }); j = await x.json(); }
    catch (e) { ult = navigator.onLine === false || e instanceof TypeError ? new Corte('Sin conexión con Google.', 'red') : new Corte('El lector de la casilla respondió algo inesperado. Revisarlo desde la PC, Ajustes, Casilla de Gmail.'); continue; } finally { clearTimeout(r); }
    if (j.error === 'clave') throw new Corte('clave', 'clave');
    if (j.error) { const m = String(j.detalle || ''); if (/one day|per day|daily/i.test(m)) throw new Corte('Se llegó al máximo de lecturas que Google permite en 24 horas. Lo cargado queda guardado y sigue sola desde ahí.', 'tope');
      if (/too many|quota|limit|simultaneous/i.test(m)) { // límite por minuto: se espera y se sigue
        console.warn('lector, pausa: ' + m); if (++frenos > 6) throw new Corte('Google pide ir más despacio. La lectura sigue sola en la próxima.', 'tope');
        SIN.pausa = true; barra(); await esperar(VENTANA); SIN.pausa = false; barra(); i = -1; continue;
      }
      console.warn('lector: ' + m); ult = new Corte('Gmail respondió con un error. Se vuelve a intentar en la próxima lectura.'); continue; }
    return j;
  }
  throw ult;
}
// por la casilla también pasan planillas, radiogramas y mails de otras dependencias
const RUIDO = /PLANIL|CHOFER|\bAVL\b|\bALV\b|RADIOGRAMA|\bRAD\b|CIRCULAR|ORDEN(?:ES)?\s+(?:DE\s+)?SERV|SUSPEN|(?:BAJA|SALIDA|VIAJE)\s+(?:DE\s+)?MOVIL|\bJPK\b|\bRAT\b/, SENAL = /\bP\.?\s?U\b|PARTE\s+URG|INFRAC|ABIGEATO|HURTO|\bROBO|ILICITO|DENUNCIA/;
const VELOC = /EXCES\w*.{0,20}VELOC/;
const LIC = /SANCION|APERCIB|J\.?P\.?K|LICENCIA|ASIST|\bR\.?A\.?T\b|\bR\.?M\.?H\b|CASAM|MATRIM|DONACI/;
function interesa(m) {
  const x = /^\s*"?([^"<]*)"?\s*<([^>]+)>/.exec(m.de) || [0, '', m.de], de = x[2].trim().toLowerCase(), q = Lector.norm(x[1] + ' ' + de).replaceAll('.', ''), a = Lector.norm(m.asunto);
  if (esPropia(de)) return null; const cpr = !/CPR|CRP|(?:PREVENCION|PATRULLA) RURAL/.test(q) || /CZSR|COORDINACION/.test(q) ? null : cprHalla(q); if (!cpr && ES_COORD && RX_PROPIA.test(q) && (SENAL.test(a) || m.fecha > Date.now() - 100 * 864e5)) return { de, cpr: null, sup: true };
  return SENAL.test(a) || cpr && (!RUIDO.test(a) || m.fecha > Date.now() - (VELOC.test(a) || conPersonal() && LIC.test(a) && !/PLANIL/.test(a) ? 400 : 100) * 864e5) ? { de, cpr } : null;
}
const porque = m => { const de = ((/<([^>]+)>/.exec(m.de) || [0, m.de])[1]).trim().toLowerCase(), q = Lector.norm(m.de).replaceAll('.', ''); return esPropia(de) ? 'propio' : cprHalla(q) && /CPR|CRP|(?:PREVENCION|PATRULLA) RURAL/.test(q) || ES_COORD && RX_PROPIA.test(q) ? 'viejo' : 'otro'; };
const seg = d => Math.floor(+d / 1000);
// repaso: mails ya vistos que la versión anterior salteaba y ahora se leen: planillas, radiogramas y cumplimientos
const saltado = m => m.nada || m.listo && m.cpr && !SENAL.test(Lector.norm(m.asunto || ''));
const xls = () => (BD.mem.meta.get(MT('version')) || 1) >= 2 ? { xls: true, omitir: omitirX().source } : {};
// el mismo mail que llegó a dos oficinas se lee una sola vez
let MIDS = null; const varias = () => casillas().length > 1, yaVisto = (q, id) => { if (!MIDS) MIDS = new Map([...BD.mem.mails].filter(([, m]) => m.q && !m.rep).map(([k, m]) => [m.q, k])); return MIDS.has(q) && MIDS.get(q) !== id; };
let HUE = null; async function repetido(b, m, id) { // el mismo archivo reenviado entre oficinas
  if (!HUE) HUE = new Map([...BD.mem.docs].filter(([, x]) => x.h).map(([k, x]) => [x.h, k])); const h = hex(await crypto.subtle.digest('SHA-256', b)).slice(0, 24), k = HUE.get(h), x = k && BD.mem.docs.get(k); return { h, rep: !!x && k !== id && Math.abs(x.recibido - new Date(m.fecha)) < 20 * 864e5 && !!(x.cprMail || !m.cpr) };
}
// cuántos mails tiene el período en todas las casillas. Se cuenta aparte mientras se lee, así el porcentaje es del total y no del mes
let CUENTA = null; const MUES = [];
async function contarTodo() {
  const l = activas().filter(b => mesesLeer().some(d => !BD.mem.meta.has(mtDe(b, claveMes(d))))); if (!l.length) return; const c = CUENTA = { ids: new Set(), fin: false }; MUES.length = 0;
  const una = async b => { let pag; do { let r, k = 0; for (;;) try { r = await pedir('listar', { ...((BD.mem.meta.get(mtDe(b, 'version')) || 1) >= 2 ? { xls: true, omitir: omitirX().source } : {}), desde: seg(mesesLeer().pop()), pag, libre: true }, b); break; } catch (e) { if (CUENTA !== c || !VIN || e.tipo === 'pausa' || ++k > 4) throw e; await esperar(EN_PRUEBA ? 300 : 20000 * k); } r.ids.forEach(i => c.ids.add(i)); pag = r.pag; if (CUENTA !== c || !VIN) return; } while (pag); };
  try { await Promise.all(l.map(una)); if (CUENTA === c && VIN) { c.fin = true; BD.poner('meta', 'cuentaT', c.ids.size); barra(); } }
  catch (e) { if (CUENTA === c) c.falla = true; if (VIN && e.tipo !== 'pausa') Registro.anotar('lectura', 'contar los mails', e.message); } // sin el total se sigue leyendo igual
}
function avanceCel() { // [revisados, total, segundos que faltan], o nada si todavía no se sabe el total
  if (!CUENTA) return null; if (!CUENTA.fin) { const T = BD.mem.meta.get('cuentaT'); if (!T) return null; let y = 0; for (const m of BD.mem.mails.values()) if (m.listo && !m.env && !m.manual) y++; return y < T ? [y, T, null] : null; } if (!CUENTA.ids.size) return null; const t = CUENTA.ids.size; let n = 0; for (const i of CUENTA.ids) { const m = BD.mem.mails.get(i); if (m && m.listo) n++; }
  const h = Date.now(); if (!MUES.length || n > MUES[MUES.length - 1][1]) MUES.push([h, n]); while (MUES.length > 2 && h - MUES[1][0] > 6e5) MUES.shift(); const dt = h - MUES[0][0], dn = n - MUES[0][1]; const s = dt >= 45e3 && dn >= 15 || dt >= 3e5 && dn >= 3 ? Math.round((t - n) * dt / dn / 1000) : null; return [n, t, s !== null && s < 86400 ? s : null];
}
// los tipos de mail que este celular no lee. Los salteados quedan anotados: si se vuelven a marcar, se bajan
const noLee = () => { try { return new Set(JSON.parse(guardado.leer('tiposNo') || '[]')); } catch { return new Set(); } };
function ponerTipos(no) {
  guardado.poner('tiposNo', JSON.stringify(no)); const n = new Set(no); let v = 0; for (const [k, m] of [...BD.mem.mails]) { if (m.por === 'tipo' && !n.has(m.ti)) { const { nada, por, ti, ...x } = m; BD.poner('mails', k, { ...x, listo: false }); v++; } else if (!m.listo && !m.env && !m.manual && n.has(tipoMail(m.asunto))) BD.poner('mails', k, { ...m, listo: true, nada: true, por: 'tipo', ti: tipoMail(m.asunto) }); }
  marca++; if (v && !corriendo) sincronizar(); else barra(); return v;
}
async function listar(desde, hasta, repaso) {
  let pag; do {
    const p = await pedir('listar', { ...xls(), desde: seg(desde), hasta: hasta ? seg(hasta) : null, pag }), nuevos = p.ids.filter(i => !BD.mem.mails.has(i) || repaso && (repaso === 'nada' ? BD.mem.mails.get(i).nada : saltado(BD.mem.mails.get(i)))), g = []; for (let i = 0; i < nuevos.length; i += 50) g.push(nuevos.slice(i, i + 50));
    for (const ids of g) for (const m of (await pedir('datos', { ids })).mails) { const x = interesa(m), q = varias() && m.mid || undefined, ti = x && tipoMail(m.asunto); if (x && q && yaVisto(q, m.id)) { BD.poner('mails', m.id, { listo: true, nada: true, rep: true, q }); continue; } if (x && q) MIDS.set(q, m.id); if (x && noLee().has(ti)) { BD.poner('mails', m.id, { listo: true, nada: true, por: 'tipo', ti, cpr: x.cpr, sup: x.sup, q, asunto: m.asunto, de: x.de, fecha: new Date(m.fecha).toISOString() }); continue; } BD.poner('mails', m.id, x ? { listo: false, cpr: x.cpr, sup: x.sup, q, asunto: m.asunto, de: x.de, fecha: new Date(m.fecha).toISOString() } : { listo: true, nada: true, por: porque(m) }); }
    pag = p.pag; barra();
  } while (pag);
}
const conPersonal = () => !!BD.mem.meta.get('personal'), omitirX = () => conPersonal() ? Excel.OMITIR_P : Excel.OMITIR;
const NADA = { es_parte: false, datos: {}, personas: [], avisos: [] }, horaMail = f => { const d = new Date(f); return `${iso(d)} ${d.toTimeString().slice(0, 5)}`; };
const variosCpr = v => v.length > 1 ? PROPIA : v[0] || null;
// cumplimientos en Excel y radiogramas: devuelve verdadero si era uno de esos
async function interpretarRecurso(x, b) {
  if (esPK(b) && await Excel.es(b)) { x.r = NADA; x.v = VERSION; const PX = conPersonal() && /VEHICULAR|COMPENDI|CARPETA/.test(Lector.norm(x.archivo)); if (omitirX().test(Lector.norm(x.archivo))) { x.omitida = true; return true; } const le = await Aparte.excel(b, PX), h = le.h; x.personal = PX; x.cprDoc = ES_COORD && (!x.cprMail || x.cprMail === PROPIA) && variosCpr(le.varios) || x.cprMail || le.cpr; if (h.length && x.cprDoc) x.libro = h; return true; }
  let t; try { [t] = await textoDe(b); } catch { return false; } const r = Excel.radiograma(t, conPersonal()); if (!r) return false; x.r = NADA; x.v = VERSION; x.radio = r; x.cprDoc = x.cprMail || Lector.detectarCpr(...[...r.slice(0, 400).matchAll(/proce\w*\.? ?:([^\n]*)/gi)].map(m => m[1])) || (ES_COORD ? PROPIA : null); return true;
}
// el mismo archivo se mira como radiograma y como parte: el texto se saca una sola vez
let TXD = null; const textoDe = b => { if (!TXD || TXD.b !== b) { TXD = { b, t: Aparte.texto(b) }; TXD.t.catch(() => { }); } return TXD.t; }, esPK = b => b[0] === 0x50 || b[0] === 0xD0;
async function anotarDef(k, x, b, m) {
  if (await Excel.es(b)) return; const [tx, cb] = await textoDe(b); if (Excel.radiograma(tx) || await Aparte.planilla(tx, cb, x.hora)) return;
  const r = await Aparte.parte(tx, cb, x.archivo, m.asunto, null); if (r.es_parte) BD.poner('docs', k, { ...x, texto: tx, cab: cb, r, v: VERSION, def: true, de: '', cprMail: null, importa: false });
}
async function anotar(mid, m, adj) {
  const pdf = adj.filter(a => a.pdf), word = adj.filter(a => !a.pdf); let i = 0;
  for (const a of word.length ? word : m.env ? [] : pdf) {
    await respiro();
    const nom = a.nombre, rot = Lector.norm(m.asunto + ' ' + nom), x = { mid, i: Math.min(i, 7), archivo: nom, asunto: m.asunto, de: m.de, cprMail: m.cpr, url: '', recibido: +new Date(m.fecha) || 0, fecha: iso(new Date(m.fecha)), importa: /\bP\.?\s?U\b|PARTE\s+URG/.test(rot) && !RUIDO.test(rot) };
    if (a.pdf) x.error = 'Llegó en PDF: hay que cargarlo a mano'; else if (a.error) x.error = a.error;
    else try { const b = deB64(a.b64); x.hora = horaMail(m.fecha); if (varias()) { const z = m.def ? {} : await repetido(b, m, `${mid}#${i}`); if (z.rep) { i++; continue; } if (z.h) { x.h = z.h; HUE.set(z.h, `${mid}#${i}`); } } if (m.def) { await anotarDef(`${mid}#${i}`, x, b, m); i++; continue; } if (await interpretarRecurso(x, b)) { if (x.libro || x.radio) BD.poner('docs', `${mid}#${i}`, x); i++; continue; } if (m.env) { i++; continue; } [x.texto, x.cab] = await textoDe(b); x.plan = await Aparte.planilla(x.texto, x.cab, x.hora); x.r = x.plan ? NADA : await Aparte.parte(x.texto, x.cab, nom, m.asunto, m.cpr); x.v = VERSION; if (!x.plan && !x.r.es_parte && !x.importa) x.texto = x.cab = ''; } catch (e) { x.error = e.message; }
    if (m.env && x.error) Registro.anotar('lectura', 'planilla enviada por la ' + PROPIA_M, x.error);
    if (m.env) { i++; continue; }
    if (!x.error || x.importa) BD.poner('docs', `${mid}#${i}`, x); i++;
  }
  BD.poner('mails', mid, { ...m, listo: true });
}
const deLEE = k => !LEE || (LEE.t ? k.startsWith(LEE.t + ':') : !/^k[0-9a-f]{8}:/.test(k)), faltan = todas => [...BD.mem.mails].filter(([k, m]) => !m.listo && (todas ? !casNo().has((/^(k[0-9a-f]{8}):/.exec(k) || [0, ''])[1]) : deLEE(k))).sort((a, b) => a[1].fecha < b[1].fecha ? 1 : -1);
async function vaciarCola() {
  const cola = faltan().filter(([, m]) => !m.env), libre = new Map(cola); let t = Date.now(), n = 0;
  const obrero = async () => {
    for (let g; (g = [...libre.keys()].filter(i => !BD.mem.mails.get(i).listo || libre.delete(i) && 0).slice(0, 6)).length;) {
      const m = new Map(g.map(i => [i, libre.get(i)])); g.forEach(i => libre.delete(i));
      const r = (await pedir('bajar', { ids: g, ...xls() })).mails; if (!r.length) throw new Corte('El lector no entregó los adjuntos. Se vuelve a intentar en la próxima lectura.');
      for (const x of r) { await respiro(true); await anotar(x.id, m.get(x.id), x.adj); m.delete(x.id); n++; } m.forEach((v, k) => libre.set(k, v)); barra();
      mostrarLuego();
    }
  };
  await Promise.all([obrero(), obrero(), obrero()]);
}
// cumplimientos y radiogramas que mandó la propia sub coordinación. Son mails pesados: se bajan de a uno, y si uno falla se anota y se sigue con los demás
async function leerEnviados() {
  const u = BD.mem.meta.get(MT('envUlt')), h = Date.now(), rep = !BD.mem.meta.get(MT('envRep')), con = rep ? new Set([...BD.mem.docs.values()].map(x => x.mid)) : null, falta = i => { const m = BD.mem.mails.get(i); return !m || !m.def && rep && (m.env ? m.listo && (!con.has(i) || /PERSONAL|LOGIST|MENSUAL|BIMESTRAL|CUMPL/.test(Lector.norm(m.asunto || ''))) : !!m.nada && !m.rep); }, ids = []; // rep: una sola vez, vuelve por los enviados que quedaron marcados sin haberse cargado
  let pag; do { const p = await pedir('listar', { ...xls(), enviados: true, desde: seg(Math.max(h - 100 * 864e5, u && !rep ? u - 3 * 864e5 : 0)), pag }); ids.push(...p.ids.filter(falta)); pag = p.pag; } while (pag);
  for (let i = 0; i < ids.length; i += 50) for (const m of (await pedir('datos', { ids: ids.slice(i, i + 50) })).mails) BD.poner('mails', m.id, { listo: false, env: true, cpr: PROPIA, asunto: m.asunto, de: '', fecha: new Date(m.fecha).toISOString() });
  BD.poner('meta', MT('envUlt'), h); BD.poner('meta', MT('envRep'), 1);
  let t = Date.now(); for (const [id, m] of [...BD.mem.mails].filter(([k, x]) => x.env && !x.def && !x.listo && deLEE(k)).sort((a, b) => a[1].fecha < b[1].fecha ? 1 : -1)) {
    try { const r = (await pedir('bajar', { ids: [id], ...xls() })).mails; if (!r.length) throw new Corte('El lector no entregó los adjuntos.'); await anotar(id, m, r[0].adj); }
    catch (e) { if (!VIN || e.tipo) throw e; const n = (m.falla || 0) + 1; Registro.anotar('lectura', 'planilla enviada por la ' + PROPIA_M, `${e.message} Intento ${n} de 6.`); BD.poner('mails', id, { ...m, falla: n, listo: n >= 6 }); }
    mostrarLuego();
  }
}
// partes que la propia casilla mandó a la Superintendencia, de todo el período
const A_SUPER = /SUPERINT|SUPER\s*(?:\d|OPER|AVL|SEG)|(?:OPER\w*|AVL|ESTADISTICA\w*)\s+SUPER/;
async function leerDefinitivos() {
  const M = BD.mem.meta, u = M.get(MT('defUlt')), h = Date.now(), ini = +mesesLeer().pop(), ids = []; let pag; do { const p = await pedir('listar', { enviados: true, desde: seg(u && M.get(MT('defIni')) <= ini ? u - 3 * 864e5 : ini), pag }); ids.push(...p.ids.filter(i => !(BD.mem.mails.get(i) || {}).def)); pag = p.pag; } while (pag);
  const si = new Map(); for (let i = 0; i < ids.length; i += 50) for (const m of (await pedir('datos', { ids: ids.slice(i, i + 50) })).mails) if (SENAL.test(Lector.norm(m.asunto))) si.set(m.id, m);
  const l = [...si.keys()]; for (let i = 0; i < l.length; i += 20) for (const o of (await pedir('hilos', { ids: l.slice(i, i + 20) })).hilos) if (A_SUPER.test(Lector.norm(o.para || ''))) { const m = si.get(o.id); BD.poner('mails', o.id, { listo: false, env: true, def: true, cpr: null, asunto: m.asunto, de: '', fecha: new Date(m.fecha).toISOString() }); }
  BD.poner('meta', MT('defUlt'), h); BD.poner('meta', MT('defIni'), ini);
  for (const [id, m] of [...BD.mem.mails].filter(([k, x]) => x.def && !x.listo && deLEE(k)).sort((a, b) => a[1].fecha < b[1].fecha ? 1 : -1)) {
    try { const r = (await pedir('bajar', { ids: [id] })).mails; if (!r.length) throw new Corte('El lector no entregó los adjuntos.'); await anotar(id, m, r[0].adj); }
    catch (e) { if (!VIN || e.tipo) throw e; const n = (m.falla || 0) + 1; Registro.anotar('lectura', 'parte enviado a la Superintendencia', `${e.message} Intento ${n} de 6.`); BD.poner('mails', id, { ...m, falla: n, listo: n >= 6 }); }
    mostrarLuego();
  }
}
// órdenes y radiogramas de los últimos 90 días y quién los contestó
async function leerOrdenes() {
  const M = BD.mem.meta, g = new Map((M.get('ordenes') || []).map(o => [o.hilo, o])), h = Date.now(), u = M.get(MT('ordUlt')), vistos = new Set([...g.values()].map(o => o.id)), ids = new Set();
  for (const cual of ['env', 'rec']) { let pag; do { const p = await pedir('listar', { ordenes: cual, desde: seg(Math.max(h - 90 * 864e5, u ? u - 3 * 864e5 : 0)), pag }); p.ids.forEach(i => vistos.has(i) || ids.add(i)); pag = p.pag; } while (pag); }
  if (h - (M.get(MT('ordRep')) || 0) > (EN_PRUEBA ? 0 : 3e6)) { for (const o of g.values()) if (h - o.fecha < 21 * 864e5 && deLEE(o.id)) ids.add(o.id); BD.poner('meta', MT('ordRep'), h); } // las recientes se vuelven a mirar: pueden haber contestado
  const l = [...ids]; for (let i = 0; i < l.length; i += 20) for (const o of (await pedir('hilos', { ids: l.slice(i, i + 20) })).hilos) { const a = g.get(o.hilo); if (!a || o.fecha <= a.fecha) g.set(o.hilo, o); }
  if (l.length) BD.poner('meta', 'ordenes', [...g.values()].filter(o => h - o.fecha < 200 * 864e5)); BD.poner('meta', MT('ordUlt'), h);
}
// aviso en el teléfono cuando aparece una alerta grave. La primera vez solo anota las que ya estaban
async function avisarResumen() { // una vez por día, en la primera lectura después de la hora elegida
  const h = BD.mem.meta.get('resumenHora'); if (h === undefined || h === null || !NC || !NC.resumen || !VIN || !S.u) return; const d = new Date(), k = iso(d); if (d.getHours() < h || d.getHours() > h + 6 || BD.mem.meta.get('resumen') === k || mesesLeer().some(faltaMes)) return;
  if (S.marca !== String(marca) && !$('dialog') && !S.ubicar) await refrescar(true); const t = textoResumen(await resumenDia()); BD.poner('meta', 'resumen', k); NC.resumen('Resumen del ' + fch(k), t);
}
// ---- partes urgentes de delitos. Los que ya estaban al empezar no se avisan
const PU_DIAS = 3, confPU = () => ({ delitos: true, graves: true, no: [], ...(BD.mem.meta.get('puConf') || {}) }), MOTIVOS_PU = Object.fromEntries(REGLAS.graves.map(x => [x[0], x[1]]));
const textoPU = (h, g) => [g.length ? 'PARTE GRAVE: ' + g.map(k => MOTIVOS_PU[k]).join(', ') : 'Nuevo delito: ' + h.tipo, `CPR ${h.cpr || 'sin identificar'}, ${h.nro ? `PU ${h.nro}/${h.anio}` : 'PU sin número'}. ${h.tipo}. ${h.fecha ? fch(h.fecha) : ''}${h.hora ? ' ' + h.hora : ''}. ${[h.lugar, h.localidad || h.partido].filter(Boolean).join(', ')}`.slice(0, 240)];
const esD = h => !Lector.contravenciones.includes(h.tipo) && !Lector.otras.includes(h.tipo);
function avisarPU(primera) {
  const ya = BD.mem.meta.get('puAvis'); if (!ya || primera) { BD.poner('meta', 'puAvis', { v: HECHOS.map(h => h.id), g: ya ? ya.g : [] }); return 0; }
  const v = new Set(ya.v), g = new Set(ya.g), lim = `${iso(mas(new Date(), -PU_DIAS))} 00:00`, f = confPU(), com = [], pend = []; let cambio = false;
  for (const h of HECHOS) { const nuevo = !v.has(h.id); if (nuevo) { v.add(h.id); cambio = true; } if (!h.recibido || h.recibido < lim || g.has(h.id) || !nuevo && !(ya.r || []).includes(h.id)) continue;
    const td = Lector.graves(h, h.personas || []), m = f.graves ? td.filter(k => !f.no.includes(k)) : []; if (td.length) { g.add(h.id); cambio = true; } if (m.length) pend.push([h, m]); else if (nuevo && f.delitos && esD(h)) com.push(h); }
  // r: los que entraron en estos días. Si llega otra versión y ahora es grave, avisa
  if (cambio) BD.poner('meta', 'puAvis', { v: [...v], g: [...g], r: HECHOS.filter(h => h.recibido >= lim && (!ya.v.includes(h.id) || (ya.r || []).includes(h.id))).map(h => h.id) });
  const l = (BD.mem.meta.get('puPend') || []).slice(-60), pon = (id, t, x, m, cpr) => { l.push({ id, grave: m, titulo: t, texto: x, cpr, cuando: iso(new Date()) + ' ' + new Date().toTimeString().slice(0, 8) }); if (N && N.pu) N.pu(String(id), t, x, m.length > 0); };
  for (const [h, m] of pend) pon(h.id, ...textoPU(h, m), m, h.cpr); if (com.length < 6) for (const h of com) pon(h.id, ...textoPU(h, []), [], h.cpr); else { for (const h of com.slice(1)) l.push({ id: h.id, grave: [], titulo: textoPU(h, [])[0], texto: textoPU(h, [])[1], cpr: h.cpr, cuando: '' }); pon(com[0].id, `${com.length} delitos nuevos`, com.slice(0, 5).map(h => textoPU(h, [])[1].slice(0, 80)).join('\n'), [], com[0].cpr); }
  if (pend.length || com.length) { BD.poner('meta', 'puPend', l); if (!(N && !NP)) traerAvisos(); } return pend.length + com.length;
}
function pendPU() { // lo que se canceló desde la notificación deja de estar pendiente
  const l = BD.mem.meta.get('puPend') || []; if (!N || !N.puPend) return l; let q; try { q = new Set(JSON.parse(N.puPend()).map(x => x.id)); } catch { return l; } const r = l.filter(p => !p.grave.length || q.has(String(p.id))); if (r.length !== l.length) BD.poner('meta', 'puPend', r); return r;
}
const irA = d => /^pu:\d{1,18}$/.test(d) ? abrirPU(d.slice(3)) : ir(d);
async function avisarGraves() {
  if (!VIN || !S.u || BD.mem.meta.get('sinAvisos') || mesesLeer().some(faltaMes)) return; if (S.marca !== String(marca) && !$('dialog') && !S.ubicar) await refrescar(true);
  const g = (await traerControl()).l.filter(a => a.peso === 1 && !(a.f_ && a.f_.campo)), ya = BD.mem.meta.get('avisadas'), v = new Set(ya || []), lim = iso(mas(new Date(), -30)), nv = ya ? g.filter(a => !v.has(a.id) && a.f >= lim) : []; g.forEach(a => v.add(a.id)); if (!ya || g.some(a => !ya.includes(a.id))) BD.poner('meta', 'avisadas', [...v].slice(-3000));
  if (!nv.length) return; const tit = nv.length === 1 ? 'Alerta de control' : `${nv.length} alertas de control`, tx = nv.slice(0, 4).map(a => `CPR ${a.cpr}: ${a.tit}`).join('\n'); if (N && N.alerta && (document.hidden || !NP)) N.alerta(tit, tx); else avisar(`${tit}. ${tx.split('\n')[0]}`, 9000);
}
// invitaciones, reuniones y actos del último año
async function leerAgenda() {
  const l = BD.mem.meta.get('agenda') || [], ya = new Set(BD.mem.meta.get('agendaIds') || []), u = BD.mem.meta.get(MT('agendaUlt')), h = Date.now(), faltan = []; let pag; do { const p = await pedir('listar', { agenda: true, desde: seg(u ? u - 5 * 864e5 : h - 365 * 864e5), pag }); faltan.push(...p.ids.filter(i => !ya.has(i))); pag = p.pag; } while (pag);
  for (let i = 0; i < faltan.length; i += 20) { const g = faltan.slice(i, i + 20); l.push(...(await pedir('textos', { ids: g })).mails.filter(m => !casillas().some(b => b.c && m.de.toLowerCase().includes(b.c.toLowerCase())) && !l.some(x => x.asunto === m.asunto && x.de === m.de && Math.abs(x.fecha - m.fecha) < 6e4))); g.forEach(x => ya.add(x)); BD.poner('meta', 'agenda', l); BD.poner('meta', 'agendaIds', [...ya]); } BD.poner('meta', MT('agendaUlt'), h);
}
// mientras se lee: junta lo que va entrando y lo muestra cuando nadie está tocando la pantalla. Cuanto más tarda en un equipo, menos seguido lo hace
let MOS = null, ULT_MOS = 0, COSTO = 0;
function mostrarLuego() {
  if (MOS) return; const t0 = Date.now(), va = () => {
    MOS = null; if (!VIN || SIN.estado !== 'leyendo') return; const h = Date.now(), cada = HECHOS.length < 20 ? 3000 : Math.max(30000, 30 * COSTO); // al terminar se muestra todo igual
    if (document.hidden || h - ULT_MOS < cada || !quieta(4000) && h - Math.max(t0, ULT_MOS) < 240000) { MOS = setTimeout(va, 1000); return; } const p = performance.now(); mostrar(); COSTO = performance.now() - p; ULT_MOS = Date.now();
  }; va();
}
function mostrar() { armar(); marca++; if (!$('#marco')) return; if (S.ubicar || $('dialog') || (document.activeElement && document.activeElement.closest('#filtros'))) return; S.marca = String(marca); refrescar(true).then(() => { if ($('#filtros')) filtros(); }); }
const MESN = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const atras = () => +(guardado.leer('meses') || 12), cuantosMeses = () => atras() === 12 ? 12 : atras() + 1; // el mes en curso y los anteriores
const mesesLeer = () => { const h = new Date(); return Array.from({ length: cuantosMeses() }, (_, i) => new Date(h.getFullYear(), h.getMonth() - i, 1)); }, claveMes = d => `mes-${d.getFullYear()}-${d.getMonth()}`;
function sincronizar() {
  if (corriendo) return corriendo; if (!VIN) return Promise.resolve(0); if (pausada()) { SIN.estado = 'pausa'; SIN.error = ''; barra(); return Promise.resolve(0); }
  return corriendo = (async () => {
    SIN.error = ''; SIN.pausa = false; SIN.mes = null; SIN.estado = 'leyendo'; const leidaPU = b => BD.mem.meta.get(mtDe(b, 'ultima')) && mesesLeer().every(d => BD.mem.meta.has(mtDe(b, claveMes(d)))), empPU = activas().filter(b => !leidaPU(b)), todasPU = empPU.length === activas().length; if (!todasPU && !BD.mem.meta.get('puAvis')) avisarPU(true); // la primera lectura de una casilla no se avisa, y una que no conecta no frena los avisos de las otras
    CUENTA = null; contarTodo(); barra(); const antes = new Set(HECHOS.map(h => h.id)), h = new Date(), ult = BD.mem.meta.get('ultima'); if (NP) NP.despierto(true);
    for (const caja of activas()) { LEE = caja; const ult = BD.mem.meta.get(MT('ultima')); try {
      if ((BD.mem.meta.get(MT('version')) || 1) < VERSION_LECTOR) BD.poner('meta', MT('version'), (await pedir('quien', {})).version || 1);
      const ver = BD.mem.meta.get(MT('version')); if (!ult) BD.poner('meta', MT('repaso'), ver);
      await listar(ult ? ult - 3 * 864e5 : mesesLeer()[0]); await vaciarCola();
      if ((BD.mem.meta.get(MT('repaso')) || 0) < Math.min(ver, 2)) { await listar(Date.now() - 100 * 864e5, null, true); await vaciarCola(); BD.poner('meta', MT('repaso'), ver); }
      if (conPersonal() && !BD.mem.meta.get(MT('repPers'))) { await listar(Date.now() - 400 * 864e5, null, 'nada'); await vaciarCola(); BD.poner('meta', MT('repPers'), 1); }
      if (ult && ver >= 2 && !BD.mem.meta.get(MT('omit2'))) { for (const [k, m] of [...BD.mem.mails]) if (deLEE(k) && m.listo && m.cpr && m.fecha > new Date(Date.now() - 100 * 864e5).toISOString() && /PERSONAL|MENSUAL|QUINCENAL|CUMPL|SERVICE/.test(Lector.norm(m.asunto || ''))) BD.poner('mails', k, { ...m, listo: false }); await vaciarCola(); } BD.poner('meta', MT('omit2'), 1); if (conPersonal() && !BD.mem.meta.get(MT('omit3'))) { for (const [k, m] of [...BD.mem.mails]) if (deLEE(k) && m.listo && m.cpr && m.fecha > new Date(Date.now() - 45 * 864e5).toISOString() && /CARPETA|PERSONAL/.test(Lector.norm(m.asunto || ''))) BD.poner('mails', k, { ...m, listo: false }); BD.poner('meta', MT('omit3'), 1); await vaciarCola(); } // planillas de traslados y carrera, que antes se descartaban
      const aparte = async f => { try { await f(); } catch (e) { if (!VIN || e.tipo) throw e; Registro.anotar('lectura', 'agenda, enviados u órdenes', e.message); } }; // la agenda, los enviados y las órdenes van aparte: si fallan, los partes se leen igual
      const nl = noLee(); if (ver >= 3) { if (!nl.has('age')) await aparte(leerAgenda); if (!['per', 'rad', 'avl'].every(k => nl.has(k))) await aparte(leerEnviados); }
      if (ver >= 4 && !nl.has('pen')) await aparte(leerOrdenes);
      if (ver >= 4 && PERFIL.superior && !nl.has('par')) await aparte(leerDefinitivos);
      for (const d of mesesLeer()) { // de lo más nuevo a lo más viejo; cada mes completo se anota y no se vuelve a leer
        if (BD.mem.meta.has(MT(claveMes(d)))) continue; SIN.mes = d; barra(); await listar(d, new Date(d.getFullYear(), d.getMonth() + 1, 1)); await vaciarCola(); BD.poner('meta', MT(claveMes(d)), 1);
      }
      BD.poner('meta', MT('ultima'), +h);
    } catch (e) {
      if (e.tipo === 'clave' && !caja.t) { LEE = null; corriendo = null; if (NP) NP.despierto(false); await bloquear(); return 0; } if (!VIN) break; if (e.tipo === 'pausa') { SIN.estado = 'pausa'; break; }
      if (!(e instanceof Corte)) { console.error(e); anotarFalla(e, 'lectura de la casilla'); } else Registro.anotar(e.tipo === 'red' ? 'conexion' : 'lectura', 'casilla', e.message); SIN.estado = e.tipo === 'red' ? 'sinred' : 'error'; SIN.error = (varias() ? `${caja.c}: ` : '') + (e.tipo === 'clave' ? 'el lector de esta casilla tiene otro código.' : e instanceof Corte ? e.message : 'la lectura se cortó. Se vuelve a intentar en la próxima.').replace(/^./, c => varias() ? c : c.toUpperCase()); if (e.tipo === 'red') break;
    } }
    if (VIN && !SIN.error && SIN.estado !== 'pausa') SIN.estado = 'listo'; LEE = null; SIN.mes = null; corriendo = null; CUENTA = null; if (NP) NP.despierto(false);
    if (VIN) mostrar(); if (VIN) try { const fin = empPU.some(leidaPU); if (fin || !todasPU) avisarPU(fin); } catch (e) { anotarFalla(e, 'avisos de partes'); } const nv = HECHOS.filter(x => !antes.has(x.id)).length; if (ult && (document.hidden || N && !NP)) NUEVOS += nv; barra(); if (VIN && SIN.estado === 'listo') setTimeout(() => avisarResumen().catch(e => anotarFalla(e, 'resumen de la mañana')), 1500); if (VIN && SIN.estado === 'listo') setTimeout(() => copiaAuto().catch(e => anotarFalla(e, 'copia automática')), 4000); if (VIN && SIN.estado === 'listo') setTimeout(() => avisarGraves().catch(e => anotarFalla(e, 'alertas')), 300); return nv;
  })();
}
const horaDe = t => t ? `${fch(iso(new Date(t)))} ${new Date(t).toTimeString().slice(0, 5)}` : '';
// lo que muestra la notificación mientras la app queda en memoria
let NUEVOS = 0, dicho = '';
function contarEstado() {
  if (!N || !N.estado || !VIN) return; const f = faltan(true).length, u = BD.mem.meta.get('ultima'), h = u ? new Date(u).toTimeString().slice(0, 5) : '', nv = NUEVOS ? `${NUEVOS} ${NUEVOS === 1 ? 'parte nuevo' : 'partes nuevos'} sin ver. ` : '';
  const avN = SIN.estado === 'leyendo' && mesesLeer().some(faltaMes) && avanceCel(), [t, x] = pausada() ? ['espera', `${nv}Lectura en pausa. No entran partes nuevos`] : SIN.estado === 'leyendo' ? ['leyendo', avN ? `Leyendo: ${textoLee(avN).t}` : f ? `Leyendo la casilla: ${f} ${f === 1 ? 'mail' : 'mails'} en cola` : 'Buscando partes nuevos'] : SIN.estado === 'sinred' ? ['error', `${nv}Sin conexión.${h ? ` Última lectura ${h}` : ''}`] : SIN.estado === 'error' ? ['error', `${nv}No se pudo leer. Se reintenta en la próxima`] : ['espera', `${nv}En espera.${h ? ` Última lectura ${h}` : ''}`];
  if (dicho !== t + x) { dicho = t + x; N.estado(t, x); }
}
window.__leer = () => { if (VIN) { dicho = ''; sincronizar(); } else if (N && N.servicio) N.servicio(false); };
function barra() {
  contarEstado(); if (!$('#marco')) return; const f = faltan(true).length, u = BD.mem.meta.get('ultima'), nm = mesesLeer().filter(faltaMes).length;
  const lee = SIN.estado === 'leyendo', tot = cuantosMeses(); const pz = pausada(), bp = botonPausa(false); S.est.pausa = pz; leyendoAhora(lee && !pz);
  franja('fcopia', u || nm < tot ? '' : { t: '¿Le pasaron una copia de los datos?', sub: 'Abrirla evita leer todo de nuevo' }, el('button.btn', { onclick: () => elegirCopia() }, 'Abrir copia'));
  if (pz) return franja('fred', franjaPausa(pz), botonPausa(true));
  if (lee && SIN.pausa) return franja('fred', { t: 'Google pide ir más despacio', sub: `Sigue sola en un minuto. ${HECHOS.length} hechos cargados`, tipo: 'lee' }, bp);
  if (lee && u && !nm && !f) return franja('fred', ''); // una revisión corta: alcanza con la línea que se mueve en la cabecera
  const av = lee && nm && avanceCel(); if (av) { const x = textoLee(av); return franja('fred', { ...x, sub: `${x.sub}. ${HECHOS.length} hechos cargados. Se puede minimizar` }, bp); }
  if (lee && nm) { const p = 100 * (tot - nm) / tot, c = CUENTA && !CUENTA.falla; return franja('fred', { t: `${Math.floor(p)} % de los meses${c ? '. Contando los mails' : ''}`, sub: `${c && CUENTA.ids.size ? `${milP(CUENTA.ids.size)} encontrados. ` : ''}${HECHOS.length} hechos cargados. ${nm === 1 ? 'Falta 1 mes' : `Faltan ${nm} meses`}`, pct: Math.max(1, p), color: true, tipo: 'lee' }, bp); }
  if (lee) return franja('fred', { t: `Leyendo ${SIN.mes ? MESN[SIN.mes.getMonth()] : 'los últimos partes'}${varias() && LEE ? ` de ${LEE.o || LEE.c}` : ''}`, sub: `${HECHOS.length} hechos cargados${f ? `, ${f} mails en cola` : ''}${nm ? `. ${nm === 1 ? 'Falta 1 mes' : `Faltan ${nm} meses`}. Se puede minimizar` : ''}`, pct: nm ? 100 * (tot - nm) / tot : null, tipo: 'lee' }, bp);
  const otra = el('button.btn', { onclick: intentar(() => actualizarPartes()) }, 'Reintentar'); if (SIN.estado === 'sinred') return franja('fred', { t: 'Sin conexión', sub: u ? `Partes al ${horaDe(u)}` : '', tipo: 'mal' }, otra);
  franja('fred', SIN.estado === 'error' ? { t: 'No se pudo leer la casilla', sub: SIN.error, tipo: 'mal' } : '', otra);
}
actualizarPartes = async () => { if (pausada()) return pausarCel(false); const n = await sincronizar(); if (!VIN) return; if (SIN.error) throw new Error(SIN.error); avisar(n ? n === 1 ? 'Llegó 1 parte nuevo.' : `Llegaron ${n} partes nuevos.` : 'No hay partes nuevos.'); };
AL_ARMAR.push(barra);
addEventListener('online', () => setTimeout(() => { if (VIN && SIN.estado === 'sinred') window.__leer(); }, 3000)); // vuelve internet: retoma sin esperar el turno
// lo que anotó Android mientras la app no estaba: cierres, falta de memoria, pantalla trabada
if (N && N.sucesos) try { for (const x of JSON.parse(N.sucesos())) Registro.anotar(x.c, 'Android', x.m, x.x, x.t); } catch (e) { anotarFalla(e, 'Android'); }

// ------------------------------------------------------------ lo que la pantalla le pide al servidor
const falla = t => { throw new Error(t); };
function limpiarEntrada(d) {
  const o = {}; for (const c of CAMPOS) if (c in d) { let x = typeof d[c] === 'string' ? d[c].trim() : d[c]; if (['lat', 'lon', 'nro', 'anio'].includes(c)) { x = x === '' || x === null ? null : Number(String(x).replace(',', '.')); if (Number.isNaN(x)) falla(c === 'lat' || c === 'lon' ? 'Las coordenadas no son válidas.' : 'El número y el año van solo con números.'); } o[c] = x; }
  if (o.lat != null && !(o.lat < -21 && o.lat > -56) || o.lon != null && !(o.lon < -53 && o.lon > -74)) falla('Las coordenadas van con signo menos, por ejemplo -37.47 y -58.83.'); if ('lat' in o && (o.lat === null) !== (o.lon === null)) falla('Faltan la latitud o la longitud.');
  return o;
}
const WEBS = new Map(); let WEBN = 0; window.__web = (n, b, t) => { const f = WEBS.get(n); WEBS.delete(n); if (f) f(b, t); };
window.API_PROPIA = async (ruta, metodo, d) => {
  const [a, id, sub] = ruta.split('/');
  if (ruta === 'estado') { const u = BD.mem.meta.get('ultima'); return { instalado: true, local: true, demo: false, tipos_no: [...noLee()], cas_l: casillas().map(b => ({ t: b.t, n: b.o || (b.t ? 'Otra oficina' : 'Principal'), c: b.c, no: casNo().has(b.t) })), pausa: pausada(), carga: SIN.estado === 'leyendo' && mesesLeer().some(faltaMes), version: VERSION_APP, usuario: { id: 1, usuario: VIN.n, nombre: VIN.n, rol: 'coordinacion', cpr: null }, cprs: Lector.cprs, tipos: Lector.tipos, contravenciones: Lector.contravenciones, otras: Lector.otras, marca: String(marca), correo_listo: true, lector_version: BD.mem.meta.get('version') || 1, lector_viejo: !!u && (BD.mem.meta.get('version') || 1) < VERSION_LECTOR, pendientes: HECHOS.filter(h => h.estado === 'revisar').length + PENDIENTES.length, lectura: SIN.error ? { ok: false, error: SIN.error, cuando: '' } : u ? { ok: true, cuando: `${iso(new Date(u))} ${new Date(u).toTimeString().slice(0, 5)}` } : null }; }
  if (a === 'hechos') {
    if (!id && metodo === 'GET') return HECHOS.map(h => ({ ...h, imputados: h.personas.filter(p => p.rol === 'Imputado').length, gente: h.personas.map(p => `${p.nombre || ''} ${p.dni || ''}`).join(' ') })).sort((x, y) => (y.fecha || '9').localeCompare(x.fecha || '9') || (y.hora || '').localeCompare(x.hora || ''));
    if (!id) { const o = limpiarEntrada(d); if (!o.cpr || !o.fecha || !o.tipo) falla('Completar al menos CPR, fecha y tipo de hecho.'); if (o.nro && !o.anio) o.anio = +o.fecha.slice(0, 4); const n = Date.now(); BD.poner('edits', 'manual-' + n, { nuevo: true, id: n, datos: o, personas: d.personas, visto: 0 }); armar(); marca++; return { id: n }; }
    const h = HECHOS.find(x => x.id === Number(id)) || falla('No se encontró.');
    if (metodo === 'GET') return JSON.parse(JSON.stringify(h));
    const e = BD.mem.edits.get(h.clave) || { datos: {} };
    if (metodo === 'DELETE') { if (e.nuevo) BD.poner('edits', h.clave, { nulo: true }); else BD.poner('edits', h.clave, { ...e, borrado: true }); } else { const o = limpiarEntrada(d), n = { ...e, datos: { ...e.datos, ...Object.fromEntries(Object.entries(o).filter(([k, v]) => (v || null) !== (h[k] || null) || k in e.datos)) } }; if (d.personas) n.personas = d.personas; if (d.confirmar) n.visto = Math.max(0, h.archivos.length - 1); BD.poner('edits', h.clave, n); }
    armar(); marca++; return {};
  }
  if (ruta === 'revisados') { const s = new Set(d.ids); for (const h of HECHOS) if (s.has(h.id)) { const e = BD.mem.edits.get(h.clave) || { datos: {} }; BD.poner('edits', h.clave, { ...e, visto: Math.max(0, h.archivos.length - 1) }); } armar(); marca++; return {}; }
  if (ruta === 'visitas') { if (metodo === 'GET') return [...BD.mem.meta].filter(([k, x]) => k.startsWith('vis|') && x).map(([, x]) => JSON.parse(JSON.stringify(x))); BD.poner('meta', 'vis|' + d.id, d.datos); return {}; }
  if (ruta === 'planillas') return JSON.parse(JSON.stringify(PLANILLAS));
  if (ruta === 'avisos') { if (metodo === 'PUT') { const f = { delitos: !!d.delitos, graves: !!d.graves, no: (d.no || []).filter(k => k in MOTIVOS_PU) }; BD.poner('meta', 'puConf', f); if (!f.graves) for (const p of pendPU().filter(x => x.grave.length)) await API_PROPIA('avisos/visto', 'POST', { id: p.id }); return {}; } return { conf: confPU(), motivos: Object.entries(MOTIVOS_PU), pend: pendPU().slice().reverse(), cada: 300 }; }
  if (ruta === 'avisos/visto') { const l = BD.mem.meta.get('puPend') || [], q = d.id === undefined || d.id === null ? l.map(p => p.id) : [d.id]; for (const i of q) if (N && N.puVisto) N.puVisto(String(i)); BD.poner('meta', 'puPend', l.filter(p => !q.includes(p.id))); return {}; }
  if (ruta === 'avisos/probar') { if (!N || !N.pu) return { icono: false }; const id = Date.now(); N.pu(String(id), d.grave ? 'PRUEBA: parte grave' : 'PRUEBA: nuevo delito', 'Así se ve y se escucha el aviso.', !!d.grave); if (d.grave) { const l = BD.mem.meta.get('puPend') || []; BD.poner('meta', 'puPend', [...l, { id, grave: ['robo'], titulo: 'PRUEBA: parte grave', texto: 'Así se ve y se escucha el aviso.', cpr: '', cuando: '' }]); setTimeout(traerAvisos, 500); } return {}; }
  if (ruta === 'equipos') { if (metodo === 'PUT') { const n = String(d.n || '').replace(/\s+/g, ' ').trim().slice(0, 60); if (n.length < 2) falla('Escribir un nombre.'); VIN.n = n; guardaVin(); return { ok: true }; } return equiposCel(); }
  if (ruta === 'config/tipos') { const no = TIPOS_M.map(x => x[0]).filter(k => (d.no || []).includes(k)); if (no.length === TIPOS_M.length) falla('Marcar al menos un tipo.'); let cb = false; if (d.cas) { const cn = casillas().map(b => b.t).filter(t => d.cas.includes(t)); if (cn.length === casillas().length) falla('Marcar al menos una casilla.'); cb = [...casNo()].some(t => !cn.includes(t)); guardado.poner('casNo', JSON.stringify(cn)); } const v = ponerTipos(no); if (cb && !corriendo) sincronizar(); return { ok: true, vuelven: v }; }
  if (ruta === 'correo/pausa') return pausarCel(!!d.si);
  if (ruta === 'chip') return { hay: !(N && N.telefono) || N.telefono() };
  if (ruta === 'recursos') return RECURSOS;
  if (ruta === 'lectura') { // cuántos mails se revisaron, cuántos dejaron algo cargado y cuántos quedaron afuera
    const por = {}, res = {}, n = {}, suma = (o, k) => { o[k] = (o[k] || 0) + 1; }, con = new Set(); let pend = 0; for (const x of BD.mem.docs.values()) { if (x.mid) con.add(x.mid); suma(res, x.error ? 'sin_leer' : x.libro ? 'cumplimiento' : x.radio ? 'radiograma' : x.plan ? 'planilla' : x.r && x.r.es_parte ? 'nuevo' : x.r && x.r.orden ? 'orden' : 'no_es_parte'); }
    for (const [k, m] of BD.mem.mails) { if (m.manual) continue; suma(n, (/^(k[0-9a-f]{8}):/.exec(k) || [0, ''])[1]); if (!m.listo) pend++; else if (m.env) suma(por, 'env'); else if (m.rep) suma(por, 'rep'); else if (m.nada) suma(por, m.por || 'ant'); else if (!con.has(k)) suma(por, 'sin'); }
    return { desde: iso(mesesLeer().pop()), total: Object.values(n).reduce((a, x) => a + x, 0), cargados: [...con].filter(k => { const m = BD.mem.mails.get(k); return m && m.listo && !m.env && !m.manual; }).length, por, res, pend, leyendo: SIN.estado === 'leyendo' ? avanceCel() || undefined : undefined, google: true, casillas: casillas().map(b => ({ t: b.t, c: b.o || b.c, n: n[b.t] || 0 })) }; }
  if (ruta === 'lectura/antes') { const b = casillas().find(x => x.t === (d.t || '')) || falla('Esa casilla ya no está conectada.'), r = await pedir('listar', { ...xls(), desde: 946684800, hasta: seg(mesesLeer().pop()), pag: d.pag }, b); return { n: r.ids.length, pag: r.pag }; }
  if (ruta === 'origenes') { // de qué mail salió cada archivo y en qué casillas está
    const l = [], n = new Map(), f = {}, h = {}, porH = new Map(), otras = new Map(); for (const [k, m] of BD.mem.mails) if (m.rep && m.q) otras.set(m.q, [...(otras.get(m.q) || []), k]);
    for (const [k, x] of BD.mem.docs) { const m = BD.mem.mails.get(x.mid); if (!m || m.manual) continue; if (!n.has(x.mid)) { n.set(x.mid, l.length); l.push({ d: m.env ? '' : x.de || m.de || '', a: x.asunto || m.asunto || '', f: x.hora || horaMail(m.fecha), g: [x.mid, ...(m.q && otras.get(m.q) || [])] }); } const i = n.get(x.mid); f[`${x.archivo}|${String(x.hora || x.fecha || '').slice(0, 16)}`] = i; porH.set(k, i); }
    for (const x of HECHOS) { const v = [...new Set((x.archivos || []).map(a => porH.get(a.hash)).filter(i => i !== undefined))]; if (v.length) h[x.id] = v; } return { cas: casillas().map(b => ({ t: b.t, c: b.c, o: b.o || '' })), l, f, h }; }
  if (ruta === 'original') { // un archivo de las listas: por nombre y por cuándo llegó
    const rec = String(d.rec || '').slice(0, 16), cu = x => String(x.hora || x.fecha || '').slice(0, 16), l = [...BD.mem.docs].filter(([, x]) => x.archivo === d.nombre).sort((a, b) => cu(b[1]).localeCompare(cu(a[1]))), y = l.find(([, x]) => cu(x) === rec) || l.find(([, x]) => cu(x).slice(0, 10) === rec.slice(0, 10)) || l[0];
    if (!y) falla('Ese archivo ya no está en la lista.'); if ((BD.mem.mails.get(y[1].mid) || { manual: 1 }).manual) falla('Ese archivo se cargó a mano: no está en la casilla.'); const r = await bajarOri(y[0], d.nombre); return { nombre: r.nombre, b64: r.b64 }; }
  if (ruta === 'asuntos') return [...BD.mem.mails.values()].filter(m => m.cpr && !m.env && !m.nada).map(m => ({ c: m.cpr, a: m.asunto || '', f: horaMail(m.fecha) }));
  if (ruta === 'registro') return { l: [], eq: { 'Versión': VERSION_APP, Equipo: N && N.equipo ? N.equipo() : 'navegador', 'Última lectura': horaDe(BD.mem.meta.get('ultima')) || 'ninguna', Casillas: casillas().length, Partes: HECHOS.length } };
  if (ruta === 'conexion') { const una = async (n, f) => { const t = Date.now(); try { await f(); return { n, ok: true, ms: Date.now() - t }; } catch (e) { return { n, ok: false, m: e instanceof Corte && e.tipo !== 'clave' ? e.message : e.tipo === 'clave' ? 'El lector tiene otro código.' : 'Sin conexión a internet.' }; } }; return Promise.all([una('Internet y actualizaciones', async () => { const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { cache: 'no-store' }); if (r.status >= 500) throw new Error(''); }), ...casillas().map(c => una(`Lector de ${c.o || c.c || 'la casilla'}`, () => pedir('quien', {}, c)))]); }
  if (ruta === 'mails') { const q = String(d.q).slice(0, 300); if (activas().length === 1) return pedir('buscar', { q, pag: d.pag }, activas()[0]); const pag = d.pag ? JSON.parse(d.pag) : null, r = [], sig = {}; let mal = null; for (const b of activas()) { if (pag && !pag[b.t || 'x']) continue; try { const x = await pedir('buscar', { q, pag: pag ? pag[b.t || 'x'] : null }, b); r.push(...x.mails.map(m => ({ ...m, casilla: b.o || b.c }))); if (x.pag) sig[b.t || 'x'] = x.pag; } catch (e) { mal = e; } } if (!r.length && mal) throw mal; const v = new Set(); return { mails: r.sort((x, y) => y.fecha - x.fecha).filter(m => { const k = `${m.asunto}|${m.de}|${Math.round(m.fecha / 6e4)}`; return !v.has(k) && v.add(k); }), pag: Object.keys(sig).length ? JSON.stringify(sig) : null }; } if (ruta === 'adjunto') return pedir('adjunto', { id: d.id, n: d.n });
  if (ruta === 'texto') { const r = d.b64 ? d : await pedir('adjunto', { id: d.id, n: d.n }); if (!r.b64) return { nombre: r.nombre, error: r.error || 'No se pudo bajar' }; const b = deB64(r.b64); if (b[0] === 0x25 && b[1] === 0x50) return { nombre: r.nombre, b64: r.b64 }; try { const le = await Aparte.excel(b); return le ? { nombre: r.nombre, hojas: le.h } : { nombre: r.nombre, texto: (await Aparte.texto(b))[0], tablas: await Aparte.tablas(b), filas: await Aparte.filas(b) }; } catch (e) { return { nombre: r.nombre, error: e.message }; } }
  if (ruta === 'documentos') { if (metodo === 'GET') return [...BD.mem.meta].filter(([k]) => k.startsWith('doc|')).map(([, x]) => x); BD.poner('meta', 'doc|' + d.clave, d.datos); return {}; }
  if (ruta === 'foto') { if (NP && NP.foto) return new Promise(si => { const n = ++WEBN, r = setTimeout(() => { WEBS.delete(n); si({ b64: '', tipo: '' }); }, 50000); WEBS.set(n, (b64, tipo) => { clearTimeout(r); si({ b64, tipo }); }); NP.foto(n, d.u); }); if (window.__prueba) { let u = d.u; for (let i = 0; i < 2; i++) { const r = await fetch(VIN.u.replace(/\/exec$/, '/web?u=' + encodeURIComponent(u))), t = r.headers.get('content-type') || ''; if (!r.ok) break; if (/^image/.test(t)) return { b64: aB64(new Uint8Array(await r.arrayBuffer())), tipo: t }; const m = /og:image"[^>]*content="([^"]+)/.exec(await r.text()); if (!m) break; u = m[1]; } } return { b64: '', tipo: '' }; }
  if (ruta === 'web') { const mal = 'No se pudo abrir la página. Revisar la conexión a internet.'; if (NP && NP.web) return new Promise((si, no) => { const n = ++WEBN, r = setTimeout(() => { WEBS.delete(n); no(new Error(mal)); }, 45000); WEBS.set(n, (b64, tipo) => { clearTimeout(r); b64 ? si({ b64, tipo }) : no(new Error(mal)); }); NP.web(n, d.u); }); if (window.__prueba) { const r = await fetch(VIN.u.replace(/\/exec$/, '/web?u=' + encodeURIComponent(d.u))); if (!r.ok) throw new Error(mal); return { b64: aB64(new Uint8Array(await r.arrayBuffer())), tipo: r.headers.get('content-type') || '' }; } throw new Error('Hay que actualizar la app para ver páginas.'); }
  if (ruta === 'ordenes') return BD.mem.meta.get('ordenes') || [];
  if (ruta === 'agenda') return BD.mem.meta.get('agenda') || [];
  if (ruta === 'personas') return HECHOS.flatMap(h => h.personas.map(p => ({ ...p, hecho_id: h.id })));
  if (ruta === 'fichas') { if (metodo === 'GET') return Object.fromEntries([...BD.mem.edits].filter(([k, e]) => k.startsWith('F|') && !e.nulo).map(([k, e]) => [k.slice(2), e.datos])); BD.poner('edits', 'F|' + d.clave, { datos: d.datos }); return {}; }
  if (ruta === 'subir') {
    const r = []; for (const f of d.getAll('archivos')) {
      const b = new Uint8Array(await f.arrayBuffer()), hx = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16), k = hx + '#0', ya = BD.mem.docs.has(k), hoy = new Date();
      try { const rec = { mid: hx, i: 0, archivo: f.name, asunto: '', cprMail: null, url: '', recibido: +hoy, fecha: iso(hoy), hora: horaMail(+hoy), importa: false }; if (await interpretarRecurso(rec, b)) { const cp = rec.cprDoc ? 'CPR ' + rec.cprDoc : ''; if (rec.libro || rec.radio) { BD.poner('docs', k, rec); armar(); } r.push({ archivo: f.name, resultado: rec.omitida ? 'omitida' : !rec.libro && !rec.radio ? 'no_es_parte' : ya ? 'repetido' : rec.libro ? 'cumplimiento' : 'radiograma', detalle: rec.omitida ? 'Trae sobre todo datos privados o totales repetidos: no se guarda' : cp || 'La planilla no tiene datos de un CPR' }); continue; } const [texto, cab] = await Lector.texto(b), plan = Lector.planilla(texto, cab); if (plan) { BD.poner('docs', k, { mid: hx, i: 0, archivo: f.name, asunto: '', cprMail: null, url: '', recibido: +hoy, fecha: iso(hoy), hora: horaMail(+hoy), importa: false, texto, cab, plan, r: NADA, v: VERSION }); armar(); r.push({ archivo: f.name, resultado: ya ? 'repetido' : 'planilla', detalle: `Móviles de CPR ${plan.cpr} del ${fch(plan.fecha)}` }); continue; } const p = Lector.parte(texto, cab, f.name); if (!p.es_parte) { r.push({ archivo: f.name, resultado: 'no_es_parte', detalle: 'No tiene los datos de un parte urgente' }); continue; } BD.poner('docs', k, { mid: hx, i: 0, archivo: f.name, asunto: '', cprMail: null, url: '', recibido: +hoy, fecha: iso(hoy), importa: false, texto, cab, r: p, v: VERSION }); BD.poner('mails', hx, { listo: true, manual: true, fecha: iso(hoy) }); armar(); const h = HECHOS.find(x => x.clave === k) || HECHOS.find(x => x.nro === p.datos.nro && x.cpr === p.datos.cpr && mismoHecho(x, p.datos, p.personas)); r.push({ archivo: f.name, resultado: ya ? 'repetido' : h && h.clave !== k ? 'actualizado' : 'nuevo', detalle: p.avisos.join('; '), id: h && h.id }); }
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
    return [...PENDIENTES.map(x => ({ id: encodeURIComponent(x.id), de: x.de, asunto: x.asunto, fecha: x.fecha, archivo: x.archivo, tiene: false, resultado: 'sin_leer', detalle: x.detalle, pendiente: 1 })), ...[...BD.mem.docs.values()].sort((x, y) => y.recibido - x.recibido).slice(0, 100).map(x => ({ fecha: x.fecha, de: x.de || 'Cargado a mano', archivo: x.archivo, resultado: x.error ? 'sin_leer' : x.libro ? 'cumplimiento' : x.radio ? 'radiograma' : x.r.es_parte ? 'nuevo' : x.r.orden ? 'orden' : 'no_es_parte' }))];
  }
  falla('No disponible en el celular.');
};


// ---------------------------------------------------------------- vincular
const portada = (...h) => $('#app').replaceChildren(el('div.acc', {}, paisaje(), el('header', {}, escudo(), el('h1', {}, PERFIL.app), el('div.sub', {}, PERFIL.titulo)), el('div.vinc', {}, h)));
const elegirMeses = f => el('label.c', { style: 'margin-top:14px;text-align:left' }, 'Leer mails de', el('select', { name: 'meses', onchange: intentar(async e => { guardado.poner('meses', e.target.value); if (f) await f(); if (VIN && S.vista === 'ajustes') verAjustes(); }) }, opciones(MESES_L, String(atras()))));
function bienvenida(txt) {
  const err = el('div.err', { role: 'alert' }), probar = async t => { err.textContent = ''; try { await vincularCon(t); } catch (e) { err.textContent = e.message; } };
  const f = el('form', { hidden: true, style: 'display:grid;gap:10px', onsubmit: e => { e.preventDefault(); probar(new FormData(f).get('codigo')); } }, el('label.c', {}, 'Código', el('textarea', { name: 'codigo', required: true, rows: 4, autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false' })), el('button.btn.p', {}, 'Vincular'));
  portada(txt ? el('p', {}, el('b', {}, txt)) : null, el('p', {}, 'Hay que conectar la casilla una sola vez. Después este celular lee por su cuenta, sin la PC.'), el('button.btn.p', { type: 'button', onclick: intentar(conectarAca) }, guardado.leer('clavenueva') ? 'Seguir con la conexión' : 'Conectar desde este celular'), el('p.sub', {}, 'O usar el código de una PC ya conectada: Ajustes, Celulares, "Vincular un celular".'), el('button.btn', { type: 'button', onclick: intentar(() => escanear(probar)) }, 'Escanear el código'), el('button.btn', { type: 'button', onclick: () => { f.hidden = false; f.querySelector('textarea').focus(); } }, 'Pegar el código'), el('button.btn', { type: 'button', onclick: () => elegirCopia() }, 'Recuperar desde una copia'), f, elegirMeses(), err);
}
// ---------------------------------------------------------------- conectar la casilla sin la PC: el celular genera su clave y guía la instalación del lector
const enlace = (t, u) => el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', style: 'color:var(--acento)' }, t), negrita = t => el('b', {}, t);
const copiaL = (t, txt) => el('button.btn', { type: 'button', style: 'display:block;margin:8px 0 4px', onclick: intentar(async () => { await navigator.clipboard.writeText(txt).catch(() => { throw new Error('No se pudo copiar.'); }); avisar('Copiado. Pegarlo en Google.'); }) }, t);
async function codigoLector(k) {
  const [gs, man] = await Promise.all(['lector_google.gs', 'lector_google.json'].map(async f => { const r = await fetch('/' + f); if (!r.ok) throw new Error('No se pudo preparar el código.'); return r.text(); }));
  return { codigo: gs.replace('__HUELLA__', hex(await crypto.subtle.digest('SHA-256', enc.encode(k)))).replaceAll('SIPRE Gestión', PERFIL.app).replace('de la sub coordinación', 'de la ' + PROPIA_M).replace('czsro coordinacion', PERFIL.ordenan), manifiesto: man };
}
function direccionLector(t) {
  t = String(t || '').trim(); if (EN_PRUEBA && /^http:\/\/127\.0\.0\.1:\d+\/exec$/.test(t)) return t;
  const m = /https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+\/|macros\/(?:u\/\d+\/)?)s\/[\w-]{20,}\/exec/.exec(t); if (m) return m[0];
  if (/script\.google\.com.*\/dev/.test(t)) throw new Error('Esa es la dirección de prueba. Copiar la que termina en /exec.');
  if (/script\.google\.com/.test(t)) throw new Error('Esa es la dirección del editor. Copiar la URL de la aplicación web, que termina en /exec.');
  throw new Error('Pegar la URL de la aplicación web. Empieza con https://script.google.com y termina en /exec.');
}
async function probarLector(u, k) {
  const pedirle = async (t, d) => {
    let r; try { const x = await fetch(u, { method: 'POST', body: JSON.stringify({ e: eqId(), k, t, ...d }), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, cache: 'no-store', credentials: 'omit' }); r = await x.text(); }
    catch { throw new Error(navigator.onLine === false ? 'Sin conexión a internet.' : 'No se pudo entrar al lector. Revisar que en "Quién tiene acceso" diga Cualquier persona, y que haya internet.'); }
    let j; try { j = JSON.parse(r); } catch { throw new Error(/accounts\.google|ServiceLogin/.test(r) ? 'Google pide iniciar sesión. En "Quién tiene acceso" elegir Cualquier persona.' : 'El lector respondió algo inesperado. Revisar que el código esté completo y crear una versión nueva de la implementación.'); }
    if (j.error === 'clave') throw new Error('El lector tiene otro código. Copiar de nuevo el código de esta pantalla, guardarlo y crear una versión nueva de la implementación.');
    if (j.error) { const m = String(j.detalle || ''); throw new Error(/not defined|not enabled|has not been used/i.test(m) ? 'Falta pegar el archivo appsscript.json, o no se creó una versión nueva después de pegarlo.' : /permission|authoriz|scope/i.test(m) ? 'Falta autorizar el lector con la cuenta de la casilla.' : 'Gmail respondió con un error: ' + m.slice(0, 120)); }
    return j;
  };
  const q = await pedirle('quien'); if (!q.casilla) throw new Error('El lector no informó la casilla.'); await pedirle('listar', { desde: seg(Date.now() - 864e5) }); return q;
}
const consejoCel = () => el('p.sub', {}, 'La página de Google está pensada para computadora. En Chrome, el menú de los tres puntos tiene "Sitio de escritorio": con eso aparecen todos los botones. Se puede ir y volver de la app sin perder nada.');
const pasosCasilla = (codigo, manifiesto) => el('ol.pasos-n', { style: 'gap:12px' },
    el('li', {}, 'Abrir ', enlace('script.google.com/create', 'https://script.google.com/create'), '. Arriba a la derecha tiene que figurar la cuenta de la casilla de la ' + PROPIA_M + ', no la personal.'),
    el('li', {}, 'En ', negrita('Código.gs'), ', borrar todo y pegar esto.', copiaL('Copiar código', codigo)),
    el('li', {}, 'En la rueda, ', negrita('Configuración del proyecto'), ', tildar ', negrita('Mostrar el archivo de manifiesto "appsscript.json"'), '.'),
    el('li', {}, 'Volver al ', negrita('Editor'), ', abrir ', negrita('appsscript.json'), ', borrar todo y pegar esto.', copiaL('Copiar appsscript.json', manifiesto)),
    el('li', {}, 'Tocar el ícono de ', negrita('guardar'), ' (el disquete).'),
    el('li', {}, negrita('Implementar, Nueva implementación'), '. En la rueda elegir ', negrita('Aplicación web'), '. Ejecutar como: ', negrita('Yo'), '. Quién tiene acceso: ', negrita('Cualquier persona'), '. Tocar Implementar.'),
    el('li', {}, negrita('Autorizar acceso'), ' con la misma cuenta. Google avisa que no verificó la app, porque es propia: ', negrita('Configuración avanzada, Ir a (no seguro)'), ' y Permitir. El único permiso que pide es ver los mails.'),
    el('li', {}, 'Copiar la ', negrita('URL'), ' que termina en /exec y pegarla acá abajo.'));
// otra oficina de la misma dependencia: mismo código, otra cuenta de Gmail
async function agregarCasilla() {
  const { codigo, manifiesto } = await codigoLector(VIN.k), err = el('div.err', { role: 'alert' }), bot = el('button.btn.p', {}, 'Probar y agregar'); let conf = '';
  const f = el('form', { style: 'display:grid;gap:12px', onsubmit: async e => {
    e.preventDefault(); err.textContent = ''; bot.disabled = true; bot.textContent = 'Probando...';
    try { const d = new FormData(f), u = direccionLector(d.get('url')), q = await probarLector(u, VIN.k); if (casillas().some(b => b.c === q.casilla)) throw new Error(`${q.casilla} ya está conectada.`); if (conf !== q.casilla) { conf = q.casilla; err.replaceChildren(el('span', {}, `La casilla es ${q.casilla}. Si es la correcta, tocar otra vez.`)); return; } sumarCasillas([{ u, c: q.casilla, o: String(d.get('oficina') || '').trim() }]); $('dialog').close(); avisar(`Casilla conectada: ${q.casilla}.`); if (S.vista === 'ajustes') verAjustes(); if (corriendo) await corriendo.catch(() => { }); sincronizar(); }
    catch (x) { err.textContent = x.message; } finally { bot.disabled = false; bot.textContent = 'Probar y agregar'; }
  } }, el('label.c', {}, 'Oficina', el('input', { name: 'oficina', required: true, maxlength: 40, placeholder: 'Personal, Operaciones, Logística' })), el('label.c', {}, 'URL de la aplicación web', el('input', { name: 'url', required: true, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'https://script.google.com/.../exec' })), err, bot);
  ventana('Agregar una casilla', 'Se hace con la cuenta de Gmail de esa oficina', [consejoCel(), pasosCasilla(codigo, manifiesto), f]);
}
function quitarCasilla(b) { VIN.mas = VIN.mas.filter(x => x.t !== b.t); MIDS = null; guardaVin(); avisar('Casilla quitada. Lo que ya se leyó queda guardado.', 7000); verAjustes(); }
const listaCasillas = () => casillas().map(b => { const u = BD.mem.meta.get(mtDe(b, 'ultima')); return el('div.rfila', {}, el('span', {}, el('b', {}, b.o || (b.t ? 'Otra oficina' : 'Principal')), el('span.sub', {}, `${b.c}. ${casNo().has(b.t) ? 'No se lee en este equipo. ' : ''}${u ? 'Última lectura: ' + horaDe(u) : 'Todavía sin leer'}`)), b.t ? (() => { const q = el('button.btn', { type: 'button', onclick: () => { if (!q.dataset.ya) { q.dataset.ya = 1; q.textContent = 'Confirmar'; return; } quitarCasilla(b); } }, 'Quitar'); return q; })() : null); });
async function conectarAca() {
  let k = guardado.leer('clavenueva'); if (!k || !/^[\w-]{40,60}$/.test(k)) { k = aB64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); guardado.poner('clavenueva', k); if (guardado.leer('clavenueva') !== k) throw new Error('No se pudo guardar la clave en este teléfono.'); }
  const { codigo, manifiesto } = await codigoLector(k), err = el('div.err', { role: 'alert' }), bot = el('button.btn.p', {}, 'Probar y conectar');
  const f = el('form', { style: 'display:grid;gap:12px;box-shadow:none;padding:0;width:auto;background:none', onsubmit: async e => {
    e.preventDefault(); err.textContent = ''; bot.disabled = true; bot.textContent = 'Probando...';
    try {
      const d = new FormData(f), u = direccionLector(d.get('url')), q = await probarLector(u, k), n = String(d.get('nombre') || '').trim().slice(0, 60) || 'Celular';
      if (!confirmada.has(q.casilla)) { confirmada.add(q.casilla); err.replaceChildren(el('span', {}, `La casilla conectada es ${q.casilla}. Si es la de la ${PROPIA_M}, tocar otra vez para empezar a leer.`)); return; }
      await vincularCon('PU2.' + aB64(enc.encode(JSON.stringify({ u, k, n, c: q.casilla }))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')); guardado.poner('clavenueva', null);
    } catch (x) { err.textContent = x.message; } finally { bot.disabled = false; bot.textContent = 'Probar y conectar'; }
  } }, el('label.c', {}, 'URL de la aplicación web', el('input', { name: 'url', required: true, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'https://script.google.com/.../exec' })), el('label.c', {}, '¿De quién es este celular?', el('input', { name: 'nombre', required: true, maxlength: 60, placeholder: 'Jefe de turno' })), err, bot), confirmada = new Set();
  portada(el('b', {}, 'Conectar desde este celular'), consejoCel(), pasosCasilla(codigo, manifiesto), f,
    el('p.sub', {}, '"Cualquier persona" permite que la app llegue al lector sin iniciar sesión. Sin la clave que queda guardada en este celular, el lector no entrega nada.'), el('button.btn', { type: 'button', onclick: () => bienvenida('') }, 'Volver'));
  $('#app .acc').classList.add('pasos'); scrollTo(0, 0);
}
async function actualizarLector() {
  const { codigo } = await codigoLector(VIN.k);
  ventana('Actualizar el lector', 'Se hace con la cuenta de Gmail de la casilla', [consejoCel(), el('ol.pasos-n', { style: 'gap:12px;margin-top:12px' }, el('li', {}, 'Abrir ', enlace('script.google.com', 'https://script.google.com/home'), ' y entrar al proyecto del lector.'), el('li', {}, 'En ', negrita('Código.gs'), ', borrar todo, pegar esto y guardar.', copiaL('Copiar código nuevo', codigo)), el('li', {}, negrita('Implementar, Administrar implementaciones'), ', el lápiz, y en Versión elegir ', negrita('Nueva versión'), '. Tocar Implementar.'), el('li', {}, 'La URL no cambia. Volver acá y tocar Comprobar.')),
    el('button.btn.p', { onclick: intentar(async () => { const q = await probarLector(VIN.u, VIN.k); if ((q.version || 1) < 5) throw new Error('Todavía responde el código viejo. Falta crear la versión nueva de la implementación.'); $('dialog').close(); avisar('Lector actualizado.'); BD.poner('meta', 'version', q.version); await sincronizar(); if (S.vista === 'ajustes') verAjustes(); }) }, 'Comprobar')]);
}
let CAM = null;
const cortarCamara = () => { if (CAM) { CAM.getTracks().forEach(t => t.stop()); CAM = null; } };
async function escanear(listo) {
  if (NP && !await new Promise(ok => { window.__camara = ok; NP.pedirCamara(); })) throw new Error('Falta el permiso de la cámara. También se puede pegar el código.');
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
const URL_LEC = u => EN_PRUEBA ? /^http/.test(u) : /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+\/|macros\/(u\/\d+\/)?)s\/[\w-]{20,}\/exec$/.test(u);
const guardaVin = () => guardado.poner('vinculo', JSON.stringify(VIN)), sumarCasillas = l => { let n = 0; for (const b of l || []) if (b && URL_LEC(b.u) && b.c && !casillas().some(x => x.c === b.c)) { (VIN.mas = VIN.mas || []).push({ u: b.u, c: String(b.c), o: String(b.o || '').slice(0, 40), t: marcaCas(b.c) }); n++; } if (n) { MIDS = HUE = null; guardaVin(); } return n; };
function abrirCodigo(t) {
  t = String(t).replace(/\s+/g, ''); if (t.startsWith('PU1.')) throw new Error('Ese código es de una versión anterior. Actualizar la app de la PC y mostrar uno nuevo.');
  let j; try { if (!t.startsWith('PU2.')) throw 0; j = JSON.parse(dec.decode(deB64(t.slice(4).replace(/-/g, '+').replace(/_/g, '/')))); } catch { throw new Error('Ese código no es de ' + PERFIL.app + ' o está incompleto.'); }
  if (!(EN_PRUEBA || /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+\/|macros\/(u\/\d+\/)?)s\/[\w-]{20,}\/exec$/.test(j.u)) || !/^[\w-]{40,60}$/.test(j.k)) throw new Error('El código no es válido.');
  return j;
}
async function vincularCon(t) {
  const j = abrirCodigo(t); guardado.poner('pausaLee', null);
  const cas = String(j.c || ''); if (BD.mem.meta.has('casilla') && BD.mem.meta.get('casilla') !== cas) await BD.vaciar('docs', 'mails', 'edits', 'meta'); BD.poner('meta', 'casilla', cas);
  VIN = { u: j.u, k: j.k, n: String(j.n || 'Celular').slice(0, 60), c: cas, o: String(j.o || '').slice(0, 40), mas: (Array.isArray(j.mas) ? j.mas : []).filter(b => b && URL_LEC(b.u) && b.c).slice(0, 14).map(b => ({ u: b.u, c: String(b.c), o: String(b.o || '').slice(0, 40), t: marcaCas(b.c) })) }; guardado.poner('vinculo', JSON.stringify(VIN)); S.vista = 'inicio'; armar(); await arrancar(); if (N && N.servicio) N.servicio(true); sincronizar(); copiaRecibida();
}
// celular ya vinculado: del código de la PC se suman las casillas que faltan, sin borrar nada
async function traerCasillas(t) {
  const j = abrirCodigo(t); if (j.k !== VIN.k) { if (String(j.c || '') !== VIN.c) throw new Error('Esa PC usa otra clave que este celular. Agregar la casilla con su URL.'); VIN.k = j.k; VIN.u = j.u; guardaVin(); }
  const n = sumarCasillas([{ u: j.u, c: j.c, o: j.o }, ...(Array.isArray(j.mas) ? j.mas : [])]); avisar(n ? `${n === 1 ? 'Se agregó 1 casilla' : `Se agregaron ${n} casillas`}. Ya se están leyendo.` : 'Este celular ya tiene todas las casillas de la PC.', 7000);
  if (S.vista === 'ajustes') verAjustes(); if (n) { if (corriendo) await corriendo.catch(() => { }); sincronizar(); } return n;
}
function salir() { if (N && N.servicio) N.servicio(false); VIN = null; guardado.poner('vinculo', null); S.u = null; S.hechos = []; HECHOS = []; PENDIENTES = []; PLANILLAS = []; RECURSOS = { libros: [], radios: [] }; PLAN = null; REC = null; if (MAPA) quitarMapa(); if ($('dialog')) $('dialog').remove(); }
// se cambió la clave desde la PC: no se muestra nada hasta volver a vincular; las correcciones quedan guardadas, cifradas
async function bloquear() { salir(); await BD.cola; bienvenida('Este celular fue desvinculado desde la PC.'); }

// ---------------------------------------------------------------- compartir: QR desde el celular y copia de los datos
codigoVincular = async nombre => 'PU2.' + aB64(enc.encode(JSON.stringify({ u: VIN.u, k: VIN.k, n: nombre, c: VIN.c, o: VIN.o || undefined, mas: VIN.mas && VIN.mas.length ? VIN.mas.map(b => ({ u: b.u, c: b.c, o: b.o || undefined })) : undefined }))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
if (NP && NP.compartirTexto) mandarTexto = t => NP.compartirTexto(t);
// la copia va cifrada con una clave que sale de la del lector: la abre solo un celular vinculado a la misma casilla
const MARCA_COPIA = 'SIPRE1', claveCopia = async sal => crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: sal, info: enc.encode('copia de datos') }, await crypto.subtle.importKey('raw', enc.encode(VIN.k), 'HKDF', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const pasar = async (b, t) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(t)).arrayBuffer());
// una PC no tiene la clave del lector: la copia la lleva adentro y se abre con un código que se escribe a mano
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', codigoPC = () => [...crypto.getRandomValues(new Uint8Array(12))].map(x => LETRAS[x & 31]).join('').replace(/(.{4})(?=.)/g, '$1-');
const CODC = c => String(c).toUpperCase().replace(/[^A-Z0-9]/g, ''), clavePC = async (cod, sal) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 600000 }, await crypto.subtle.importKey('raw', enc.encode(CODC(cod)), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
async function armarCopia(cor, per, cod) {
  const m = BD.mem, j = { app: PERFIL.id, meses: cuantosMeses(), c: VIN.c, de: VIN.n, cuando: Date.now(), docs: per ? [...m.docs] : [...m.docs].map(([k, x]) => x.personal && x.libro && /COMPENDI/.test(Lector.norm(x.archivo)) ? [k, { ...x, personal: false, libro: Excel.servicio(x.libro) }] : [k, x]).filter(([, x]) => !x.personal).map(([k, x]) => x.radio ? [k, { ...x, radio: Excel.tapar(x.radio) }] : [k, x]), mails: [...m.mails], edits: cor ? [...m.edits] : [], meta: [...m.meta].filter(([k]) => !['casilla', 'sinAvisos', 'sinAuto', 'intentos', 'novedades', 'copiaAuto', 'copiaCod', 'resumen'].includes(k) && (per || !/^(?:personal|repPers|foto\|)/.test(k))) };
  j.mas = (VIN.mas || []).map(b => ({ u: b.u, c: b.c, o: b.o || '' })); if (cod) j.v = { u: VIN.u, k: VIN.k, o: VIN.o || '' }; const M = cod ? 'SIPRE2' : MARCA_COPIA;
  const z = await pasar(enc.encode(JSON.stringify(j)), new CompressionStream('gzip')), sal = crypto.getRandomValues(new Uint8Array(16)), n = crypto.getRandomValues(new Uint8Array(12)), c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: n, additionalData: enc.encode(M) }, cod ? await clavePC(cod, sal) : await claveCopia(sal), z);
  return new Blob([M, sal, n, c], { type: 'application/octet-stream' });
}
mandarCopia = volver => {
  if (!HECHOS.length) return avisar('Todavía no hay partes leídos.'); const f = mesesLeer().filter(faltaMes).length, cor = [...BD.mem.edits.values()].filter(e => !e.nulo).length, chk = el('input', { type: 'checkbox', checked: true }), chp = el('input', { type: 'checkbox' }), cod = codigoPC(), pc = el('input', { type: 'radio', name: 'para' }), cel = el('input', { type: 'radio', name: 'para', checked: true });
  const b = el('button.btn.p', { onclick: intentar(async () => { b.disabled = true; b.textContent = 'Preparando...'; try { await guardarArchivo(await armarCopia(chk.checked, !pc.checked && chp.checked, pc.checked ? cod : ''), `${PERFIL.app.normalize('NFD').replace(/[^A-Za-z ]/g, '').replace(/ /g, '-')}-copia${pc.checked ? '-PC' : ''}-${iso(new Date())}.sipre`); } finally { b.disabled = false; b.textContent = 'Enviar copia'; } }) }, 'Enviar copia');
  const lp = conPersonal() ? el('label.k', {}, chp, 'Incluir los datos personales y las fotos de los efectivos') : null, dc = el('div', {}, el('p', {}, 'Se puede mandar por WhatsApp o mail. Va cifrada: la abre solo un celular ya vinculado a la misma casilla.'), el('p', {}, 'En el otro celular: primero vincular y después tocar el archivo, o ir a Ajustes, "Abrir una copia".')), dp = el('div', { hidden: true }, el('p', {}, 'Código para abrirla en la PC. Anotarlo antes de cerrar esta ventana:'), el('div.codpc', {}, cod), el('p', {}, 'En la PC: Ajustes, "Traer los datos de un celular". Se elige el archivo y se escribe el código.'), el('p.sub', {}, 'El archivo se puede mandar por mail o WhatsApp, pero sin el código en el mismo mensaje: quien tenga los dos entra a la casilla. Los datos personales de los efectivos no van.'));
  const cambia = () => { dc.hidden = pc.checked; dp.hidden = !pc.checked; if (lp) lp.hidden = pc.checked; }; pc.addEventListener('change', cambia); cel.addEventListener('change', cambia);
  ventana('Copia de los datos', `${HECHOS.length} partes, planillas y radiogramas`, [f ? el('div.ojo', {}, `Este celular todavía no terminó de leer: ${f === 1 ? 'falta 1 mes' : `faltan ${f} meses`}. La copia lleva lo leído hasta ahora y el otro celular lee el resto.`) : null,
    el('label.k', {}, cel, 'Para otro celular'), el('label.k', {}, pc, 'Para una PC'), cor ? el('label.k', {}, chk, `Incluir las correcciones y contactos cargados acá (${cor})`) : null, lp, dc, dp], [typeof volver === 'function' ? el('button.btn', { onclick: volver }, 'Volver') : null, b]);
};
async function abrirCopia(b, cod) {
  const M = dec.decode(b.subarray(0, 6)); if (M === 'SIPRE2' && !cod) return pedirCodigo(b); if (!VIN && M !== 'SIPRE2') throw new Error('Primero hay que vincular este celular y después abrir la copia.');
  if (b.length < 40 || M !== MARCA_COPIA && M !== 'SIPRE2') throw new Error('Ese archivo no es una copia de ' + PERFIL.app + '.');
  let j; try { j = JSON.parse(dec.decode(await pasar(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(22, 34), additionalData: enc.encode(M) }, cod ? await clavePC(cod, b.subarray(6, 22)) : await claveCopia(b.subarray(6, 22)), b.subarray(34)), new DecompressionStream('gzip')))); } catch { throw new Error(cod ? 'No se pudo abrir: revisar el código o que el archivo esté completo.' : 'No se pudo abrir: la copia está incompleta, es de otra casilla o de antes de cambiar la clave.'); }
  if ((j.app || 'tandil') !== PERFIL.id) throw new Error(`Esa copia es de otra app SIPRE. En ${PERFIL.app} se abren solo las suyas.`);
  if (!VIN) { if (!j.v) throw new Error('La copia no trae la conexión.'); await vincularCon('PU2.' + aB64(enc.encode(JSON.stringify({ u: j.v.u, k: j.v.k, n: j.de || 'Celular', c: j.c, o: j.v.o, mas: j.mas })))); if (corriendo) await corriendo.catch(() => { }); }
  if ((j.c || '') !== (VIN.c || '')) throw new Error('La copia es de otra casilla.');
  sumarCasillas(j.mas); avisar('Cargando la copia...'); const m = BD.mem, antes = HECHOS.length, meta = new Map(j.meta), u = meta.get('ultima'), mes = u && claveMes(new Date(u)), listos = new Set(j.mails.filter(([, v]) => v.listo).map(([k]) => k));
  // lo propio no se pisa. Primero los partes y al final las marcas de lo leído: si se corta, se vuelve a leer lo que falte
  for (const [k, v] of j.docs) if (!m.docs.has(k)) BD.poner('docs', k, v);
  for (const [k, v] of j.edits) if (!m.edits.has(k)) BD.poner('edits', k, v);
  for (const [k, v] of j.mails) if (!m.mails.has(k) || listos.has(k) && !m.mails.get(k).listo) BD.poner('mails', k, v);
  for (const [k, v] of meta) if (!m.meta.has(k) && !(k.replace(/^k[0-9a-f]{8}~/, '') === mes && mes !== claveMes(new Date()))) BD.poner('meta', k, v); // el mes que quedó a medias se repasa
  await BD.cola; if ($('dialog')) $('dialog').close(); mostrar(); barra(); const n = HECHOS.length - antes; avisar(n ? `Copia cargada: ${n} partes. Sigue con los nuevos.` : 'La copia no tenía partes que faltaran acá.', 8000); releer(); if (S.vista === 'ajustes') verAjustes(); sincronizar();
}
const pedirCodigo = b => { const i = el('input', { autocapitalize: 'characters', autocomplete: 'off', maxlength: 16, 'aria-label': 'Código' }), err = el('div.err', { role: 'alert' }), bt = el('button.btn.p', { onclick: async () => { err.textContent = ''; bt.disabled = true; try { if (CODC(i.value).length !== 12) throw new Error('El código tiene 12 letras y números.'); await abrirCopia(b, i.value); } catch (e) { err.textContent = e.message; } bt.disabled = false; } }, 'Abrir la copia'); ventana('Abrir una copia', 'Hace falta el código que se anotó al hacerla', [el('label.c', {}, 'Código', i), err], [bt]); };
const elegirCopia = () => { const i = el('input', { type: 'file', onchange: intentar(async () => { if (i.files[0]) await abrirCopia(new Uint8Array(await i.files[0].arrayBuffer())); }) }); i.click(); };
const copiaRecibida = intentar(async () => { if (!NP || !NP.entrada || !VIN) return; const b = NP.entrada(); if (b) await abrirCopia(deB64(b)); });

// ---------------------------------------------------------------- propio del teléfono
// datos personales de los efectivos: se activan en cada teléfono y quedan cifrados ahí
// copia automática: una vez por día, cifrada con un código fijo, en el lugar que se eligió (puede ser Google Drive)
let NC = N; const copiaSale = () => NC && NC.copiaDonde && NC.copiaDonde();
async function copiaAuto(ya) {
  if (!copiaSale() || !VIN || !HECHOS.length) return false; const a = BD.mem.meta.get('copiaAuto') || {}, cod = BD.mem.meta.get('copiaCod'); if (!cod || !ya && Date.now() - (a.t || 0) < 20 * 36e5) return false; const b = await armarCopia(true, false, cod), bien = NC.copiaGuardar(aB64(new Uint8Array(await b.arrayBuffer()))); BD.poner('meta', 'copiaAuto', bien ? { t: Date.now(), kb: Math.round(b.size / 1024) } : { ...a, mal: Date.now() }); if (!bien && !document.hidden) avisar('No se pudo hacer la copia automática. Revisar el lugar en Ajustes.', 9000, 'mal'); return bien;
}
window.__copia = intentar(async () => { if (!BD.mem.meta.get('copiaCod')) BD.poner('meta', 'copiaCod', codigoPC()); avisar('Haciendo la primera copia...'); const b = await copiaAuto(true); if (S.vista === 'ajustes') verAjustes(); if (b) verCodigoCopia(); });
const verCodigoCopia = () => ventana('Código de la copia', 'Anotarlo en papel o guardarlo fuera de este celular', [el('div.codpc', {}, BD.mem.meta.get('copiaCod')), el('p', {}, 'Sin este código la copia no se puede abrir. Con el archivo y el código se recupera todo en otro celular o en una PC, también la conexión con la casilla.'), el('p.sub', {}, 'No guardarlo en el mismo lugar que la copia.')], [el('button.btn', { onclick: intentar(async () => { await navigator.clipboard.writeText(BD.mem.meta.get('copiaCod')); avisar('Copiado.'); }) }, 'Copiar')]);
function cajaCopia(sec) {
  if (!NP || !NP.copiaElegir) return null; const d = copiaSale(), a = BD.mem.meta.get('copiaAuto') || {}, elige = t => el('button.btn' + (d ? '' : '.p'), { onclick: () => NP.copiaElegir(PERFIL.app.normalize('NFD').replace(/[^A-Za-z ]/g, '').replace(/ /g, '-') + '-copia.sipre') }, t); return sec('Copia automática', d ? el('p', {}, a.t ? `Última copia: ${horaDe(a.t)}, en ${d}.` : `Se guarda en ${d}. Todavía no se hizo ninguna.`) : el('p', {}, 'Una vez por día guarda una copia cifrada de todo, con las correcciones, los contactos y las visitas. Conviene elegir Google Drive: si se guarda en este celular, se pierde con él.'), a.mal && a.mal > (a.t || 0) ? el('div.ojo', {}, `La última no se pudo guardar (${horaDe(a.mal)}). Elegir el lugar de nuevo.`) : null, el('div.linea', { style: 'margin-top:12px' }, d ? el('button.btn.p', { onclick: intentar(async () => { if (await copiaAuto(true)) avisar('Copia hecha.'); verAjustes(); }) }, 'Copiar ahora') : null, d ? el('button.btn', { onclick: verCodigoCopia }, 'Ver el código') : null, elige(d ? 'Cambiar el lugar' : 'Elegir dónde guardarla'), d ? el('button.btn', { onclick: () => { NP.copiaQuitar(); verAjustes(); } }, 'Dejar de copiar') : null), el('p.sub', {}, 'No lleva los datos personales de los efectivos ni sus fotos.'));
}
// foto con la cámara, para la visita de control
if (NP) tomarFoto = async () => {
  if (!await new Promise(ok => { window.__camara = ok; NP.pedirCamara(); })) throw new Error('Falta el permiso de la cámara.'); let s; try { s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1440 } } }); } catch { throw new Error('No se pudo abrir la cámara.'); }
  return new Promise(ok => { const v = el('video', { playsinline: true }); v.muted = true; v.srcObject = s; const fin = x => { s.getTracks().forEach(t => t.stop()); c.remove(); CIERRA_FOTO = null; ok(x); }, c = el('div.camfoto', {}, v, el('div', {}, el('button.btn', { onclick: () => fin(null) }, 'Cancelar'), el('button.btn.p', { onclick: () => { const k = Math.min(1, 1000 / Math.max(v.videoWidth, v.videoHeight)), q = document.createElement('canvas'); q.width = Math.round(v.videoWidth * k); q.height = Math.round(v.videoHeight * k); q.getContext('2d').drawImage(v, 0, 0, q.width, q.height); fin(q.toDataURL('image/jpeg', .68)); } }, 'Sacar foto'))); CIERRA_FOTO = () => fin(null); document.body.append(c); v.play(); });
};
activarPersonal = () => ventana('Datos personales del personal', null, [el('p', {}, 'Carga domicilio, grupo sanguíneo, estado civil, grupo familiar, vehículos particulares y licencias del último año, de las planillas que mandan las dependencias.'), el('p', {}, 'Quedan cifrados solo en este teléfono. No van en la copia para otros salvo que se tilde.'), el('p.sub', {}, 'También los códigos CIE-10 de los radiogramas de sanidad. No se guardan los DNI de familiares. La lectura puede tardar varios minutos.')], [el('button.btn.p', { onclick: intentar(async () => {
  BD.poner('meta', 'personal', 1); for (const b of casillas()) BD.poner('meta', mtDe(b, 'repPers'), 0); for (const [k, m] of [...BD.mem.mails]) if (m.listo && m.cpr && m.fecha > new Date(Date.now() - 75 * 864e5).toISOString() && /PERSONAL|MENSUAL|QUINCENAL|BIMESTRAL|CUMPL|\bR\.?A\.?T\b|\bR\.?M\.?H\b|JUNTA|CARPETA|ALTA/.test(Lector.norm(m.asunto || ''))) BD.poner('mails', k, { ...m, listo: false }); $('dialog').close(); avisar('Cargando los datos personales. Se puede seguir usando la app.', 8000); REC = null; if (corriendo) await corriendo; sincronizar(); if (S.vista === 'ajustes') verAjustes();
}) }, 'Cargar en este teléfono')]);
const quitarPersonal = async () => { BD.poner('meta', 'personal', 0); BD.poner('meta', 'repPers', 0); for (const [k, x] of [...BD.mem.docs]) if (x.radio) { const y = Excel.tapar(x.radio); if (y !== x.radio) BD.poner('docs', k, { ...x, radio: y }); } for (const [k, x] of [...BD.mem.docs]) if (x.personal) BD.poner('docs', k, x.libro && /COMPENDI/.test(Lector.norm(x.archivo)) ? { ...x, personal: false, libro: Excel.servicio(x.libro) } : { mid: x.mid, i: x.i, archivo: x.archivo, recibido: x.recibido, fecha: x.fecha, r: NADA, v: VERSION, omitida: true }); for (const k of [...BD.mem.meta.keys()]) if (k.startsWith('foto|')) BD.poner('meta', k, null); await BD.cola; REC = null; armar(); marca++; avisar('Datos personales borrados de este teléfono.'); verAjustes(); };
fotoDe = l => BD.mem.meta.get('foto|' + l) || null;
ponerFoto = async (l, b) => { if (!b) { BD.poner('meta', 'foto|' + l, null); return; } let im; try { im = await createImageBitmap(b); } catch { throw new Error('Esa imagen no se puede abrir.'); } const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); BD.poner('meta', 'foto|' + l, c.toDataURL('image/jpeg', .82)); };
abrirArchivo = async (b, nombre) => { if (NP && NP.abrir) { if (!NP.abrir(nombre, b.type, aB64(new Uint8Array(await b.arrayBuffer())))) throw new Error('No se pudo abrir el archivo.'); } else await guardarArchivo(b, nombre); };
async function bajarOri(k, nombre) { // el archivo tal como vino: se baja de la casilla en el momento, no queda guardado
  const [mid, i] = k.split('#'), m = (await pedir('bajar', { ids: [mid], xls: true, pdf: true })).mails[0], l = m ? m.adj.filter(x => x.b64) : [], x = l.find(y => y.nombre === nombre) || l[+i]; if (!x) throw new Error('El original ya no está en la casilla.'); return x;
}
abrirOriginal = async a => { avisar('Abriendo el archivo...'); const x = await bajarOri(a.hash, a.nombre); await abrirArchivo(new Blob([deB64(x.b64)], { type: tipoMime(x.nombre, MIMES.docx) }), x.nombre); };
guardarArchivo = async (b, nombre) => { if (!N) { const a = el('a', { href: URL.createObjectURL(b), download: nombre }); a.click(); return; } if (!NP.compartir(nombre, b.type || 'application/octet-stream', aB64(new Uint8Array(await b.arrayBuffer())))) throw new Error('No se pudo guardar el archivo.'); };
if (N) try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => NP.copiar(t) } }); } catch { /* usa el del sistema */ }
guardaNov = { leer: () => BD.mem.meta.get('novedades') || null, poner: x => BD.poner('meta', 'novedades', x) }; cargandoHistoria = () => mesesLeer().some(faltaMes);
const temaBase = aplicarTema; aplicarTema = () => { temaBase(); if (NP) { const c = getComputedStyle(document.documentElement); NP.barras(c.getPropertyValue('--sup').trim(), tema() === 'noche'); } };
if (NP && NP.salir) salirApp = () => () => NP.salir();
if (NP && NP.salir) EXTRA_MAS.push(['Minimizar', 'La app sigue leyendo', 'M6 18h12', () => NP.minimizar()], ['Salir', 'Deja de leer hasta que se abra de nuevo', 'M7 7l10 10M17 7 7 17', () => NP.salir()]);
window.__volver = atrasDeTodo;
verAjustes = () => {
  const sec = (t, ...h) => el('section.caja.seccion', {}, el('h2', {}, t), h), dos = (t, t2, f) => { const b = el('button.btn.peligro', { onclick: intentar(async () => { if (!b.dataset.ya) { b.dataset.ya = 1; b.textContent = t2; return; } await f(); }) }, t); return b; };
  const u = BD.mem.meta.get('ultima'), cor = [...BD.mem.edits.values()].filter(e => !e.nulo).length;
  $('#vista').replaceChildren(el('div.pag', { style: 'max-width:640px' }, sec('Casilla de la ' + PROPIA_M, el('p', {}, `${HECHOS.length} hechos leídos de ${VIN.c || 'la casilla'}.`), (() => { const l = [...RECURSOS.libros, ...RECURSOS.radios].filter(x => x.cpr === PROPIA), f = [...BD.mem.mails.values()].filter(m => m.env && !m.listo).length; return el('p.sub', {}, `Planillas y radiogramas enviados por la ${PROPIA_M}: ${l.length}${l.length ? `, el último del ${fch(l.map(x => x.recibido.slice(0, 10)).sort().pop())}` : ''}.${f ? ` Faltan bajar ${f}.` : ''}`); })(), el('p.sub', {}, u ? `Última lectura: ${horaDe(u)}. ${N && N.minutos ? `Se lee cada ${N.minutos()} minutos, aunque la app esté minimizada.` : 'Se actualiza cada vez que se abre la app.'}` : 'La primera lectura todavía no terminó.'), el('div.linea', {}, el('button.btn.p', { onclick: intentar(async () => { await actualizarPartes(); if (VIN && S.vista === 'ajustes') verAjustes(); }) }, 'Actualizar partes'), S.est.lector_viejo ? el('button.btn', { onclick: intentar(actualizarLector) }, 'Actualizar el lector') : null), elegirMeses(async () => { avisar(mesesLeer().some(faltaMes) ? 'Guardado. Se leen los meses que faltan.' : 'Guardado. Lo ya cargado no se borra.', 7000); if (corriendo) await corriendo; sincronizar(); }), el('p.sub', {}, `Se lee desde el 1 de ${MESN[mesesLeer().pop().getMonth()]}. Con menos de 3 meses, Control y Estadísticas tienen poco para comparar.`), botonLectura()),
    cajaInter(sec), cajaTipos(sec), sec('Casillas de las oficinas', el('p', {}, 'Se leen una después de otra. El mail que llegó a dos oficinas se cuenta una sola vez.'), ...listaCasillas(), el('p', { style: 'margin:12px 0 0' }, el('button.btn', { onclick: intentar(agregarCasilla) }, 'Agregar otra casilla'), ' ', el('button.btn', { onclick: intentar(() => escanear(intentar(traerCasillas))) }, 'Traer las de la PC con el código')), el('p.sub', {}, 'En la PC: Ajustes, Celulares, "Vincular un celular". Se suman solo las que faltan y no se borra nada.')),
    NP && N.minutos ? sec('En segundo plano', el('p', {}, 'La app queda en memoria y sigue leyendo la casilla. En la barra de notificaciones se ve qué está haciendo.'),
      el('label.c', {}, 'Leer cada', el('select', { onchange: e => { N.ponerMinutos(+e.target.value); avisar('Guardado.'); setTimeout(verAjustes, 300); } }, opciones([['5', '5 minutos'], ['15', '15 minutos'], ['30', '30 minutos'], ['60', '1 hora'], ['120', '2 horas']], String(N.minutos())))),
      N.notificaciones() ? null : el('div.ojo', { style: 'margin-top:14px' }, el('p', { style: 'margin:0 0 10px' }, 'Las notificaciones están apagadas: no se ve el estado de la lectura.'), el('button.btn', { onclick: () => NP.ajustesNotificaciones() }, 'Activarlas')),
      N.bateriaLibre() ? null : el('div.ojo', { style: 'margin-top:14px' }, el('p', { style: 'margin:0 0 10px' }, 'El ahorro de batería del teléfono puede cortar la lectura. Para evitarlo hay que dejar la app sin restricciones.'), el('button.btn', { onclick: () => NP.pedirBateria() }, 'Permitir')),
      el('div.linea', { style: 'margin-top:14px' }, el('button.btn', { onclick: () => NP.minimizar() }, 'Minimizar'), dos('Salir', 'Tocar otra vez: deja de leer', () => NP.salir()))) : null,
    sec('Este celular', el('p', {}, `Vinculado como ${VIN.n}.`), el('p.sub', {}, 'Los partes se guardan cifrados en este teléfono y se ven sin internet. Lo que se corrige acá queda solo en este celular.'), dos('Desvincular y borrar', cor ? `Tocar otra vez: se pierden ${cor} correcciones` : 'Tocar otra vez: se borran los datos de acá', async () => { salir(); if (corriendo) await corriendo; await BD.vaciar('docs', 'mails', 'edits', 'meta'); bienvenida('Celular desvinculado. Se borraron los datos.'); })),
    sec('Datos personales de los efectivos', el('p', {}, conPersonal() ? 'Cargados y cifrados en este teléfono.' : 'No están cargados en este teléfono.'), conPersonal() ? dos('Borrarlos de este teléfono', 'Tocar otra vez: se borran con las fotos', quitarPersonal) : el('button.btn', { onclick: activarPersonal }, 'Cargar datos personales')),
    cajaCopia(sec), cajaFallas(sec),
    NC && NC.resumen ? sec('Resumen de la mañana', el('label.c', {}, 'Avisar todos los días', el('select', { onchange: e => { const v = e.target.value; BD.poner('meta', 'resumenHora', v === '' ? null : +v); if (v !== '' && new Date().getHours() >= +v) BD.poner('meta', 'resumen', iso(new Date())); avisar('Guardado.'); } }, opciones([['', 'No avisar'], ...[5, 6, 7, 8, 9, 10].map(h => [String(h), `Desde las ${h}`])], String(BD.mem.meta.get('resumenHora') ?? '')))), el('p.sub', {}, 'Llega en la primera lectura después de esa hora: hechos desde ayer, quién no mandó planilla, alertas, pedidos que vencen y agenda. Hace falta que la app quede leyendo en segundo plano. También se ve en Más, Resumen del día.')) : null,
    cajaAvisosPU(sec), N && N.alerta ? sec('Alertas', el('label.k', {}, el('input', { type: 'checkbox', checked: !BD.mem.meta.get('sinAvisos'), onchange: e => { BD.poner('meta', 'sinAvisos', e.target.checked ? 0 : 1); avisar('Guardado.'); } }), 'Avisar en el teléfono ante una alerta de control de prioridad alta')) : null,
    sec('Otros celulares', el('p', {}, 'Instalar la app, vincularla con un QR y pasarle los datos ya leídos.'), el('div.linea', {}, el('button.btn.p', { onclick: compartirApp }, 'Compartir la app'), el('button.btn', { onclick: () => mandarCopia() }, 'Enviar copia de los datos'), el('button.btn', { onclick: elegirCopia }, 'Abrir una copia')), el('p.sub', { style: 'margin-top:10px' }, 'Todos los celulares usan la misma clave. Si se pierde uno, hay que cambiarla y volver a vincular a los demás.')),
    sec('Versión', el('p', {}, 'Versión ' + VERSION_APP), el('button.btn', { onclick: intentar(async () => { avisar(await buscarVersion() ? `Hay una versión nueva: ${NUEVA.v}.` : 'Es la última versión.'); }) }, 'Buscar actualización'), el('label.k', { style: 'margin-top:12px' }, el('input', { type: 'checkbox', checked: !BD.mem.meta.get('sinAuto'), onchange: e => { BD.poner('meta', 'sinAuto', e.target.checked ? 0 : 1); avisar('Guardado.'); } }), 'Actualizar sola: busca al abrir y cada hora'), NP && NP.callada && NP.callada() < 2 ? el('p.sub', {}, NP.callada() ? 'La primera vez Android pide confirmar la instalación. Las siguientes suelen ir solas.' : 'Falta el permiso para instalar: Android lo pide al tocar Actualizar.') : null), apariencia()));
};
let NUEVA = null, BAJA = '';
const nums = v => v.replace(/^v/, '').split('.').map(Number), mayor = (a, b) => { const x = nums(a), y = nums(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
async function buscarVersion() {
  let j = null; try { const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { cache: 'no-store' }); if (r.status === 404) return null; if (r.ok) j = await r.json(); } catch { /* prueba por la otra vía */ }
  if (!j) { // GitHub limita esa consulta por dirección de internet, que en datos móviles es compartida
    let v; try { const r = await fetch(`https://raw.githubusercontent.com/${REPO}/main/version.properties`, { cache: 'no-store' }); v = /^name=(\d+\.\d+\.\d+)$/m.exec(await r.text())[1]; } catch { throw new Error('No se pudo consultar GitHub. Probar más tarde.'); }
    j = { tag_name: 'v' + v, body: '', assets: [{ name: PERFIL.apk, browser_download_url: `https://github.com/${REPO}/releases/download/v${v}/${PERFIL.apk}` }] };
  }
  const a = j.assets.find(x => x.name === PERFIL.apk); NUEVA = a && mayor(j.tag_name, VERSION_APP) ? { v: j.tag_name.replace(/^v/, ''), url: a.browser_download_url, notas: j.body || '' } : null; avisoVersion(); return NUEVA;
}
function avisoVersion() {
  if (!NUEVA) return; if (BAJA) return franja('fversion', { t: BAJA, tipo: 'nueva' });
  franja('fversion', { t: `Versión ${NUEVA.v}`, sub: 'Lista para instalar', tipo: 'nueva' }, NUEVA.notas ? el('button.btn', { 'aria-label': 'Qué cambia', onclick: () => ventana('Novedades', 'Versión ' + NUEVA.v, el('div.rel', {}, NUEVA.notas.replace(/[*#]/g, ''))) }, 'Ver') : null, el('button.btn.p', { id: 'bactualizar', onclick: () => { if (NP) { BAJA = 'Bajando la versión nueva...'; avisoVersion(); NP.instalar(NUEVA.url); } } }, 'Actualizar'));
}
AL_ARMAR.push(avisoVersion);
// al abrir y cada hora. callada(): 2 se instala sin preguntar, 1 Android pide confirmar, 0 falta el permiso y queda solo el botón
let BUSCO = 0; function vigilarVersion() {
  if (Date.now() - BUSCO > 36e5) { BUSCO = Date.now(); buscarVersion().catch(() => { BUSCO = Date.now() - 33e5; }); }
  if (!NUEVA || BAJA || !NP || !NP.callada || BD.mem.meta.get('sinAuto') || corriendo && Date.now() - ABRIO > 90000 || (VIN ? !desocupada() : Date.now() - ABRIO > 90000 || /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName))) return; const m = NP.callada(), i = BD.mem.meta.get('intentos') || {}, n = i.v === NUEVA.v ? i.n : 0;
  if (!m || n > 2 || m < 2 && (document.hidden || Date.now() - ABRIO > 90000 || window.__pregunto)) return; window.__pregunto = true; BD.poner('meta', 'intentos', { v: NUEVA.v, n: n + 1 }); BAJA = 'Bajando la versión nueva...'; avisoVersion(); BD.cola.then(() => NP.instalar(NUEVA.url));
}
setInterval(vigilarVersion, 15000);
window.__aviso = (t, a) => { if (t === 'nota') return avisar(a, 7000); if (t === 'ir') return S.u && irA(a); if (t === 'copia') return VIN ? copiaRecibida() : avisar('Primero hay que vincular este celular; la copia se carga sola después.', 9000); if (t === 'pct') BAJA = `Bajando la versión nueva: ${a} %`; else if (t === 'inst') BAJA = 'Instalando...'; else { BAJA = ''; if (t === 'error') avisar(a, 9000); } if ($('#marco')) avisoVersion(); };


(async () => {
  aplicarTema(); usarInter();
  try { await BD.abrir(); } catch (e) { anotarFalla(e, 'espacio de guardado'); portada(el('p', {}, 'No se pudo abrir el espacio de guardado del teléfono. Puede que no quede lugar libre.')); return; }
  setInterval(() => { if (!document.hidden && !(N && !NP)) sincronizar(); }, EN_PRUEBA ? 15000 : 300000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && NUEVOS) { NUEVOS = 0; contarEstado(); } if (!document.hidden && Date.now() - (BD.mem.meta.get('ultima') || 0) > 20000) sincronizar(); });
  setInterval(() => { if (VIN && !corriendo) equiposCel().catch(() => { }); }, 3e5);
  vigilarVersion();
  let v = null; try { v = JSON.parse(guardado.leer('vinculo')); } catch { /* sin vincular */ }
  if (!v || !v.n || !v.k || !/^[\w-]{40,60}$/.test(v.k)) { bienvenida(v ? 'La app cambió: ahora cada celular lee la casilla por su cuenta. Hay que vincularlo de nuevo.' : ''); return; }
  VIN = v; if (NP && N.servicio) N.servicio(true); armar(); await arrancar(); releer(); sincronizar(); copiaRecibida(); if (NP && NP.destino) { const d = NP.destino(); if (d) irA(d); }
})();
