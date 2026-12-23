'use strict';
// Solo en la PC: versión nueva, vinculación de celulares y acceso desde otras PC
const REGLAS = '{\n  "rules": {\n    "p": {\n      "$id": {\n        ".read": "auth != null && $id.length == 64",\n        ".write": "auth != null && $id.length == 64"\n      }\n    }\n  }\n}';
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
AL_ARMAR.push(avisoVersion, () => franja('fcel', gestiona() && S.est.celulares_error ? 'Los celulares no se están actualizando: ' + S.est.celulares_error : ''));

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
    const nombre = new FormData(f).get('nombre'), { codigo } = await api('nube/codigo', 'POST', { nombre });
    ventana('Vincular celular', nombre, [el('ol.pasos-n', {}, el('li', {}, 'Abrir la app Partes Urgentes en el celular.'), el('li', {}, 'Tocar "Escanear el código".'), el('li', {}, 'Apuntar a este cuadro.')), dibujarQR(codigo),
      el('p.ojo', {}, 'Este código da acceso a todos los partes. No sacarle fotos ni mandarlo por WhatsApp o mail. Cerrar esta ventana al terminar.'),
      el('details', {}, el('summary', {}, 'La cámara no lo lee'), el('p.sub', {}, 'Escribirlo o pegarlo en la app, en "Pegar el código".'), el('div.codigo', {}, codigo))]);
  }) }, el('label.c', {}, '¿De quién es el celular?', el('input', { name: 'nombre', required: true, maxlength: 60, placeholder: 'Jefe de turno' })), el('p.sub', { style: 'margin:0' }, 'Los cambios que haga desde el celular van a quedar anotados con ese nombre.'), el('div', {}, el('button.btn.p', {}, 'Mostrar el código')));
  ventana('Vincular celular', null, f);
}
AL_AJUSTAR.push((sec, c) => {
  const z = el('div', {}, el('p.sub', {}, 'Cargando...'));
  const hace = t => { const m = Math.round((Date.now() / 1000 - t) / 60); return m < 2 ? 'recién' : m < 60 ? `hace ${m} minutos` : m < 2880 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };
  const conectar = editar => el('form', { onsubmit: intentar(async e => { await api('nube', 'PUT', { texto: new FormData(e.target).get('texto') }); avisar('Firebase conectado. La primera copia tarda unos segundos.'); pintarNube(); }) },
    el('details', { open: !editar }, el('summary', {}, 'Cómo preparar Firebase (una sola vez)'), el('ol.pasos-n', { style: 'margin-top:10px' },
      el('li', {}, 'En console.firebase.google.com, crear un proyecto nuevo, sin Analytics.'), el('li', {}, 'Realtime Database: tocar Crear y elegir modo bloqueado.'), el('li', {}, 'Authentication, Método de acceso: activar Anónimo.'),
      el('li', {}, 'Realtime Database, Reglas: reemplazar todo por esto y publicar.', el('div.reglas', {}, REGLAS), el('button.btn', { type: 'button', onclick: intentar(async () => { await navigator.clipboard.writeText(REGLAS).catch(() => { throw new Error('No se pudo copiar.'); }); avisar('Reglas copiadas.'); }) }, 'Copiar reglas')),
      el('li', {}, 'Configuración del proyecto, Tus apps: agregar una app Web y copiar el bloque firebaseConfig.'))),
    el('label.c', {}, 'Pegar acá el bloque firebaseConfig', el('textarea', { name: 'texto', required: true, rows: 5, autocomplete: 'off', placeholder: 'apiKey: "AIza...",\ndatabaseURL: "https://...firebaseio.com"' })), el('div', {}, el('button.btn.p', {}, 'Probar y conectar')));
  async function pintarNube() {
    let n; try { n = await api('nube'); } catch (e) { z.textContent = e.message; return; }
    if (!n.activa) { z.replaceChildren(el('p', {}, 'El jefe y el jefe de turno pueden ver los partes en el celular desde cualquier lugar. La PC sube una copia cifrada a Firebase: Google la guarda, pero no la puede leer.'), conectar(false)); return; }
    z.replaceChildren(el('p', {}, n.error ? el('span.err', {}, n.error) : n.ok ? `Copia al día. Última revisión: ${n.cuando.slice(11, 16)}.` : 'Preparando la primera copia...'), el('p.sub', {}, n.url),
      n.celulares.length ? el('div.ancha', {}, el('table', {}, el('tr', {}, ['Celular', 'Equipo', 'Se conectó'].map(t => el('th', {}, t))), n.celulares.map(x => el('tr', {}, el('td', {}, x.nombre), el('td', {}, x.equipo), el('td', {}, hace(x.cuando)))))) : el('p.sub', {}, 'Todavía no hay celulares vinculados.'),
      el('div.linea', { style: 'margin-top:12px' }, el('button.btn.p', { onclick: vincular }, 'Vincular un celular'), dosToques('Se perdió un celular', 'Tocar otra vez: se desvinculan todos', async () => { await api('nube/baja', 'POST', {}); avisar('Clave cambiada. Hay que volver a vincular los celulares que siguen en uso.', 9000); pintarNube(); }), dosToques('Dejar de usar celulares', 'Tocar otra vez: se borra la copia', async () => { await api('nube/baja', 'POST', { apagar: true }); avisar('Copia borrada de Firebase.'); pintarNube(); })),
      el('p.sub', { style: 'margin-top:10px' }, 'Si se pierde un celular, se cambia la clave: ese equipo deja de recibir partes y borra los que tenía la próxima vez que abra la app con internet.'),
      el('details', {}, el('summary', {}, 'Cambiar de proyecto de Firebase'), conectar(true)));
  }
  pintarNube(); return sec('Celulares', z);
}, (sec, c) => {
  const a = S.est.actualizacion || {};
  return [sec('Otras PC de la oficina', el('label.k', {}, el('input', { type: 'checkbox', checked: c.red, onchange: intentar(async e => { await api('config/red', 'PUT', { red: e.target.checked }); avisar('Guardado. Se aplica al cerrar y volver a abrir la app.', 8000); }) }), 'Permitir que otras PC de la misma red abran la app'), el('p.sub', {}, 'Esa conexión no va cifrada: usarla solo en una red de confianza. ', c.direcciones.length ? 'Dirección: ' + c.direcciones.join(' o ') : '')),
    sec('Versión', el('p', {}, `Versión ${S.est.version}`), a.puede ? el('button.btn', { onclick: intentar(async () => { const r = await api('actualizar', 'POST', { buscar: true }); avisar(r.nueva ? `Hay una versión nueva: ${r.nueva}.` : 'Es la última versión.'); await refrescar(true); }) }, 'Buscar actualización') : el('p.sub', {}, 'La actualización automática se maneja desde la PC donde está instalada la app.'))];
});
