'use strict';
// Pedido por mail al CPR: explica lo que falta o no coincide, pide respuesta en un plazo y avisa el encuadre en el Decreto 1050/09. No envía: abre el correo con todo escrito.
// Cada falta resume el inciso con sus condiciones (texto oficial: normas.gba.gob.ar, Decreto 1050/2009, Anexo, arts. 190 a 217)
const FALTAS = {
  '196g': ['artículo 196, inciso g)', 'leve', 'cumplir con negligencia o no cumplir las obligaciones del servicio o las órdenes del superior, cuando de ello no resulta perjuicio'],
  '196d': ['artículo 196, inciso d)', 'leve', 'descuidar la conservación del uniforme, armamento, equipo u otros bienes de la Institución, sin comprometer la capacidad operativa'],
  '196f': ['artículo 196, inciso f)', 'leve', 'no controlar que se cumplan los plazos procesales de los trámites a cargo de los subalternos'],
  '193c': ['artículo 193, inciso c)', 'grave', 'incumplir órdenes del servicio, aun en forma parcial o negligente, sin que resulte perjuicio'],
  '197e': ['artículo 197, inciso e)', 'grave', 'incumplir órdenes o desatender el control del servicio asignado a un subordinado, si se afecta gravemente la prestación del servicio'],
  '197h': ['artículo 197, inciso h)', 'grave', 'no conservar o no controlar el armamento, los vehículos y los materiales, si se pierde o se compromete seriamente la capacidad operativa'],
  '207k': ['artículo 207, inciso k)', 'grave', 'no llevar en tiempo real o en la forma debida los registros de los libros de la dependencia'],
  '204b': ['artículo 204, inciso b)', 'grave', 'faltar a la verdad cuando es legalmente exigible por el ejercicio del cargo', 1],
  '205k': ['artículo 205, inciso k)', 'grave, de competencia de la Auditoría General de Asuntos Internos', 'afirmar una falsedad, o negar o callar la verdad, en declaraciones, informes o actuaciones', 1]
};
// por tema: qué se pide y qué faltas podrían corresponder; la primera viene tildada
const PIDE = {
  funciones: ['Informar en qué lugar prestó servicio cada efectivo o móvil y remitir copia del libro o de la planilla que lo acredite.', '196g', '207k', '204b', '205k'],
  licencias: ['Informar la situación de revista del efectivo en esa fecha y explicar su intervención.', '196g', '207k', '204b', '205k'],
  horarios: ['Verificar las fechas y horas en el libro de guardia y remitir el parte corregido.', '196g', '207k', '204b', '205k'],
  repetidos: ['Informar si se trata de hechos distintos o del mismo procedimiento comunicado más de una vez.', '196g', '207k', '205k'],
  textos: ['Verificar ambos relatos con las actuaciones e informar el motivo de la coincidencia.', '196g', '204b', '205k'],
  numeracion: ['Remitir los partes que faltan o informar por qué la numeración no es correlativa.', '196g', '207k'],
  datos: ['Verificar los datos con las actuaciones y remitir el parte corregido.', '196g', '207k', '205k'],
  moviles: ['Informar el estado real del móvil en esa fecha y corregir la planilla que corresponda.', '196g', '197h', '207k', '204b'],
  horas: ['Informar los turnos cumplidos y remitir la planilla de servicio del período.', '196g', '197e'],
  secuestros: ['Informar el lugar de depósito, el responsable y la autoridad judicial que interviene.', '196g', '196f', '207k'],
  ordenes: ['Contestar lo requerido e informar el motivo de la demora.', '196g', '193c'],
  cantidad: ['Remitir copia de las actas e informar el servicio en que se labraron.', '196g', '205k'],
  seguimiento: ['Informar el estado actual del trámite.', '196g', '196f'],
  planillas: ['Verificar el dato y remitir la planilla corregida.', '196g', '207k'],
  falta: ['Remitir las planillas que faltan o informar el motivo por el que no se confeccionaron.', '196g', '193c', '207k'],
  vencidos: ['Informar la renovación o el trámite iniciado, con la fecha nueva.', '196g', '196d', '197h'],
  vademecum: ['Verificar los datos señalados y remitir el vademécum corregido.', '196g'],
  parte: ['Remitir el parte ampliado con los datos que faltan.', '196g', '207k']
};
const PLAZOS = [['24', '24 horas'], ['48', '48 horas'], ['72', '72 horas'], ['120', '5 días']];
function textoPedido(c, l, plazo, fs, prev) {
  const grupos = [...new Set(l.map(x => x.t))], r = [`Señor Jefe ${c === PROPIA ? 'de ' + LA_PROPIA : 'del C.P.R. ' + (PARTIDO_G[c] || c)}:`, '', `En el control de los partes urgentes, planillas y cumplimientos que esa dependencia remite a esta ${PERFIL.propia} ${l.length === 1 ? 'surgió el siguiente punto' : 'surgieron los siguientes puntos'}, que es necesario aclarar para que la información elevada sea completa y confiable.`]; let n = 0;
  if (prev) r[2] = `El ${fch(iso(new Date(prev.env)))} esta ${PERFIL.propia} le solicitó por mail la información que se detalla, con un plazo de ${prev.h < 100 ? prev.h + ' horas' : prev.h / 24 + ' días'}. A la fecha no se recibió respuesta, por lo que se reitera el pedido.`;
  for (const t of grupos) { r.push(''); for (const x of l.filter(y => y.t === t)) r.push(`${++n}. ${x.tit}${/[.?]$/.test(x.tit) ? '' : '.'}${x.tx ? ' ' + x.tx : ''}`); r.push(`Se solicita: ${(PIDE[t] || PIDE.planillas)[0]}`); }
  r.push('', `La respuesta deberá remitirse dentro de ${/días/.test(plazo) ? 'los' : 'las'} ${plazo} de recibido este mail, contestando sobre el mismo. Si algún dato señalado es correcto, se solicita indicarlo y adjuntar la constancia. Si no fuera posible cumplir en ese plazo, informar el motivo y la fecha estimada.`);
  if (fs.length) { const a = fs.filter(f => !FALTAS[f][3]), b = fs.filter(f => FALTAS[f][3]), it = f => `- ${FALTAS[f][0].replace(/^a/, 'A')} (falta ${FALTAS[f][1]}): ${FALTAS[f][2]}.`; if (a.length) r.push('', `Se hace saber que, de no actualizarse la información o no darse respuesta en el plazo indicado, el incumplimiento podrá encuadrarse, según las circunstancias del caso, en ${a.length === 1 ? 'la siguiente falta administrativa' : 'las siguientes faltas administrativas'} del Decreto 1.050/09, reglamentario de la Ley 13.982:`, ...a.map(it)); if (b.length) r.push('', `Si de la verificación surgiera que se informaron datos que no son verdaderos, la conducta podrá encuadrarse en:`, ...b.map(it)); r.push('', 'Este pedido no constituye una imputación: las diferencias pueden deberse a errores de carga. En todo caso queda a salvo el derecho a formular descargo (artículo 217).'); }
  r.push('', PERFIL.titulo); return r.join('\n');
}
async function pedirDatos(c, l, asunto, prev) { // l: [{t, tit, tx, a}] donde a es la alerta, si la hay
  const R = await traerRecursos(), fuera = new Set(), para = el('input', { type: 'email', value: R.direcciones[c] || '', placeholder: 'mail de la dependencia', 'aria-label': 'Para' }), asu = el('input', { value: asunto || `Solicitud de información, C.P.R. ${PARTIDO_G[c] || c}`, 'aria-label': 'Asunto' }), pl = el('select', { 'aria-label': 'Plazo' }, opciones(PLAZOS, '48')), txt = el('textarea', { rows: 16, 'aria-label': 'Mensaje' }), sirven = [...new Set((prev ? ['193c'] : []).concat(l.flatMap(x => (PIDE[x.t] || PIDE.planillas).slice(1))))].sort((a, b) => Object.keys(FALTAS).indexOf(a) - Object.keys(FALTAS).indexOf(b)), usa = new Set(['196g']), elegidos = () => l.filter((x, i) => !fuera.has(i)); let tocado = false;
  const armar = () => { txt.value = textoPedido(c, elegidos(), PLAZOS.find(p => p[0] === pl.value)[1], sirven.filter(f => usa.has(f)), prev); tocado = false; }, cambia = f => e => { if (tocado && !confirm('Se vuelve a armar el mensaje y se pierde lo que se escribió a mano. ¿Seguir?')) { if (e.target.type === 'checkbox') e.target.checked = !e.target.checked; return; } f(e.target); armar(); }; pl.addEventListener('change', cambia(() => { })); txt.addEventListener('input', () => { tocado = true; }); armar();
  const anotar = async () => { await anotarPedido(c, elegidos(), asu.value, pl.value, prev ? (prev.r || 0) + 1 : 0); if (prev) { const y = (await api('fichas'))[prev.k]; if (y) await api('fichas', 'PUT', { clave: prev.k, datos: { ...y, campo: JSON.stringify({ ...leeJ(y), baja: 1 }) } }); } const d = fch(iso(new Date())); for (const x of elegidos()) if (x.a && x.a.id) { const f = x.a.f_ || {}, nota = [`Pedido por mail el ${d}, plazo ${PLAZOS.find(p => p[0] === pl.value)[1]}.`, (f.nota || '').replace(/^Pedido por mail el [^.]+\.\s*/, '')].filter(Boolean).join(' ').slice(0, 900); await api('fichas', 'PUT', { clave: x.a.id, datos: { campo: f.campo || '', nota, telefono: '', lat: null, lon: null } }); } CTL = null; };
  ventana('Pedir por mail', nomDep(c), [el('div', { style: 'display:grid;gap:14px' }, el('label.c', {}, 'Para', para), R.direcciones[c] ? null : el('p.sub', { style: 'margin:0' }, 'No hay una dirección de esa dependencia en los mails leídos.'), el('label.c', {}, 'Asunto', asu), el('label.c', {}, 'Plazo para responder', pl),
    l.length > 1 ? el('details', { open: l.length < 6 }, el('summary', {}, `Puntos incluidos (${l.length})`), l.map((x, i) => el('label.k', {}, el('input', { type: 'checkbox', checked: true, onchange: cambia(t => { t.checked ? fuera.delete(i) : fuera.add(i); }) }), x.tit))) : null,
    el('div', {}, el('b', {}, 'Faltas del Decreto 1.050/09 que se mencionan'), sirven.map(f => el('label.k', {}, el('input', { type: 'checkbox', checked: usa.has(f), 'data-f': f, onchange: cambia(t => { t.checked ? usa.add(f) : usa.delete(f); }) }), el('span', {}, `Art. ${f.slice(0, 3)} ${f[3]}), ${FALTAS[f][1].split(',')[0]}`, el('span.sub', { style: 'display:block' }, FALTAS[f][2].replace(/^./, y => y.toUpperCase()) + (FALTAS[f][3] ? '. Conviene mencionarla solo si hay indicios de que el dato es falso' : ''))))), el('a.vin', { href: LEYES['D1050/09'][1], target: '_blank', rel: 'noopener noreferrer' }, 'Leer el decreto')),
    el('label.c', {}, 'Mensaje', txt), el('p.sub', { style: 'margin:0' }, 'La app no lo envía: abre el correo con todo escrito para revisarlo y tocar Enviar. El encuadre es orientativo; lo define la autoridad que aplica la sanción.'))],
    [el('button.btn.p', { onclick: intentar(async () => { const p = para.value.trim(); if (!/^[^\s@,;?&]+@[^\s@,;?&]+\.[a-z]{2,}$/i.test(p)) throw new Error('Revisar la dirección de mail.'); if (!elegidos().length) throw new Error('No hay ningún punto elegido.'); await mailA(p, asu.value, txt.value); await anotar(); }) }, 'Abrir en el correo'), el('button.btn', { onclick: intentar(async () => { await navigator.clipboard.writeText(txt.value); avisar('Copiado.'); }) }, 'Copiar'), el('button.btn', { onclick: intentar(() => sacarPdf(asu.value, nomDep(c), bloquesTexto(txt.value))) }, 'PDF')]).querySelector('.db').scrollTop = 0;
}
const deAlerta = a => ({ t: a.t, tit: a.tit, tx: a.tx || '', a }), botonPedir = (c, l, asunto, t) => c && c !== PROPIA && l.length ? el('button.btn', { onclick: intentar(() => pedirDatos(c, typeof l === 'function' ? l() : l, asunto)) }, t || 'Pedir por mail') : null;
// días sin planilla de móviles: cuenta desde el primero que mandó dentro del último mes, hasta ayer
function faltaPlanilla(c, PL) {
  const hoy = new Date(), con = new Set(PL.filter(p => p.cpr === c).map(p => p.fecha)), u = [...con].sort().pop(); if (!u) return [{ t: 'falta', tit: 'No se recibió ninguna planilla diaria de móviles y choferes', tx: 'No hay ninguna en la casilla de esta Sub Coordinación.' }];
  const ini = [iso(mas(hoy, -30)), [...con].sort()[0]].sort()[1], f = []; for (let i = 30; i > 0; i--) { const d = iso(mas(hoy, -i)); if (d > ini && !con.has(d)) f.push(d); } if (!f.length) return [];
  return [{ t: 'falta', tit: `Falta${f.length > 1 ? 'n' : ''} ${f.length} ${f.length === 1 ? 'planilla diaria' : 'planillas diarias'} de móviles y choferes de los últimos 30 días`, tx: `Fechas: ${f.map(x => fch(x).slice(0, 5)).join(', ')}. La última recibida es del ${fch(u)}.` }];
}
// lo que le falta o no le cierra a un parte
function puntosParte(h) {
  const f = FALTA_R.filter(x => x[1](h)).map(x => x[0].replace(/^Sin /, '')), al = CTL ? CTL.l.filter(a => a.cpr === h.cpr && !(a.f_ && a.f_.campo === 'verificado') && a.refs.some(r => r[0] === 'h' && r[1] === h.id)) : [];
  const av = h.avisos.filter(a => AV_CPR.test(a)); return [av.length ? { t: 'datos', tit: `${pu(h)} del ${fch(h.fecha)}, ${h.tipo.toLowerCase()}`, tx: av.map(a => a.replace(/\.$/, '')).join('. ') + '.' } : null, f.length ? { t: 'parte', tit: `${pu(h)} del ${fch(h.fecha)}, ${h.tipo.toLowerCase()}`, tx: `No figura: ${f.join(', ')}.` } : null, contrav(h) && puntosEnc(h).some(p => !p.dud) ? { t: 'parte', tit: `${pu(h)} del ${fch(h.fecha)}, encuadre legal`, tx: puntosEnc(h).filter(p => !p.dud).map(p => p.t + (p.porque ? ` Motivo: ${p.porque}.` : '')).join(' ') + ' Verificar y, si corresponde, rectificar.' } : null, contrav(h) && delFirme(h).length ? { t: 'parte', tit: `${pu(h)} del ${fch(h.fecha)}, posible delito`, tx: `Del relato puede surgir: ${delFirme(h).map(x => `${x.r.n.toLowerCase()} (${nomArtP(x.r.a)})`).join(', ')}. Informar si se dio intervención a la fiscalía de turno.` } : null, contrav(h) && firmesQ(h).length ? { t: 'parte', tit: `${pu(h)} del ${fch(h.fecha)}, datos del parte`, tx: firmesQ(h).map(p => p.t).join(' ') + ' Verificar y, si corresponde, rectificar.' } : null, ...al.map(deAlerta)].filter(Boolean);
}
// varias alertas juntas: un mail por dependencia
function pedirVarios(l) {
  const cs = [...new Set(l.map(a => a.cpr))].filter(c => c && c !== PROPIA), de = c => l.filter(a => a.cpr === c).map(deAlerta); if (!cs.length) return null; if (cs.length === 1) return botonPedir(cs[0], de(cs[0]));
  return el('button.btn', { onclick: () => ventana('Pedir por mail', 'Un mail por dependencia, con lo que se ve en la lista', el('div.masop', {}, cs.map(c => el('button', { onclick: intentar(() => pedirDatos(c, de(c))) }, nomDep(c), el('span.num', {}, String(de(c).length)))))) }, 'Pedir por mail');
}
