"""Órdenes de servicio: que no entren como partes, qué se entiende de cada una, en qué momento están y qué informó cada CPR. Todo inventado."""
import os, re, sys, time
from datetime import date, timedelta
from pathlib import Path
os.environ["PARTES_PERFIL"] = "coordinacion"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pc"))
import lector, servir_movil
from playwright.sync_api import sync_playwright
CAP = sys.argv[1] if len(sys.argv) > 1 else ''
servir_movil.abrir(8397)
mal = []
def ok(t, v, x=''):
    print('OK ' if v else 'MAL', t, '' if v else x)
    if not v: mal.append(t)
MES = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()
H = date.today(); D = lambda n: H + timedelta(days=n); L = lambda d: f"{d.day:02d} de {MES[d.month-1]} de {d.year}"; A = H.year % 100
COLA = "INSTRUCCIONES DE COORDINACION\nEl personal se presentará a la hora indicada.\nDISPOSICION OPERATIVA\nZona jurisdiccional.\nPERSONAL Y MEDIOS AFECTADOS\nSUPERINTENDENCIA DE SEGURIDAD RURAL\nCZSR OLAVARRÍA /CPR {c}\nUn (01) Oficial Jefe\nUn (01) Móvil Identificable\n{pre}PERSONAL Y MEDIOS SOLICITADOS\n{sol}\nANEXO I: Cuadro de personal y medios\nJEFE DEL SERVICIO:\nJefe CPR {c}, COMISARIO INVENTADO JUAN\nSUPERVISOR DEL SERVICIO:\nCOORDINADOR FICTICIO\nCOORDINACIÓN DE ZONA DE SEGURIDAD RURAL OLAVARRIA, 14 DE FEBRERO DE 2026.\nCOMISARIO GENERAL\nOS\nDEPENDENCIA: EFECTIVOS MOVILES MOTOS\nCPR {c}: 3 1 -\nTOTAL: 3 1 -\n"
def orden(nro, mot, cuando, hora, amb, c, sol='No se solicita', pre=''): return f"ORDEN DE SERVICIO N° {nro}\nMOTIVO: {mot}\nTIEMPO DE EJECUCIÓN: {cuando}\nHORARIO: {hora}\nÁMBITO JURISDICCIONAL: {amb}\nSITUACIÓN:\nSe dispone el presente servicio en marco de IPP 01-02-009999-26/00, a requerimiento de la fiscalía, caratulada “ABIGEATO”. EVENTO CALIFICADO BAJO RIESGO.\nMISIÓN:\nPrevenir delitos y faltas. Se procede a la detención del causante.\n" + COLA.format(c=c, sol=sol, pre=pre)
Z = 'Coordinación Zona Seguridad Rural Olavarría (CZSR) – C.P.R '
T = [("Traslado", orden(f"16/{A}", "TRASLADO Y ALOJAMIENTO EN SEDE POLICIAL – IPP N°01-02-009999-26/00", L(D(-4)), "07:30 horas hasta finalizar. -", Z + 'LAS LAPRIDA', 'LAPRIDA')),
     ("Allanamiento sin número", orden("", "ALLANAMIENTO, REQUISA, REGISTRO Y SECUESTRO – IPP N°", L(D(-7)), "15:00 horas hasta finalizar. -", Z + 'LAPRIDA', 'LAPRIDA')),
     ("Fiesta", orden(f"900/{A}", "FIESTA CRIOLLA INVENTADA", L(D(1)), "13:00 a 21:00 hs", Z + 'TAPALQUE', 'TAPALQUE')),
     ("Refuerzo", orden(f"26/{A}", "REFUERZO RECORRIDAS NOCTURNAS", f"Del {L(D(-3))} al {L(D(6))}", "08:00 a 08:00 hs", Z + 'BENITO JUAREZ', 'BENITO JUAREZ', 'CPR AZUL: 04 EFECTIVOS')),
     ("Saturación", orden(f"1380/{A}", "OPERATIVO DE SATURACION PREVENTIVA", L(D(-9)), "18:00 hs a 21:00 hs", "TOTALIDAD DE C.P.R. DEPENDIENTES DE ESTA COORDINACION DE ZONA DE SEGURIDAD RURAL OLAVARRÍA", 'AZUL')),
     ("Otra con el mismo número", orden(f"16/{A}", "CUSTODIA DE MAQUINARIA", L(D(-20)), "10:00 a 12:00 hs", Z + 'BOLIVAR', 'BOLIVAR'))]
