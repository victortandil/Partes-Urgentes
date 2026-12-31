"""Estadísticas: porcentajes de la comparación, tarjetas que abren su informe, tildes para el informe a medida y ordenanzas municipales. Todo inventado."""
import sys, time
import servir_movil
from playwright.sync_api import sync_playwright
CAP = sys.argv[1] if len(sys.argv) > 1 else ''; ANCHO = int(sys.argv[2]) if len(sys.argv) > 2 else 412
servir_movil.abrir(8398)
mal = []
def ok(t, v, x=''):
    print('OK ' if v else 'MAL', t, '' if v else str(x)[:900], flush=True)
    if not v: mal.append(t)
def foto(g, n):
    if CAP: g.screenshot(path=f'{CAP}/{n}.png')
# cpr, cita, relato, resultado, nivel, texto que tiene que decir, texto que no
O = [('Azul', 'Art. 95, Dec. 1112/20, Ordenanza Municipal N° 4492/20', 'En la carnicería se solicita libreta sanitaria, de la cual carece.', 'ok', '', '', ''),
     ('Azul', 'Infracción art. 95 de la ordenanza municipal Nro: 4492/20 DEC 1112/20', 'El propietario del comercio manifiesta no poseer libreta sanitaria.', 'ok', '', '', ''),
     ('Azul', 'ART 68 Y ART 95 Ordenanza Municipal 4492/20', 'Comercio del rubro carnicería carece de habilitación municipal, a su vez carece de libreta sanitaria.', 'ok', '', '', ''),
     ('Azul', 'Art. 358 Ordenanza 4492/20', 'Se constata en la carnicería que carece de libreta sanitaria.', 'no', 'dud', 'el relato no cuenta ese hecho', ''),
     ('Azul', 'Art. 120 Ordenanza Municipal 4492/20', 'Se labra acta por falta municipal.', 'muni', 'dud', 'no tenemos el texto del art. 120', ''),
     ('Azul', 'Infracción municipal', 'Circulaba un camión por camino de tierra después de la lluvia.', 'no', 'dud', 'art. 358, Ordenanza 4.492/20 de Azul', ''),
     ('Juárez', 'Art. 4 Ordenanza Municipal 6225/25', 'Camión circulando por camino rural a las 24 horas de la lluvia.', 'ok', '', '', ''),
     ('Juárez', 'Infracción municipal', 'Realizaba un arreo de vacunos por camino rural después de la lluvia.', 'no', 'dud', 'art. 5, Ordenanza 6.225/25', ''),
     ('Juárez', 'Ordenanza Municipal N° 161/58', 'Camión circulando por camino rural a las 24 horas de la lluvia.', 'vieja', 'mal', '6.225/25', ''),
     ('Tandil', 'Art. 4 Ordenanza 3684/14', 'Camión por camino rural enlodado dentro de las 72 horas posteriores a la lluvia.', 'ajena', '', 'es de otro partido', ''),
     ('Las Flores', 'ART.57 ORDENANZA MINUCIPAL 335/25. ART. 10', 'Se labra infracción por circular en vehículo de carga pesada haciendo caso omiso a la cartelería.', 'muni', 'dud', 'No encontramos publicada la Ordenanza 335/25 de Las Flores', ''),
     ('Rauch', 'Infracción municipal', 'Camión circulando por camino rural enlodado a las 24 horas de la lluvia.', 'no', 'dud', 'de Rauch, que no encontramos publicada', ''),
     ('Azul', 'Art. 15 inc. B Res. 806/2025', 'En marco de la Ord. Scio 60/26, camión jaula carece de certificado de lavado y desinfección.', 'ok', '', '', 'rdenanza'),
     ('Tandil', 'Art. 61 Código de Faltas Ley 8031', 'Ingresaron al campo sin autorización del dueño.', 'ok', '', '', 'rdenanza')]
