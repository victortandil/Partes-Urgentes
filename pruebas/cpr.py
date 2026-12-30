"""Radiogramas de jefe a cargo, página del CPR y fichas de establecimientos. Todo con datos inventados."""
import sys, time
import servir_movil
from playwright.sync_api import sync_playwright
CAP = sys.argv[1] if len(sys.argv) > 1 else ''
servir_movil.abrir(8393)
mal = []
def ok(t, v, x=''):
    print('OK ' if v else 'MAL', t, '' if v else x)
    if not v: mal.append(t)
def foto(g, n):
    if CAP: g.screenshot(path=f'{CAP}/{n}.png')
T=[("Informo a Ud. qué en fecha y hora se encuentra a cargo de este Comando de Prevención Rural Benito Juárez ., Subcomisario Legajo 900.084 Inventada Marianela, abonado telefónico 02281-400401 hasta el día lunes 28 de Diciembre del Cte. a las 08.00hs. Es cuanto informo a usted.-","INFORMAR JEFE DE TURNO"),
("Informo que el Subcomisario Leg. 900.084 INVENTADA MARIANELA quedará a cargo de la dependencia desde el día 30/12/2026 a las 20:00 hs hasta el día 04/01/2027 a las 08:00 hs, por licencia del titular Comisario FICTICIO JUAN.",""),
("Se informa que durante el fin de semana estará de turno como jefe de turno Capitan Leg. 900.090 SUPUESTO PEDRO, cel 2281-15-400500",""),
("Queda a cargo del C.P.R. el Teniente SUPUESTO PEDRO los días 25, 26 y 27 de diciembre",""),
("Informo que el Comisario FICTICIO JUAN reasume la jefatura de este CPR en la fecha.",""),
("Sale móvil R.O. 45.101 a cargo de Sargento Leg. 900.091 PRUEBA LUIS a la ciudad de Tandil.",""),
("Se informa que se suspende operativo. Fdo. Capitan SUPUESTO PEDRO, jefe de turno.",""),
("Se encuentra a cargo de esta dependencia Subcomisario INVENTADA MARIANELA hasta nuevo aviso.","")]
with sync_playwright() as p:
    g=p.chromium.launch().new_page(viewport={'width':412,'height':1300}); er=[]; g.on('pageerror',lambda e:er.append(str(e))); g.goto('http://127.0.0.1:8393/'); time.sleep(1.5)
    r=g.evaluate("""T=>{S.est={...(S.est||{}),contravenciones:Lector.contravenciones,otras:Lector.otras,cprs:Lector.cprs,tipos:Lector.tipos};S.u={rol:'coordinacion'};DOCS=new Map();PLAN=[];PLAN.marca=S.marca;const P=(l,n,j,f,c='Juárez')=>({t:'personal',cpr:c,legajo:l,nombre:n,jer:j,funcion:f,regimen:'',horario:'',telefono:'2281-15-400111',rec:iso(new Date())+' 08:00'});
      REC=Object.fromEntries('movil auto conducir licencia arma chaleco fono datos carrera equipo total operativo contacto traslado junta hist operHist recHist licHist'.split(' ').map(x=>[x,[]]));REC.marca=S.marca;REC.mvs=new Map();REC.direcciones={};REC.avisos=[];REC.radios=[];REC.personal=[P('900080','Ficticio Juan','Comisario','JEFE'),P('900084','Inventada Marianela','Subcomisario','2DA JEFA'),P('900090','Supuesto Pedro','Capitán','JEFE DE TURNO'),P('900615','Modelo Falso Pedro Tomas','Oficial Ayudante','OFICIAL DE SERVICIO')];S.hechos=[];unificar(REC,PLAN);
      return T.map(([t,a],i)=>{const r=Recursos.radio({cpr:'Juárez',nombre:'RADIOGRAMA 7.doc',asunto:a,recibido:'2026-12-24 21:00',texto:'RADIOGRAMA 7/26\\nPROCEDENCIA: CPR JUAREZ\\nFECHA: 24/12/2026\\nHORARIO: 20:00\\nTRANSMITIÓ: AYUDANTE MODELO TOMÁS\\nTEXTO: '+t});const x=Jefes.leer(r);return [r.tipo,x&&(x.vuelve?'vuelve':[x.l,x.n,x.k,x.a,x.ha,x.b,x.hb,x.tel].join('|')),i?'':conVinculos(r.firma,r.cpr,[],true).map(z=>z.dataset?z.dataset.leg+'/'+(z.querySelector('.ins')||{}).title:z).join('')]})}""",T)
    ok('reconoce a quien transmite solo como Ayudante', '900615/Oficial Ayudante' in r[0][2], r[0])
    for i, l in ((0,'900084'),(1,'900084'),(2,'900090'),(3,'900090')): ok(f'jefe a cargo, forma {i+1}', r[i][1] and r[i][1].split('|')[0]==l, r[i])
    ok('reasume la jefatura', r[4][1]=='vuelve', r[4]); ok('un móvil a cargo de alguien no es jefe', not r[5][1], r[5]); ok('la firma del jefe de turno no es jefe a cargo', not r[6][1], r[6])
    g.evaluate("""()=>{const D=n=>iso(mas(new Date(),n)),F=f=>fch(f);const R=(n,f,t)=>Recursos.radio({cpr:'Juárez',nombre:'x.doc',asunto:'',recibido:f+' 21:00',texto:`RADIOGRAMA ${n}/26\\nPROCEDENCIA: CPR JUAREZ\\nFECHA: ${F(f)}\\nHORARIO: 20:00\\nTRANSMITIÓ: AYUDANTE MODELO TOMÁS\\nTEXTO: ${t}`});
      REC={...REC,radios:[R(1,D(-1),`Se encuentra a cargo de este Comando, Subcomisario Legajo 900.084 Inventada Marianela, abonado 02281-400401 hasta el día ${F(D(3))} a las 08:00 hs.`),R(2,D(-1),`Queda a cargo de este CPR Capitan Leg. 900.090 Supuesto Pedro desde el día ${F(D(8))} hasta el día ${F(D(10))}.`)]};unificar(REC,PLAN);REC.marca=S.marca;traerRecursos=async()=>REC;traerDocs=async()=>DOCS;traerPersonas=async()=>PERS;window.FIC={};api=async(r,m,d)=>r==='fichas'?m==='PUT'?(FIC[d.clave]=d.datos,{}):FIC:r==='avisos'?{pend:[],conf:{}}:[];
      S.hechos=[1,2,3].map(i=>({id:i,cpr:'Juárez',nro:i,anio:2026,tipo:i>1?'Hurto':'Infracción SENASA',fecha:D(-i),hora:'10:00',lugar:'x',avisos:[],personas:[],lat:null,lon:null,extracto:'',calificacion:'',modalidad:'',sintesis:'',secuestrados:'',sustraidos:''}));ANTE={v:new Map(),l:[]};previosA=()=>[];verHechos_=0;marco();}""")
    time.sleep(1); g.set_viewport_size({'width':412,'height':2100})
    g.evaluate("DOCS.set('VAD|Juárez',{rec:iso(new Date()),ent:[{g:'prod',r:'Criadero de cerdos',t:'Granja Inventada',d:['Responsable: Persona Falsa','RUTA 3 KM 400, TEL 2281-400400, CUIT 30-00000000-7']},{g:'prod',r:'Frigorífico',t:'Frigorifico B. Juarez SA',d:['Avenida Falsa 100']},{g:'prod',r:'Carnicería',t:'Falsa',d:[]}],err:[],cua:{}});irCpr('Juárez')")
    time.sleep(1.5); foto(g,'j1'); t=g.inner_text('main')
    ok('la página del CPR dice quién está a cargo', 'Inventada Marianela' in t and 'A cargo ahora' in t, t[:300]); ok('y el jefe', 'Ficticio Juan' in t); ok('y el próximo jefe de turno', 'Próximo jefe de turno' in t)
    ok('chips de hechos, infracciones y otros', all(x in t for x in ('Hechos','Infracciones','Otros'))); ok('campo y producción', 'explotaciones agropecuarias' in t)
    ok('no cuenta dos veces la misma firma', g.evaluate("rubrosDe('Juárez',DOCS.get('VAD|Juárez').ent).find(x=>x.pub==='car').l.length")==1)
    g.get_by_role('button',name='criaderos de cerdos').click(); time.sleep(.6); g.locator('dialog').get_by_text('Granja Inventada').click(); time.sleep(.8); foto(g,'j4'); t=g.inner_text('dialog')
    ok('la ficha trae CUIT, responsable, teléfono y mapa', all(x in t for x in ('30-00000000-7','Persona Falsa','2281-400400','Google Maps')) and '30-00000000 ' not in t.replace(chr(10),' '), t)
    g.get_by_role('button',name='Completar datos').click(); time.sleep(.5); g.fill('dialog input[name=rep]','Otra Falsa'); g.fill('dialog input[name=cuit]','123'); g.locator('dialog').get_by_role('button',name='Guardar').click(); time.sleep(.5); ok('no acepta un CUIT incompleto', not g.evaluate("Object.keys(FIC).length"))
    g.fill('dialog input[name=cuit]','30-00000000-7'); g.locator('dialog').get_by_role('button',name='Guardar').click(); time.sleep(1); t=g.inner_text('dialog'); ok('lo cargado a mano queda', 'Otra Falsa' in t, t)
    g.evaluate("$('dialog').close();S.loc={c:'Azul',v:'resumen'};irCpr('Azul')"); time.sleep(1); foto(g,'j5'); g.get_by_role('button',name='mataderos, frigoríficos').click(); time.sleep(.5); foto(g,'j6'); g.locator('dialog').get_by_text('Azul Natural Beef').click(); time.sleep(.6); foto(g,'j7'); ok('sin vademécum igual muestra lo publicado', '30-71522827-7' in g.inner_text('dialog'))
    ok('cada firma tiene su fuente y ningún CUIT de persona', g.evaluate("Object.values(FIRMAS).every(f=>(f.p||(f.f||[]).length)&&(f.f||[]).every(k=>FUENTES_P[k])&&(!f.cuit||/^3[03]-\\d{8}-\\d$/.test(f.cuit)&&(()=>{const n=f.cuit.replace(/-/g,''),m=[5,4,3,2,7,6,5,4,3,2],r=11-m.reduce((a,x,i)=>a+x*n[i],0)%11;return (r===11?0:r)===+n[10]})()))"), g.evaluate("Object.values(FIRMAS).filter(f=>f.cuit&&(()=>{const n=f.cuit.replace(/-/g,''),m=[5,4,3,2,7,6,5,4,3,2],r=11-m.reduce((a,x,i)=>a+x*n[i],0)%11;return (r===11?0:r)!==+n[10]})()).map(f=>f.n)"))
    ok('cada lista de los once partidos apunta a una firma', g.evaluate("Object.values(PROD_P).every(p=>Object.keys(p).filter(k=>Array.isArray(p[k])).every(k=>p[k].every(i=>FIRMAS[i]))&&Object.keys(p).filter(k=>Array.isArray(p[k])).every(k=>RUB_P.some(r=>r[3]===k)))"))
    g.evaluate("$('dialog').close();Object.assign(S.f,{cpr:'Juárez',per:'30',clase:'D'});ir('hechos')"); time.sleep(1); foto(g,'j2'); ok('en Hechos dice quién está a cargo', 'Inventada Marianela' in g.inner_text('main'))
    g.evaluate("informe('p','900084')"); time.sleep(1.2); foto(g,'j3'); ok('chip de turno en el efectivo', 'A cargo del CPR Juárez' in g.inner_text('dialog'))
    g.evaluate("$('dialog').close()")
    r=g.evaluate("""async()=>{const d=n=>iso(mas(new Date(),-n)),ch=(l,n)=>[{legajo:l,nombre:n}],PL=[];for(let i=0;i<170;i++)PL.push({cpr:'Juárez',fecha:d(i),recibido:d(i)+' 08:00',recorren:2,versiones:[{nombre:'x'}],moviles:[
        {ro:'91988',lugar:i%2?'El Molino':'Dto. El Molino',estado:'recorre',antes:[],choferes:i>=150?ch('900703','Tercera Falsa'):i>=60&&i<67?ch('900701','Primera Falsa'):i===52?ch('900701','Primera Falsa'):i===50?ch('900704','Cuarta Falsa'):ch('900799','Activo Total')},
        {ro:'91958',lugar:'',estado:'recorre',antes:[],choferes:i>=48&&i<55?ch('900702','Segunda Falsa'):ch('900798','Otro Activo')},{ro:'91000',lugar:'Taller Mecánico',estado:'mecanica',antes:[],choferes:[]}]});
      PL.marca=S.marca;PLAN=PL;traerPlanillas=async()=>PL;REC={...REC,personal:[],radios:[]};REC.marca=S.marca;S.hechos=[];unificar(REC,PL);DOCS.set('VAD|Juárez',{rec:d(1),ent:[],per:['900701','900702','900703','900799','900798','900801','900802','900803','900804','900805','900806']});ponZ({});
      const l=inactivos('Juárez',REC,PL),A=[];masAlertas((...x)=>A.push(x),{});const tx=k=>{const x=l.find(y=>y.l===k);return x?textoInac(x):''};
      return {al:l.map(x=>x.l).sort(),pu:l.puestos.map(x=>[x.l,x.pu.n,x.pu.veces,x.pu.tot,textoNv(x).trim()].join('|')),a:A.filter(x=>x[0]==='inactivos').length,t3:tx('900703'),t4:tx('900704'),t2:tx('900702'),n:[...puestos(PL).P.get('Juárez').values()].map(x=>x.n+x.movil).join(),k:['DTO EL MOLINO','Gualicho','El Gualichu','Villa Prueba','PRUEBA'].map(clavePu).join()}}""")
    ok('el que manejaba el móvil de un puesto no figura como sin servicio', r['pu']==[r['pu'][0]] and r['pu'][0].startswith('900701|') and '|8|8|' in r['pu'][0] and 'Figura en la nómina' in r['pu'][0], r)
    ok('los demás siguen en la alerta', r['al']==['900702','900703','900704'] and r['a']==3, r)
    ok('si pasó mucho tiempo pide confirmarlo', 'conviene confirmar' in r['t3'], r['t3']); ok('si no está en la nómina lo dice', 'No figura en la nómina' in r['t4'], r['t4']); ok('el de la base no se da por puesto', 'puesto' not in r['t2'].replace('puede',''), r['t2'])
    ok('un taller no es un puesto', r['n'] in ('El Molino91988','Dto. El Molino91988'), r['n']); ok('el mismo puesto escrito distinto', r['k']=='MOLINO,GUALICHU,GUALICHU,PRUEBA,PRUEBA', r['k'])
    g.evaluate("S.ctl.v='inactivos';S.ctl.c='Juárez';ir('control')"); time.sleep(1.5); foto(g,'p1'); t=g.inner_text('main'); ok('vista con los puestos aparte', 'en puestos de vigilancia' in t and 'Primera Falsa' in t, t[:600])
    g.evaluate("informe('p','900701')"); time.sleep(1); foto(g,'p2'); g.get_by_role('button',name='Confirmar que está ahí').click(); time.sleep(1.2); foto(g,'p3'); t=g.inner_text('dialog'); ok('se confirma en la ficha', 'Está en Puesto' in t and '900701' in str(g.evaluate("Object.keys(FIC).join()")), t[:500])
    ok('y deja de contarse', g.evaluate("inactivos('Juárez',REC,PLAN).puestos.length")==0)
    g.evaluate("$('dialog').close();irCpr('Juárez')"); time.sleep(1.5); g.get_by_role('heading',name='Puestos de vigilancia').scroll_into_view_if_needed(); foto(g,'p4'); g.locator('main').get_by_text('El Molino').first.click(); time.sleep(.5); foto(g,'p5'); ok('detalle del puesto', 'Tercera Falsa' in g.inner_text('dialog'))
    ok('sin errores de la app', not er, er)
print('TODO BIEN' if not mal else f'FALLARON {len(mal)}: {mal}'); sys.exit(1 if mal else 0)
