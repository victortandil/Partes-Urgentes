'use strict';
// Planillas diarias de los CPR: móviles que recorren, choferes y kilómetros
S.mov = { c: '', per: '30', q: '' };
const ESTADOS_M = { recorre: 'En recorrida', puesto: 'Puesto fijo', gto: 'G.T.O.', base: 'En base', combustible: 'Rac. de combustible', personal: 'Falta de personal', mecanica: 'Mecánica', radiado: 'Radiado', sin_avl: 'No posee AVL', '': 'Sin dato' };
const PARADO = ['combustible', 'personal', 'mecanica', 'radiado'], roTxt = r => /^\d{4,5}$/.test(r) ? `R.O. ${r.slice(0, -3)}.${r.slice(-3)}` : 'Dominio ' + r, mil = n => n === null || n === undefined ? '' : n.toLocaleString('es-AR');
const nomCh = c => c ? [c.grado, c.nombre].filter(Boolean).join(' ') : '';
let PLAN = null;
async function traerPlanillas() { if (PLAN && PLAN.marca === S.marca) return PLAN; const l = unirPlanillas(await api('planillas')); l.marca = S.marca; return PLAN = l; }
// en el día llegan varias versiones: manda la última, y se completan los datos que solo traía una anterior
function unirPlanillas(ps) {
  const g = new Map(); for (const p of [...ps].sort((a, b) => (a.recibido || '') < (b.recibido || '') ? -1 : 1)) { const k = p.cpr + '|' + p.fecha; g.has(k) ? g.get(k).push(p) : g.set(k, [p]); }
  return [...g.values()].map(v => {
    const u = v[v.length - 1], ult = k => { for (let i = v.length - 1; i >= 0; i--) if (v[i][k] !== null && v[i][k] !== undefined) return v[i][k]; return null; }, mv = new Map();
    for (const p of v) for (const m of p.moviles) { const a = mv.get(m.ro), antes = a ? [...a.antes] : []; if (a) for (const c of a.choferes) if (!m.choferes.some(x => x.legajo === c.legajo) && !antes.some(x => x.legajo === c.legajo)) antes.push(c); mv.set(m.ro, { ...m, lugar: m.lugar || (a && a.lugar) || '', antes: antes.filter(c => !m.choferes.some(x => x.legajo === c.legajo)) }); }
    return { cpr: u.cpr, fecha: u.fecha, efectivos: ult('efectivos'), superficie: ult('superficie'), recorren: ult('recorren'), total: ult('total'), km: ult('km'), moviles: [...mv.values()], avisos: u.avisos, versiones: v.map(p => ({ nombre: p.nombre, recibido: p.recibido })) };
  }).sort((a, b) => b.fecha.localeCompare(a.fecha) || a.cpr.localeCompare(b.cpr));
}
const salio = m => m.estado === 'recorre' || m.antes.length > 0;
// la planilla cubre de 6 a 6: a la mañana temprano sigue valiendo la de ayer
const vigente = l => { const h = new Date(), min = iso(mas(h, h.getHours() < 10 ? -1 : 0)); return Object.fromEntries(S.est.cprs.map(c => { const u = l.find(p => p.cpr === c && p.fecha <= iso(h)); return [c, { u, al: !!u && u.fecha >= min }]; })); };
const estadoM = m => el('span.et' + (PARADO.includes(m.estado) ? '.rev' : m.estado === 'recorre' ? '.mrec' : ''), {}, ESTADOS_M[m.estado]);
const filaMovil = cpr => m => el('div.mfila' + (m.choferes.length || m.antes.length || m.detalle && ['puesto', 'mecanica', ''].includes(m.estado) ? '' : '.msola'), {}, el('span', {}, el('b', {}, vin('m', m.ro, roTxt(m.ro))), m.lugar ? el('span.sub', {}, enMapa(m.lugar, m.lugar, cpr)) : null), el('span', {}, m.choferes.map(c => el('span', {}, vin('p', c.legajo, nomCh(c)))), m.antes.length ? el('span.sub', {}, 'Antes: ' + m.antes.map(nomCh).join(', ')) : null, !m.choferes.length && m.detalle && ['puesto', 'mecanica', ''].includes(m.estado) ? el('span.sub', {}, m.detalle) : null), estadoM(m));
function detallePlanilla(p) {
  ventana(`Móviles de CPR ${p.cpr}`, fch(p.fecha), [el('dl', {}, [['Móviles en recorrida', p.recorren === null ? 'Sin dato' : `${p.recorren} de ${p.total}`], ['Efectivos de servicio', p.efectivos], ['Kilómetros', p.km === null ? 'No informados' : mil(p.km)], ['Superficie a recorrer', p.superficie ? mil(p.superficie) + ' ha' : '']].filter(x => x[1] !== null && x[1] !== '').flatMap(([t, v]) => [el('dt', {}, t), el('dd', {}, String(v))])),
    p.avisos.length ? el('div.ojo', {}, el('b', {}, 'Para revisar'), el('ul', {}, p.avisos.map(a => el('li', {}, a)))) : null, el('div.caja', { style: 'padding:4px 14px' }, p.moviles.map(filaMovil(p.cpr))),
    el('p.sub', { style: 'margin-top:12px' }, `Sale de ${p.versiones.length === 1 ? 'una planilla' : p.versiones.length + ' planillas'}: ${p.versiones.map(v => v.nombre + (v.recibido ? ` (${fch(v.recibido.slice(0, 10))} ${v.recibido.slice(11, 16)})` : '')).join('; ')}.`)]);
}
async function verMoviles(entrar) {
  const v = $('#vista'); if (entrar) v.replaceChildren(el('div.vacio', {}, 'Cargando planillas...'));
  let l; try { l = await traerPlanillas(); } catch (e) { v.replaceChildren(el('div.vacio', {}, e.message)); return; } if (S.vista !== 'moviles') return;
  const M = S.mov, cs = S.u.rol === 'cpr' ? [S.u.cpr] : S.est.cprs; if (S.u.rol === 'cpr') M.c = S.u.cpr;
  if (!l.length) { v.replaceChildren(el('div.pag', {}, el('div.vacio', {}, 'Todavía no hay planillas de móviles cargadas. Se leen solas de la casilla, junto con los partes. También se pueden cargar desde Hechos, Cargar parte.'))); return; }
  const hoy = new Date(), ini = iso(mas(hoy, 1 - +M.per)), ver = cs.filter(c => !M.c || c === M.c), per = l.filter(p => p.fecha >= ini && ver.includes(p.cpr)), vig = vigente(l), pon = (k, x) => { M[k] = x; verMoviles(false); };
  const caja = (t, ...h) => el('section.caja.seccion', {}, el('h2', {}, t), h), hace = f => { const n = Math.round((dia(iso(hoy)) - dia(f)) / 864e5); return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`; };
  // por móvil y por chofer
  const mv = new Map(), ch = new Map();
  for (const p of per) for (const m of p.moviles) {
    const x = mv.get(m.ro) || { ro: m.ro, cpr: p.cpr, dias: 0, sale: 0, mot: {}, ult: null }; if (!mv.has(m.ro)) mv.set(m.ro, x); x.dias++; if (salio(m)) x.sale++; else if (PARADO.includes(m.estado)) x.mot[m.estado] = (x.mot[m.estado] || 0) + 1; if (!x.ult) x.ult = m;
    for (const c of [...m.choferes, ...m.antes]) { const y = ch.get(c.legajo) || { ...c, cpr: p.cpr, dias: new Set(), ros: new Set(), ult: p.fecha }; if (!ch.has(c.legajo)) ch.set(c.legajo, y); y.dias.add(p.fecha); y.ros.add(m.ro); }
  }
  const moviles = [...mv.values()].sort((a, b) => a.cpr.localeCompare(b.cpr) || b.sale - a.sale), parados = moviles.reduce((s, x) => { for (const [k, n] of Object.entries(x.mot)) s[k] = (s[k] || 0) + n; return s; }, {});
  const listaCh = () => { const q = plano(M.q), r = [...ch.values()].filter(c => !q || plano(`${c.nombre} ${c.legajo} ${[...c.ros].join(' ')}`).includes(q)).sort((a, b) => b.dias.size - a.dias.size || a.nombre.localeCompare(b.nombre)); return r.length ? el('div.ancha', {}, el('table', {}, el('tr', {}, el('th', {}, 'Efectivo'), el('th', {}, 'CPR'), el('th.nn', {}, 'Días'), el('th', {}, 'Móviles'), el('th', {}, 'Último')), r.slice(0, 60).map(c => el('tr', {}, el('td', {}, vin('p', c.legajo, nomCh(c)), el('span.sub', {}, ' Leg. ' + c.legajo)), el('td', {}, c.cpr), el('td.nn', {}, String(c.dias.size)), el('td', {}, [...c.ros].flatMap((r, i) => [i ? ', ' : '', vin('m', r, /^\d{5}$/.test(r) ? r.slice(0, 2) + '.' + r.slice(2) : r)])), el('td', {}, fch(c.ult)))))) : el('p.sub', {}, 'Sin resultados.'); };
  const cajaCh = el('div', {}, listaCh()), faltan = cs.filter(c => !vig[c].al), dias = +M.per;
  v.replaceChildren(el('div.pag', {},
    el('div.linea.mfil', {}, cs.length > 1 ? el('select', { 'aria-label': 'CPR', onchange: e => pon('c', e.target.value) }, opciones([['', 'Todos los CPR'], ...cs.map(c => [c, 'CPR ' + c])], M.c)) : null, el('select', { 'aria-label': 'Período', onchange: e => pon('per', e.target.value) }, opciones([['7', 'Últimos 7 días'], ['30', 'Últimos 30 días'], ['90', 'Últimos 90 días']], M.per))),
    faltan.length ? el('div.ojo', {}, el('b', {}, faltan.length === 1 ? 'Falta una planilla al día' : `Faltan ${faltan.length} planillas al día`), el('ul', {}, faltan.map(c => el('li', {}, vig[c].u ? `${c}: la última es del ${fch(vig[c].u.fecha)}, ${hace(vig[c].u.fecha)}` : `${c}: ninguna en la casilla`)))) : null,
    el('div.mdia', {}, ver.filter(c => vig[c].u).map(c => { const p = vig[c].u; return el('section.caja.seccion' + (vig[c].al ? '' : '.mviejo'), {}, el('h2', {}, c), el('p.sub', { style: 'margin:0 0 8px' }, `Planilla del ${fch(p.fecha)}`), el('p', { style: 'margin:0 0 8px' }, el('b', {}, p.recorren === null ? 'Móviles en recorrida: sin dato' : `${p.recorren} de ${p.total} móviles en recorrida`), [p.efectivos !== null ? `, ${p.efectivos} efectivos` : '', p.km !== null ? `, ${mil(p.km)} km` : ''].join('')), p.moviles.map(filaMovil(p.cpr)), p.avisos.length ? el('p.sub', { style: 'margin:8px 0 0' }, p.avisos.join('. ') + '.') : null); })),
    caja('Cobertura', el('div.ancha', {}, el('table', {}, el('tr', {}, el('th', {}, 'CPR'), el('th.nn', {}, 'Planillas'), el('th.nn', {}, 'Móviles por día'), el('th.nn', {}, 'Km por día'), el('th.nn', {}, 'Delitos')), ver.map(c => { const x = per.filter(p => p.cpr === c), r = x.filter(p => p.recorren !== null), k = x.filter(p => p.km !== null), pr = (a, f) => a.reduce((s, p) => s + f(p), 0) / a.length; return el('tr', {}, el('td', {}, c), el('td.nn', {}, `${x.length} de ${dias}`), el('td.nn', {}, r.length ? pr(r, p => p.recorren).toFixed(1).replace('.', ',') : ''), el('td.nn', {}, k.length ? `${mil(Math.round(pr(k, p => p.km)))} (${k.length} ${k.length === 1 ? 'día' : 'días'})` : 'No informa'), el('td.nn', {}, String(S.hechos.filter(h => h.cpr === c && h.fecha >= ini && h.fecha <= iso(hoy) && esDelito(h)).length))); }))),
      el('p.sub', { style: 'margin:10px 0 0' }, 'Los kilómetros se promedian solo sobre los días que los informaron. Menos delitos no prueba que el patrullaje los evitó: también pueden cambiar las denuncias.')),
    caja('Móviles', Object.keys(parados).length ? el('p', { style: 'margin:0 0 10px' }, 'Días sin salir: ' + Object.entries(parados).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${ESTADOS_M[k].toLowerCase()} ${n}`).join(', ') + '.') : null,
      el('div.ancha', {}, el('table', {}, el('tr', {}, el('th', {}, 'Móvil'), el('th', {}, 'CPR'), el('th.nn', {}, 'Salió'), el('th', {}, 'Motivo más frecuente si no salió'), el('th', {}, 'Último estado')), moviles.map(x => { const m = Object.entries(x.mot).sort((a, b) => b[1] - a[1])[0]; return el('tr', {}, el('td', {}, vin('m', x.ro, roTxt(x.ro))), el('td', {}, x.cpr), el('td.nn', {}, `${x.sale} de ${x.dias}`), el('td', {}, m ? `${ESTADOS_M[m[0]]} (${m[1]})` : ''), el('td', {}, estadoM(x.ult))); })))),
    caja('Quién manejó', el('input', { type: 'search', placeholder: 'Nombre, legajo o móvil', 'aria-label': 'Buscar chofer', value: M.q, style: 'margin-bottom:10px', oninput: e => { M.q = e.target.value; cajaCh.replaceChildren(listaCh()); } }), cajaCh),
    caja('Día por día', el('div.lista', {}, per.slice(0, 150).map(p => el('button.fila', { onclick: () => detallePlanilla(p) }, el('span.f', {}, fch(p.fecha)), el('span', {}, el('b', {}, p.cpr), el('span.sub', {}, [p.recorren !== null ? `${p.recorren} de ${p.total} móviles` : '', p.efectivos !== null ? `${p.efectivos} efectivos` : '', p.km !== null ? `${mil(p.km)} km` : ''].filter(Boolean).join(', '))), p.avisos.length ? el('span.et.rev', {}, 'Revisar') : el('span')))))));
}
// resumen para la pantalla principal
async function resumenMoviles() {
  const d = $('#movhoy'); if (!d) return; let l; try { l = await traerPlanillas(); } catch { return; } if (!l.length || !d.isConnected) return; const vig = vigente(l), cs = S.u.rol === 'cpr' ? [S.u.cpr] : S.est.cprs, al = cs.filter(c => vig[c].al);
  d.replaceChildren(el('h2.s', {}, 'Móviles en recorrida'), el('button.caja.mres', { onclick: () => ir('moviles') }, al.length ? el('span.mnum', {}, al.map(c => el('span', {}, el('strong', {}, vig[c].u.recorren === null ? '?' : String(vig[c].u.recorren)), c))) : null, al.length < cs.length ? el('span.sub', {}, 'Sin planilla al día: ' + cs.filter(c => !vig[c].al).join(', ')) : null));
}
