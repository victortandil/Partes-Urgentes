'use strict';
// Avisos de partes urgentes: cada delito que llega, y los graves con sonido fuerte cada cinco minutos hasta que alguien los vea o los cancele.
// Quién avisa: en la PC, el programa que queda junto al reloj; en el celular, Android. Acá están la configuración y lo que se ve en la pantalla.
let AVPU = null, AVPU_T = 0;
async function traerAvisos() { if (!S.u || !gestiona()) return null; try { AVPU = await api('avisos'); } catch { return null; } pintarAvisos(); return AVPU; }
const vistoPU = async id => { if (AVPU) AVPU.pend = AVPU.pend.filter(p => p.id !== id); pintarAvisos(); try { await api('avisos/visto', 'POST', { id }); } catch (e) { anotarFalla(e, 'avisos'); } };
function pintarAvisos() { // el más nuevo de los graves sin ver, arriba de todo
  if (!$('#marco')) return; const g = AVPU ? AVPU.pend.filter(p => p.grave.length) : [], p = g[0]; if (!p) return franja('fpu', '');
  franja('fpu', { t: p.titulo + (g.length > 1 ? ` (y ${g.length - 1} más)` : ''), sub: p.texto, tipo: 'mal', saca: intentar(async () => { await vistoPU(p.id); avisar('Aviso cancelado.'); }) }, el('button.btn', { onclick: () => abrirPU(p.id) }, 'Ver'), el('button.btn', { onclick: intentar(async () => { await vistoPU(p.id); avisar('Aviso cancelado.'); }) }, 'Cancelar aviso'));
}
async function abrirPU(id) { id = +id; vistoPU(id); if (!S.hechos.some(h => h.id === id)) await refrescar(true); if (S.hechos.some(h => h.id === id)) return ficha(id); avisar('Ese parte ya no está cargado.'); }
const fichaSinAviso = ficha;
ficha = async function (id) { if (AVPU && AVPU.pend.some(p => p.id === id)) vistoPU(id); return fichaSinAviso(id); };
// los comunes se dan por vistos al mirar la lista de hechos
function repasoPU() { if (document.hidden || !S.u) return; if (AVPU && S.vista === 'hechos') for (const p of AVPU.pend.filter(x => !x.grave.length)) vistoPU(p.id); traerAvisos(); }
setInterval(repasoPU, 20000);
const enlacePU = () => { const m = /^#pu=(\d{1,18})$/.exec(location.hash); if (m && S.u && $('#marco')) { history.replaceState(null, '', location.pathname); abrirPU(m[1]).catch(e => avisar(e.message)); } };
addEventListener('hashchange', enlacePU);
AL_ARMAR.push(() => { pintarAvisos(); if (Date.now() - AVPU_T > 15000) { AVPU_T = Date.now(); setTimeout(traerAvisos, 300); } setTimeout(enlacePU, 200); });
function cajaAvisosPU(sec) {
  const c = el('div', {}, el('p.sub', {}, 'Cargando...')), movil = !!window.API_PROPIA; api('avisos').then(a => {
    const f = a.conf, guarda = async () => { await api('avisos', 'PUT', f); avisar('Guardado.'); pinta(); }, tilde = (t, si, pon) => el('label.k', {}, el('input', { type: 'checkbox', checked: si, onchange: intentar(async e => { pon(e.target.checked); await guarda(); }) }), t);
    const prueba = (t, grave) => el('button.btn', { onclick: intentar(async () => { const r = await api('avisos/probar', 'POST', { grave }); avisar(r.icono === false ? 'En este equipo solo se ve el aviso dentro de la app.' : movil ? 'Tiene que aparecer una notificación. Si no aparece, revisar el permiso de notificaciones.' : 'Tiene que aparecer junto al reloj. Si no se escucha, revisar el volumen de la PC.', 7000); }) }, t);
    const pinta = () => c.replaceChildren(tilde('Avisar cuando llega un parte de un delito', f.delitos, v => { f.delitos = v; }), el('p.sub', { style: 'margin:2px 0 12px' }, 'Una notificación por parte. Se va al tocarla o al ver el parte.'),
      tilde('Aviso fuerte para los graves', f.graves, v => { f.graves = v; }), el('p.sub', { style: 'margin:2px 0 8px' }, 'Suena como una alarma y se repite cada 5 minutos hasta que se vea el parte o se cancele.'),
      f.graves ? el('div', { style: 'margin:0 0 12px 12px' }, a.motivos.map(([k, n]) => tilde(n, !f.no.includes(k), v => { f.no = v ? f.no.filter(x => x !== k) : [...f.no, k]; }))) : null,
      el('div.linea', { style: 'flex-wrap:wrap' }, prueba('Probar aviso', false), prueba('Probar aviso fuerte', true)),
      el('p.sub', { style: 'margin-top:12px' }, `La app reconoce los graves por el texto del parte: si está mal redactado puede no darse cuenta, o avisar de más. ${movil ? 'El aviso llega cuando la app lee la casilla, así que conviene leer cada 5 minutos. Salir de la app corta los avisos.' : 'El aviso llega cuando el programa lee la casilla. La PC tiene que estar prendida, con el programa junto al reloj y el volumen alto.'} Cada equipo avisa por su cuenta: cancelarlo en uno no lo cancela en los otros.`)); pinta();
  }).catch(e => c.replaceChildren(el('p.sub', {}, e.message))); return sec('Avisos de partes urgentes', c);
}
