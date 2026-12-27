'use strict';
// Solo en la PC: versión nueva, casilla de Gmail, vinculación de celulares y acceso desde otras PC
const dosToques = (t, t2, f) => { const b = el('button.btn.peligro', { type: 'button', onclick: intentar(async () => { if (!b.dataset.ya) { b.dataset.ya = 1; b.textContent = t2; return; } await f(); }) }, t); return b; };

// ---------------------------------------------------------------- versión nueva
let ACTUALIZANDO = false;
function avisoVersion() {
  const a = S.est.actualizacion; if (ACTUALIZANDO) return;
  if (!a || !a.nueva || !a.puede || !gestiona()) return franja('fversion', '');
  franja('fversion', `Hay una versión nueva: ${a.nueva}.`, a.notas ? el('button.btn', { onclick: () => ventana('Novedades', 'Versión ' + a.nueva, el('div.rel', {}, a.notas.replace(/[*#]/g, ''))) }, 'Qué cambia') : null, el('button.btn.p', { onclick: intentar(actualizarApp) }, 'Actualizar'));
}
async function actualizarApp() {
  const vieja = S.est.actualizacion.version; await api('actualizar', 'POST', {}); ACTUALIZANDO = true;
  const t0 = Date.now(); let ultimo = 'Bajando...';
  const vuelta = async () => {
    try {
      const r = await fetch('/api/version', { cache: 'no-store' }), v = await r.json();
      if (v.version !== vieja) { location.reload(); return; }
      if (v.error) { ACTUALIZANDO = false; avisoVersion(); avisar(v.error, 9000); return; }
      ultimo = v.bajando === null ? ultimo : v.bajando < 100 ? `Bajando la versión nueva: ${v.bajando} %` : 'Instalando...';
    } catch { ultimo = 'Instalando. La app se vuelve a abrir sola en un momento.'; }
    if (Date.now() - t0 > 15 * 60000) { ACTUALIZANDO = false; franja('fversion', 'La actualización está tardando demasiado. Cerrar y volver a abrir la app.'); return; }
    franja('fversion', ultimo); setTimeout(vuelta, 1500);
  };
  vuelta();
}
AL_ARMAR.push(avisoVersion);

// ---------------------------------------------------------------- lectura al abrir la app y avance
let ABIERTA = false, MIRANDO = null;
AL_ARMAR.push(() => {
  const l = S.est.leyendo; if (!gestiona()) return;
  franja('fleer', l ? `Leyendo la casilla: ${l[0]} de ${l[1]} mails con partes.` : '');
  if (l && !MIRANDO) MIRANDO = setTimeout(() => { MIRANDO = null; refrescar(false); }, 4000);
  if (!ABIERTA && S.est.correo_listo) { ABIERTA = true; api('correo/leer', 'POST', {}).then(r => { refrescar(false); if (r.nuevo) avisar(r.nuevo === 1 ? 'Llegó 1 parte nuevo.' : `Llegaron ${r.nuevo} partes nuevos.`); }).catch(() => refrescar(false)); setTimeout(() => refrescar(false), 6000); }
});

// ---------------------------------------------------------------- celulares
function dibujarQR(txt) {
  const q = qrcode(0, 'L'); q.addData(txt); q.make();
  const n = q.getModuleCount(), k = 6, m = 4, c = el('canvas.qr', { width: (n + m * 2) * k, height: (n + m * 2) * k, role: 'img', 'aria-label': 'Código QR para vincular el celular' }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + m) * k, (y + m) * k, k, k);
  return c;
}
function vincular() {
  const f = el('form', { style: 'display:grid;gap:12px', onsubmit: intentar(async () => {
    const nombre = new FormData(f).get('nombre'), { codigo } = await api('celular', 'POST', { nombre });
    ventana('Vincular celular', nombre, [el('ol.pasos-n', {}, el('li', {}, 'Abrir la app Partes Urgentes en el celular.'), el('li', {}, 'Tocar "Escanear el código".'), el('li', {}, 'Apuntar a este cuadro.')), dibujarQR(codigo),
      el('p.ojo', {}, 'Este código da acceso a todos los partes de la casilla. No sacarle fotos ni mandarlo por WhatsApp o mail. Cerrar esta ventana al terminar.'),
      el('details', {}, el('summary', {}, 'La cámara no lo lee'), el('p.sub', {}, 'Escribirlo o pegarlo en la app, en "Pegar el código".'), el('div.codigo', {}, codigo))]);
  }) }, el('label.c', {}, '¿De quién es el celular?', el('input', { name: 'nombre', required: true, maxlength: 60, placeholder: 'Jefe de turno' })), el('div', {}, el('button.btn.p', {}, 'Mostrar el código')));
  ventana('Vincular celular', null, f);
}
// ---------------------------------------------------------------- casilla, con el lector instalado en la cuenta de Google
const lineaCopia = (t, txt) => el('button.btn', { type: 'button', onclick: intentar(async () => { await navigator.clipboard.writeText(txt).catch(() => { throw new Error('No se pudo copiar.'); }); avisar('Copiado. Pegarlo en Google.'); }) }, t);
async function asistente(c, cambiar, nuevo) {
  const { codigo, manifiesto } = await api('lector/codigo', 'POST', { cambiar }), m = c.correo, ex = (t, u) => el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', style: 'color:var(--acento)' }, t), b = t => el('b', {}, t);
  const f = el('form', { style: 'display:grid;gap:12px;margin-top:14px', onsubmit: intentar(async () => { const d = Object.fromEntries(new FormData(f)); d.activo = !!d.activo; const r = await api('config/lector', 'PUT', d); $('dialog').close(); avisar(`Casilla conectada: ${r.casilla}. Los partes van apareciendo a medida que se leen.`, 9000); await refrescar(true); verAjustes(); setTimeout(() => refrescar(false), 6000); }) },
    el('label.c', {}, 'URL de la aplicación web', el('input', { name: 'url', required: true, autocomplete: 'off', placeholder: 'https://script.google.com/macros/s/.../exec', value: m.url || '' })),
    el('div.form', {}, el('label.c', {}, 'Leer mails desde', el('input', { type: 'date', name: 'desde', required: true, value: m.desde })), el('label.c', {}, 'Leer cada (minutos)', el('input', { type: 'number', name: 'minutos', min: 1, max: 120, value: m.minutos }))),
    el('label.k', {}, el('input', { type: 'checkbox', name: 'activo', checked: true }), 'Leer automáticamente'), el('div', {}, el('button.btn.p', {}, 'Probar y conectar')));
  ventana(nuevo ? 'Actualizar el lector de la casilla' : cambiar ? 'Cambiar la clave del lector' : 'Conectar la casilla', 'Se hace una sola vez, en esta PC, con la cuenta de Gmail de la sub coordinación', [cambiar || nuevo ?
    el('ol.pasos-n', {}, el('li', {}, 'Abrir ', ex('script.google.com', 'https://script.google.com/home'), ' con la cuenta de la casilla y entrar al proyecto del lector.'), el('li', {}, 'En ', b('Código.gs'), ', borrar todo, pegar el código nuevo y guardar. ', lineaCopia('Copiar código nuevo', codigo)), el('li', {}, 'Tocar ', b('Implementar, Administrar implementaciones'), ', el lápiz, y en Versión elegir ', b('Nueva versión'), '. Tocar Implementar.'), el('li', {}, 'La URL es la misma: tocar "Probar y conectar" acá abajo.'), nuevo ? null : el('li', {}, 'Volver a vincular los celulares que siguen en uso.')) :
    el('ol.pasos-n', {}, el('li', {}, 'Abrir ', ex('script.google.com/create', 'https://script.google.com/create'), '. Arriba a la derecha tiene que figurar la cuenta de la casilla, no otra.'),
      el('li', {}, 'En ', b('Código.gs'), ', borrar lo que hay y pegar esto. ', lineaCopia('Copiar código', codigo)),
      el('li', {}, 'En la rueda de la izquierda, ', b('Configuración del proyecto'), ', tildar ', b('Mostrar el archivo de manifiesto "appsscript.json"'), '.'),
      el('li', {}, 'Volver al ', b('Editor'), ', abrir ', b('appsscript.json'), ', borrar lo que hay y pegar esto. ', lineaCopia('Copiar appsscript.json', manifiesto)), el('li', {}, 'Guardar con Ctrl+S.'),
      el('li', {}, 'Tocar ', b('Implementar, Nueva implementación'), '. Si no figura, en la rueda elegir ', b('Aplicación web'), '. Ejecutar como: ', b('Yo'), '. Quién tiene acceso: ', b('Cualquier persona'), '. Tocar Implementar.'),
      el('li', {}, 'Tocar ', b('Autorizar acceso'), ' y elegir la misma cuenta. Google avisa que no verificó la app, porque es propia: ', b('Configuración avanzada, Ir a (no seguro)'), ' y Permitir. El único permiso que pide es ver los mails.'),
      el('li', {}, 'Copiar la ', b('URL'), ' de la aplicación web, que termina en /exec, y pegarla acá abajo.')), f,
    el('p.sub', {}, '"Cualquier persona" permite que la app llegue al lector sin iniciar sesión. Sin la clave que tiene la app, el lector no entrega nada.')]);
}
AL_AJUSTAR.push((sec, c) => {
  const m = c.correo, google = m.metodo === 'google', l = S.est.lectura;
  return [sec('Casilla de Gmail', google ? [el('p', {}, `Conectada: ${m.casilla}.`), S.est.lector_viejo ? el('div.ojo', {}, el('b', {}, 'El lector de Google es de una versión anterior'), el('p', { style: 'margin:6px 0 10px' }, 'Para leer solos los cumplimientos en Excel hay que pegar el código nuevo. Los celulares siguen vinculados.'), el('button.btn', { onclick: intentar(() => asistente(c, false, true)) }, 'Actualizar el lector')) : null, el('p.sub', {}, l ? l.ok ? `Última lectura: ${fch(l.cuando.slice(0, 10))} ${l.cuando.slice(11, 16)}. Se lee al abrir la app y cada ${m.minutos} minutos.` : el('span.err', {}, l.error) : 'Primera lectura en curso.'), el('div.linea', {}, el('button.btn.p', { onclick: intentar(async () => { await actualizarPartes(); verAjustes(); }) }, 'Actualizar partes'), el('button.btn', { onclick: intentar(() => asistente(c)) }, 'Cambiar la configuración'))] :
    [el('p', {}, 'La app lee los partes con un lector chico que se instala en la cuenta de Google de la casilla. No hace falta la contraseña de Gmail ni la contraseña de aplicación. Solo lee: no puede enviar, mover ni borrar mails.'), el('button.btn.p', { onclick: intentar(() => asistente(c)) }, 'Conectar la casilla')]),
    sec('Celulares', el('p', {}, 'Cada celular lee la casilla por su cuenta, al abrir la app o al tocar "Actualizar partes". No depende de esta PC.'), el('p.sub', {}, 'Lo que se corrige en un equipo queda solo en ese equipo.'),
      google ? el('div.linea', {}, el('button.btn.p', { onclick: vincular }, 'Vincular un celular'), dosToques('Se perdió un celular', 'Tocar otra vez: se cambia la clave', () => asistente(c, true))) : el('p.sub', {}, 'Primero hay que conectar la casilla.'),
      google ? el('p.sub', { style: 'margin-top:10px' }, 'Si se pierde un celular, se cambia la clave del lector. Ese equipo deja de recibir partes y, al abrir la app con internet, deja de mostrar los que tenía. Los demás se vuelven a vincular y conservan sus correcciones.') : null)];
}, (sec, c) => {
  const a = S.est.actualizacion || {};
  return [sec('Otras PC de la oficina', el('label.k', {}, el('input', { type: 'checkbox', checked: c.red, onchange: intentar(async e => { await api('config/red', 'PUT', { red: e.target.checked }); avisar('Guardado. Se aplica al cerrar y volver a abrir la app.', 8000); }) }), 'Permitir que otras PC de la misma red abran la app'), el('p.sub', {}, 'Esa conexión no va cifrada: usarla solo en una red de confianza. ', c.direcciones.length ? 'Dirección: ' + c.direcciones.join(' o ') : '')),
    sec('Versión', el('p', {}, `Versión ${S.est.version}`), a.puede ? el('button.btn', { onclick: intentar(async () => { const r = await api('actualizar', 'POST', { buscar: true }); avisar(r.nueva ? `Hay una versión nueva: ${r.nueva}.` : 'Es la última versión.'); await refrescar(true); }) }, 'Buscar actualización') : el('p.sub', {}, 'La actualización automática se maneja desde la PC donde está instalada la app.'))];
});
