'use strict';
// Solo en la PC: versión nueva, casilla de Gmail, vinculación de celulares y acceso desde otras PC
const dosToques = (t, t2, f) => { const b = el('button.btn.peligro', { type: 'button', onclick: intentar(async () => { if (!b.dataset.ya) { b.dataset.ya = 1; b.textContent = t2; return; } await f(); }) }, t); return b; };

// ---------------------------------------------------------------- versión nueva
let ACTUALIZANDO = false, VERSION0 = '', BUSCO = 0;
// al abrir y cada hora pregunta si hay otra versión. Si la hay, se instala cuando la persona no está usando la app
function vigilarVersion() {
  if (ACTUALIZANDO || !S.est.actualizacion || !gestiona()) return; VERSION0 = VERSION0 || S.est.version; if (S.est.version !== VERSION0 && desocupada()) { location.reload(); return; }
  if (S.est.actualizacion.puede && Date.now() - BUSCO > 36e5) { BUSCO = Date.now(); api('actualizar', 'POST', { buscar: true }).then(() => refrescar(false)).catch(() => { }); }
  if (S.est.actualizacion.sola && desocupada()) { S.est.actualizacion.sola = false; intentar(actualizarApp)(); }
}
setInterval(vigilarVersion, 20000);
function avisoVersion() {
  const a = S.est.actualizacion; setTimeout(vigilarVersion, 1500); if (ACTUALIZANDO) return;
  if (!a || !a.nueva || !a.puede || !gestiona()) return franja('fversion', '');
  franja('fversion', { t: `Versión ${a.nueva} disponible`, sub: a.sola ? 'Se instala sola cuando no se esté usando' : '', tipo: 'nueva' }, a.notas ? el('button.btn', { onclick: () => ventana('Novedades', 'Versión ' + a.nueva, el('div.rel', {}, a.notas.replace(/[*#]/g, ''))) }, 'Qué cambia') : null, el('button.btn.p', { onclick: intentar(actualizarApp) }, 'Actualizar'));
}
async function actualizarApp() {
  const vieja = S.est.actualizacion.version; ACTUALIZANDO = true; try { await api('actualizar', 'POST', {}); } catch (e) { ACTUALIZANDO = false; throw e; }
  const t0 = Date.now(); let ultimo = 'Bajando...';
  const vuelta = async () => {
    try {
      const r = await fetch('/api/version', { cache: 'no-store' }), v = await r.json();
      if (v.version !== vieja) { location.reload(); return; }
      if (v.error) { ACTUALIZANDO = false; avisoVersion(); avisar(v.error, 9000); return; }
      ultimo = v.bajando === null ? ultimo : v.bajando < 100 ? `Bajando la versión nueva: ${v.bajando} %` : 'Instalando...';
    } catch { ultimo = 'Instalando. La app se vuelve a abrir sola en un momento.'; }
    if (Date.now() - t0 > 15 * 60000) { ACTUALIZANDO = false; franja('fversion', { t: 'La actualización está tardando demasiado', sub: 'Cerrar y volver a abrir la app', tipo: 'mal' }); return; }
    franja('fversion', { t: ultimo, tipo: 'nueva' }); setTimeout(vuelta, 1500);
  };
  vuelta();
}
AL_ARMAR.push(avisoVersion);

// ---------------------------------------------------------------- lectura al abrir la app y avance
let ABIERTA = false, MIRANDO = null;
AL_ARMAR.push(() => {
  const l = S.est.leyendo; if (!gestiona()) return;
  if (S.est.pausa) { ABIERTA = true; franja('fleer', franjaPausa(S.est.pausa), botonPausa(true)); if (!document.querySelector('.act.gira')) leyendoAhora(false); return; }
  franja('fleer', l ? l[1] ? textoLee(l) : { t: 'Contando los mails', sub: `${milP(l[0])} encontrados`, tipo: 'lee' } : '', botonPausa(false)); if (!document.querySelector('.act.gira')) leyendoAhora(l);
  if (l && !MIRANDO) MIRANDO = setTimeout(() => { MIRANDO = null; refrescar(false); }, 4000);
  if (!ABIERTA && S.est.correo_listo) { ABIERTA = true; api('correo/leer', 'POST', {}).then(r => { refrescar(false); if (r.nuevo) avisar(r.nuevo === 1 ? 'Llegó 1 parte nuevo.' : `Llegaron ${r.nuevo} partes nuevos.`); }).catch(() => refrescar(false)); setTimeout(() => refrescar(false), 6000); }
});

// ---------------------------------------------------------------- celulares
puedeVincular = () => !!(S.est && S.est.correo_listo);
// ---------------------------------------------------------------- casilla, con el lector instalado en la cuenta de Google
const lineaCopia = (t, txt) => el('button.btn', { type: 'button', onclick: intentar(async () => { await navigator.clipboard.writeText(txt).catch(() => { throw new Error('No se pudo copiar.'); }); avisar('Copiado. Pegarlo en Google.'); }) }, t);
async function asistente(c, cambiar, nuevo, otra) {
  const { codigo, manifiesto } = await api('lector/codigo', 'POST', { cambiar }), m = c.correo, ex = (t, u) => el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', style: 'color:var(--acento)' }, t), b = t => el('b', {}, t);
  let conf = ''; const av = el('div.err', { role: 'alert' });
  const f = otra ? el('form', { style: 'display:grid;gap:12px;margin-top:14px', onsubmit: intentar(async () => { const d = Object.fromEntries(new FormData(f)), r = await api('casillas', 'POST', { ...d, confirmar: !!conf }); if (!r.ok) { conf = r.casilla; av.textContent = `La casilla es ${r.casilla}. Si es la correcta, tocar otra vez.`; return; } $('dialog').close(); avisar(`Casilla conectada: ${r.casilla}. Los mails van apareciendo a medida que se leen.`, 9000); verAjustes(); setTimeout(() => refrescar(false), 6000); }) },
    el('label.c', {}, 'Oficina', el('input', { name: 'oficina', required: true, maxlength: 40, placeholder: 'Personal, Operaciones, Logística' })), el('label.c', {}, 'URL de la aplicación web', el('input', { name: 'url', required: true, autocomplete: 'off', placeholder: 'https://script.google.com/macros/s/.../exec', oninput: () => { conf = ''; } })), av, el('div', {}, el('button.btn.p', {}, 'Probar y agregar'))) : el('form', { style: 'display:grid;gap:12px;margin-top:14px', onsubmit: intentar(async () => { const d = Object.fromEntries(new FormData(f)); d.activo = !!d.activo; const r = await api('config/lector', 'PUT', d); $('dialog').close(); avisar(`Casilla conectada: ${r.casilla}. Los partes van apareciendo a medida que se leen.`, 9000); await refrescar(true); verAjustes(); setTimeout(() => refrescar(false), 6000); }) },
    el('label.c', {}, 'URL de la aplicación web', el('input', { name: 'url', required: true, autocomplete: 'off', placeholder: 'https://script.google.com/macros/s/.../exec', value: m.url || '' })),
    el('div.form', {}, el('label.c', {}, 'Leer mails de', el('select', { name: 'meses' }, opciones(MESES_L, String(m.meses || 12)))), el('label.c', {}, 'Leer cada (minutos)', el('input', { type: 'number', name: 'minutos', min: 1, max: 120, value: m.minutos }))),
    el('label.k', {}, el('input', { type: 'checkbox', name: 'activo', checked: true }), 'Leer automáticamente'), el('div', {}, el('button.btn.p', {}, 'Probar y conectar')));
  ventana(otra ? 'Agregar una casilla' : nuevo ? 'Actualizar el lector de la casilla' : cambiar ? 'Cambiar la clave del lector' : 'Conectar la casilla', 'Se hace una sola vez, en esta PC, con la cuenta de Gmail de la ' + PROPIA_M, [cambiar || nuevo ?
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
const elegirMeses = (n, f) => el('label.c', { style: 'margin-top:14px' }, 'Leer mails de', el('select', { onchange: intentar(async e => { await f(+e.target.value); }) }, opciones(MESES_L, String(n))));
AL_AJUSTAR.push((sec, c) => {
  const m = c.correo, google = m.metodo === 'google', l = S.est.lectura;
  return [sec('Casilla de Gmail', google ? [el('p', {}, `Conectada: ${m.casilla}.`), elegirMeses(m.meses || 12, async n => { const r = await api('config/meses', 'PUT', { meses: n }); avisar(r.lee ? `Se leen los mails desde el ${fch(r.desde)}. Los que faltan van apareciendo.` : `Desde ahora se leen los mails desde el ${fch(r.desde)}. Lo ya cargado no se borra.`, 9000); c.correo.meses = n; }), el('p.sub', {}, 'Con menos de 3 meses, Control y Estadísticas tienen poco para comparar.'), botonLectura(), S.est.lector_viejo ? el('div.ojo', {}, el('b', {}, 'El lector de Google es de una versión anterior'), el('p', { style: 'margin:6px 0 10px' }, 'Para la agenda, los enviados y saber quién contestó las órdenes hay que pegar el código nuevo. Los celulares siguen vinculados.'), el('button.btn', { onclick: intentar(() => asistente(c, false, true)) }, 'Actualizar el lector')) : null, el('p.sub', {}, l ? l.ok ? `Última lectura: ${fch(l.cuando.slice(0, 10))} ${l.cuando.slice(11, 16)}. Se lee al abrir la app y cada ${m.minutos} minutos.` : el('span.err', {}, l.error) : 'Primera lectura en curso.'), el('div.linea', {}, el('button.btn.p', { onclick: intentar(async () => { await actualizarPartes(); verAjustes(); }) }, 'Actualizar partes'), el('button.btn', { onclick: intentar(() => asistente(c)) }, 'Cambiar la configuración'))] :
    [el('p', {}, 'La app lee los partes con un lector chico que se instala en la cuenta de Google de la casilla. No hace falta la contraseña de Gmail ni la contraseña de aplicación. Solo lee: no puede enviar, mover ni borrar mails.'), el('button.btn.p', { onclick: intentar(() => asistente(c)) }, 'Conectar la casilla')]),
    google && (PERFIL.varias || c.casillas.length) ? sec('Casillas de las oficinas', el('p', {}, 'Se leen una después de otra. El mail que llegó a dos oficinas se cuenta una sola vez.'), [{ casilla: m.casilla, oficina: 'Principal', ultima: m.ultima }, ...c.casillas].map(b => el('div.rfila', {}, el('span', {}, el('b', {}, b.oficina || 'Otra oficina'), el('span.sub', {}, `${b.casilla}. ${b.ultima ? 'Última lectura: ' + cuandoT(b.ultima * 1000) : 'Todavía sin leer'}`)), b.tag ? dosToques('Quitar', 'Confirmar', async () => { await api('casillas/' + b.tag, 'DELETE'); avisar('Casilla quitada. Lo que ya se leyó queda guardado.', 7000); verAjustes(); }) : null)), S.est.lectura && S.est.lectura.fallas ? el('p.err', {}, S.est.lectura.fallas.join(' ')) : null, el('p', { style: 'margin:12px 0 0' }, el('button.btn', { onclick: intentar(() => asistente(c, false, false, true)) }, 'Agregar otra casilla'))) : null,
    S.est.local ? sec('Traer los datos de un celular', el('p', {}, 'Abre la copia que prepara el celular: partes, planillas, correcciones y todo lo cargado a mano. Lo que ya está en esta PC no se cambia ni se duplica.'), el('button.btn' + (google ? '' : '.p'), { onclick: () => traerCopia() }, 'Abrir una copia')) : null,
    sec('Celulares', el('p', {}, 'Cada celular lee la casilla por su cuenta, al abrir la app o al tocar "Actualizar partes". No depende de esta PC.'), el('p.sub', {}, 'Lo que se corrige en un equipo queda solo en ese equipo.'),
      google ? el('div.linea', {}, el('button.btn.p', { onclick: () => vincular() }, 'Vincular un celular'), el('button.btn', { onclick: compartirApp }, 'Compartir la app'), dosToques('Se perdió un celular', 'Tocar otra vez: se cambia la clave', () => asistente(c, true))) : el('p.sub', {}, 'Primero hay que conectar la casilla.'),
      google ? el('p.sub', { style: 'margin-top:10px' }, 'Si se pierde un celular, se cambia la clave del lector. Ese equipo deja de recibir partes y, al abrir la app con internet, deja de mostrar los que tenía. Los demás se vuelven a vincular y conservan sus correcciones.') : null)];
}, (sec, c) => {
  const a = S.est.actualizacion || {};
  return [sec('Otras PC de la oficina', el('label.k', {}, el('input', { type: 'checkbox', checked: c.red, onchange: intentar(async e => { await api('config/red', 'PUT', { red: e.target.checked }); avisar('Guardado. Se aplica al cerrar y volver a abrir la app.', 8000); }) }), 'Permitir que otras PC de la misma red abran la app'), el('p.sub', {}, 'Esa conexión no va cifrada: usarla solo en una red de confianza. ', c.direcciones.length ? 'Dirección: ' + c.direcciones.join(' o ') : '')),
    sec('Versión', el('p', {}, `Versión ${S.est.version}`), a.puede ? el('button.btn', { onclick: intentar(async () => { const r = await api('actualizar', 'POST', { buscar: true }); avisar(r.nueva ? `Hay una versión nueva: ${r.nueva}.` : 'Es la última versión.'); await refrescar(true); }) }, 'Buscar actualización') : null, a.puede ? el('label.k', { style: 'margin-top:12px' }, el('input', { type: 'checkbox', checked: a.auto, onchange: intentar(async e => { await api('config/auto', 'PUT', { auto: e.target.checked }); avisar('Guardado.'); }) }), 'Actualizar sola: busca al abrir y cada hora, y se reinicia cuando no se está usando') : el('p.sub', {}, 'La actualización automática se maneja desde la PC donde está instalada la app.'))];
});

// ---------------------------------------------------------------- salir del todo
salirApp = () => S.est.local && gestiona() && !S.est.demo ? async () => {
  await api('cerrar', 'POST', {}); ACTUALIZANDO = true; S.u = null; document.body.replaceChildren(el('div.vacio', { style: 'padding-top:20vh' }, el('b', {}, PERFIL.app + ' se cerró.'), el('p', {}, 'Ya no lee la casilla. Se puede cerrar esta ventana. Para volver a usarla, abrirla desde el acceso directo.'), el('p.sub', {}, 'Arranca sola cuando se prende la PC.'))); setTimeout(() => window.close(), 1500);
} : null;

// ---------------------------------------------------------------- copia preparada por un celular, protegida con un código que se escribe a mano
async function abrirSipre(b, codigo) {
  const T = new TextEncoder(), D = new TextDecoder(), tipo = D.decode(b.subarray(0, 6)); if (tipo === 'SIPRE1') throw new Error('Esa copia es para otro celular. En el celular, tocar "Enviar copia de los datos", elegir "Para una PC" y mandarla de nuevo.');
  if (b.length < 40 || tipo !== 'SIPRE2') throw new Error('Ese archivo no es una copia de ' + PERFIL.app + '.'); if (!window.crypto || !crypto.subtle) throw new Error('Abrir la app desde la PC donde está instalada.');
  const c = codigo.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 12) throw new Error('El código tiene 12 letras y números.');
  const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b.subarray(6, 22), iterations: 600000 }, await crypto.subtle.importKey('raw', T.encode(c), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  try { return new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(22, 34), additionalData: T.encode(tipo) }, k, b.subarray(34))]); } catch { throw new Error('No se pudo abrir: el código no es el de esta copia o el archivo llegó incompleto.'); }
}
function traerCopia() {
  const err = el('div.err', { role: 'alert' }), bot = el('button.btn.p', {}, 'Traer los datos'), f = el('form', { style: 'display:grid;gap:14px;margin-top:14px', onsubmit: async e => {
    e.preventDefault(); err.textContent = ''; bot.disabled = true; bot.textContent = 'Cargando. Puede tardar unos minutos...'; try { const d = new FormData(); d.append('datos', await abrirSipre(new Uint8Array(await f.arch.files[0].arrayBuffer()), f.codigo.value), 'copia.gz'); const r = await api('copia', 'POST', d); $('dialog').close(); avisar(`Listo: ${r.partes} partes, ${r.planillas} planillas y radiogramas, y ${r.mano} datos cargados a mano.${r.conectada ? ' La casilla quedó conectada en esta PC.' : ''}`, 12000); CTL = null; REC = null; DOCS = null; await refrescar(true); if (S.vista === 'ajustes') verAjustes(); } catch (x) { err.textContent = x.message; } bot.disabled = false; bot.textContent = 'Traer los datos'; } },
    el('label.c', {}, 'Archivo de la copia (.sipre)', el('input', { type: 'file', name: 'arch', required: true, accept: '.sipre', style: 'padding:9px' })), el('label.c', {}, 'Código que muestra el celular', el('input', { name: 'codigo', required: true, autocomplete: 'off', spellcheck: 'false', placeholder: 'XXXX-XXXX-XXXX', maxlength: 20, style: 'text-transform:uppercase;letter-spacing:.08em' })), err, el('div', {}, bot));
  ventana('Traer los datos de un celular', null, [el('ol.pasos-n', {}, el('li', {}, 'En el celular: Más, Compartir la app, "Enviar copia de los datos", y elegir "Para una PC".'), el('li', {}, 'Mandar el archivo a esta PC, por mail o WhatsApp.'), el('li', {}, 'Elegirlo acá y escribir el código que muestra el celular.')), f, S.est.correo_listo ? null : el('p.sub', {}, 'También deja conectada la casilla en esta PC, con el mismo lector del celular: no hace falta tocar nada en Google.')]);
}
