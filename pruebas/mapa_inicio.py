"""Mapa de la pantalla principal: hechos e infracciones del año y borde según el último hecho. Datos inventados."""
import os, sys, time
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
        c = nav.new_context(viewport={'width': an, 'height': al}); g = c.new_page(); er = []; g.on('pageerror', lambda e: er.append(str(e.stack)[:400]))
        g.clock.install(time='2026-10-20T12:00:00-03:00'); g.goto('http://127.0.0.1:8399/'); g.clock.run_for(2000); time.sleep(1)
        g.evaluate("""()=>{S.est={...(S.est||{}),contravenciones:Lector.contravenciones,otras:Lector.otras,cprs:CPRS_P,tipos:Lector.tipos};S.u={rol:'coordinacion'};let id=0;const l=[],H=(cpr,tipo,f)=>l.push({id:++id,nro:id,anio:2026,cpr,tipo,fecha:f,hora:'10:00',sintesis:'x',lat:null,lon:null,avisos:[],archivos:[],imputados:0,recibido:f+' 10:00',estado:'ok'});
          const n=CPRS_P,D=['2026-10-14','2026-10-13','2026-09-21','2026-09-20'];D.forEach((f,i)=>{H(n[i],'Robo',f);for(let j=0;j<(i===0?1200:3);j++)H(n[i],'Infracción SENASA','2026-10-19')});H(n[0],'Hurto','2025-12-31');H(n[0],'Infracción SENASA','2025-12-30');H(n[0],'Hurto','2026-01-01');H(n[4],'Infracción SENASA','2026-10-20');S.hechos=imputar(l);api=async r=>r==='avisos'?{pend:[],conf:{}}:{};marco();ir('inicio')}""")
        g.clock.run_for(1500); time.sleep(.6)
        r = g.evaluate("(()=>{const T=[...document.querySelectorAll('svg.juris .txj')];return [...document.querySelectorAll('svg.juris g[role=button]')].map((x,i)=>[x.getAttribute('aria-label'),T[i].querySelector('.n').textContent,T[i].querySelector('.i').textContent,(x.querySelector('.bor')||{getAttribute(){return ''}}).getAttribute('class')])})()"); C = g.evaluate('CPRS_P'); q = {k: next((x for x in r if x[0].replace('Benito ', '').startswith(k)), None) for k in C}
        ok(f'{an}: solo los del año', q[C[0]] and q[C[0]][1:3] == ['2', '1.200 infr.'], r)
        ok(f'{an}: rojo la última semana, naranja el último mes', [q[k][3] for k in C[:5]] == ['bor sem', 'bor mes', 'bor mes', '', ''], r)
        ok(f'{an}: una infracción no pinta el borde', q[C[4]][1:] == ['0', '1 infr.', ''], q[C[4]])
        t = g.inner_text('figcaption'); ok(f'{an}: la leyenda lo explica', 'Año 2026' in t and 'última semana' in t and 'último mes' in t, t)
        z = g.evaluate("(()=>{const c=[...document.querySelectorAll('svg.juris .txj text')].map(t=>[t.textContent,t.getBoundingClientRect()]),r=[];c.forEach(([n,a],i)=>c.forEach(([m,b],j)=>{if(j>i&&a.left<b.right&&b.left<a.right&&a.top<b.bottom-3&&b.top<a.bottom-3)r.push(n+' / '+m)}));return r})()"); ok(f'{an}: los textos no se pisan', not z, z)
        if CAP: g.screenshot(path=f'{CAP}/i_{PF}_{an}.png')
        g.evaluate("S.u={rol:'cpr',cpr:CPRS_P[1]};marco();ir('inicio')"); g.clock.run_for(800); ok(f'{an}: el CPR ve solo lo suyo', g.locator('svg.juris .n').count() == 1); ok(f'{an}: sin errores', not er, er); c.close()
print('TODO BIEN' if not mal else f'FALLARON {len(mal)}: {mal}'); sys.exit(1 if mal else 0)
