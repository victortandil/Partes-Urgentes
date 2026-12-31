"""Mapa de la pantalla principal: hechos, infracciones y clima, colores por puesto y gestos. Datos inventados."""
import json, os, sys
from urllib.parse import parse_qs, urlparse
import servir_movil
from playwright.sync_api import sync_playwright
CAP = sys.argv[1] if len(sys.argv) > 1 else ''
PF = os.environ.get('PARTES_PERFIL', 'tandil'); servir_movil.abrir(8399); mal = []
def ok(t, v, x=''):
    print('OK ' if v else 'MAL', t, '' if v else str(x)[:900], flush=True)
    if not v: mal.append(t)
with sync_playwright() as p:
    nav = p.chromium.launch()
    for an, al in ((412, 900), (1280, 900)):
        c = nav.new_context(viewport={'width': an, 'height': al}, bypass_csp=False); g = c.new_page(); er = []; g.on('pageerror', lambda e: er.append(str(e.stack)[:400]))
        CLIMA = {'n': 0, 'ok': True}; K = [0, 2, 3, 45, 61, 95, 71, 1, 82, 0, 3]
        def clima(r):
            CLIMA['n'] += 1; CLIMA['u'] = r.request.url
            if not CLIMA['ok']: return r.abort()
            n = len(parse_qs(urlparse(r.request.url).query)['latitude'][0].split(',')); D = ['2026-10-%d' % x for x in range(17, 24)]
            r.fulfill(status=200, headers={'Access-Control-Allow-Origin': '*'}, content_type='application/json', body=json.dumps([{'current': {'temperature_2m': 21.4 + i, 'relative_humidity_2m': 60, 'apparent_temperature': 20.1, 'weather_code': K[i % 11], 'wind_speed_10m': 18.6 + i, 'wind_direction_10m': 135, 'wind_gusts_10m': 40, 'is_day': int(i != 9)}, 'daily': {'time': D, 'weather_code': [3] * 7, 'temperature_2m_max': [25] * 7, 'temperature_2m_min': [9] * 7, 'precipitation_sum': [1, 2, 3.5, 12.4, 0, 0, 7], 'precipitation_probability_max': [50] * 7}} for i in range(n)]))
        g.route('https://api.open-meteo.com/**', clima)
        g.goto('http://127.0.0.1:8399/'); g.wait_for_timeout(1500)
        g.evaluate("""()=>{const D0=Date;window.Date=class extends D0{constructor(...a){a.length?super(...a):super(window.HOY_||'2026-10-20T12:00:00-03:00')}};window.Date.now=()=>D0.now();
          S.est={...(S.est||{}),contravenciones:Lector.contravenciones,otras:Lector.otras,cprs:CPRS_P,tipos:Lector.tipos};S.u={rol:'coordinacion'};let id=0;const l=[],H=(cpr,tipo,f)=>l.push({id:++id,nro:id,anio:2026,cpr,tipo,fecha:f,hora:'10:00',sintesis:'x',lat:null,lon:null,avisos:[],archivos:[],imputados:0,recibido:f+' 10:00',estado:'ok'});
          CPRS_P.forEach((c,i)=>{for(let j=0;j<20-i;j++)H(c,'Robo',j%2?'2025-11-05':'2026-05-05');for(let j=0;j<(i?i*3:1200);j++)H(c,'Infracción SENASA','2026-04-04')});S.hechos=imputar(l);api=async r=>r==='avisos'?{pend:[],conf:{}}:{};marco();ir('inicio')}""")
        g.wait_for_timeout(1000); C = g.evaluate('CPRS_P'); N = len(C)
        lee = lambda: g.evaluate("(()=>{const T=[...document.querySelectorAll('svg.juris .txj')],r={};[...document.querySelectorAll('svg.juris g[role=button]')].forEach((x,i)=>{const b=x.querySelector('.bor');r[CARTO_CPR[x.getAttribute('aria-label').split(':')[0]]]=[(T[i].querySelector('.n')||{}).textContent,b?b.getAttribute('class').slice(4):'',T[i].querySelectorAll('.i').length]});return r})()")
        pisa = lambda: g.evaluate("(()=>{const c=[...document.querySelectorAll('svg.juris .txj')].map(t=>[t.textContent,t.getBoundingClientRect()]),r=[];c.forEach(([n,a],i)=>c.forEach(([m,b],j)=>{if(j>i&&a.left<b.right-3&&b.left<a.right-3&&a.top<b.bottom-4&&b.top<a.bottom-4)r.push(n+' / '+m)}));return r})()")
        def foto(n):
            if CAP: g.evaluate("document.querySelector('.porta figure').scrollIntoView({block:'center'})"); g.wait_for_timeout(200); g.locator('.porta figure').screenshot(path=f'{CAP}/j_{PF}_{an}_{n}.png')
        modo = lambda: g.evaluate('JUR.m')
        def desliza(dx, dy):
            g.evaluate("document.querySelector('.porta figure').scrollIntoView({block:'center'})"); b = g.locator('svg.juris').bounding_box(); x, y = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
            g.mouse.move(x, y); g.mouse.down()
            for i in range(1, 6): g.mouse.move(x + dx * i / 5, y + dy * i / 5)
            g.mouse.up(); g.wait_for_timeout(900)
        # intervalo general: de entrada, el año en curso. Se cambia con el botón del mapa y vale para las demás pantallas
        r = lee(); ok(f'{an}: de entrada, solo el año en curso', [r[c][0] for c in C] == [str(10 - i // 2) for i in range(N)] and '2026' in g.inner_text('.chint') and g.evaluate('rango()') == ['2026-01-01', '2026-10-20'], (r, g.inner_text('.chint')))
        b = g.locator('.chint').bounding_box(); ok(f'{an}: el botón es chico pero se puede tocar', 32 <= b['height'] <= 40 and b['width'] < 170, b); foto('chip')
        def pone(t): g.locator('.chint').click(); g.wait_for_timeout(300); CAP and g.screenshot(path=f'{CAP}/j_{PF}_{an}_inter.png'); g.locator('dialog .intl button', has_text=t).click(); g.wait_for_timeout(500)
        g.evaluate("S.f.per='7'"); g.evaluate("ir('inicio')"); g.wait_for_timeout(300); ok(f'{an}: al volver al inicio rige el general', g.evaluate('S.f.per') == 'anio')
        g.evaluate("window.HOY_='2027-01-01T00:01:00-03:00';DIA_I='2026-12-31';ir('inicio')"); g.wait_for_timeout(500); r = lee(); ok(f'{an}: el 1 de enero arranca de cero', all(r[c][0] == '0' for c in C) and '2027' in g.inner_text('.chint') and g.evaluate('S.hechos.length') > 1000, r); foto('enero')
        pone('Año 2026'); r = lee(); ok(f'{an}: y el año anterior se puede ver', [r[c][0] for c in C] == [str(10 - i // 2) for i in range(N)] and g.evaluate('rango()') == ['2026-01-01', '2026-12-31'], r)
        g.locator('.chint').click(); g.wait_for_timeout(300); g.locator('dialog .intl button', has_text='Elegir fechas').click(); g.fill("dialog [aria-label=Desde]", '2025-11-01'); g.fill("dialog [aria-label=Hasta]", '2025-11-30'); g.click('text=Usar estas fechas'); g.wait_for_timeout(500); r = lee(); ok(f'{an}: fechas elegidas', [r[c][0] for c in C] == [str((20 - i) // 2) for i in range(N)], r)
        ok(f'{an}: queda guardado en el equipo', g.evaluate("(()=>{INTER=null;return [inter().per,inter().desde]})()") == ['elegir', '2025-11-01']); g.evaluate("window.HOY_=null;ir('inicio')"); pone('Todo lo leído')
        r = lee();
        ok(f'{an}: con todo lo leído, los hechos de todos los años', [r[c][0] for c in C] == [str(20 - i) for i in range(N)] and not any(r[c][2] for c in C), r)
        ok(f'{an}: sin bordes de color', not any(r[c][1] for c in C) and g.locator('.porta figcaption i.bo').count() == 0, r); ok(f'{an}: hechos, no se pisan', not pisa(), pisa()); foto('h')
        desliza(-120, 0); r = lee()
        ok(f'{an}: de costado pasa a infracciones', modo() == 'i' and r[C[0]][0] == '1.200', r); ok(f'{an}: deslizar no abre nada', g.evaluate('S.vista') == 'inicio' and g.locator('dialog').count() == 0); foto('i')
        desliza(120, 0); ok(f'{an}: para el otro lado vuelve', modo() == 'h'); desliza(15, 0); ok(f'{an}: un toque corrido no lo da vuelta', modo() == 'h'); desliza(0, 120); desliza(0, -120); ok(f'{an}: para arriba y abajo no cambia', modo() == 'h')
        CLIMA['ok'] = False; desliza(120, 0); g.wait_for_timeout(300); ok(f'{an}: sin internet lo dice', modo() == 'c' and 'No se pudo bajar' in g.inner_text('figcaption'), g.inner_text('figcaption')); g.evaluate("()=>{JUR.mal=0;}"); CLIMA['ok'] = True
        desliza(-120, 0); ok(f'{an}: después del clima vuelven los hechos', modo() == 'h'); desliza(120, 0); g.wait_for_timeout(500); t = g.evaluate("document.querySelector('svg.juris').textContent"); ok(f'{an}: clima en los once', modo() == 'c' and g.locator('svg.juris .g').count() == 11 and '12,4 mm' in t and 'SE 19 km/h' in t and '21°' in t, t); ok(f'{an}: clima, no se pisan', not pisa(), pisa()); foto('c')
        ok(f'{an}: solo se manda la ubicación de los partidos', set(parse_qs(urlparse(CLIMA['u']).query)) == {'latitude', 'longitude', 'current', 'daily', 'past_days', 'forecast_days', 'timezone'}, CLIMA['u'])
        n = CLIMA['n']; g.locator('.jmod button', has_text='Infracciones').click(); g.wait_for_timeout(800); g.locator('.jmod button', has_text='Clima').click(); g.wait_for_timeout(800); ok(f'{an}: con los botones, sin volver a bajar', modo() == 'c' and CLIMA['n'] == n, (modo(), CLIMA['n'], n))
        g.locator('svg.juris g[role=button]').first.click(); g.wait_for_timeout(400); x = g.inner_text('dialog'); ok(f'{an}: ficha del clima', '6,5 mm' in x and 'Próximos días' in x and 'Open-Meteo' in x, x); CAP and g.screenshot(path=f'{CAP}/j_{PF}_{an}_f.png'); g.evaluate("$('dialog').close()")
        g.evaluate("()=>{JUR.m='h';S.u={rol:'cpr',cpr:CPRS_P[1]};marco();ir('inicio')}"); g.wait_for_timeout(500); ok(f'{an}: el CPR ve solo lo suyo y sin color', g.locator('svg.juris .n').count() == 1 and g.locator('svg.juris .bor').count() == 0); ok(f'{an}: sin errores', not er, er); c.close()
print('TODO BIEN' if not mal else f'FALLARON {len(mal)}: {mal}'); sys.exit(1 if mal else 0)
