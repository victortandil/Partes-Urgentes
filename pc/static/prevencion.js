'use strict';
// Prevención: zonas, tendencias y recorridos a partir de los hechos ya ocurridos.
// Trabaja sobre lugares y horarios; no puntúa personas.

// ---------------------------------------------------------------- cálculo
const GRUPOS = {
  todos: ['Todos los rurales', ['Abigeato', 'Hurto', 'Robo', 'Daño', 'Averiguación de ilícito', 'Usurpación', 'Incendio', 'Caza o pesca ilegal', 'Ingreso a campo sin permiso']],
  abigeato: ['Abigeato', ['Abigeato']], propiedad: ['Hurto y robo', ['Hurto', 'Robo', 'Averiguación de ilícito']], intrusos: ['Caza e ingreso a campos', ['Caza o pesca ilegal', 'Ingreso a campo sin permiso']]
};
const PARTIDOS = [['Azul', 'Azul'], ['Tandil', 'Tandil'], ['Juárez', 'Benito Juárez'], ['Rauch', 'Rauch'], ['Las Flores', 'Las Flores']];
const BASES = { 'Azul': [-36.777, -59.8585], 'Tandil': [-37.3217, -59.1332], 'Juárez': [-37.6773, -59.8045], 'Rauch': [-36.7746, -59.0896], 'Las Flores': [-36.0143, -59.0989] };
const KY = 110.95, KX = 111.32 * Math.cos(37.1 * Math.PI / 180), km = (a, b) => Math.hypot((a[0] - b[0]) * KY, (a[1] - b[1]) * KX);
const FR = ['0 a 3', '3 a 6', '6 a 9', '9 a 12', '12 a 15', '15 a 18', '18 a 21', '21 a 24'];
const edadDias = (f, ref) => Math.round((ref - dia(f)) / 864e5);
const POLI = Object.fromEntries(PARTIDOS.map(([c, n]) => [c, (CARTO.partidos.find(p => p[1] && p[0] === n) || [0, 0, []])[2]]));
function adentro(c, a, b) { return POLI[c].some(r => { let s = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][0] > a) !== (r[j][0] > a) && b < (r[j][1] - r[i][1]) * (a - r[i][0]) / (r[j][0] - r[i][0]) + r[i][1]) s = !s; return s; }); }
const GRILLA = {};
const PASO = [2 / KY, 2 / KX]; // celdas de 2 km
function grilla(c) {
  if (GRILLA[c]) return GRILLA[c]; const p = POLI[c].flat(), a0 = Math.min(...p.map(x => x[0])), a1 = Math.max(...p.map(x => x[0])), b0 = Math.min(...p.map(x => x[1])), b1 = Math.max(...p.map(x => x[1])), g = [];
  for (let a = a0 + PASO[0] / 2; a < a1; a += PASO[0]) for (let b = b0 + PASO[1] / 2; b < b1; b += PASO[1]) if (adentro(c, a, b)) g.push([a, b]);
  return GRILLA[c] = g;
}
// un mismo punto exacto usado para lugares distintos es una coordenada copiada de otro parte: no sirve para ubicar
let REPE = null;
function repetidas() {
  if (REPE && REPE.de === S.hechos) return REPE.set; const m = new Map();
  S.hechos.forEach(h => { if (h.lat === null) return; const k = h.lat + '|' + h.lon; if (!m.has(k)) m.set(k, new Set()); m.get(k).add(plano(h.lugar).replace(/[^a-z0-9]/g, '').slice(0, 14)); });
  REPE = { de: S.hechos, set: new Set([...m].filter(([, l]) => l.size >= 3).map(x => x[0])) }; return REPE.set;
}
function eventos(c, grupo) {
  const t = new Set(GRUPOS[grupo][1]), r = repetidas(), hoy = iso(new Date());
  return S.hechos.filter(h => t.has(h.tipo) && h.fecha && h.fecha <= hoy).map(h => ({ h, p: h.lat === null || r.has(h.lat + '|' + h.lon) ? null : [h.lat, h.lon] })).filter(e => e.p ? adentro(c, ...e.p) : e.h.cpr === c);
}
// peso de un hecho: vale la mitad cada 120 días, y más si fue hace menos de 21 (suele repetirse cerca)
function puntaje(p, ev, ref) { let s = 0; for (const e of ev) { const d = km(p, e.p); if (d > 14) continue; const n = edadDias(e.h.fecha, ref); s += (.5 ** (n / 120) + (n <= 21 && d <= 5 ? 1 : 0)) * Math.exp(-d * d / 32); } return s; }
const RADIO = 5;
function zonas(c, ev, ref, max = 6) {
  ev = ev.filter(e => e.p && edadDias(e.h.fecha, ref) >= 0 && edadDias(e.h.fecha, ref) <= 540); if (!ev.length) return { z: [], celdas: [] };
  const g = grilla(c).map(p => [p, puntaje(p, ev, ref)]).sort((a, b) => b[1] - a[1]), tope = g[0] ? g[0][1] : 0, z = [];
  for (const [p, s] of g) {
    if (z.length >= max || s < tope * .15 || s <= .05) break; if (z.some(q => km(q.p, p) < RADIO * 2)) continue;
    const cerca = ev.filter(e => km(e.p, p) <= RADIO + 1), nuevos = cerca.filter(e => edadDias(e.h.fecha, ref) <= 21); if (cerca.length < 2 && !nuevos.length) continue;
    let w = 0, a = 0, b = 0; cerca.forEach(e => { const k = .5 ** (edadDias(e.h.fecha, ref) / 120); w += k; a += e.p[0] * k; b += e.p[1] * k; }); const q = [a / w, b / w]; if (z.some(o => km(o.p, q) < RADIO * 1.6)) continue;
    z.push({ p: q, s, ev: cerca.map(e => e.h).sort((x, y) => x.fecha < y.fecha ? 1 : -1), nuevos: nuevos.length });
  }
  z.forEach((x, i) => { x.letra = 'ABCDEFGHIJKL'[i]; x.nivel = x.s >= tope * .6 && x.ev.length >= 3 ? 'Prioridad alta' : x.s >= tope * .35 && x.ev.length >= 2 ? 'Prioridad media' : 'Para vigilar'; x.cuando = momento(x.ev); });
  return { z, celdas: g.slice(0, Math.max(1, Math.round(g.length * .1))).filter(x => x[1] > tope * .12).map(([p, s]) => [p, s / tope]) };
}
function momento(hs) {
  const f = Array(8).fill(0), con = hs.filter(h => h.hora); con.forEach(h => f[Math.floor(+h.hora.slice(0, 2) / 3)]++); if (con.length < 4) return null;
  let m = 0; const dos = i => f[i] + f[(i + 1) % 8]; for (let i = 1; i < 8; i++) if (dos(i) > dos(m)) m = i; const n = dos(m); if (n / con.length < .4) return null;
  return { txt: `${m * 3} a ${(m * 3 + 6) % 24 || 24} hs`, n, de: con.length };
}
// control: ¿habrían servido estas zonas para los hechos de los últimos 60 días?
let PRUEBA = null;
function acierto(grupo) {
  if (PRUEBA && PRUEBA.de === S.hechos && PRUEBA.g === grupo) return PRUEBA.r; const ref = mas(dia(iso(new Date())), -60); let ok = 0, n = 0, area = 0, tot = 0, previos = 0;
  for (const [c] of PARTIDOS) { const ev = eventos(c, grupo).filter(e => e.p), an = ev.filter(e => edadDias(e.h.fecha, ref) >= 0), de = ev.filter(e => edadDias(e.h.fecha, ref) < 0); previos += an.length; if (!an.length) continue; const { z } = zonas(c, an, ref); n += de.length; ok += de.filter(e => z.some(q => km(q.p, e.p) <= RADIO + 1)).length; const g = grilla(c); tot += g.length * de.length; area += g.filter(p => z.some(q => km(q.p, p) <= RADIO + 1)).length * de.length; }
  const r = n >= 8 && previos >= 20 ? { ok, n, area: area / tot } : null; PRUEBA = { de: S.hechos, g: grupo, r }; return r;
}
function tendencia(hs) {
  const r = iso(new Date()), en = (a, b) => hs.filter(h => { const n = edadDias(h.fecha, dia(r)); return n >= a && n < b; }).length, u = en(0, 30), a = en(30, 60), z = (u - a) / Math.sqrt(u + a || 1);
  return { u, a, e: u + a < 5 ? 'Pocos datos' : z >= 1.6 ? 'En suba' : z <= -1.6 ? 'En baja' : 'Sin cambio claro' };
}
const TURNOS = { '': ['Cualquier horario', 0, 24], m: ['Mañana (6 a 14)', 6, 14], t: ['Tarde (14 a 22)', 14, 22], n: ['Noche (22 a 6)', 22, 6] };
const enTurno = (h, t) => { if (!h.hora) return false; const x = +h.hora.slice(0, 2), [, a, b] = TURNOS[t]; return a < b ? x >= a && x < b : x >= a || x < b; };
// con un turno elegido van primero las zonas donde más pasó en ese horario, y quedan afuera las que no registran hechos
function recorrido(c, z, variante, turno) {
  let l = turno ? z.map(x => [x, x.ev.filter(h => enTurno(h, turno)).length]).filter(x => x[1]).sort((a, b) => b[1] * b[0].s / b[0].ev.length - a[1] * a[0].s / a[0].ev.length).map(x => x[0]).slice(0, 4) : z.slice();
  if (!l.length) return null;
  if (variante) { let s = variante * 7919; const az = () => (s = (s * 16807 + 11) % 2147483647) / 2147483647; l = l.map(x => [x, x.s * (.35 + az())]).sort((a, b) => b[1] - a[1]).map(x => x[0]); }
  l = l.slice(0, 6); const b = BASES[c], r = []; let q = b, resto = l.slice();
  while (resto.length) { resto.sort((x, y) => km(q, x.p) - km(q, y.p)); q = resto[0].p; r.push(resto.shift()); }
  const largo = o => [b, ...o.map(x => x.p), b].reduce((s, p, i, t) => i ? s + km(t[i - 1], p) : 0, 0);
  for (let mej = true; mej;) { mej = false; for (let i = 0; i < r.length - 1; i++) for (let j = i + 1; j < r.length; j++) { const n = [...r.slice(0, i), ...r.slice(i, j + 1).reverse(), ...r.slice(j + 1)]; if (largo(n) < largo(r) - .01) { r.splice(0, r.length, ...n); mej = true; } } }
  if (variante % 2) r.reverse(); const k = largo(r) * 1.3; return { base: b, paradas: r, km: Math.round(k), min: Math.round((k / 50 * 60 + r.length * 20) / 10) * 10 };
}
// campos con hechos repetidos o recientes: los primeros para visitar
function campos(hs) {
  const m = new Map(); hs.forEach(h => { const l = plano(h.lugar).replace(/establecimiento|rural|estancia|campo|\best\b|\bea\b|[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); if (l.length < 4 || /sin nombre|ruta|camino|^cno/.test(l)) return; const k = h.cpr + '|' + l; if (!m.has(k)) m.set(k, []); m.get(k).push(h); });
  const hoy = dia(iso(new Date())); return [...m.values()].map(l => ({ l, ult: edadDias(l[0].fecha, hoy) })).filter(x => x.l.length > 1 && x.ult <= 365 || x.ult <= 21).sort((a, b) => b.l.length - a.l.length || a.ult - b.ult);
}

// ---------------------------------------------------------------- pantalla
S.prev = { c: '', g: 'todos', t: '', v: 0, ver: { celdas: true, zonas: true, ruta: true, hechos: true } };
const pt = p => p.map(x => x.toFixed(5)).join(','), hs = (n, u, p) => `${n} ${n === 1 ? u : p || u + 's'}`;
function mapaBase() {
  MAPA = L.map('mapa', { zoomControl: false, maxZoom: 18, zoomSnap: window.SIN_TESELAS ? .25 : 1 });
  L.control.zoom({ position: 'topleft', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(MAPA); ponerFondo(); L.control.scale({ imperial: false, position: 'bottomright' }).addTo(MAPA); CAPA = null;
}
function verPrevencion(entrar) {
  const P = S.prev, cs = S.u.rol === 'cpr' ? [S.u.cpr] : PARTIDOS.map(p => p[0]);
  if (!cs.includes(P.c)) P.c = cs.map(c => [c, eventos(c, 'todos').filter(e => edadDias(e.h.fecha, new Date()) <= 90).length]).sort((a, b) => b[1] - a[1])[0][0];
  const nuevo = !MAPA || entrar;
  if (nuevo) { if (MAPA) MAPA.stop().remove(); $('#vista').replaceChildren(el('div.prev', {}, el('div.pmapa', {}, el('div', { id: 'mapa' })), el('div.ppanel', { id: 'ppanel' }))); mapaBase(); }
  const hoy = new Date(), ev = eventos(P.c, P.g), { z, celdas } = zonas(P.c, ev, hoy), ru = recorrido(P.c, z, P.v, P.t), nom = PARTIDOS.find(p => p[0] === P.c)[1];
  const encuadrar = () => MAPA.fitBounds(L.latLngBounds(z.length ? [BASES[P.c], ...z.flatMap(x => [[x.p[0] - .05, x.p[1] - .065], [x.p[0] + .05, x.p[1] + .065]])] : POLI[P.c].flat()), { padding: [14, 14], maxZoom: 12, animate: false }); if (nuevo || P.enc !== P.c + P.g + S.hechos.length) { P.enc = P.c + P.g + S.hechos.length; encuadrar(); }
  if (CAPA) MAPA.removeLayer(CAPA); const V = P.ver, l = [];
  if (V.celdas) celdas.forEach(([p, s]) => l.push(L.rectangle([[p[0] - PASO[0] / 2, p[1] - PASO[1] / 2], [p[0] + PASO[0] / 2, p[1] + PASO[1] / 2]], { stroke: false, fillColor: s > .75 ? '#7a1808' : s > .5 ? '#d4501c' : s > .3 ? '#f59a4a' : '#fdc98a', fillOpacity: .5, interactive: false })));
  if (V.hechos) ev.filter(e => e.p).forEach(e => l.push(L.circleMarker(e.p, { radius: 5, weight: 1.5, color: '#fff', fillColor: '#12202e', fillOpacity: edadDias(e.h.fecha, hoy) <= 60 ? 1 : .45 }).bindTooltip(`${e.h.tipo}, ${fch(e.h.fecha)}`).on('click', () => ficha(e.h.id))));
  if (V.ruta && ru) { const t = [ru.base, ...ru.paradas.map(x => x.p), ru.base]; l.push(L.polyline(t, { color: '#fff', weight: 7, opacity: .85, interactive: false }), L.polyline(t, { color: '#00338a', weight: 3.5, dashArray: '9 7', interactive: false }), L.marker(ru.base, { title: 'Salida: ' + nom, icon: L.divIcon({ className: '', html: '<div class="salida">Salida</div>', iconSize: [58, 24] }) })); }
  if (V.zonas) z.forEach(x => { const o = ru && V.ruta ? ru.paradas.indexOf(x) + 1 : 0; l.push(L.circle(x.p, { radius: RADIO * 1000, color: '#00338a', weight: 2, fill: false, interactive: false }), L.marker(x.p, { title: `Zona ${x.letra}`, zIndexOffset: 900, icon: L.divIcon({ className: '', html: `<div class="zona">${x.letra}${o ? `<small>${o}</small>` : ''}</div>`, iconSize: [36, 36] }) }).on('click', () => detalleZona(x, nom))); });
  CAPA = L.layerGroup(l).addTo(MAPA);
  const T = GRUPOS[P.g][1], sinP = ev.filter(e => !e.p).length, ac = acierto(P.g), al = alertas(P.c, ev.map(e => e.h), z), todosCuando = momento(ev.map(e => e.h).filter(h => edadDias(h.fecha, hoy) <= 365)), cam = campos(ev.map(e => e.h)).slice(0, 6), pon = (k, v) => { P[k] = v; if (k !== 'v') P.v = 0; verPrevencion(false); };
  const caja = (t, ...h) => el('section.caja.seccion', {}, el('h2', {}, t), h);
  const tabla = T.map(t => [t, tendencia(ev.map(e => e.h).filter(h => h.tipo === t))]).filter(x => x[1].u + x[1].a).sort((a, b) => b[1].u - a[1].u);
  $('#ppanel').replaceChildren(
    el('div.linea.pfil', {}, cs.length > 1 ? el('select', { 'aria-label': 'Partido', onchange: e => pon('c', e.target.value) }, opciones(PARTIDOS, P.c)) : el('b', {}, nom), el('select', { 'aria-label': 'Delitos', onchange: e => pon('g', e.target.value) }, opciones(Object.entries(GRUPOS).map(([k, v]) => [k, v[0]]), P.g))),
    el('div.pver', { role: 'group', 'aria-label': 'Qué mostrar en el mapa' }, [['zonas', 'Zonas'], ['celdas', 'Lugares probables'], ['ruta', 'Recorrido'], ['hechos', 'Hechos']].map(([k, t]) => el('button', { type: 'button', 'aria-pressed': String(V[k]), onclick: () => { V[k] = !V[k]; verPrevencion(false); } }, t))),
    al.length ? el('section.ojo', {}, el('b', {}, 'Alertas'), el('ul', {}, al.map(a => el('li', {}, a)))) : null,
    caja(`Zonas a recorrer en ${nom}`, z.length ? z.map(x => el('button.pzona', { onclick: () => { MAPA.setView(x.p, 11, { animate: false }); detalleZona(x, nom); } }, el('span.zona', {}, x.letra), el('span', {}, el('b', {}, x.nivel), el('span', {}, `${hs(x.ev.length, 'hecho')} en ${RADIO} km. Más frecuente: ${contar(x.ev, h => h.tipo)[0][0].toLowerCase()}.`), el('span.sub', {}, `${x.cuando ? `Mayormente de ${x.cuando.txt}. ` : ''}Último: ${fch(x.ev[0].fecha)}`)))) : el('p.sub', {}, 'No hay hechos ubicados suficientes para marcar zonas.')),
    z.length ? caja('Recorrido sugerido', el('select', { 'aria-label': 'Turno', style: 'margin-bottom:10px', onchange: e => { P.v = 0; pon('t', e.target.value); } }, opciones(Object.entries(TURNOS).map(([k, x]) => [k, x[0]]), P.t)), !ru ? el('p.sub', {}, 'Las zonas de este partido no registran hechos en ese horario.') : [el('p', { style: 'margin:0 0 8px' }, `Salida desde ${nom}, ${hs(ru.paradas.length, 'parada')}, unos ${ru.km} km y ${Math.floor(ru.min / 60) ? Math.floor(ru.min / 60) + ' h ' : ''}${ru.min % 60 ? ru.min % 60 + ' min' : ''} con 20 minutos por zona.`),
      el('ol.pasos', {}, ru.paradas.map(x => el('li', {}, el('b', {}, `Zona ${x.letra}`), ` ${lugarDe(x)}${P.t ? `, ${hs(x.ev.filter(h => enTurno(h, P.t)).length, 'hecho')} en este turno` : x.cuando ? `, más hechos de ${x.cuando.txt}` : ''}`))),
      el('div.linea', {}, el('a.btn.p', { target: '_blank', rel: 'noopener noreferrer', href: `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${pt(ru.base)}&destination=${pt(ru.base)}&waypoints=${encodeURIComponent(ru.paradas.map(x => pt(x.p)).join('|'))}` }, 'Abrir en Google Maps'), el('button.btn', { onclick: () => pon('v', P.v + 1) }, 'Otra variante'), el('button.btn', { onclick: intentar(async () => { try { await navigator.clipboard.writeText(orden(nom, ru, P.t)); } catch { throw new Error('No se pudo copiar.'); } avisar('Orden de recorrido copiada.'); }) }, 'Copiar orden'), el('button.btn', { onclick: intentar(() => guardarArchivo(new Blob([gpx(nom, ru)], { type: 'application/gpx+xml' }), `recorrido-${plano(nom).replace(/ /g, '-')}-${iso(hoy)}.gpx`)) }, 'Bajar para GPS')),
      el('p.sub', { style: 'margin:10px 0 0' }, 'La línea del mapa une las zonas en orden; el camino real lo calcula Google Maps, que recibe solo los puntos del recorrido. Conviene alternar variantes para que el patrullaje no sea previsible.')]) : null,
    caja('Tendencia', tabla.length ? el('table', {}, el('tr', {}, el('th', {}, 'Delito'), el('th.nn', {}, '30 días'), el('th.nn', {}, 'Antes'), el('th', {}, 'Situación')), tabla.map(([t, x]) => el('tr', {}, el('td', {}, t), el('td.nn', {}, String(x.u)), el('td.nn', {}, String(x.a)), el('td', {}, x.e === 'En suba' ? el('span.et.rev', {}, x.e) : x.e)))) : el('p.sub', {}, 'Sin hechos en los últimos 60 días.'), meses(ev.map(e => e.h))),
    caja('Días y horarios', matriz(ev.map(e => e.h)), el('p.sub', { style: 'margin:10px 0 0' }, todosCuando ? `La franja con más hechos es de ${todosCuando.txt}: ${todosCuando.n} de ${todosCuando.de}.` : 'No hay una franja que se destaque con claridad.', ' En abigeato y hurtos la hora suele ser la que se estima en la denuncia.')),
    caja('Campos para visitar', cam.length ? cam.map(x => el('button.pzona', { onclick: () => ficha(x.l[0].id) }, el('span', {}, el('b', {}, x.l[0].lugar), el('span', {}, `${hs(x.l.length, 'hecho')}: ${[...new Set(x.l.map(h => h.tipo))].join(', ')}`), el('span.sub', {}, `Último: ${fch(x.l[0].fecha)}`)))) : el('p.sub', {}, 'Sin campos con hechos repetidos ni recientes.')),
    caja('Qué tan confiable es', el('p', { style: 'margin:0 0 8px' }, ac ? `Prueba con los últimos 60 días: usando solo datos anteriores, estas zonas habrían incluido ${ac.ok} de los ${ac.n} hechos (${Math.round(100 * ac.ok / ac.n)} %) en toda la jurisdicción, cubriendo el ${Math.round(100 * ac.area)} % del territorio.${ac.ok / ac.n < ac.area * 1.3 ? ' Es poco mejor que elegir al azar: usarlas solo como referencia.' : ''}` : 'Todavía no hay datos suficientes para comprobar si las zonas anticipan los hechos.'),
      el('details', {}, el('summary', {}, 'Cómo se calcula'), el('p.sub', {}, `Se usan los hechos ubicados de los últimos 18 meses. Los más nuevos pesan más y los de los últimos 21 días refuerzan su entorno, porque muchas veces se repiten cerca. No se cuentan las infracciones de tránsito ni de SENASA: muestran dónde hay controles, no dónde hay delito.${sinP ? ` En este partido ${sinP === 1 ? 'quedó 1 hecho' : `quedaron ${sinP} hechos`} afuera por no tener coordenadas propias.` : ''} Solo se ve lo denunciado: una zona sin marcas no es necesariamente segura. Es una ayuda para decidir, no reemplaza el criterio del personal.`))));
}
const lugarDe = x => { const c = contar(x.ev, h => h.cuartel ? 'cuartel ' + h.cuartel : '')[0]; return `(${c ? c[0] + ', ' : ''}cerca de ${x.ev[0].lugar || x.ev[0].localidad || 'los hechos marcados'})`; };
function alertas(c, l, z) {
  const r = [], hoy = dia(iso(new Date())); GRUPOS[S.prev.g][1].forEach(t => { const x = tendencia(l.filter(h => h.tipo === t)); if (x.e === 'En suba') r.push(`${t} en suba: ${x.u} en 30 días contra ${x.a} en los 30 anteriores.`); });
  z.forEach(x => { const n = x.ev.filter(h => edadDias(h.fecha, hoy) <= 30).length; if (n >= 3) r.push(`Zona ${x.letra}: ${n} hechos en 30 días.`); else if (x.nuevos) r.push(`Zona ${x.letra}: ${x.ev[0].tipo.toLowerCase()} el ${fch(x.ev[0].fecha)}. Reforzar el entorno las próximas semanas.`); });
  campos(l).filter(x => x.l.length > 1 && edadDias(x.l[1].fecha, hoy) <= 90).slice(0, 3).forEach(x => r.push(`${x.l[0].lugar}: ${x.l.filter(h => edadDias(h.fecha, hoy) <= 90).length} hechos en 90 días.`)); return r.slice(0, 6);
}
function orden(nom, ru, t) { return [`Recorrido preventivo - ${nom} - ${fch(iso(new Date()))}${t ? ' - ' + TURNOS[t][0] : ''}`, `${ru.paradas.length} zonas, unos ${ru.km} km`, ...ru.paradas.map((x, i) => `${i + 1}. Zona ${x.letra} ${lugarDe(x)}\n   https://www.google.com/maps/search/?api=1&query=${pt(x.p)}`)].join('\n'); }
function gpx(nom, ru) { const e = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), p = (t, q, n) => `<${t} lat="${q[0].toFixed(6)}" lon="${q[1].toFixed(6)}"><name>${e(n)}</name></${t}>`, l = [[ru.base, 'Salida'], ...ru.paradas.map(x => [x.p, 'Zona ' + x.letra]), [ru.base, 'Regreso']]; return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="SIPRE Gestión" xmlns="http://www.topografix.com/GPX/1/1">${l.slice(0, -1).map(x => p('wpt', ...x)).join('')}<rte><name>${e('Recorrido ' + nom)}</name>${l.map(x => p('rtept', ...x)).join('')}</rte></gpx>`; }
function detalleZona(x, nom) { ventana(`Zona ${x.letra}, ${nom}`, x.nivel, [el('p', {}, `${hs(x.ev.length, 'hecho')} en un radio de ${RADIO} km. ${x.cuando ? `${x.cuando.n} de ${x.cuando.de} fueron de ${x.cuando.txt}.` : 'Sin un horario que se destaque.'}`), el('p', {}, contar(x.ev, h => h.tipo).map(([t, n]) => `${t} ${n}`).join(', ')), el('h3', {}, 'Hechos de la zona'), el('div.caja.lista', {}, x.ev.map(fila))], [el('a.btn.p', { target: '_blank', rel: 'noopener noreferrer', href: `https://www.google.com/maps/dir/?api=1&destination=${pt(x.p)}` }, 'Cómo llegar')]); }
function meses(l) {
  const h = new Date(), m = Array.from({ length: 12 }, (_, i) => { const d = new Date(h.getFullYear(), h.getMonth() - 11 + i, 1), k = iso(d).slice(0, 7); return [MES[d.getMonth()], l.filter(x => x.fecha.startsWith(k)).length]; }), mx = Math.max(1, ...m.map(x => x[1]));
  return el('div', { style: 'margin-top:16px' }, el('div.cols', { style: 'height:110px' }, m.map(([t, n]) => el('div', { title: `${t}: ${n}` }, n ? String(n) : null, el('i', { style: `height:${n / mx * 78}%` })))), el('div.colx', {}, m.map(([t]) => el('span', {}, t))));
}
function matriz(l) {
  const m = Array.from({ length: 7 }, () => Array(8).fill(0)); l.forEach(h => { if (h.hora) m[(dia(h.fecha).getDay() + 6) % 7][Math.floor(+h.hora.slice(0, 2) / 3)]++; }); const mx = Math.max(1, ...m.flat()), t = x => x ? 1 + Math.min(4, Math.floor(x / mx * 4.99)) : 0;
  return el('div.matriz', {}, el('span'), FR.map(f => el('span.t', {}, f.replace(' a ', '-'))), m.map((f, i) => [el('span.t', {}, DIAS[i]), f.map((x, j) => el('span', { title: `${DIAS[i]} de ${FR[j]} hs: ${x}`, style: `background:var(--m${t(x)});color:${t(x) > 3 ? 'var(--sup)' : 'var(--tinta)'}` }, x ? String(x) : ''))]));
}

// ---------------------------------------------------------------- registro de personas
S.per = { t: 'v', q: '', mas: false }; let PERS = null;
const ANON = /^(?:N\W*N\b|S\W*D\b|DESCONOC|AUTOR|IGNORAD|NO\b|A\s+ESTABLECER)/;
async function traerPersonas() {
  if (PERS && PERS.de === S.hechos) return PERS; const [ps, fi] = await Promise.all([api('personas'), api('fichas')]), hx = new Map(S.hechos.map(h => [h.id, h])), v = new Map(), im = new Map(), rep = repetidas(); let menores = 0;
  const todas = ps.filter(p => hx.has(p.hecho_id)).map(p => ({ ...p, k: personaK(p) })).filter(p => p.k);
  for (const p of ps) {
    const h = hx.get(p.hecho_id), n = plano(p.nombre).toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim(), dni = /^\d{6,9}$/.test(p.dni || '') && !/^0+$/.test(p.dni) ? p.dni : ''; if (!h || !dni && (n.length < 5 || ANON.test(n))) continue;
    const imp = p.rol === 'Imputado'; if (!imp && !['Víctima', 'Denunciante'].includes(p.rol)) continue; if (+p.edad && +p.edad < 18) { menores++; continue; }
    const m = imp ? im : v, k = dni || n; let x = m.get(k); if (!x) m.set(k, x = { k, nombre: '', dni, hs: [], tel: new Set(), dom: new Set(), loc: '', nac: '' });
    if ((p.nombre || '').length > x.nombre.length) x.nombre = p.nombre; if (!x.hs.includes(h)) x.hs.push(h); if (p.telefono) x.tel.add(p.telefono.replace(/\D/g, '') || p.telefono); if (p.domicilio) x.dom.add(p.domicilio); x.loc = x.loc || p.localidad || ''; x.nac = x.nac || p.nacimiento || ''; x.ocu = x.ocu || p.ocupacion || '';
  }
  const cerrar = m => [...m.values()].map(x => { x.hs.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')); x.f = fi[x.k] || {}; const h = x.hs.find(q => q.lat !== null && !rep.has(q.lat + '|' + q.lon)); x.p = x.f.lat != null ? [x.f.lat, x.f.lon] : h ? [h.lat, h.lon] : null; x.campo = x.f.campo || (h || x.hs[0]).lugar || ''; x.tels = x.f.telefono ? [x.f.telefono] : [...x.tel]; x.del = x.hs.filter(esDelito).length; x.b = plano([x.nombre, x.dni, ...x.tels, ...x.dom, x.campo, x.loc, ...x.hs.map(q => `${q.lugar} ${q.partido} ${q.cpr}`)].join(' ')); return x; }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return PERS = { de: S.hechos, v: cerrar(v), i: cerrar(im), menores, todas };
}
async function verPersonas(entrar) {
  const v = $('#vista'), E = S.per; if (!PERS || PERS.de !== S.hechos) { if (entrar) v.replaceChildren(el('div.vacio', {}, 'Armando el registro...')); try { await traerPersonas(); } catch (e) { return avisar(e.message); } if (S.vista !== 'personas') return; }
  const lista = el('div'), pinta = () => {
    const q = plano(E.q).split(/\s+/).filter(Boolean), base = E.t === 'v' ? PERS.v : PERS.i, l = base.filter(x => q.every(w => x.b.includes(w)) && (!E.mas || x.hs.length > 1) && (E.t === 'v' || !E.del || x.del)), lim = E.lim || 100;
    lista.replaceChildren(el('p.sub', { style: 'margin:0 0 8px' }, `${hs(l.length, 'persona')}${E.t === 'v' ? `, ${l.filter(x => x.tels.length).length} con teléfono` : ''}`), l.length ? el('div.caja.lista', {}, l.slice(0, lim).map(x => el('button.fila.pers', { onclick: () => informe('d', x.k) }, el('span', {}, el('b', {}, x.nombre || 'DNI ' + x.dni), el('span', {}, E.t === 'v' ? [x.tels[0] || 'Sin teléfono', x.campo].filter(Boolean).join(', ') : [...new Set(x.hs.map(h => h.tipo))].slice(0, 3).join(', ')), el('span.sub', { style: 'display:block' }, `${x.dni ? 'DNI ' + x.dni + ', ' : ''}${hs(x.hs.length, 'parte')}, último ${fch(x.hs[0].fecha)}`)), E.t === 'i' ? el('span.et', {}, x.del ? 'Imputado' : 'Infractor') : x.p ? el('span.et', {}, 'Ubicado') : el('span')))) : el('div.vacio', {}, 'No hay personas con esta búsqueda.'), l.length > lim ? el('p', { style: 'text-align:center' }, el('button.btn', { onclick: () => { E.lim = lim + 200; pinta(); } }, 'Ver más')) : null);
  };
  const chk = (k, t) => el('label.k', {}, el('input', { type: 'checkbox', checked: !!E[k], onchange: e => { E[k] = e.target.checked; pinta(); } }), t);
  v.replaceChildren(el('div.pag', { style: 'max-width:860px' }, el('div.pver', { role: 'group', 'aria-label': 'Registro' }, [['v', 'Víctimas y denunciantes'], ['i', 'Imputados e infractores']].map(([k, t]) => el('button', { 'aria-pressed': String(E.t === k), onclick: () => { E.t = k; E.lim = 0; verPersonas(); } }, `${t} (${PERS[k].length})`))),
    el('input', { type: 'search', placeholder: 'Nombre, DNI, teléfono, campo o partido', 'aria-label': 'Buscar persona', value: E.q, style: 'margin:12px 0 4px', oninput: e => { E.q = e.target.value; E.lim = 0; pinta(); } }), el('div.linea', { style: 'margin-bottom:6px' }, chk('mas', 'Con más de un parte'), E.t === 'i' ? chk('del', 'Solo delitos') : null, el('span', { style: 'flex:1' }), E.t === 'v' ? el('button.btn', { onclick: () => { S.capa = 'campos'; ir('mapa'); } }, 'Ver campos en el mapa') : null),
    E.t === 'i' ? el('p.sub', {}, `Figurar en esta lista significa que la persona fue mencionada como imputada o infractora en un parte, no que haya sido condenada.${PERS.menores ? ` Hay ${hs(PERS.menores, 'mención', 'menciones')} de menores de edad que no se incluyen: se ven solo en su parte.` : ''}`) : null, lista)); pinta();
}
function persona(x) {
  const vic = PERS.v.includes(x), dato = (t, ...d) => [el('dt', {}, t), el('dd', {}, d)], copiar = t => el('button.btn', { style: 'min-height:34px;padding:0 10px;margin-left:8px', onclick: intentar(async () => { try { await navigator.clipboard.writeText(t); } catch { throw new Error('No se pudo copiar.'); } avisar('Copiado.'); }) }, 'Copiar');
  const verMapaDe = () => { $('dialog').close(); S.foco = { p: x.p, txt: x.campo || x.nombre }; CENTRO = [x.p, 13]; ir('mapa'); }, ubic = () => { $('dialog').close(); if (x.p) CENTRO = [x.p, 13]; ir('mapa'); S.ubicar = { txt: x.campo || x.nombre, volver: () => persona(x), guardar: async (a, b) => { await api('fichas', 'PUT', { clave: x.k, datos: { ...x.f, lat: a, lon: b } }); await otra(); } }; verMapa(); };
  const otra = async () => { const id = x.k; PERS = null; await traerPersonas(); const n = PERS[vic ? 'v' : 'i'].find(y => y.k === id); if (S.vista === 'personas') verPersonas(); if (n) persona(n); };
  const editarla = () => { const c = (k, t, val) => el('label.c', {}, t, k === 'nota' ? el('textarea', { name: k, value: val }) : el('input', { name: k, value: val })), f = el('form', { id: 'fp', style: 'display:grid;gap:12px', onsubmit: intentar(async () => { const d = Object.fromEntries(new FormData(f)); await api('fichas', 'PUT', { clave: x.k, datos: { lat: x.f.lat ?? null, lon: x.f.lon ?? null, ...d } }); avisar('Guardado.'); await otra(); }) }, c('telefono', 'Teléfono', x.f.telefono || x.tels.join(' / ')), c('campo', vic ? 'Campo o establecimiento' : 'Referencia de lugar', x.f.campo || (vic ? x.campo : '')), c('nota', 'Observaciones', x.f.nota || '')); ventana('Editar contacto', x.nombre, f, [el('button.btn.p', { form: 'fp' }, 'Guardar'), el('button.btn', { onclick: () => persona(x) }, 'Volver')]); };
  ventana(x.nombre || 'DNI ' + x.dni, vic ? 'Víctima o denunciante' : x.del ? 'Mencionado como imputado. No implica condena' : 'Infractor en contravenciones', [el('dl', {}, dato('Teléfono', x.tels.length ? x.tels.map(t => el('div', {}, /^[\d ]+$/.test(t) ? el('a', { href: 'tel:' + t.replace(/ /g, ''), style: 'color:var(--acento);font-weight:600' }, t) : t, copiar(t))) : 'No figura en los partes'), x.dni ? dato('DNI', x.dni) : null, x.dom.size ? dato('Domicilio', [...x.dom].map(d => el('div', {}, d))) : null, x.loc ? dato('Localidad', x.loc) : null, x.nac ? dato('Nacimiento', fch(x.nac)) : null, x.ocu ? dato('Ocupación', x.ocu) : null,
    vic ? dato('Campo', x.campo || 'Sin dato') : null, x.p ? dato(vic ? 'Ubicación' : 'Último lugar', `${x.p[0]}, ${x.p[1]} `, el('a', { href: `https://www.google.com/maps/dir/?api=1&destination=${x.p[0]},${x.p[1]}`, target: '_blank', rel: 'noopener noreferrer', style: 'color:var(--acento)' }, 'Cómo llegar')) : null, x.f.nota ? dato('Observaciones', x.f.nota) : null),
  el('h3', {}, `Partes en los que figura (${x.hs.length})`), el('div.caja.lista', {}, x.hs.map(fila))], [x.p ? el('button.btn.p', { onclick: verMapaDe }, 'Ver en el mapa') : null, gestiona() ? el('button.btn', { onclick: editarla }, 'Editar contacto') : null, gestiona() && vic ? el('button.btn', { onclick: ubic }, x.p ? 'Corregir ubicación' : 'Ubicar el campo') : null]);
}
