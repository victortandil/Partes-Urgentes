'use strict';
// Lee planillas de Excel (.xlsx y .xls) y radiogramas en el celular. Es el mismo lector que pc/excel.py: un cambio en uno va también en el otro.
// Los datos de salud se descartan siempre, antes de guardar nada. Los de familia y domicilio también, salvo que se activen los datos personales en ese teléfono.
window.Excel = (() => {
  const { norm, zip, cfb, NoLegible } = Lector, MAX_FILAS = 4000, MAX_COLS = 90, MAX_LARGO = 400;
  const OMITIR = /VEHICULAR|CARPETA|\bSP ?13\b|NUMERICO|ESTIMULO/;
  const OMITIR_P = new RegExp(OMITIR.source.replace('VEHICULAR|CARPETA|', '')), PRIVADA_P = /DIAGNOS|CUIL|\bD\.? ?N\.? ?I\b.*(?:CONY|HIJO|FAMILIAR)/; let completa = false; // con los datos personales activados se guardan dos planillas más, sin los DNI de la familia
  const PRIVADA = /\bD\.? ?N\.? ?I\b|DIAGNOS|HIJO|CONYU|FAMILIAR|VINCULO|SANGUIN|DOMICILIO|ESTADO CIVIL|CUIL|NACIMIENTO|TITULAR DEL/, SALUD = /\bCIE\b|CIE-?10|DIAGN|ART\.? ?127|\b[A-Z]\d{2,3}(?:\.\d)?\b(?=.*(?:JUNTA|CITAD))/;
  // de la base compendiada del personal, sin activar los datos personales, solo se guardan las columnas de servicio: ascenso, ingreso, puesto y destinos
  const SERVICIO = /^ORD|^DESTINOS?$|^DESTINOS ANT|^JERARQ|^LEG\.? ?(?:PERSONAL)?$|^APELLIDO$|^NOMBRES?$|^AGRUP|^FUNCION|^FEC\w*\.? (?:DE )?ING|^F\.? ?U\.? ?A\.?$|^F\w*\.? ?POS\w*\.? ?PUESTO|^CANT\w*\.? ANOS/;
  const esIdFecha = n => n >= 14 && n < 23 || n >= 27 && n < 37 || n >= 45 && n < 48 || n >= 50 && n < 59, esFecha = f => { f = (f || '').replace(/"[^"]*"|\[[^\]]*\]|\\.|_.|\*./g, '').toLowerCase(); return !f.includes('general') && /[dmyhs]/.test(f); };
  function num(x, fecha) {
    if (fecha && x >= 0 && x < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(x * 86400) * 1000).toISOString(); return x < 1 ? d.slice(11, 16) : d.slice(0, 10); }
    const t = x.toFixed(6).replace(/0+$/, '').replace(/\.$/, ''); return t === '-0' || t === '' ? '0' : t;
  }
  function hoja(nombre, celdas) {
    const filas = new Map(); for (const [f, c, v0] of celdas) { const v = String(v0).replace(/[\s\u200b\x00-\x1f]+/g, ' ').trim().slice(0, MAX_LARGO); if (v && c < MAX_COLS && !/^[.…\s]+$/.test(v)) { if (!filas.has(f)) filas.set(f, new Map()); filas.get(f).set(c, v); } }
    const orden = [...filas.keys()].sort((a, b) => a - b).slice(0, MAX_FILAS), fuera = new Set(), r = [];
    for (const f of orden.slice(0, 14)) if (filas.get(f).size > 2) for (const [c, v] of filas.get(f)) if (v.length < 60 && (completa ? PRIVADA_P : PRIVADA).test(norm(v))) fuera.add(c);
    const base = completa ? null : orden.slice(0, 14).map(f => filas.get(f)).find(m => { const v = [...m.values()].map(norm); return v.some(y => y.includes('SANGUIN')) && v.some(y => /^LEG/.test(y)); }); if (base) { fuera.clear(); for (let c = 0; c < MAX_COLS; c++) if (!base.has(c) || !SERVICIO.test(norm(base.get(c)).trim())) fuera.add(c); }
    for (const f of orden) { const x = [...filas.get(f)].filter(([c, v]) => !fuera.has(c) && !SALUD.test(norm(v))); if (!x.length) continue; const l = Array(Math.max(...x.map(y => y[0])) + 1).fill(''); x.forEach(([c, v]) => { l[c] = v; }); r.push(l); }
    return { h: nombre, f: r };
  }
  async function xlsx(b) {
    const z = await zip(b), hay = n => Object.hasOwn(z, n), xml = async n => { const d = new DOMParser().parseFromString(new TextDecoder().decode(await z[n]()), 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw new NoLegible('La planilla está dañada o no se pudo abrir.'); return d.documentElement; };
    const de = (e, t) => [...e.getElementsByTagNameNS('*', t)], hijos = (e, t) => [...e.children].filter(x => x.localName === t), texto = e => [...e.children].map(x => x.localName === 't' ? x.textContent : x.localName === 'r' ? texto(x) : '').join('');
    if (!hay('xl/workbook.xml')) throw new NoLegible('El archivo no es una planilla de Excel.');
    const comp = hay('xl/sharedStrings.xml') ? hijos(await xml('xl/sharedStrings.xml'), 'si').map(texto) : [], fechas = [], r = [];
    if (hay('xl/styles.xml')) { const e = await xml('xl/styles.xml'), propios = new Map(de(e, 'numFmt').map(x => [x.getAttribute('numFmtId'), esFecha(x.getAttribute('formatCode'))])); for (const g of hijos(e, 'cellXfs')) for (const x of hijos(g, 'xf')) { const n = x.getAttribute('numFmtId') || '0'; fechas.push(propios.has(n) ? propios.get(n) : esIdFecha(+n)); } }
    const rel = new Map([...(await xml('xl/_rels/workbook.xml.rels')).children].map(x => [x.getAttribute('Id'), x.getAttribute('Target')]));
    for (const s of de(await xml('xl/workbook.xml'), 'sheet')) {
      if ((s.getAttribute('state') || 'visible') !== 'visible') continue;
      const id = [...s.attributes].find(a => a.localName === 'id' && a.name !== 'id'); let ruta = rel.get(id ? id.value : '') || ''; ruta = ruta.startsWith('/') ? ruta.replace(/^\/+/, '') : 'xl/' + ruta; if (!hay(ruta) || !ruta.includes('worksheets')) continue;
      const celdas = [];
      for (const c of de(await xml(ruta), 'c')) {
        const m = /^([A-Z]+)(\d+)$/.exec(c.getAttribute('r') || ''); if (!m) continue; let col = 0; for (const l of m[1]) col = col * 26 + l.charCodeAt(0) - 64;
        const t = c.getAttribute('t') || 'n', w = hijos(c, 'v')[0]; let v = w ? w.textContent : '';
        if (t === 'inlineStr') v = hijos(c, 'is').map(texto).join(''); else if (t === 's') v = v && +v < comp.length ? comp[+v] : ''; else if (t === 'e' || t === 'b') v = ''; else if (t === 'n' && v) v = num(parseFloat(v), !!fechas[+(c.getAttribute('s') || 0)]);
        if (v) celdas.push([+m[2], col - 1, v]);
      }
      r.push(hoja(s.getAttribute('name') || '', celdas));
    }
    return r;
  }
  const latin = d => { let t = ''; for (let i = 0; i < d.length; i += 8192) t += String.fromCharCode(...d.subarray(i, i + 8192)); return t; }, u16 = d => new TextDecoder('utf-16le').decode(d);
  function sst(ps) { // un texto puede seguir en el registro siguiente, que repite el byte de ancho
    const n = new DataView(ps[0].buffer, ps[0].byteOffset).getUint32(4, true), r = []; let k = 0, p = 8;
    const leer = m => { const o = []; while (m > 0) { if (p >= ps[k].length) { if (k + 1 >= ps.length) throw new RangeError(); k++; p = 0; } const x = ps[k].subarray(p, p + m); o.push(...x); p += x.length; m -= x.length; } return o; };
    try {
      while (r.length < n) {
        const q = leer(3); let c = q[0] | q[1] << 8, t = '', ancho = q[2] & 1; const g = q[2], u = g & 8 ? leer(2) : [0, 0], w = g & 4 ? leer(4) : [0, 0, 0, 0];
        while (c) { if (p >= ps[k].length) { if (!ps[++k]) throw new RangeError(); ancho = ps[k][0] & 1; p = 1; } const m = Math.min(c, (ps[k].length - p) / (ancho ? 2 : 1) | 0); if (!m) throw new RangeError(); const x = ps[k].subarray(p, p + (ancho ? 2 * m : m)); t += ancho ? u16(x) : latin(x); p += x.length; c -= m; }
        r.push(null); r[r.length - 1] = t; leer(4 * (u[0] | u[1] << 8) + (w[0] | w[1] << 8 | w[2] << 16 | w[3] << 24));
      }
    } catch (e) { if (!(e instanceof RangeError)) throw e; }
    return r;
  }
  function xls(b0) {
    let b; try { b = cfb(b0)('Workbook'); } catch { throw new NoLegible('El formato de Excel es demasiado antiguo.'); }
    if (b.length > 3e7) throw new NoLegible('La planilla es demasiado grande.');
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), u2 = p => v.getUint16(p, true), u4 = p => v.getUint32(p, true);
    function* registros(p) { while (p + 4 <= b.length) { const t = u2(p), n = u2(p + 2); yield [t, p + 4, n]; p += 4 + n; if (t === 0x0A) return; } }
    const cad = (p, n, ancho) => ancho ? u16(b.subarray(p, p + 2 * n)) : latin(b.subarray(p, p + n)), rk = x => { let y; if (x & 2) y = x >> 2; else { const d = new DataView(new ArrayBuffer(8)); d.setUint32(4, (x & 0xFFFFFFFC) >>> 0, true); y = d.getFloat64(0, true); } return x & 1 ? y / 100 : y; };
    const hojas = [], formatos = new Map(), xf = [], partes = [], r = []; let en = false;
    for (const [t, p, n] of registros(0)) {
      if (t === 0x2F) throw new NoLegible('La planilla está protegida con contraseña.');
      if (t === 0x85 && b[p + 5] === 0) hojas.push([u4(p), b[p + 4] & 3, cad(p + 8, b[p + 6], b[p + 7] & 1)]); else if (t === 0x41E) formatos.set(u2(p), esFecha(cad(p + 5, u2(p + 2), b[p + 4] & 1))); else if (t === 0xE0) { const i = u2(p + 2); xf.push(formatos.has(i) ? formatos.get(i) : esIdFecha(i)); }
      if (t === 0xFC || t === 0x3C && en) { partes.push(b.subarray(p, p + n)); en = true; } else if (en) en = false;
    }
    const comp = partes.length ? sst(partes) : [];
    for (const [pos, oculta, nombre] of hojas) {
      if (oculta) continue; const celdas = new Map(), pon = (f, c, x) => celdas.set(f + ',' + c, [f, c, x]); let espera = null;
      for (const [t, p, n] of registros(pos)) {
        if (![0xFD, 0x203, 0x27E, 0xBD, 0x204, 6, 0x207].includes(t)) continue; const f = u2(p), c = u2(p + 2);
        if (t === 0xFD) pon(f, c, comp[u4(p + 6)] || ''); else if (t === 0x203) pon(f, c, num(v.getFloat64(p + 6, true), !!xf[u2(p + 4)])); else if (t === 0x27E) pon(f, c, num(rk(v.getInt32(p + 6, true)), !!xf[u2(p + 4)]));
        else if (t === 0xBD) for (let k = 0; k < ((n - 6) / 6 | 0); k++) pon(f, c + k, num(rk(v.getInt32(p + 6 + 6 * k, true)), !!xf[u2(p + 4 + 6 * k)]));
        else if (t === 0x204) pon(f, c, cad(p + 9, u2(p + 6), b[p + 8] & 1)); else if (t === 6) { if (u2(p + 12) === 0xFFFF) espera = b[p + 6] === 0 ? [f, c] : null; else pon(f, c, num(v.getFloat64(p + 6, true), !!xf[u2(p + 4)])); }
        else if (t === 0x207 && espera) { pon(...espera, cad(p + 3, u2(p), b[p + 2] & 1)); espera = null; }
      }
      r.push(hoja(nombre, celdas.values()));
    }
    return r;
  }
  async function es(b) {
    if (b[0] === 0x50 && b[1] === 0x4B) try { return Object.hasOwn(await zip(b), 'xl/workbook.xml'); } catch { return false; }
    if (b[0] === 0xD0 && b[1] === 0xCF) try { const f = cfb(b); for (const n of ['Workbook', 'Book']) try { f(n); return true; } catch { /* no es */ } } catch { /* dañado */ }
    return false;
  }
  const servicio = l => l.map(h => hoja(h.h, h.f.flatMap((r, i) => r.map((v, c) => [i, c, v]))));
  async function leerCompleta(b) { completa = true; try { return await leer(b); } finally { completa = false; } }
  async function leer(b) {
    let r; try { r = b[0] === 0x50 ? await xlsx(b) : xls(b); } catch (e) { throw e instanceof NoLegible ? e : new NoLegible('La planilla está dañada o no se pudo abrir.'); }
    return r.filter(h => h.f.length && !/SANCION|BAQUEANO|DOMICILIO/.test(norm(h.h)));
  }
  // el diagnóstico solo queda a la vista en el teléfono que activó los datos personales
  const tapar = t => t.replace(/(?:art[íi]?c?u?l?o?\.? ?127[ .,\-–]*)?(?:diagn[oó]stico|cie ?-? ?10|\bcie\b)[ :.\-–]*(?:cie ?-?(?: ?10)?[ :.\-–]*)?[a-z] ?\d{2,3}(?:\.\d)?(?: ?\/ ?[a-z] ?\d{2,3})*/gi, '[diagnóstico: ver original]');
  function radiograma(texto, completo) {
    const c = norm(texto.slice(0, 900)), i = c.slice(0, 260); if (!/RADIOGRAMA|\bRAD\b/.test(i) || i.includes('PARTE URGENTE') || !/PROCE\w*CIA|DESTIN\w+ ?:/.test(c)) return null;
    const r = texto.replace(/[ \t]+/g, ' ').slice(0, 6000).replace(/\n\s*\n+/g, '\n').trim(); return completo ? r : tapar(r);
  }
  return { tapar, OMITIR, OMITIR_P, servicio, leerCompleta, es, leer, radiograma };
})();