PU = "PARTE URGENTE N° 5/26\nFECHA: 01/02/2026\nHORA: 10:00\nCALIFICACION: ABIGEATO\nLUGAR: Campo Falso\nIPP: 01-02-009999-26/00\nFISCALIA: UFI 1\nSINTESIS: En marco de ORDEN DE SERVICIO 60/26 personal constata el faltante de dos animales."
for n, t in T: r = lector.leer_parte(t, "", "x.docx", "", "Laprida"); ok(f'{n}: no es un parte, PC', not r['es_parte'] and r['orden'], r['datos'])
r = lector.leer_parte(PU, "", "PU 5.docx", "", "Laprida"); ok('un parte que nombra la orden sigue siendo parte, PC', r['es_parte'] and not r['orden'], r)
# las que habían entrado como partes se sacan una sola vez; un parte de verdad o uno corregido a mano no se toca
import tempfile
os.environ["PARTES_DATOS"] = tempfile.mkdtemp(); import app
c = app.abrir(); c.executescript(app.ESQUEMA); q = "INSERT INTO hechos(id,cpr,tipo,extracto,sintesis,editado,archivo) VALUES(?,?,?,?,?,?,?)"
for i, (tx, ed) in enumerate([(T[1][1], 0), (PU, 0), (T[0][1], 1)], 1): c.execute(q, (i, "Laprida", "Abigeato", tx, "", ed, f"no{i}.docx"))
c.commit(); app.sacar_ordenes(); ok('se sacan las que habían entrado como partes', [x[0] for x in c.execute("SELECT id FROM hechos ORDER BY id")] == [2, 3], [x[0] for x in c.execute("SELECT id FROM hechos")]); c.close()
with sync_playwright() as p:
    g = p.chromium.launch().new_page(viewport={'width': 412, 'height': 1700}); er = []; g.on('pageerror', lambda e: er.append(str(e))); g.goto('http://127.0.0.1:8397/'); time.sleep(1.5)
    r = g.evaluate("([T,P])=>[T.map(x=>{const r=Lector.parte(x[1],'','x.docx','','Laprida');return !r.es_parte&&r.orden}),(r=>r.es_parte&&!r.orden)(Lector.parte(P,'','PU 5.docx','','Laprida'))]", [T, PU]); ok('lo mismo en el celular', all(r[0]) and r[1], r)
    ok('la búsqueda entra en lo que admite el lector de Google', g.evaluate("FUENTES_D.every(x=>(x[1]+' newer_than:'+x[2]+'d').length<=300)"))
    g.evaluate("""async T=>{S.est={...(S.est||{}),contravenciones:Lector.contravenciones,otras:Lector.otras,cprs:Lector.cprs,tipos:Lector.tipos,lector_version:4,correo_listo:true};S.u={rol:'coordinacion'};
      const F=n=>iso(mas(new Date(),n)),A=String(new Date().getFullYear()).slice(2),rad=(cpr,n,tx)=>({cpr,texto:'RADIOGRAMA N° 10/'+A+'\\nPROCEDENCIA: CPR '+cpr+'\\nFECHA: '+fch(F(n))+'\\nHORARIO: 18:00\\nTEXTO: '+tx,recibido:F(n)+' 18:00',asunto:'RADIOGRAMA',nombre:'r.doc',de:''});
      REC=Recursos.estado({libros:[],radios:[rad('Azul',-9,'Siendo las 18:00 inicia ORDEN DE SERVICIO N.º 1380/'+A),rad('Tandil',-9,'SE SUSPENDE por lluvia el cumplimiento de la ORD. SCIO 1380/'+A),rad('Olavarría',-9,'SIENDO 20:00 HS SE DIO POR FINALIZADO OPERATIVO RUTA FALSA, DE ACUERDO A O.S. 1380/'+A+', ARRIBANDO AL SIGUIENTE RESULTADO:\\n -PERSONAS IDENTIFICADAS: (16).-\\n- CAMIONES CONTROLADOS: (01).-\\n- VEHICULOS CONTROLADOS: (15).-\\n -MOTOVEHICULOS CONTROLADOS: (00).-\\n- INFRACCIONES LABRADAS SENASA: (02).-\\nFDO. INVENTADO')]},[],F(0));REC.marca=S.marca;REC.avisos=REC.avisos||[];
      PLAN=[];PLAN.marca=S.marca;S.hechos=[];traerRecursos=async()=>REC;const G=new Map();DOCS=new Map();const tx={};
      api=async(r,m,d)=>r==='texto'?tx[d.id+d.n]||{}:r==='documentos'?{}:r==='ordenes'?[]:r==='asuntos'?[{c:'Bolívar',a:'Informe finalizacion O.S 16/'+A,f:F(-20)+' 13:00'}]:r==='avisos'?{pend:[],conf:{}}:r==='hechos'?[]:{};
      const manda=async(id,n,l)=>{l.forEach((t,i)=>{tx[id+i]={texto:t}});await procesar('OS',{id,asunto:'ENVIO',de:'x',fecha:Date.now()+n*864e5,adj:l.map((_,i)=>'orden '+i+'.docx')})};
      await manda('a',-10,[T[4][1]]);await manda('b',-5,[T[0][1],T[1][1]]);await manda('c',-4,[T[3][1]]);await manda('d',-1,[T[2][1]]);await manda('e',-21,[T[5][1]]);await manda('f',0,['RADIOGRAMA N° 1/26\\nPROCEDENCIA: X\\nTEXTO: ORDEN DE SERVICIO 5/26 SITUACION normal']);
      marco();ir('servicios')}""", T); time.sleep(1.2)
    r = g.evaluate("lasOS().map(o=>[o.nro,leerOS(o).tipo,leerOS(o).cprs.join(),momentoOS(o).k,leerOS(o).ha+'|'+leerOS(o).hb+'|'+leerOS(o).abre])"); y = {(x[0], x[1]): x[2:] for x in r}; ok('se guardan las seis, también la que no tiene número y las dos con el mismo', len(r) == 6 and len(y) == 6, r)
    ok('traslado', y.get((f'16/{A}', 'Traslado de detenidos')) == ['Laprida', 'fin', '07:30||true'], r); ok('allanamiento sin número', y.get(('S/N', 'Allanamiento')) == ['Laprida', 'fin', '15:00||true'], r); ok('fiesta de mañana', y.get((f'900/{A}', 'Evento o fiesta')) == ['Tapalqué', 'pro', '13:00|21:00|false'], r)
    ok('refuerzo: dónde y quién pone el personal', y.get((f'26/{A}', 'Refuerzo de personal')) == ['Juárez,Azul', 'vig', '08:00|08:00|false'], r); ok('saturación para todos', y.get((f'1380/{A}', 'Saturación'), [0])[0] == '*', r); ok('custodia de otro CPR con el mismo número', y.get((f'16/{A}', 'Custodia'), [0])[0] == 'Bolívar', r)
    t = g.inner_text('#vista'); i = [t.find(x) for x in ('Vigentes', 'Próximas', 'Terminadas sin constancia', 'Resultados de operativos')]; ok('primero las vigentes, después las próximas', -1 not in i and i == sorted(i), [i, t[:900]]); ok('las que nadie informó', 'Traslado' in t[i[2]:i[2] + 420] and 'Custodia' not in t[i[2]:i[2] + 420], t[i[2]:i[2] + 420]); ok('resultados sumados', re.search(r'Personas identificadas\s+16', t), t[-600:])
    if CAP: g.screenshot(path=f'{CAP}/s1.png')
    r = g.evaluate("Object.fromEntries(cumplioOS(lasOS().find(o=>o.nro.startsWith('1380'))).map(c=>[c.c,c.k]))"); ok('qué informó cada CPR', r['Azul'] == 'ini' and r['Tandil'] == 'susp' and r['Olavarría'] == 'fin' and r['Rauch'] == 'nada', r); ok('también cuenta la nota por mail', g.evaluate("cumplioOS(lasOS().find(o=>leerOS(o).tipo==='Custodia'))[0].k") == 'fin')
    ok('tipos de radiograma', sorted(g.evaluate("REC.radios.map(r=>r.tipo)")) == ['Fin de operativo', 'Inicio de operativo', 'Orden de servicio suspendida'], g.evaluate("REC.radios.map(r=>r.tipo)"))
    for n, (q, w) in enumerate({'Traslado de detenidos': ['Jefe CPR LAPRIDA', 'Un (01) Oficial Jefe', '3 efectivos, 1 móvil', 'Sin constancia'], 'Allanamiento': ['sin número', 'No tiene número de orden'], 'Saturación': ['Todos los CPR', 'Informó suspensión', 'Resultados informados'], 'Refuerzo de personal': ['Pone personal', 'CPR AZUL: 04 EFECTIVOS']}.items()):
        g.evaluate("q=>fichaOS(lasOS().find(o=>leerOS(o).tipo===q))", q); time.sleep(.5); t = g.inner_text('dialog'); ok('ficha: ' + q, all(x in t for x in w) and 'Lugares indicados' not in t and not re.search(r'Presentación\s+0', t), t[:900]); CAP and g.screenshot(path=f'{CAP}/s{n+2}.png'); g.evaluate("$('dialog').close()")
    r = g.evaluate("t=>leerOS({t:'OS',nro:'1/26',texto:t,rec:'2026-12-22'}).ojo.join()", T[1][1].replace(L(D(-7)), 'Jueves 23 de Diciembre de 2026')); ok('avisa si el día no coincide con la fecha', 'Dice jueves, pero el 23/12/2026 es miércoles' in r.replace('miercoles', 'miércoles'), r)
    g.evaluate("ir('inicio')"); time.sleep(1); t = g.inner_text('#osshoy'); ok('en el inicio, las en curso y las de mañana', 'Fiesta' in t.title() and 'Refuerzo' in t and 'Traslado' not in t, t)
    g.evaluate("$('#bmas').click()"); time.sleep(.4); ok('está en Más', 'Órdenes de servicio' in g.inner_text('dialog')); ok('sin errores', not er, er)
print('TODO BIEN' if not mal else f'FALLARON {len(mal)}: {mal}'); sys.exit(1 if mal else 0)