with sync_playwright() as p:
    g = p.chromium.launch().new_page(viewport={'width': ANCHO, 'height': 900 if ANCHO > 800 else 850}); er = []; g.on('pageerror', lambda e: er.append(str(e.stack)[:500])); g.goto('http://127.0.0.1:8398/'); time.sleep(1.5)
    g.evaluate("""()=>{S.est={...(S.est||{}),contravenciones:Lector.contravenciones,otras:Lector.otras,cprs:Lector.cprs,tipos:Lector.tipos};S.u={rol:'coordinacion'};let id=0;
      window.H_=(cpr,tipo,s,d,x)=>({id:++id,nro:id,anio:2026,cpr,tipo,fecha:iso(mas(new Date(),-d)),hora:'10:00',sintesis:s,extracto:'',calificacion:'',modalidad:'',secuestrados:'',sustraidos:'',personal:'',confeccion:'',firma:'',ipp:'',fiscalia:'',lugar:'Campo Falso',localidad:'',partido:'',cuartel:'',zona:'',periodo:'',jurisdiccion:'',juzgado:'',esclarecido:null,lat:null,lon:null,avisos:[],archivos:[],imputados:0,gente:'',recibido:iso(new Date())+' 10:00',fecha_conocimiento:'',estado:'ok',...(x||{})})}""")
    r = g.evaluate("O=>O.map(([c,q,s])=>{const h=H_(c,'Contravención municipal',s,3,{calificacion:q,fecha:'2026-12-01'}),x=Encuadre.de(h);return [x.r,x.nivel,textoEnc(h).join(' | '),x.cita.map(c=>c.join(' ')).join('; ')]})", O)
    for (c, q, s, res, niv, si, no), x in zip(O, r): ok(f'{c}, {q[:44]}', x[0] == res and (not niv or x[1] == niv) and si.lower() in x[2].lower() and (not no or no not in x[2]), x)
    r = g.evaluate("[...Citas.todas(mayus('Operativo Ord. Scio N° 60/26 y ORD 61/26. Ordenanza Nº 11.862, art. 4'))].filter(c=>c.t==='l').map(c=>c.id)"); ok('una orden de servicio no es una ordenanza', all(not x.startswith('O60') and not x.startswith('O61') for x in r), r)
    # estadísticas: el período anterior de Azul tiene un solo parte viejo; Tandil tiene los dos períodos enteros
    g.evaluate("""()=>{const l=[];for(let i=0;i<40;i++)l.push(H_('Azul','Infracción de tránsito','Circula sin seguro',i%28,{calificacion:'ART 40 INC C LEY 24.449'}));l.push(H_('Azul','Infracción de tránsito','Circula sin seguro',44));
      for(let i=0;i<30;i++)l.push(H_('Tandil','Infracción de tránsito','Circula sin seguro',i%28,{calificacion:'ART 40 INC C LEY 24.449',partido:'Tandil',cuartel:'II'}));for(let i=0;i<20;i++)l.push(H_('Tandil','Infracción de tránsito','Circula sin seguro',31+i,{calificacion:'ART 40 INC C LEY 24.449'}));for(let i=0;i<20;i++)l.push(H_('Tandil','Infracción de tránsito','Circula sin seguro',61+i));
      for(let i=0;i<6;i++)l.push(H_('Tandil','Robo','Autores ignorados',i,{imputados:i%2,esclarecido:i<2?'Sí':null}));l.push(H_('Tandil','Robo','Se aprehendió a ambos.',2,{imputados:2}));
      S.hechos=imputar(l);REC=Object.fromEntries('personal radios movil auto conducir licencia arma chaleco fono datos carrera equipo total operativo contacto traslado junta hist operHist recHist licHist'.split(' ').map(x=>[x,[]]));for(let i=0;i<10;i++)REC.personal.push({cpr:'Tandil',legajo:String(900001+i),nombre:'EFECTIVO FALSO '+i,jer:'Oficial'},{cpr:'Azul',legajo:String(900101+i),nombre:'OTRO FALSO '+i,jer:'Oficial'});REC.movil=[{cpr:'Tandil',ro:'99901'}];REC.operHist=[{cpr:'Azul',fecha:iso(new Date()),lugar:'Ruta Falsa'}];
      REC.marca=S.marca;REC.mvs=new Map();REC.direcciones={};REC.avisos=[];PLAN=[];PLAN.marca=S.marca;DOCS=new Map();PERS={v:[],i:[],marca:S.marca};unificar(REC,PLAN);traerRecursos=async()=>REC;traerPlanillas=async()=>PLAN;traerPersonas=async()=>PERS;traerDocs=async()=>DOCS;traerControl=async()=>null;ANTE={v:new Map(),l:[]};traerAnte=async()=>ANTE;previosA=()=>[];marco();
      window.PDFS=[];sacarPdf=async(t,s,b)=>{const x=await pdfBlob(t,s,b);window.PDFS.push([t,s,b,x.size])};const base=S.hechos;api=async r=>r==='avisos'?{pend:[],conf:{}}:r==='hechos'?base:{};S.f.per='30';S.f.clase='D';S.dat.v='partes';ir('datos')}"""); time.sleep(1.2); foto(g, 'm1')
    print(er[:3])
    cie = lambda: g.evaluate("()=>{const d=$('dialog');if(d)d.close()}")
    n = g.locator('.kpis .kpi').count(); nb = g.locator('.kpis button.kpi').count(); ok('todas las tarjetas con número se tocan', n == nb == 5, (n, nb))
    for i, t in enumerate(('Hechos', 'Con imputado', 'Esclarecidos', 'Aprehendidos', 'Sin coordenadas')):
        g.locator('.kpis button.kpi').nth(i).click(); time.sleep(.3); er and print(er); x = g.inner_text('dialog'); v = g.evaluate("i=>[...document.querySelectorAll('.kpis .kpi strong')][i].dataset.n", i); f = g.locator('dialog .fila, dialog .rfila').count(); ok(f'{t}: abre sus partes', (f == int(v) or t == 'Aprehendidos') and f > 0 and 'PDF' in x, (v, f, x)); i == 1 and foto(g, 'm2'); cie()
    g.locator('.barra', has_text='Robo').first.click(); time.sleep(.3); ok('una barra abre su informe y deja filtrar', 'Filtrar toda la pantalla' in g.inner_text('dialog') and g.evaluate('S.f.tipo') == '', g.inner_text('dialog')); cie()
    # tildes
    g.locator('.selk .selc input').nth(0).check(); g.locator('.selk .selc input').nth(3).check(); time.sleep(.3); ok('la barra cuenta lo elegido', g.inner_text('#selbar').startswith('2 '), g.inner_text('main')[-300:]); foto(g, 'm3')
    ok('tildar no abre la tarjeta', g.locator('dialog').count() == 0)
    g.evaluate("()=>{S.f.clase='I';filtros();pintar()}"); time.sleep(.6); ok('al cambiar de solapa no se pierde', g.inner_text('#selbar').startswith('2 '))
    g.locator('section.caja', has=g.locator('h2', has_text='Cuarteles con más')).locator('.selr input').first.check(); time.sleep(.2)
    g.evaluate("()=>{S.dat.v='cmp';S.dat.t='trab';ir('datos')}"); time.sleep(1.5); foto(g, 'm4'); t = g.inner_text('main')
    ok('sin porcentajes disparatados', not [x for x in __import__('re').findall(r'\+(\d+) %', t) if int(x) > 300], t); ok('no compara al CPR sin período anterior', 'De Azul' in t and '40 (' not in t.split('Cuadro comparativo')[1][:200], t[:1500]); ok('compara al que sí lo tiene', '30 (+' in t, t[:1500]); ok('pocos operativos: no calcula', 'Faltan operativos' in t); ok('móviles sin dato: sin porcentaje', 'Móviles: sin porcentaje' in t, t); ok('explica cada renglón', 'Cómo se calcula cada renglón' in t and ' y hizo' not in t)
    c = g.locator('section.caja', has=g.locator('h2', has_text='Cuadro comparativo')); c.locator('tr', has_text='Infracciones por semana').locator('.selc input').check(); time.sleep(.2); c.locator('tr', has_text='Con la norma bien citada').locator('td button.vin').nth(1).click(); time.sleep(.3); ok('una celda abre sus partes', 'CPR Tandil' in g.inner_text('dialog'), g.inner_text('dialog')[:300]); cie()
    g.evaluate("()=>{S.dat.t='resu';ir('datos')}"); time.sleep(1.5); g.locator('section.caja', has=g.locator('h2', has_text='Efectivos')).first.locator('h2 .selc input').check(); time.sleep(.4); foto(g, 'm5'); nn = g.evaluate('ELEG.size'); ok('el tilde del título elige toda la tarjeta', nn >= 6, nn)
    g.get_by_role('button', name='Ver informe').click(); time.sleep(.4); foto(g, 'm6'); x = g.inner_text('dialog'); ok('junta tarjetas de distintas solapas', all(k in x for k in ('Totales', 'Cuarteles con más', 'Cuadro comparativo', 'Efectivos')), x)
    g.locator('dialog input[type=text]').fill('Prueba a medida'); g.locator('dialog .elr button').last.click(); time.sleep(.4); ok('se puede sacar un renglón', g.evaluate('ELEG.size') == nn - 1 and g.locator('dialog input[type=text]').input_value() == 'Prueba a medida', nn)
    g.locator('dialog button.btn.p').click(); time.sleep(1); P = g.evaluate('PDFS'); ok('arma el PDF', len(P) == 1 and P[0][0] == 'Prueba a medida' and P[0][3] > 3000 and sum(b[0] == 'tabla' for b in P[0][2]) >= 2 and [b[1]['k'] for b in P[0][2] if b[0] == 'graf'].count('barras') >= 2, P)
    if CAP: open(CAP + '/medida.pdf', 'wb').write(bytes(g.evaluate("async()=>{const p=PDFS[0];return [...new Uint8Array(await (await pdfBlob(p[0],p[1],p[2])).arrayBuffer())]}")))
    cie()
    for k in ('fren', 'tpo', 'hora', 'veh', 'nor'): g.evaluate("k=>{S.dat.t=k;ir('datos')}", k); time.sleep(1); foto(g, 'm_' + k); ok(f'la solapa {k} tiene tildes', g.locator('.selc input').count() > 0)
    # gráficos dentro del PDF: los elegidos y los de cada pantalla
    g.evaluate("()=>{ELEG.clear();window.TODO=async(v,t,c)=>{S.dat.v=v;S.dat.t=t||'resu';if(c!==undefined)S.f.clase=c;ir('datos');await new Promise(r=>setTimeout(r,1300));for(const i of document.querySelectorAll('#vista h2 .selc input'))if(!i.checked)i.click();for(const i of document.querySelectorAll('.selk input'))if(!i.checked)i.click();await new Promise(r=>setTimeout(r,200));}}")
    g.evaluate("async()=>{await TODO('partes','','D');await TODO('cmp','resu');await TODO('cmp','tpo');await TODO('cmp','hora');await TODO('cmp','veh');await TODO('cmp','nor')}")
    k = g.evaluate("[...new Set(bloquesE().r.filter(b=>b[0]==='graf').map(b=>b[1].k))].sort()"); ok('el informe a medida lleva los gráficos', k == ['anillos', 'apil', 'barras', 'calor', 'cols', 'svg', 'torta'], k)
    async_pdf = "async([v,t])=>{let b;if(v==='sel')b=bloquesE().r;else{S.dat.v=v;S.dat.t=t;ir('datos');await new Promise(r=>setTimeout(r,1300));b=bloquesDe($('#vista'))}const p=await pdfBlob('Prueba '+v+' '+t,'x',b);return [b.filter(x=>x[0]==='graf').map(x=>x[1].k),[...new Uint8Array(await p.arrayBuffer())]]}"
    for v, t, q in (('sel', '', 'torta'), ('partes', '', 'cols'), ('cmp', 'resu', 'torta'), ('cmp', 'tpo', 'svg'), ('cmp', 'veh', 'apil')):
        x = g.evaluate(async_pdf, [v, t]); z = bytes(x[1]); ok(f'PDF {v} {t} con gráficos', q in x[0] and b'NaN' not in z and b'undefined' not in z and b'Infinity' not in z, x[0])
        if CAP: open(f'{CAP}/p_{v}{t}.pdf', 'wb').write(z)
    ok('sin la barra de elegidos en el PDF', not g.evaluate("bloquesDe($('#vista')).some(b=>/elegidos?$/.test(b[1]))"))
    if CAP: # con un año de datos, para mirar las líneas y las tortas
        g.evaluate("()=>{const l=[...S.hechos];['Azul','Tandil','Juárez','Rauch','Las Flores'].forEach((c,i)=>{for(let j=0;j<60+i*25;j++)l.push(H_(c,['Infracción SENASA','Infracción de tránsito','Guías y marcas','Caza o pesca ilegal','Abigeato','Robo','Hurto'][(j*j+i)%7],'x',(j*37+i*11)%360))});S.hechos=imputar(l);S.f.per='todo'}")
        for v, t in (('cmp', 'tpo'), ('cmp', 'resu')): open(f'{CAP}/l_{t}.pdf', 'wb').write(bytes(g.evaluate(async_pdf, [v, t])[1]))
        g.evaluate("()=>{S.hechos=S.hechos.slice(0,-550);S.f.per='30'}")
    x = g.evaluate("()=>{ELEG.clear();return new Promise(async r=>{S.dat.v='cmp';S.dat.t='resu';ir('datos');await new Promise(q=>setTimeout(q,1300));document.querySelectorAll('.torta .ley .selc input')[0].click();await new Promise(q=>setTimeout(q,200));r(bloquesE().r.find(b=>b[0]==='graf')[1].d.map(d=>[d.t,d.x]))})}"); ok('una porción sola va contra el total', len(x) == 2 and x[1][0] == 'Los que no se eligieron', x)
    g.evaluate("()=>{ir('control')}"); g.evaluate("()=>{const d=document.createElement('div');d.id='prueba';d.append(...Ordenanzas.lista(S.est.cprs,[Encuadre.de(H_('Las Flores','Contravención municipal','x',2,{calificacion:'ART 57 ORDENANZA MUNICIPAL 335/25'}))]).flat(9).filter(Boolean));ventana('Ordenanzas','',d)}"); time.sleep(.5); foto(g, 'm7'); x = g.inner_text('dialog'); ok('listado de ordenanzas', '4.492/20' in x and 'Rauch y Las Flores' in x and '335/25' in x, x)
    g.locator('dialog button', has_text='Art. 358').click(); time.sleep(.4); foto(g, 'm8'); ok('ficha del artículo', 'tres días' in g.inner_text('dialog') and 'Fuente' in g.inner_text('dialog'), g.inner_text('dialog'))
    ok('sin errores', not er, er)
print('TODO BIEN' if not mal else f'FALLARON {len(mal)}: {mal}'); sys.exit(1 if mal else 0)
