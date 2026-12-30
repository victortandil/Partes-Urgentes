"""Los avisos se sacan deslizándolos o con la cruz, y no vuelven enseguida."""
import sys, time
import servir_movil
from playwright.sync_api import sync_playwright
CAP = sys.argv[1] if len(sys.argv) > 1 else ''
servir_movil.abrir(8398); mal = []
def ok(t, v, x=''):
    print('OK ' if v else 'MAL', t, '' if v else x)
    if not v: mal.append(t)
with sync_playwright() as p:
    c = p.chromium.launch().new_context(viewport={'width': 412, 'height': 900}, has_touch=True, is_mobile=True); g = c.new_page(); er = []; g.on('pageerror', lambda e: er.append(str(e))); g.goto('http://127.0.0.1:8398/'); time.sleep(1.5)
    g.evaluate("""()=>{S.u={rol:'coordinacion'};S.hechos=[];S.est={...(S.est||{}),cprs:Lector.cprs,tipos:Lector.tipos,contravenciones:Lector.contravenciones,otras:Lector.otras};const o=api;api=async r=>r==='avisos'?{pend:[],conf:{}}:r==='hechos'?[]:{};barra=()=>{};marco();window.toco=0;
      window.todas=()=>{franja('fcopia',{t:'¿Le pasaron una copia de los datos?',sub:'Abrirla evita leer todo de nuevo'},el('button.btn',{onclick:()=>{toco++}},'Abrir copia'));franja('fred',{t:'Leyendo los últimos partes',sub:'82 hechos cargados, 255 mails en cola. Faltan 4 meses. Se puede minimizar',pct:20,tipo:'lee'});franja('fversion',{t:'Versión 9.9.9',sub:'Lista para instalar',tipo:'nueva'},el('button.btn',{},'Ver'),el('button.btn.p',{},'Actualizar'))};todas()}"""); time.sleep(.6)
    CAP and g.screenshot(path=f'{CAP}/av1.png'); cdp = c.new_cdp_session(g)
    def desliza(sel, dx, dy=0, n=8, desde=.3):
        b = g.locator(sel).bounding_box(); x, y = b['x'] + b['width'] * desde, b['y'] + b['height'] / 2; cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
        for i in range(1, n + 1): cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x + dx * i / n, 'y': y + dy * i / n}]}); time.sleep(.045)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); time.sleep(.5)
    hay = lambda s: g.locator(s).count() > 0
    desliza('#fcopia', 40); ok('un movimiento corto no lo saca y vuelve a su lugar', hay('#fcopia') and g.evaluate("$('#fcopia').style.transform") == ''); desliza('#fcopia', 6, 120); ok('bajar la pantalla no lo saca', hay('#fcopia'))
    desliza('#fcopia', -230, 0, 8, .85); ok('deslizar sobre el botón lo saca sin tocarlo', not hay('#fcopia') and g.evaluate('toco') == 0, g.evaluate('toco')); g.evaluate('todas()'); ok('la copia no vuelve', not hay('#fcopia')); ok('queda dicho dónde está', 'Ajustes' in g.inner_text('#avisos'))
    desliza('#fred', 230); g.evaluate("franja('fred','');todas()"); ok('el de lectura tampoco vuelve al avanzar', not hay('#fred')); g.evaluate("franja('fred',{t:'Sin conexión',tipo:'mal'})"); ok('uno distinto sí aparece', hay('#fred')); g.click('#fred .fx'); ok('la cruz también lo quita', not hay('#fred'))
    g.click('#fversion .fb button >> nth=0'); ok('los botones siguen andando', hay('#fversion')); g.evaluate("NOV={n:[1,2,3],d:new Date().toISOString(),todo:[]};chipNov()"); desliza('#chipnov', 230); g.evaluate("NOV.n.push(4);chipNov()"); ok('las novedades quitadas no vuelven con cada parte nuevo', not hay('#chipnov'))
    g.evaluate("avisar('Prueba',9000)"); time.sleep(.3); desliza('#avisos div:last-child', 230); ok('los mensajes de abajo también se deslizan', 'Prueba' not in g.inner_text('#avisos'), g.inner_text('#avisos'))
    g.reload(); time.sleep(1.5); g.evaluate("()=>{S.u={rol:'coordinacion'};S.hechos=[];S.est={...(S.est||{}),cprs:Lector.cprs,tipos:Lector.tipos,contravenciones:Lector.contravenciones,otras:Lector.otras};barra=()=>{};marco();franja('fcopia',{t:'¿Le pasaron una copia de los datos?'})}"); ok('ni al volver a abrir la app', not hay('#fcopia')); ok('sin errores', not er, er)
print('TODO BIEN' if not mal else f'FALLARON {len(mal)}: {mal}'); sys.exit(1 if mal else 0)
