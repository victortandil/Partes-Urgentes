'use strict';
// Pasar la app a otra persona: instalarla, vincularla y, desde el celular, darle los datos ya leídos
const APK = 'https://github.com/victortandil/Partes-Urgentes/releases/latest/download/Partes-Urgentes.apk';
function dibujarQR(txt, que = 'Código QR para vincular el celular') {
  const q = qrcode(0, 'L'); q.addData(txt); q.make();
  const n = q.getModuleCount(), k = 6, m = 4, c = el('canvas.qr', { width: (n + m * 2) * k, height: (n + m * 2) * k, role: 'img', 'aria-label': que }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + m) * k, (y + m) * k, k, k);
  return c;
}
// cada pantalla pone cómo consigue el código; en la PC lo arma el servidor y en el celular sale de su propia vinculación
let codigoVincular = async nombre => (await api('celular', 'POST', { nombre })).codigo, mandarTexto = null, mandarCopia = null, puedeVincular = () => true;
function vincular(volver) {
  const atras = typeof volver === 'function' ? [el('button.btn', { onclick: volver }, 'Volver')] : null, f = el('form', { style: 'display:grid;gap:12px', onsubmit: intentar(async () => {
    const nombre = new FormData(f).get('nombre').trim(), codigo = await codigoVincular(nombre);
    ventana('Vincular celular', nombre, [el('ol.pasos-n', {}, el('li', {}, 'Abrir la app SIPRE Gestión en el otro celular.'), el('li', {}, 'Tocar "Escanear el código".'), el('li', {}, 'Apuntar a este cuadro.')), dibujarQR(codigo),
      el('p.ojo', {}, 'Este código da acceso a todos los partes de la casilla. Mostrarlo solo en persona: no sacarle fotos ni mandarlo por WhatsApp o mail.'),
      el('details', {}, el('summary', {}, 'La cámara no lo lee'), el('p.sub', {}, 'Escribirlo o pegarlo en la app, en "Pegar el código".'), el('div.codigo', {}, codigo))], atras);
  }) }, el('label.c', {}, '¿De quién es el celular?', el('input', { name: 'nombre', required: true, maxlength: 60, placeholder: 'Jefe de turno' })), el('div', {}, el('button.btn.p', {}, 'Mostrar el código')));
  ventana('Vincular celular', null, f, atras);
}
function compartirApp() {
  const paso = (n, t, ...h) => el('section.vsec', {}, el('h3', {}, el('span.et', {}, String(n)), t), h), copiar = intentar(async () => { await navigator.clipboard.writeText(APK).catch(() => { throw new Error('No se pudo copiar.'); }); avisar('Enlace copiado.'); });
  ventana('Compartir la app', 'Para el celular de otra persona, en este orden', [
    paso(1, 'Instalar', el('p', {}, 'Con la cámara del otro celular, apuntar a este cuadro. Se baja la app; Android pide permiso para instalarla.'), dibujarQR(APK, 'Código QR para bajar la app'), el('div.linea', {}, mandarTexto ? el('button.btn', { onclick: () => mandarTexto('SIPRE Gestión, app para Android: ' + APK) }, 'Enviar el enlace') : null, el('button.btn', { onclick: copiar }, 'Copiar el enlace')), el('p.sub', {}, 'El enlace no da acceso a los datos: sin vincular, la app no muestra nada.')),
    paso(2, 'Vincular', el('p', {}, puedeVincular() ? 'La app instalada pide un código. Se muestra desde acá, en persona.' : 'Primero hay que conectar la casilla en Ajustes.'), puedeVincular() ? el('button.btn.p', { onclick: () => vincular(compartirApp) }, 'Mostrar QR de vinculación') : null),
    mandarCopia ? paso(3, 'Pasarle los datos ya leídos', el('p', {}, 'Así no tiene que leer todo el año de nuevo: abre la copia y sigue desde ahí con los partes nuevos.'), el('button.btn.p', { onclick: () => mandarCopia(compartirApp) }, 'Enviar copia de los datos')) : null]);
}
EXTRA_MAS.push(['Compartir la app', 'Instalarla y vincularla en otro celular', 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6', () => compartirApp()]);

// ---------------------------------------------------------------- actualización automática: al abrir la app o cuando no se está usando
const ABRIO = Date.now(); let TOCO = Date.now(); for (const t of ['pointerdown', 'keydown', 'wheel', 'touchmove']) addEventListener(t, () => { TOCO = Date.now(); }, { passive: true, capture: true });
const desocupada = () => { const a = document.activeElement; if (!S.u || $('dialog') || S.ubicar || a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false; return document.hidden || Date.now() - ABRIO < 90000 || Date.now() - TOCO > 120000; };
