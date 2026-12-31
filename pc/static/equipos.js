// Quién entra a las casillas: los equipos con la clave, cuáles tienen la app abierta y qué casillas lee cada uno.
// Lo lleva el lector de Google de cada casilla; un equipo solo figura si entró después de actualizar el lector.
function juntaEquipos(R) { // el mismo equipo figura en cada casilla que lee
  const m = new Map(); let sin = 0, mal = 0; for (const q of R.r) { sin = Math.max(sin, q.sin ? q.sin + Date.now() - q.h : 0); mal = Math.max(mal, q.mal ? q.mal + Date.now() - q.h : 0); for (const e of q.l) { const x = { ...e, hace: q.h - e.u, desde: e.p + Date.now() - q.h }, y = m.get(e.id); m.set(e.id, y ? { ...(x.hace < y.hace ? x : y), c: [...new Set([...y.c, ...x.c])], desde: Math.min(y.desde, x.desde) } : x); } }
  const l = [...m.values()].map(e => ({ ...e, yo: e.id === R.yo, k: e.id === R.yo || e.a && e.hace < 8 * 6e4 ? 'on' : e.hace < 40 * 6e4 ? 'fon' : 'off' })), o = { on: 0, fon: 1, off: 2 }; return { l: l.sort((a, b) => o[a.k] - o[b.k] || a.hace - b.hace), sin, mal };
}
const EST_EQ = { on: 'App abierta', fon: 'En segundo plano', off: 'Cerrada' };
const haceEq = ms => { const m = Math.round(ms / 6e4); return m < 2 ? 'recién' : m < 60 ? `hace ${m} minutos` : m < 1440 ? `hace ${cuant(Math.round(m / 60), 'hora', 'horas')}` : `hace ${cuant(Math.round(m / 1440), 'día', 'días')}`; };
const vistosEq = v => { try { if (v) localStorage.setItem('eqv', JSON.stringify(v)); return JSON.parse(localStorage.getItem('eqv')); } catch { return null; } };
async function verEquipos() {
  const c = el('div', {}, el('p.sub', {}, 'Consultando las casillas...')); ventana('Equipos con acceso', 'Quién entra a las casillas con la app', c, []); let R; try { R = await api('equipos'); } catch (e) { c.replaceChildren(el('p.err', {}, e.message)); return; } if (!c.isConnected) return;
  const { l, sin, mal } = juntaEquipos(R), n = k => l.filter(e => e.k === k).length, ab = n('on'), nomI = el('input', { value: R.n, maxlength: 60, 'aria-label': 'Nombre de este equipo' }), viejo = Date.now() - 7 * 864e5; vistosEq(l.map(e => e.id));
  const fila = e => el('div.rfila.equ', {}, el('span', {}, el('b', {}, `${e.n || 'Sin nombre'}${e.yo ? ' (este equipo)' : ''}`), el('span.sub', {}, `${e.t === 'cel' ? 'Celular' : 'PC'}, versión ${e.v || 'sin dato'}. ${e.yo ? 'En uso' : 'Entró ' + haceEq(e.hace)}. Visto por primera vez el ${fch(iso(new Date(e.desde)))}`), el('span.sub', {}, `${e.c.length === 1 ? 'Casilla' : 'Casillas'}: ${e.c.join(', ') || 'sin dato'}`)), el('span.et' + (e.k === 'on' ? '.eon' : ''), {}, EST_EQ[e.k]));
  c.replaceChildren(...[R.r.length ? el('div.kpis.keq', {}, [['on', 'App abierta'], ['fon', 'En segundo plano'], ['off', 'Cerradas']].map(([k, t]) => el('div.kpi', {}, el('strong', {}, String(n(k))), el('span', {}, t)))) : null,
    R.viejos.length ? el('div.ojo', {}, el('b', {}, R.r.length ? 'Falta actualizar el lector de una casilla' : 'Hay que actualizar el lector de Google'), el('p', { style: 'margin:6px 0' }, `La lista la lleva el lector de cada casilla. Todavía tiene${R.viejos.length > 1 ? 'n' : ''} el código anterior: ${R.viejos.join(', ')}.`), el('p', { style: 'margin:0 0 10px' }, 'Se hace una vez por casilla, desde la PC o desde un celular, con la cuenta de esa casilla. El código es el mismo para todas: en las demás alcanza con pegarlo y crear la versión nueva. La lectura sigue funcionando igual mientras tanto.'), el('button.btn', { onclick: intentar(() => { $('dialog').close(); return codigoNuevoEq(); }) }, 'Actualizar el lector')) : null,
    R.fallas.length ? el('p.err', {}, `No se pudo consultar: ${R.fallas.join(', ')}.`) : null, l.length ? el('div', {}, l.map(fila)) : null,
    sin > viejo ? el('div.ojo', {}, el('b', {}, 'Entró un equipo sin identificar'), el('p', { style: 'margin:6px 0 0' }, `La última vez, ${haceEq(Date.now() - sin)}. Tiene la clave, pero la app es de una versión anterior a la 1.49.0. Al actualizarla va a figurar con su nombre.`)) : null,
    mal > viejo ? el('div.ojo', {}, el('b', {}, 'Hubo un intento con otra clave'), el('p', { style: 'margin:6px 0 0' }, `La última vez, ${haceEq(Date.now() - mal)}. No pudo leer nada. Puede ser un celular vinculado antes de un cambio de clave.`)) : null,
    el('h3', {}, 'Nombre de este equipo'), el('div.linea', {}, nomI, el('button.btn', { onclick: intentar(async () => { await api('equipos', 'PUT', { n: nomI.value }); avisar('Guardado.'); verEquipos(); }) }, 'Guardar')),
    el('p.sub', { style: 'margin-top:14px' }, 'El nombre lo pone cada equipo: conviene usar el de la persona y su oficina. La lista muestra equipos, no personas: no dice quién tiene el celular en la mano.'), el('p.sub', {}, 'Para sacarle el acceso a uno hay que cambiar la clave, desde la PC: Ajustes, Celulares, "Se perdió un celular". Después se vuelven a vincular los demás. Todos los equipos vinculados pueden ver esta lista.')].filter(Boolean));
}
// en la PC es el asistente de la casilla; en el celular, su propia pantalla
const codigoNuevoEq = async () => window.MOVIL ? actualizarLector() : asistente(await api('config'), false, true);
EXTRA_MAS.unshift(['Equipos con acceso', 'Quién tiene la app abierta y qué casillas lee', 'M4 5h12v9H4zM8 18h4M10 14v4M18 9h3v10h-5v-3', () => verEquipos()]);
// avisa cuando aparece un equipo que antes no estaba
async function vigilarEquipos() {
  if (!S.u || !gestiona() || !S.est.correo_listo || document.hidden) return; let R; try { R = await api('equipos'); } catch { return; } const { l } = juntaEquipos(R), ya = vistosEq(); if (!l.length) return; if (!ya) { vistosEq(l.map(e => e.id)); return; }
  const nv = l.filter(e => !e.yo && !ya.includes(e.id)); if (nv.length) franja('feq', { t: nv.length === 1 ? 'Un equipo nuevo tiene acceso' : `${nv.length} equipos nuevos tienen acceso`, sub: nv.map(e => e.n || 'Sin nombre').join(', '), saca: () => vistosEq([...ya, ...nv.map(e => e.id)]) }, el('button.btn', { onclick: () => { franja('feq', ''); verEquipos(); } }, 'Ver'));
}
setTimeout(vigilarEquipos, 45000); setInterval(vigilarEquipos, 6e5);
