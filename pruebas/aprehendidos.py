"""Imputados por el art. 60 y aprehendidos: lectura de las frases y cómo se ven en estadísticas y comparativas. Todo inventado."""
import sys, time
import servir_movil
from playwright.sync_api import sync_playwright
CAP = sys.argv[1] if len(sys.argv) > 1 else ''
servir_movil.abrir(8396)
mal = []
def ok(t, v, x=''):
    print('OK ' if v else 'MAL', t, '' if v else x)
    if not v: mal.append(t)
def foto(g, n):
    if CAP: g.screenshot(path=f'{CAP}/{n}.png')
# texto, imputados que ya trae el parte, imputados que deben contarse, aprehendidos
F = [("Fiscalía dispone notificación del artículo 60 del C.P.P.", 0, 1, 0), ("Ordena not. art. 60, fijar domicilio.", 0, 1, 0), ("Se le cursa not art 60 y se retira.", 0, 1, 0), ("Not 60 y libre.", 0, 1, 0), ("Notificado 60 CPP.", 0, 1, 0), ("Notif. 60, surgir ampliaré", 0, 1, 0), ("Ordena notificación art 1 y 60 CPP para el morador.", 0, 1, 0), ("Se notificó a ambos ciudadanos del art. N° 60 del CPP.", 0, 2, 0), ("Se notifica de la formación de causa.", 0, 1, 0), ("Se notifica al ciudadano FALSO JUAN del art. 60 del CPP", 1, 1, 0),
     ("Personal en marco de orden de servicio 60/26 notifica novedad.", 0, 0, 0), ("Notificó novedad en ruta 60 km 12.", 0, 0, 0), ("Notificado de la infracción, a 60 metros de la tranquera.", 0, 0, 0), ("Not. infracción art. 60 de la ley 8031.", 0, 0, 0), ("Sin novedad.", 2, 2, 0),
     ("Se procede a la aprehensión de un masculino.", 0, 1, 1), ("Aprehensión de 02 menores de edad por robo.", 0, 2, 2), ("Se procede a la aprehensión de tres masculinos", 1, 3, 3), ("Se aprehendió a ambos sujetos.", 0, 2, 2), ("Se procedió a la aprehensión de los mismos.", 4, 4, 4), ("Aprehendidos recuperan la libertad art. 161 CPP", 2, 2, 2), ("Aprehendido, luego liberado.", 1, 1, 1), ("Secuestro y apreh. de imp. trasladado", 0, 1, 1), ("Se procede a la aprehención del causante", 1, 1, 1), ("Procedieron a la inmediata detención de los involucrados", 3, 3, 3),
     ("Sin aprehendidos.", 0, 0, 0), ("No se logró la aprehensión de los autores.", 0, 0, 0), ("Aprehendidos: no", 0, 0, 0), ("Autores ignorados, se trabaja a fines de lograr su aprehensión.", 0, 0, 0), ("Sin secuestros ni aprehendidos", 0, 0, 0)]
