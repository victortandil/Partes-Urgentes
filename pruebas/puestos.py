"""Puestos de vigilancia de cada CPR: de dónde salen, quién figura y su marca en los mapas. Datos inventados."""
import os, sys, time
import servir_movil
from playwright.sync_api import sync_playwright
CAP = sys.argv[1] if len(sys.argv) > 1 else ''; servir_movil.abrir(8404); mal = []
def ok(t, v, x=''):
    print('OK ' if v else 'MAL', t, '' if v else str(x)[:900], flush=True)
    if not v: mal.append(t)
VADE = """DEPENDENCIAS POLICIALES DEL PARTIDO

PUESTO DE VIGILANCIA “PARAJE EL INVENTADO”:
Zona Rural – El Inventado - Tel. 2281-15-400469 – Vía radial
A cargo: MAYOR PEDRO ANTONIO SUPUESTO.-
Perteneciente a C.P.R. Benito Juárez

PUESTO DE VIGILANCIA ESTACIÓN AJENA:
Planta Urbana – Ajena - Tel. 2294-400607
Encargado: SARGENTO JUAN FICTICIO

PUESTO DE VIGILANCIA “CERRADO”:
Planta Urbana – Cerrado - Vía radial
Actualmente se encuentra inoperativo siendo dependiente de otra Subestación.-

BASE OPERATIVA:
Estación Ferroviaria - Tel. 2281-400529"""
with sync_playwright() as p:
    nav = p.chromium.launch()
    for an, al in ((412, 900), (1280, 900)):
        g = nav.new_context(viewport={'width': an, 'height': al}).new_page(); er = []; g.on('pageerror', lambda e: er.append(str(e.stack)[:500])); g.goto('http://127.0.0.1:8404/'); time.sleep(1.5)
        ent = g.evaluate("t=>Vade.leer(Vade.deTexto(t)).ent.filter(e=>e.g==='post')", VADE)
        ok(f'{an}: el vademécum distingue los del CPR, los ajenos y los inoperativos', [('Depende del CPR' in e['d'], 'Inoperativo' in e['d']) for e in ent] == [(True, False), (False, False), (False, True)] and 'Encargado: Mayor Pedro Antonio Supuesto' in ent[0]['d'] and any('400469' in d for d in ent[0]['d']), ent)
        g.evaluate("""ent=>{const C=CPRS_P,d=n=>iso(mas(new Date(),-n)),ch=(l,n)=>({legajo:l,nombre:n,jerarquia:'Sargento'}),M=(ro,estado,lugar,detalle,choferes)=>({ro,estado,lugar,detalle,choferes,antes:[]});window.FI={};window.PUT_=[];
          const pl=[];for(let i=0;i<7;i++)pl.push({cpr:'Azul',fecha:d(i),efectivos:6,superficie:1,recorren:1,total:3,km:null,avisos:[],recibido:d(i)+' 07:00',nombre:'x',moviles:[M('45101','recorre','Cachari','',[ch(i%2?'900101':'900102',i%2?'Modelo Ana':'Prueba Luis')]),M('45102','recorre',i<2?'Ruido':'','',[ch('900103','Otro Jose')])]});
          pl.push({cpr:'Juárez',fecha:d(1),efectivos:6,superficie:1,recorren:1,total:3,km:null,avisos:[],recibido:d(1)+' 07:00',nombre:'x',moviles:[M('45103','puesto','','PUESTO DE VIGILANCIA EL INVENTADO',[])]});
          pl.push({cpr:'Tandil',fecha:d(1),efectivos:6,superficie:1,recorren:1,total:3,km:null,avisos:[],recibido:d(1)+' 07:00',nombre:'x',moviles:[M('45104','recorre','','',[ch('900104','Nadie Carlos')])]});
          const libros=[{id:'a',cpr:'Las Flores',nombre:'PUESTOS.xlsx',recibido:d(3)+' 08:00',hojas:[{n:'GEO',f:[['N°','LUGAR','LATITUD','LONGITUD'],['1','PUESTO DE VIGILANCIA EL FICTICIO','-36.2510','-59.3010'],['2','PUESTO VIAL RUTA 3','-36.1','-59.1'],['3','ESTANCIA LA PRUEBA','-36.2','-59.2']]}]}];
          S.est={...(S.est||{}),contravenciones:Lector.contravenciones,otras:Lector.otras,cprs:C,tipos:Lector.tipos};S.u={rol:'coordinacion'};S.marca='m1';S.hechos=[];DOCS=new Map([['VAD|Juárez',{t:'VAD',cpr:'Juárez',rec:d(9)+' 10:00',mid:'v',ent,per:[]}]]);DOCS.marca=S.marca;
          api=async(r,m,x)=>{if(r==='planillas')return structuredClone(pl);if(r==='recursos')return{libros:structuredClone(libros),radios:[]};if(r==='fichas'){if(m==='PUT'){PUT_.push(x);FI[x.clave]=x.datos;return{}}return{...FI}}if(r==='avisos')return{pend:[],conf:{}};if(r==='documentos')return[...DOCS.values()];return{}};marco();ir('inicio')}""", ent)
        g.wait_for_timeout(2500); l = g.evaluate("todosPV().map(x=>[x.cpr,x.n,x.ef.size,x.p,x.dePos,[...x.de]])"); d = {x[1]: x for x in l}
        ok(f'{an}: aparecen los cuatro orígenes y nada más', sorted((x[0], x[1].split()[-1]) for x in l) == [('Azul', 'Cachari'), ('Juárez', 'Inventado'), ('Las Flores', 'Ficticio')], l)
        ok(f'{an}: los choferes del puesto', d.get('Cachari', [0] * 6)[2] == 2, l); ok(f'{an}: ubicado por la localidad, y lo dice', 'aproximada' in str(d.get('Cachari', [''] * 5)[4]), l); ok(f'{an}: ubicado por la planilla', next((x[3] for x in l if x[0] == 'Las Flores'), None) == [-36.251, -59.301], l); ok(f'{an}: el que no se sabe dónde queda no se inventa', next((x[3] for x in l if x[0] == 'Juárez'), 1) is None, l)
        ok(f'{an}: marcas en el mapa principal', g.locator('svg.juris .pv').count() == 2 and '3 puestos de vigilancia, 1 sin ubicar' in g.inner_text('.pvl'), g.locator('svg.juris .pv').count())
        r = g.evaluate("[['Juárez','PARAJE EL LUCHADOR'],['Juárez','ESTACION LOPEZ'],['Las Flores','Dto. El Trigo'],['Las Flores','Gualichu'],['Azul','16 de Julio'],['Juárez','Bunge'],['Azul','Paraje Inexistente'],['Azul','SAN']].map(([c,n])=>!!lugarPV(c,clavePV(n)))"); ok(f'{an}: los parajes y estaciones conocidos tienen lugar, los demás no', r == [True] * 6 + [False] * 2, r)
        if CAP: g.evaluate("document.querySelector('.porta figure').scrollIntoView({block:'center'})"); g.wait_for_timeout(300); g.screenshot(path=f'{CAP}/pv_ini_{an}.png')
        g.locator('svg.juris .pv').first.click(); g.wait_for_timeout(300); t = g.inner_text('dialog'); ok(f'{an}: al tocar la marca se abre el puesto con su gente', 'Cachari' in t and 'Modelo Ana' in t and 'Prueba Luis' in t, t); CAP and g.screenshot(path=f'{CAP}/pv_fic_{an}.png'); g.evaluate("document.querySelector('dialog').close()")
        g.locator('.pvl').click(); g.wait_for_timeout(300); ok(f'{an}: la lista completa', all(x in g.inner_text('dialog') for x in ('Cachari', 'Inventado', 'Ficticio')), g.inner_text('dialog')); g.evaluate("document.querySelector('dialog').close()")
        g.evaluate("S.loc.c='Juárez';S.loc.v='inf';ir('localidades')"); g.wait_for_timeout(1500); t = g.text_content('#vista'); S0 = g.evaluate('S.loc.v'); ok(f'{an}: en el informe del CPR, el puesto, el encargado y el móvil', 'Puestos de vigilancia (1)' in t and 'Mayor Pedro Antonio Supuesto' in t and 'encargado según el vademécum' in t and '45.103' in t and 'Ajena' not in t, (S0, t[:1500]))
        if CAP: g.locator('[data-pv]').first.screenshot(path=f'{CAP}/pv_cpr_{an}.png')
        g.evaluate("S.loc.c='Azul';ir('localidades')"); g.wait_for_timeout(1200); t = g.text_content('#vista'); ok(f'{an}: y en los otros CPR', 'Puestos de vigilancia (1)' in t and 'Modelo Ana' in t and 'Ruido' not in t, t[:1200]); CAP and g.locator('[data-pv]').first.screenshot(path=f'{CAP}/pv_azul_{an}.png')
        g.evaluate("S.loc.c='Tandil';ir('localidades')"); g.wait_for_timeout(1200); ok(f'{an}: el que no tiene, lo dice', 'Ni las planillas ni el vademécum' in g.text_content('#vista'))
        g.locator('[data-pv] button', has_text='Agregar puesto').first.click(); g.fill('dialog [name=n]', 'La Prueba'); g.click('dialog button:has-text("Guardar")'); g.wait_for_timeout(500); ok(f'{an}: se puede agregar a mano', 'La Prueba' in g.inner_text('dialog') and 'Todavía no se sabe' in g.inner_text('dialog'), g.inner_text('dialog'))
        g.click('dialog button:has-text("Ubicar en el mapa")'); g.wait_for_timeout(900); g.locator('#encima button.p').last.click(); g.wait_for_timeout(900); ok(f'{an}: y ubicar', g.evaluate("PUT_.at(-1).datos.lat<-36&&puestosDe('Tandil')[0].dePos") == 'puesta a mano', g.evaluate('PUT_'))
        g.evaluate("(()=>{const d=document.querySelector('dialog');d&&d.close();ir('mapa')})()"); g.wait_for_timeout(1000); ok(f'{an}: en la solapa Mapa también', g.locator('.pvm').count() == 3, g.locator('.pvm').count()); CAP and g.screenshot(path=f'{CAP}/pv_mapa_{an}.png')
        g.evaluate("S.u={rol:'cpr',cpr:'Azul'};marco();ir('inicio')"); g.wait_for_timeout(900); ok(f'{an}: el CPR ve solo los suyos', g.locator('svg.juris .pv').count() == 1, g.locator('svg.juris .pv').count()); ok(f'{an}: sin errores', not er, er)
print('TODO BIEN' if not mal else f'FALLARON {len(mal)}: {mal}'); sys.exit(1 if mal else 0)
