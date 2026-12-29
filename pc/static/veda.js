'use strict';
// Veda de camiones: qué restricciones hay cargadas, si alguna rige ahora y a quiénes no alcanza.
// La Provincia fija la suya por resolución. En rutas nacionales no hay un calendario permanente: se dicta para cada fecha.
Object.assign(TRAZOS, { veda: 'M3 7h9v9H3zM12 10h4l3 3v3h-7M7 18.500a1.500 1.500 0 1 0 0-.1M16 18.500a1.500 1.500 0 1 0 0-.1M4 4l16 17' });
const Veda = (() => {
  const RP = ['Autopista Buenos Aires a La Plata', 'Autovía 2, del km 40,5 al 400 (Camet)', 'RP 11, de Pipinas a Chapadmalal (km 537)', 'RP 36, de La Plata (rotonda RP 10) a Pipinas', 'RP 56, de General Conesa a General Madariaga', 'RP 63, de Dolores a Esquina de Crotto', 'RP 74, de Maipú a Pinamar. No alcanza al tramo de Tandil, Ayacucho y Benito Juárez'], N = 'Resolución 85/2026, Ministerio de Transporte de la Provincia', F = 'https://www.fadeeac.org.ar/restricciones-a-la-circulacion/';
  const p = (ini, fin, s) => ({ ini, fin, s, r: RP, n: N, f: F, zona: false, peso: 'Camiones de más de 7 toneladas de porte bruto' });
  const FIJAS = [p('2026-12-24T06:00', '2026-12-24T14:00', 'hacia la Costa'), p('2026-12-27T14:00', '2026-12-27T23:59', 'hacia Buenos Aires'), p('2026-12-31T06:00', '2026-12-31T14:00', 'hacia la Costa'), p('2027-01-01T06:00', '2027-01-01T14:00', 'hacia la Costa'), p('2027-01-03T14:00', '2027-01-03T23:59', 'hacia Buenos Aires')], HASTA = '2027-01-03';
  const EXC = ['Animales vivos: el camión de hacienda puede circular', 'Leche cruda, sus derivados y sus envases', 'Frutas y verduras, y pescado congelado', 'Combustible, gas envasado y gas natural comprimido', 'Medicinas y gases para centros de salud', 'Sebo, huesos y cueros', 'Residuos hacia su destino final', 'Emergencias, grúas y auxilio', 'Prensa y móviles de medios', 'Los que cumplen una orden judicial'];
  const min = (d = new Date()) => `${iso(d)}T${d.toTimeString().slice(0, 5)}`, propias = () => [...(typeof DOCS !== 'undefined' && DOCS ? DOCS.values() : [])].filter(x => x.t === 'VEDA' && !x.borrada).map(x => ({ ...x, propia: 1 }));
  const todas = () => [...FIJAS, ...propias()].sort((a, b) => a.ini < b.ini ? -1 : 1);
  function estado(d = new Date(), l = todas()) { // la que importa ahora: primero las que rigen, y entre ellas las de la zona
    const t = min(d), hoy = iso(d), lim = iso(mas(d, 3)), en = l.filter(v => v.ini <= t && t <= v.fin), luego = l.filter(v => v.ini > t && v.ini.slice(0, 10) <= lim), pri = q => q.find(v => v.zona) || q[0];
    if (en.length) return { e: 'ahora', v: pri(en) }; if (!luego.length) return null; const f = luego[0].ini.slice(0, 10), v = pri(luego.filter(x => x.ini.slice(0, 10) === f)); return { e: f === hoy ? 'hoy' : f === iso(mas(d, 1)) ? 'manana' : 'prox', v };
  }
  const hs = v => `${v.ini.slice(11)} a ${v.fin.slice(11)}`, dias = v => v.ini.slice(0, 10) === v.fin.slice(0, 10) ? '' : ` del ${fch(v.fin.slice(0, 10))}`;
  const cuando = v => `${dia(v.ini.slice(0, 10)).toLocaleDateString('es-AR', { weekday: 'long' }).replace(/^./, x => x.toUpperCase())} ${fch(v.ini.slice(0, 10)).slice(0, 5)}, de ${hs(v)}${dias(v)}`;
  return { todas, estado, cuando, hs, EXC, HASTA, min };
})();
function franjaVeda(compacta) { // el indicador: solo aparece si rige una o falta poco
  const x = regla(Veda.estado); if (!x) return null; const { e, v } = x, tit = e === 'ahora' ? `Hay veda de camiones hasta las ${v.fin.slice(11)}` : e === 'hoy' ? `Hoy hay veda de camiones, de ${Veda.hs(v)}` : e === 'manana' ? `Mañana hay veda de camiones, de ${Veda.hs(v)}` : `Veda de camiones: ${primM(Veda.cuando(v))}`;
  const sub = `${v.zona ? listaY(v.r) + (v.s ? ', ' + v.s : '') + '.' : `Sentido ${v.s}: Autovía 2 y rutas provinciales 11, 36, 56, 63 y 74. No alcanza a rutas de ${typeof ES_COORD !== 'undefined' && ES_COORD ? 'la Coordinación' : 'nuestra zona'}.`}${compacta ? '' : ' No rige para camiones con hacienda.'}`;
  return el(`button.vedaf${e === 'ahora' ? '.on' : ''}${v.zona ? '.zona' : ''}`, { type: 'button', onclick: () => verVedas() }, ico('veda'), el('span', {}, el('b', {}, tit), el('span.sub', {}, sub)), el('span', { 'aria-hidden': 'true' }, '›'));
}
async function noticiasVeda() { // por si salió una que todavía no está cargada
  const r = await api('web', 'POST', { u: `https://news.google.com/rss/search?q=${encodeURIComponent('restricción circulación camiones rutas provincia de Buenos Aires when:10d')}&hl=es-419&gl=AR&ceid=AR:es-419` }), x = new DOMParser().parseFromString(decodW(r), 'text/xml'), g = (i, t) => (i.querySelector(t) || {}).textContent || '';
  return [...x.querySelectorAll('item')].map(i => ({ t: g(i, 'title'), u: g(i, 'link'), f: new Date(g(i, 'pubDate')) })).filter(n => /^https:/.test(n.u) && /CAMION|CARGA|TRANSITO PESADO/.test(mayus(n.t)) && /RESTR|VEDA|PROHIB|LIMIT/.test(mayus(n.t))).sort((a, b) => b.f - a.f).slice(0, 6);
}
function verVedas() {
  const hoy = iso(new Date()), l = Veda.todas().filter(v => v.fin.slice(0, 10) >= hoy), x = Veda.estado(), not = el('div', {}, el('p.sub', {}, 'Buscando noticias...')), fila = v => renglon(Veda.cuando(v), `${v.zona ? listaY(v.r) : 'Autovía 2 y rutas a la Costa'}${v.s ? ', sentido ' + v.s : ''}. ${v.n}`, v.zona ? el('span.et.norma.rev', {}, 'En la zona') : null, () => verVeda(v));
  ventana('Veda de camiones', x && x.e === 'ahora' ? 'Rige en este momento' : l.length ? 'Próximas fechas' : 'Sin fechas cargadas', [l.length ? el('div', {}, l.map(fila)) : null,
    hoy > iso(mas(dia(Veda.HASTA), -4)) ? el('div.ojo', {}, `El calendario de la Provincia que trae la app llega hasta el ${fch(Veda.HASTA)}. Las que se dicten después hay que cargarlas acá o esperar la actualización.`) : null,
    el('h3', {}, 'A quiénes no alcanza la de la Provincia'), el('ul.gdoc', {}, ['Camiones de 7 toneladas o menos de porte bruto', ...Veda.EXC].map(t => el('li', {}, ico('bien'), el('span', {}, t)))),
    el('h3', {}, 'Rutas nacionales'), el('p', {}, 'No hay un calendario fijo: la Agencia Nacional de Seguridad Vial dicta cada restricción, para camiones de más de 3.500 kilos. Para las fiestas de 2026 no dictó ninguna, según lo publicado.'),
    el('h3', {}, 'Noticias de los últimos días'), not, enlaceV('Restricciones vigentes', 'Federación de transporte de cargas', 'https://www.fadeeac.org.ar/restricciones-a-la-circulacion/')], [gestiona() ? el('button.btn.p', { onclick: () => cargarVeda() }, 'Cargar una veda') : null, el('button.btn', { onclick: () => verTema('veda') }, 'Qué norma citar')].filter(Boolean));
  noticiasVeda().then(n => not.replaceChildren(...(n.length ? n.map(y => enlaceV(y.t, fch(iso(y.f)), y.u)) : [el('p.sub', {}, 'No se encontraron noticias.')]))).catch(() => not.replaceChildren(el('p.sub', {}, 'Sin conexión para buscar noticias.')));
}
function verVeda(v) {
  ventana('Veda de camiones', Veda.cuando(v), [v.zona ? null : el('p', {}, 'No alcanza a rutas de la zona. Sirve para avisar a los transportistas que van hacia la Costa.'), el('h3', {}, 'Rutas y tramos'), el('ul', {}, v.r.map(t => el('li', {}, t))), v.s ? el('p', {}, `Sentido: ${v.s}.`) : null, el('p', {}, `${v.peso || 'Camiones'}. ${v.n}.`), v.f ? enlaceV('Fuente', 'Detalle publicado', v.f) : null],
    [v.propia && gestiona() ? el('button.btn', { onclick: intentar(async () => { await guardaD(v.k, { t: 'VEDA', borrada: 1 }); $('dialog').close(); avisar('Borrada.'); if (S.vista === 'inicio') pintar(false); }) }, 'Borrar') : null].filter(Boolean));
}
function cargarVeda() {
  const i = (n, t, a = {}) => [n, el('input', { type: t, ...a })], c = { ruta: el('input', { placeholder: 'RN 226, del km 100 al 180' }), f: el('input', { type: 'date', value: iso(new Date()) }), a: el('input', { type: 'time', value: '06:00' }), b: el('input', { type: 'time', value: '14:00' }), s: el('input', { placeholder: 'Ambos sentidos' }), n: el('input', { placeholder: 'Disposición ANSV 000/2027' }), z: el('input', { type: 'checkbox', checked: true, style: 'width:20px;height:20px;flex:none;margin:0' }) }, L = (t, x) => el('label.c', {}, t, x);
  ventana('Cargar una veda', 'Queda en los datos compartidos de este equipo', [L('Ruta y tramo', c.ruta), L('Día', c.f), L('Desde', c.a), L('Hasta', c.b), L('Sentido', c.s), L('Norma que la dispone', c.n), el('label', { style: 'display:flex;gap:10px;align-items:center;min-height:44px' }, c.z, 'Alcanza a rutas de la zona')], [el('button.btn.p', { onclick: intentar(async () => {
    if (!c.ruta.value.trim() || !c.f.value || !c.a.value || !c.b.value) throw new Error('Faltan la ruta, el día o el horario.'); if (c.b.value <= c.a.value) throw new Error('La hora de fin tiene que ser posterior a la de inicio. Si pasa la medianoche, cargar una por día.');
    await traerDocs(); await guardaD('VEDA|' + Date.now(), { t: 'VEDA', ini: `${c.f.value}T${c.a.value}`, fin: `${c.f.value}T${c.b.value}`, r: [c.ruta.value.trim()], s: c.s.value.trim(), n: c.n.value.trim() || 'Norma sin cargar', zona: c.z.checked }); $('dialog').close(); avisar('Veda cargada.'); if (S.vista === 'inicio') pintar(false); }) }, 'Guardar')]);
}
{ const antes = verInicio; verInicio = function (e) {
  antes(e); const pon = () => regla(() => { const g = $('#agehoy'), y = $('#vista .vedaf'), f = franjaVeda(); if (y) y.remove(); if (g && f) g.before(f); }); pon(); if (gestiona()) traerDocs().then(() => S.vista === 'inicio' && pon()).catch(() => {}); };
}
EXTRA_MAS.push(['Veda de camiones', 'Fechas, rutas y exceptuados', TRAZOS.veda, () => verVedas()]);