with sync_playwright() as p:
    g = p.chromium.launch().new_page(viewport={'width': 412, 'height': 1500}); er = []; g.on('pageerror', lambda e: er.append(str(e))); g.goto('http://127.0.0.1:8396/'); time.sleep(1.5)
    r = g.evaluate("""F=>{S.est={...(S.est||{}),contravenciones:Lector.contravenciones,otras:Lector.otras,cprs:Lector.cprs,tipos:Lector.tipos};return F.map(([t,n])=>{const s=situPenal({tipo:'Robo',sintesis:t,imputados0:n});return [s.im,s.ap]})}""", F)
    for (t, n, i, a), x in zip(F, r): ok(t[:60], x == [i, a], f'{x} y debía dar {[i, a]}')
    r = g.evaluate("""()=>{const h=(id,cpr,tipo,s,n,d)=>({id,nro:id,anio:2026,cpr,tipo,fecha:iso(mas(new Date(),-d)),hora:'10:00',sintesis:s,extracto:'',calificacion:'',modalidad:'',secuestrados:'',sustraidos:'',personal:'',confeccion:'',firma:'',ipp:'',fiscalia:'',lugar:'Campo Falso',localidad:'',partido:'',cuartel:'',zona:'',periodo:'',jurisdiccion:'',juzgado:'',esclarecido:null,lat:null,lon:null,avisos:[],archivos:[],imputados:n,gente:'',recibido:iso(new Date())+' 10:00',fecha_conocimiento:'',estado:'ok'});
      S.u={rol:'coordinacion'};S.hechos=imputar([h(1,'Tandil','Robo','Se procede a la aprehensión de 02 masculinos. Recuperan la libertad.',2,1),h(2,'Tandil','Abigeato','Ordena not. art. 60 CPP al morador.',0,2),h(3,'Azul','Caza o pesca ilegal','Se aprehendió a ambos.',2,3),h(4,'Azul','Hurto','Autores ignorados, sin aprehendidos.',0,2)]);
      REC=Object.fromEntries('personal radios movil auto conducir licencia arma chaleco fono datos carrera equipo total operativo contacto traslado junta hist operHist recHist licHist'.split(' ').map(x=>[x,[]]));REC.marca=S.marca;REC.mvs=new Map();REC.direcciones={};REC.avisos=[];PLAN=[];PLAN.marca=S.marca;DOCS=new Map();PERS={v:[],i:[],marca:S.marca};unificar(REC,PLAN);traerRecursos=async()=>REC;traerPlanillas=async()=>PLAN;traerPersonas=async()=>PERS;traerDocs=async()=>DOCS;traerControl=async()=>null;ANTE={v:new Map(),l:[]};traerAnte=async()=>ANTE;previosA=()=>[];marco();
      const base=S.hechos;api=async r=>{const m=/^hechos\\/(\\d+)/.exec(r);return m?{...base.find(h=>h.id===+m[1]),personas:[{rol:'Imputado',nombre:'PRIMERO FALSO'},{rol:'Imputado',nombre:'SEGUNDO FALSO'},{rol:'Víctima',nombre:'OTRO FALSO'}]}:r==='avisos'?{pend:[],conf:{}}:r==='hechos'?base:{}};
      S.f.clase='D';S.f.per='30';S.dat.v='partes';ir('datos');return S.hechos.map(h=>h.imputados).join()}""")
    ok('la notificación del art. 60 cuenta como hecho con imputado', r.split(',')[1] == '1', r); time.sleep(1); foto(g, 'a1'); t = g.inner_text('main').replace('\n', ' ')
    ok('estadísticas con aprehendidos', 'Aprehendidos' in t and 'Aprehendidos por CPR' in t, t[:500]); g.locator('button.kpi', has_text='Aprehendidos').click(); time.sleep(.5); foto(g, 'a2'); ok('la tarjeta abre los partes', '2 aprehendidos' in g.inner_text('dialog'), g.inner_text('dialog'))
    g.locator('dialog').get_by_text('PU 1').first.click(); time.sleep(1); foto(g, 'a3'); t = g.inner_text('dialog'); ok('la ficha marca a cada aprehendido', t.count('Aprehendido') >= 3 and 'también habla de libertad' in t, t[:700])
    for k in ('resu', 'trab', 'fren'):
        g.evaluate("k=>{if($('dialog'))$('dialog').close();S.dat.v='cmp';S.dat.t=k;S.dat.fc=k==='fren'?'Tandil':'';ir('datos')}", k); time.sleep(1.2); foto(g, 'a_' + k); t = g.inner_text('main'); ok(f'comparativa {k} con imputados y aprehendidos', 'Aprehendidos' in t and 'Imputados' in t, t[:500])
    r = g.evaluate("()=>{const m=iso(new Date()).slice(0,7),x=actividadMes('Tandil',m);return [cuerpoMes(x).map(n=>n.textContent).join(' ').includes('aprehendido'),sumaAp(S.hechos),sumaIm(S.hechos)]}"); ok('informe mensual y totales', r == [True, 4, 5], r)
    ok('sin errores', not er, er)
print('TODO BIEN' if not mal else f'FALLARON {len(mal)}: {mal}'); sys.exit(1 if mal else 0)
