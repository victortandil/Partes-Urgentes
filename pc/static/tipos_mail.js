// Qué mails lee este equipo. Se reconocen por el asunto, antes de bajar los adjuntos, que es lo que más demora.
// La misma lista está en casilla.py: pruebas/tipos.py controla que clasifiquen igual.
const TIPOS_M = [
  ['par', 'Partes urgentes: hechos e infracciones', 'Es la base del mapa, los hechos, las estadísticas y los avisos'],
  ['avl', 'Planillas de AVL, choferes y velocidad', 'Sin esto no hay patrullajes, kilómetros ni excesos de velocidad'],
  ['per', 'Personal, móviles y cumplimientos', 'Sin esto no hay nómina, licencias ni flota, y no se pueden controlar legajos y móviles'],
  ['rad', 'Radiogramas y circulares', 'Sin esto no se sabe qué CPR informó el cumplimiento de una orden'],
  ['ord', 'Órdenes de servicio', ''],
  ['cop', 'C.O.P.', ''],
  ['vad', 'Vademécum y D.M.P.T.', ''],
  ['age', 'Agenda: reuniones, actos y citaciones', ''],
  ['pen', 'Órdenes sin respuesta', 'Quién contestó y quién no cada orden o radiograma'],
  ['otr', 'Otros mails de los CPR', 'El asunto no dice de qué son. Puede haber algún parte entre ellos: conviene dejarlo marcado']];
const RX_TM = [['par', /\bP\.?\s?U\b|PARTE\s+URG|INFRAC|ABIGEATO|HURTO|\bROBO|ILICITO|DENUNCIA/], ['cop', /\bC\.?\s?O\.?\s?P\b/], ['ord', /ORDEN(?:ES)?\s+(?:DE\s+)?(?:SERV|SCIO)|\bO\.\s?S\b|\bO\.?\s?SCIO/], ['rad', /RADIOGRAMA|\bRAD\b|CIRCULAR|COBERTURA/], ['avl', /PLANIL|CHOFER|\bAVL\b|\bALV\b|VELOC|CONTROL DIARIO|(?:SALIDA|VIAJE)\s+(?:DE\s+)?MOVIL/], ['per', /PERSONAL|LICENCIA|CARPETA|CUMPL|MENSUAL|QUINCENAL|BIMESTRAL|LOGIST|ARMAMENT|SERVICE|MOVIL|SANCION|APERCIB|ASIST|\bJ\.?P\.?K|\bR\.?A\.?T\b|\bR\.?M\.?H\b|SUSPEN/]];
const tipoMail = a => { const q = Lector.norm(a || ''), x = RX_TM.find(([, r]) => r.test(q)); return x ? x[0] : 'otr'; }, tiposNo = () => new Set((S.est && S.est.tipos_no) || []);
function elegirTipos() {
  const no = tiposNo(), cs = TIPOS_M.map(([k, t, s]) => { const i = el('input', { type: 'checkbox', checked: !no.has(k), 'data-k': k }); return el('label.tmail', {}, i, el('span', {}, el('b', {}, t), s ? el('span.sub', {}, s) : null)); }), sel = () => cs.map(c => c.querySelector('input')), av = el('p.err', { hidden: true }, 'Marcar al menos un tipo.');
  const cl = (S.est.cas_l || []).length > 1 ? S.est.cas_l.map(b => el('label.tmail', {}, el('input', { type: 'checkbox', checked: !b.no, 'data-c': b.t }), el('span', {}, el('b', {}, b.n), el('span.sub', {}, b.c)))) : [], cno = () => cl.map(x => x.querySelector('input')).filter(i => !i.checked).map(i => i.dataset.c), av2 = el('p.err', { hidden: true }, 'Marcar al menos una casilla.');
  const todos = v => sel().forEach(i => { i.checked = v; });
  ventana('Qué mails leer', 'Vale para este equipo', [cl.length ? [el('h3', {}, 'De qué casillas'), cl, av2, el('p.sub', {}, 'La que no se marca sigue conectada, pero este equipo no la lee ni busca en ella. Al volver a marcarla retoma desde donde quedó.'), el('h3', {}, 'Qué tipos')] : null, el('div.linea', {}, el('button.btn', { type: 'button', onclick: () => todos(true) }, 'Marcar todos'), el('button.btn', { type: 'button', onclick: () => todos(false) }, 'Ninguno')), cs, av, el('p.sub', {}, 'De todos los mails se mira el asunto; los adjuntos se bajan solo de los tipos marcados. Lo ya cargado no se borra. Si después se marca otro tipo, se leen los que se habían salteado.')],
    [el('button.btn.p', { onclick: intentar(async () => { const n = sel().filter(i => !i.checked).map(i => i.dataset.k); av.hidden = n.length < TIPOS_M.length; av2.hidden = !cl.length || cno().length < cl.length; if (!av.hidden || !av2.hidden) return; const cn = cno(); await api('config/tipos', 'PUT', { no: n, ...(cl.length ? { cas: cn } : {}) }); S.est.tipos_no = n; (S.est.cas_l || []).forEach(b => { b.no = cn.includes(b.t); }); recuerdaT(); franja('ftipos', ''); $('dialog').close(); avisar(n.length || cn.length ? 'Guardado. Se lee solo lo elegido.' : 'Guardado. Se leen todos los mails.'); if (S.vista === 'ajustes') pintar(false); leerDocs(); }) }, 'Guardar')]);
}
const recuerdaT = () => { try { localStorage.setItem('eligioT', '1'); } catch { /* se vuelve a ofrecer */ } }, eligioT = () => { try { return !!localStorage.getItem('eligioT'); } catch { return false; } };
const cajaTipos = sec => { const no = tiposNo(), si = TIPOS_M.filter(([k]) => !no.has(k)); return sec('Qué mails leer', el('p', {}, no.size ? `Este equipo lee ${si.length} de ${TIPOS_M.length} tipos: ${si.map(x => x[1].split(':')[0]).join(', ')}.` : 'Este equipo lee todos los tipos de mail.'), (l => l.some(b => b.no) ? el('p', {}, `No lee: ${l.filter(b => b.no).map(b => b.n === 'Principal' || b.n === 'Otra oficina' ? b.c : b.n).join(', ')}.`) : null)(S.est.cas_l || []), el('p.sub', {}, 'Con menos tipos la carga es más rápida.'), el('button.btn', { onclick: elegirTipos }, 'Elegir qué leer')); };
if (!window.MOVIL) AL_AJUSTAR.push((sec, c) => gestiona() && c.correo.metodo === 'google' && c.correo.tiene_clave ? cajaTipos(sec) : null);
// en la primera lectura se ofrece elegir, que es cuando más tiempo ahorra
AL_ARMAR.push(() => { if (!gestiona() || eligioT()) return; const l = S.est.leyendo; if (S.est.carga || l && l[1] > 300) franja('ftipos', { t: '¿Qué mails te interesan?', sub: 'Con menos tipos la carga es más rápida', saca: recuerdaT }, el('button.btn', { onclick: elegirTipos }, 'Elegir')); });
