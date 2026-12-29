'use strict';
// Consulta de la carta de porte a ARCA por mensaje de texto. La app escribe el mensaje; lo envía la persona desde su aplicación de mensajes.
// Formatos publicados por ARCA para el 2347: "CPE" y el CTG de 12 dígitos o la patente (consultas frecuentes, 14/1/2025), y "PATENTE" y el dominio (presentación de 2021).
const SMS_ARCA = '2347', WEB_CPE = 'https://servicioscf.afip.gob.ar/publico/consultas-web-cpe-app/inicio.aspx', WEB_PLANTAS = 'https://servicioscf.afip.gob.ar/Registros/sisa-plantas/default.aspx';
const Sms = (() => {
  const limpio = s => mayus(s || '').replace(/[^A-Z0-9]/g, ''), PAT = /^(?:[A-Z]{2}\d{3}[A-Z]{2}|[A-Z]{3}\d{3}|[A-Z]\d{3}[A-Z]{3}|\d{3}[A-Z]{3})$/;
  const leer = s => { const x = limpio(s); return /^\d{12}$/.test(x) ? { t: 'ctg', x } : PAT.test(x) ? { t: 'pat', x } : null; };
  const formatos = s => { const y = leer(s); return !y ? [] : y.t === 'ctg' ? ['CPE ' + y.x] : ['CPE ' + y.x, 'PATENTE ' + y.x]; };
  const enlace = m => window.MOVIL ? `smsto:${SMS_ARCA}?body=${encodeURIComponent(m)}` : `sms:${SMS_ARCA}${/iPhone|iPad/.test(navigator.userAgent) ? '?&' : '?'}body=${encodeURIComponent(m)}`;
  let CHIP = null; // solo donde se puede mandar un mensaje: celular con chip, o computadora con chip propio
  const puede = async () => { if (CHIP === null) CHIP = window.MOVIL ? !(window.Nativo && Nativo.telefono) || Nativo.telefono() : /Android|iPhone/.test(navigator.userAgent) ? true : await api('chip').then(r => !!r.hay, () => false); return CHIP; };
  const ctgEn = t => { const m = /(?:C\.?T\.?G|TRAZABILIDAD|\bCPE\b|CARTA DE PORTE)[^\d\n]{0,40}(\d{12})(?!\d)/.exec(mayus(t || '')); return m ? m[1] : ''; };
  return { leer, formatos, enlace, puede, ctgEn };
})();
function consultaCpe({ val = '', otras = [], alLeer } = {}) {
  const inp = el('input', { value: val, autocomplete: 'off', autocapitalize: 'characters', maxLength: 16, placeholder: 'AB123CD o los 12 números del CTG', 'aria-label': 'Patente o CTG', oninput: () => pinta() }), out = el('div'); let turno = 0;
  async function pinta() {
    const n = ++turno, y = Sms.leer(inp.value), f = Sms.formatos(inp.value); if (!y) { out.replaceChildren(el('p.sub', {}, inp.value.trim() ? 'Falta completar: la patente entera o los 12 números del CTG.' : 'Con la patente alcanza. El CTG figura en la carta de porte.')); return; } if (y.t === 'pat' && alLeer) alLeer(y.x);
    const si = await Sms.puede(); if (n !== turno) return;
    out.replaceChildren(...(si ? [el('p.sub', {}, 'Mensaje para el ', el('b', {}, SMS_ARCA), ': ', el('b', {}, f[0])), el('div.gbot', {}, el('a.btn.p', { href: Sms.enlace(f[0]) }, 'Consultar'), f[1] ? el('a.btn', { href: Sms.enlace(f[1]) }, 'Probar con “PATENTE”') : null), el('p.sub', {}, 'Se abre la aplicación de mensajes con todo escrito: falta tocar Enviar. La respuesta llega ahí mismo.', f[1] ? ' Si contesta que el formato no es válido, usar el otro botón.' : '')]
      : [el('p', {}, 'Este equipo no puede mandar mensajes de texto. Con la cámara del celular, apuntar al cuadro: se abre el mensaje listo para enviar.'), dibujarQR(`SMSTO:${SMS_ARCA}:${f[0]}`, `Código QR del mensaje ${f[0]} al ${SMS_ARCA}`), el('p.sub', {}, `O enviar “${f[0]}” al ${SMS_ARCA} desde cualquier celular.`)]));
  }
  pinta();
  return el('div.gsms', {}, el('h3', {}, 'Consultar la carta de porte a ARCA'), el('label.c', {}, 'Patente del camión o CTG', inp), otras.length > 1 ? el('div.linea', { style: 'flex-wrap:wrap' }, otras.slice(0, 5).map(k => el('button.btn', { type: 'button', onclick: () => { inp.value = k; pinta(); } }, k))) : null, out,
    el('p.sub', {}, 'Si está activa, contesta el grano, el origen, el destino y la patente: compararlos con el viaje. Está publicado para granos; para harinas y otros derivados ARCA no aclara si responde.'), enlaceV('Patente con cartas de porte pendientes', 'Página de ARCA, con código de verificación', WEB_CPE, (Sms.leer(inp.value) || {}).t === 'pat' ? Sms.leer(inp.value).x : null));
}
const verCpe = (o, sub) => ventana('Carta de porte', sub || 'Consulta a ARCA por mensaje de texto', [consultaCpe(o), o && o.nota ? el('div.ojo', {}, o.nota) : null], []);
function bloqueCpe(h) { // en los partes que hablan de carta de porte o de cereales
  const t = mayus([h.calificacion, h.extracto, h.sintesis].filter(Boolean).join('\n')); if (!/CARTAS? DE PORTE|\bCPE\b|\bC\.?T\.?G\b/.test(t) && !/[Cc]ereal/.test(h.tipo || '')) return null;
  const ks = regla(patentesH, h) || [], c = Sms.ctgEn(t); return el('p', { style: 'margin-top:12px' }, el('button.btn', { type: 'button', onclick: () => verCpe({ val: c || ks[0] || '', otras: [...(c ? [c] : []), ...ks], nota: 'ARCA contesta el estado de hoy, no el del día del parte.' }, pu(h)) }, 'Consultar carta de porte'));
}
