"""C.O.P.: que cada número junte lo que llegó de él y se entienda, y que se marquen los errores de las órdenes. Todo inventado."""
import os, re, sys, time
from pathlib import Path
os.environ["PARTES_PERFIL"] = "coordinacion"
import servir_movil
from playwright.sync_api import sync_playwright
CAP = sys.argv[1] if len(sys.argv) > 1 else ''; mal = []; servir_movil.abrir(8399)
def ok(t, v, x=''):
    print('OK ' if v else 'MAL', t, '' if v else x); v or mal.append(t)
CAB = 'R A D I O G R A M A\nPROCEDENCIA: "DIRECCION CENTRO OPERACIONES POLICIALES"\nDESTINATARIO: TOTALIDAD DE SUPERINTENDENCIAS\nFECHA: 21 de septiembre de 2026\nTERMINO: MUY URGENTE\nTEXTO:\n'
BAS = [['', '', '', 'COP N° 00-900/26'], ['', '', '', 'NOMINA DE BASES OPERATIVAS EN VIGENCIA'], ['SUPERINTENDENCIA', 'DIRECCION', 'JURISDICCION', 'DEPENDENCIA', 'DIRECCION REAL', '', '', '', '', '', 'FUERZA EFECTIVA OPERATIVA', 'MOVILES OPERATIVOS', '', 'OBSERVACIONES'], ['', '', '', '', 'PARTIDO', 'LOCALIDAD', 'CALLE', 'NUMERAL', 'ENTRE CALLES', 'GEORREFERENCIA', '', 'CAMIONETAS (4X4)', 'AUTOS', '']]
def filas(azul): return BAS + [['RURAL', 'SUR', 'CENTRO', 'C.P.R AZUL', *(['AZUL', 'AZUL', 'CALLE FALSA', '1', 'A Y B', 'https://maps.ejemplo.test/x', '9', '2', '1', ''] if azul else [''] * 10)], ['', '', '', 'C.P.R RAUCH', 'RAUCH', 'RAUCH', 'INVENTADA', '2', '', '', '5', '1', '', '']]
M = [("a", "2026-05-20", "ORDEN COP", "x", ["orden.docx"], [dict(texto='ORDEN DE SERVICIO\nC.O.P Nº 00-0901/26\nMOTIVO:\n“SERVICIO DE SEGURIDAD – FERIADO INVENTADO”\nTIEMPO DE EJECUCIÓN:\nDe las 08:00 horas del sábado 23 a las 08:00 horas del martes 26 de mayo de 2026.\nAMBITO DE RESPONSABILIDAD: Superintendencia de Seguridad Rural.\nSITUACION:\nTexto inventado.\nMISION:\nPrevenir.\nSUPERINTENDENCIA DE SEGURIDAD VIAL\nDestinados a Estación La Falsa\n 09 efectivos – La Falsa – tarea especialidad\nSUPERINTENDENCIA DE SEGURIDAD RURAL\nDispondrá la afectación de 170 efectivos.\nDestinados a refuerzo\n 04 efectivos – Tandil – tarea especialidad')]),
     ("b", "2026-05-21", "Notificación", "x", ["RAD.doc"], [dict(texto='RADIOGRAMA 10/26\nPROCEDENCIA: COORDINACIÓN ZONA SEGURIDAD RURAL OLAVARRIA\nDESTINATARIO: CPR AZUL – CPR LAPRIDA\nFECHA: 21 DE MAYO DE 2026\nTEXTO: Con motivo del C.O.P. N° 00-901/26 “Feriado inventado”, dispondrá la notificación del personal, y su comparendo el sábado 23 de mayo de 2026 a las 08:00 horas, hasta el martes 26 de mayo de 2026 a las 08:00 horas.')]),
     ("c", "2026-09-21", "Fwd: CIRCULAR COP///CITE COP. SECRETARÍA N° 902-L.O/2026", "x", ["circ.doc"], [dict(texto=CAB + 'EN EL MARCO DE “AVERIGUACION DE PARADERO – CAUSANTE PERSONA INVENTADA” SOLICITA DAR CON EL PARADERO.')]),
     ("d", "2026-11-26", "planilla", "x", ["MODELO COP 00-900-26 PLANILLA.xlsx"], [dict(hojas=[dict(n="Bases", f=filas(False))])]),
     ("e", "2026-11-27", "COP 00-900/26", '"CPR Azul" <cpr.azul@ejemplo.test>', ["COP 00-900-26 AZUL.xlsx"], [dict(hojas=[dict(n="Bases", f=filas(True))])]),
     ("f", "2026-09-22", "COBERTURA", '"CPR Azul" <cpr.azul@ejemplo.test>', ["r.doc"], [dict(texto='RADIOGRAMA N° 5/26\nPROCEDENCIA: CPR AZUL\nTEXTO: Se informa que se da inicio al C.O.P. N° 00-901/26')]),
     ("g", "2026-09-30", "RADIOGRAMA COP 00-905-26", "x", ["RAD 00-905-26.doc"], [dict(texto=CAB + 'Por disposición superior se hace saber que deberá informarse toda novedad inventada.')])]
O = lambda **k: "ORDEN DE SERVICIO N° 5/26\nMOTIVO: %(mot)s\nTIEMPO DE EJECUCIÓN: %(cu)s\nHORARIO: %(ho)s\nÁMBITO JURISDICCIONAL: %(amb)s\nSITUACIÓN: texto\nMISIÓN: texto\nPERSONAL Y MEDIOS AFECTADOS\n%(afe)s\nPERSONAL Y MEDIOS SOLICITADOS\nNo se solicita\nJEFE DEL SERVICIO:\nJefe inventado\n" % {**dict(mot="FIESTA INVENTADA", cu="Miércoles 23 de Diciembre de 2026", ho="10:00 a 12:00 hs", amb="C.P.R. TAPALQUE", afe="Un (01) Oficial Jefe\nMóvil R.O. 91.001"), **k}
E = [("nada que marcar", O(), None), ("día de la semana", O(cu="Jueves 23 de Diciembre de 2026"), "ese día es miércoles"), ("31 de noviembre", O(cu="Del 28 de noviembre al 31 de noviembre de 2026"), "noviembre no tiene día 31"), ("mes 13", O(cu="23/13/2026"), "no existe el mes 13"), ("año", O(cu="Miércoles 23 de Diciembre de 2025"), "el año"), ("termina antes", O(cu="Del 26 al 23 de diciembre de 2026"), "termina antes de empezar"), ("mes mal escrito", O(cu="23 de Dicienbre de 2026"), "es diciembre"), ("hora", O(ho="25:30 a 12:00 hs"), "25:30: esa hora no existe"), ("cantidad", O(afe="Dos (03) Móviles"), "no coinciden"), ("CPR mal escrito", O(amb="C.P.R. TAPALQE"), "parece ser CPR Tapalqué"), ("artículo de más", O(amb="C.P.R LAS LAPRIDA"), "es CPR Laprida"), ("sigla", O(amb="C.R.P. TAPALQUE"), "la sigla es C.P.R."), ("móvil", O(afe="Móvil R.O. 94.005"), "puede ser el"), ("legajo de otro", O(afe="SARGENTO LEG. 900.111 OTRA PERSONA"), "en la nómina es de"), ("IPP y coordenadas no son fechas", O(mot="TRASLADO IPP N° 01-02-009999-26/00 en -37.12345, -59.13131"), None)]
import json
FIESTA = """ORDEN DE SERVICIO N° 905/2026
1. MOTIVO: FIESTA INVENTADA
2. TIEMPO DE EJECUCIÓN: Martes 5 de enero de 2027
HORARIO: 18:00 a 02:00 hs
3. ÁMBITO JURISDICCIONAL: Subcomisaría Villa Falsa, partido de Olavarría
4. SITUACIÓN: Con motivo de la fiesta se espera gran cantidad de público.
5. MISIÓN: Prevenir delitos y faltas, por lo que esta Subcomisaria dispone el presente dispositivo de seguridad, bajo servicio ordinario. -
6. PERSONAL Y MEDIOS AFECTADOS
SUPERINTENDENCIA DE SEGURIDAD REGION INTERIOR CENTRO
EPDS OLAVARRIA
Sub Cria Villa Falsa
uno (01) Oficial Jefe
Dos (02) móvil policial
Trece (13) efectivos
Cría. Primera Olav.
Uno (01) Oficial Jefe
Cuatro (04) efectivos
U.P.P.L
Diez (10) Motos
Ocho (08) HT
Presentación:
Días/Horario: MARTES 5/01 DE 2027 – Efectivos propios Villa Falsa 16:00 hs,
Demas dependencias EPDS OLAV 18:00 hs.
Lugar: SUBCOMISARIA VILLA FALSA, (Av. Inventada 100)
7. PERSONAL Y MEDIOS SOLICITADOS
SUPERINTENDENCIA DE FUERZAS DE OPERACIONES ESPECIALES
Grupo GAD Olav.
2 grupos
Presentación:
Días/Horario: MARTES 5 DE ENERO DE 2027 – 18:00 hs
Lugar: SUBCOMISARIA VILLA FALSA, (Av. Inventada 100)
U.T.O.I. DPR
- Uno (01) móvil con dotación completa
- Diez (10) HT - caminantes
Presentación:
Días/Horario: MARTES 5 DE ENERO DE 2027 – 18:00 hs
Lugar: SUBCOMISARIA VILLA FALSA, (Av. Inventada 100)
SUPERINTENDENCIA DE SEGURIDAD RURAL
Cuatro (04) efectivos
Dos (02) móviles
Presentación:
Días/Horario: MARTES 5 DE ENERO DE 2027 – 18:00 hs
Lugar: SUBCOMISARIA VILLA FALSA, (Av. Inventada 100)
|
SUPERINTENDENCIA DE COMUNICACIÓN
Uno (01) efectivos Operador
CINCO (05) Handyes
8. ANEXO I: Cuadro de personal y medios
9. JEFE DEL SERVICIO:
Sub Crio Persona Inventada CEL 2200 000000
10. SUPERVISOR DEL SERVICIO: Crio Insp Otra Persona
SUPERINTENDENCIA DE SEGURIDAD REGION INTERIOR CENTRO, MARTES 22 DE DICIEMBRE DE 2026.
DEPENDENCIA: EFECTIVOS MOVILES MOTOS
CRIA PRIMERA: 04
SUBCRIA VILLA FALSA: 13 02
U.P.P.L.: 8 HT 10 MOTOS
SUPERINTENDENCIA DE SEGURIDAD RURAL
04: 02
SUPERINTENDENCIA DE SEG. COMUNICACIONES
01
5 HANDYS
TOTAL: 31 10 MOTOS
4 MOVILES 5 HANDYS
"""
CUADRO = json.loads('[["DEPENDENCIA","EFECTIVOS","MOVILES","MOTOS"],["CRIA PRIMERA","04","",""],["SUBCRIA VILLA FALSA","13","02",""],["U.P.P.L.","8 HT","","10 MOTOS"],["SUPERINTENDENCIA DE SEGURIDAD RURAL","04","02",""],["SUPERINTENDENCIA DE SEG. COMUNICACIONES","01","","5 HANDYS"],["TOTAL","33","4 MOVILES","10 MOTOS 5 HANDYS"]]')
with sync_playwright() as p:
    g = p.chromium.launch().new_page(viewport={'width': 412, 'height': 1700}); er = []; g.on('pageerror', lambda e: er.append(str(e))); g.goto('http://127.0.0.1:8399/'); time.sleep(1.5)
    r = g.evaluate("['C.O.P. N° 00-0024/26','C. O. P. N° 00-051/26','COP 00-054-26','C.O.P. N° IC-0471/26','COP 0567/26','CITE COP. SECRETARÍA N° 202-L.O/2026','COP N°163.L.O-2026','COP 2026-2027'].map(Citas.cop)"); ok('números de C.O.P. de todas las formas', r == ['00-024/26', '00-051/26', '00-054/26', 'IC-471/26', '567/26', '202-LO/26', '163-LO/26', None], r)
    ok('mismo número con y sin prefijo', g.evaluate("[mismoCop('IC-567/26','567/26'),mismoCop('00-24/26','00-024/26'),mismoCop('00-24/26','IC-024/26'),mismoCop('00-24/26','00-024/25')]") == [True, True, False, False])
    ok('la búsqueda entra en lo que admite el lector de Google', g.evaluate("FUENTES_D.every(x=>(x[1]+' newer_than:'+x[2]+'d').length<=300)"))
    g.evaluate("""async M=>{S.est={...(S.est||{}),contravenciones:Lector.contravenciones,otras:Lector.otras,cprs:Lector.cprs,tipos:Lector.tipos,lector_version:4,correo_listo:true};S.u={rol:'coordinacion'};
      REC=Recursos.estado({libros:[],radios:[{cpr:'Azul',texto:'RADIOGRAMA N° 5/26\\nPROCEDENCIA: CPR Azul\\nFECHA: 23/05/2026\\nHORARIO: 08:00\\nTEXTO: Se da inicio al C.O.P. N° 00-901/26',recibido:'2026-05-23 08:00',asunto:'COBERTURA',nombre:'r.doc',de:''}]},[],'2026-05-24');REC.marca=S.marca;REC.avisos=REC.avisos||[];REC.movil=Array.from({length:9},(_,i)=>({ro:String(91001+i),cpr:'Azul'}));PLAN=[];PLAN.marca=S.marca;S.hechos=[];traerRecursos=async()=>REC;DOCS=new Map();const tx={};
      GENTE=[{l:'900111',n:'FALSO UNO INVENTADO',cpr:'Azul',cprs:new Set(['Azul']),w:[['FALSO','INVENTADO']],nombres:['FALSO UNO INVENTADO'],src:[],otros:[]}];GENTE.por=new Map(GENTE.map(x=>[x.l,x]));
      api=async(r,m,d)=>r==='texto'?tx[d.id+d.n]||{}:r==='documentos'?{}:['ordenes','asuntos','hechos','personas'].includes(r)?[]:r==='avisos'?{pend:[],conf:{}}:r==='origenes'?{cas:[],l:[],f:{},h:{}}:{};
      for(const [id,f,asunto,de,adj,t] of M){t.forEach((x,i)=>{tx[id+i]=x});await procesar('COP',{id,asunto,de,fecha:+new Date(f+'T12:00'),adj})}
      marco();ir('servicios')}""", M); time.sleep(1.2)
    r = g.evaluate("Object.fromEntries(lasCOP().map(o=>{const x=leerOS(o);return [o.nro,[x.tipo,x.a,x.b,x.ha,momentoOS(o).k,o.pz.map(p=>p.cl).join(),x.cprs.join(),x.tot,x.cup.length]]}))")
    ok('se juntan por número y no entra lo que informa un CPR', sorted(r) == ['00-900/26', '00-901/26', '00-905/26', '902-LO/26'], r); ok('orden y radiograma del mismo C.O.P.', r.get('00-901/26') == ['Operativo', '2026-05-23', '2026-05-26', '08:00', 'fin', 'orden,rad', 'Azul,Laprida,Tandil', 170, 1] or r.get('00-901/26', [0] * 9)[:6] == ['Operativo', '2026-05-23', '2026-05-26', '08:00', 'fin', 'orden,rad'] and r['00-901/26'][7:] == [170, 1], r)
    ok('el paradero va aparte', r.get('902-LO/26', [0] * 5)[4] == 'par', r); ok('la directiva no tiene fin', r.get('00-905/26', [0] * 5)[2:5:2] == ['', 'dir'], r); ok('qué informó el CPR', g.evaluate("cumplioOS(hallaCop('00-901/26')).find(c=>c.c==='Azul').k") == 'ini')
    b = g.evaluate("hallaCop('900/26').bases.map(b=>[b.c,b.calle,faltaBase(b).join()])"); ok('la planilla de bases se completa con lo que manda cada CPR', b == [['Azul', 'CALLE FALSA', ''], ['Rauch', 'INVENTADA', 'georreferencia']], b)
    t = g.inner_text('#vista'); ok('la página separa vigentes, directivas, paraderos y lo que hay que revisar', all(x in t for x in ('Directivas y pedidos', 'Averiguaciones de paradero', 'Con datos para revisar', 'Terminadas')), t[:900]); CAP and g.screenshot(path=f'{CAP}/k1.png', full_page=True)
    g.evaluate("informe('k','00-901/26')"); time.sleep(.6); t = g.inner_text('dialog'); ok('ficha', all(x in t for x in ('C.O.P. 00-901/26', 'FERIADO INVENTADO', '170', 'Lo que llegó', 'Orden del C.O.P.', 'Informó el inicio', 'Tandil')), t[:1200]); CAP and g.screenshot(path=f'{CAP}/k2.png'); g.evaluate("$('dialog').close()")
    for n, tx, w in E:
        r = g.evaluate("t=>erroresOC({t:'OS',nro:'5/26',am:0,texto:t,rec:'2026-12-22',gente:[]})", tx); ok('errores: ' + n, (not r) if w is None else any(w in x for x in r), r)
    r = g.evaluate("erroresOC({t:'COP',nro:'00-906/26',pz:[{cl:'rad',tx:'TEXTO',rec:'2026-12-22',asunto:'x'}],texto:'TEXTO',rec:'2026-12-22',gente:[{legajo:'900112',nombre:'FALSO UNO INVENTADO',cpr:'Azul',a:'CPR TANDIL',jer:''}]})"); ok('errores: legajo que no es el suyo en la planilla', any('tiene 900.111' in x for x in r), r); ok('sin errores de JavaScript', not er, er)
    r = g.evaluate("""async ([T,F])=>{const o={k:'COP|05-2026/26|0',t:'COP',nro:'05-2026/26',am:0,mid:'m',n:0,archivo:'OS 905-2026 FIESTA.doc',asunto:'ADELANTO ORDEN DE SERVICIO',rec:'2026-12-22',de:'x',texto:T,cprs:[],a:'',b:''},ap=api;
      api=async(r,m,d)=>r==='texto'?{texto:T,filas:F}:r==='documentos'?m?{ok:1}:[o]:ap(r,m,d);DOCS=null;await traerDocs();const x=lasOS()[0];fichaOS(x);await new Promise(r=>setTimeout(r,500));return [lasOS().length,lasCOP().length,x.nro,document.querySelector('dialog').innerText,totalMal(x)]}""", [FIESTA, CUADRO])
    ok('la orden tomada como C.O.P. vuelve a su lugar', r[:3] == [1, 0, '905/26'], r[:3]); ok('personal por unidad, lo nuestro marcado y el cuadro con columnas', all(x in r[3] for x in ('Seguridad Rural pone', '4 efectivos, 2 móviles', 'Nos toca', 'Presentación:', 'Cuadro de personal y medios', 'Subcomisaría Villa Falsa')), r[3][:1500]); ok('total del cuadro que no suma', any('dice 33 y la suma da 30' in x for x in r[4]), r[4]); CAP and g.screenshot(path=f'{CAP}/k3.png'); g.evaluate("async()=>{$('dialog').close();const o=lasOS()[0];DOCS.set('OS|905/26|0|x',{...o});ir('servicios')}"); time.sleep(1); r = g.evaluate("[lasOS().length,document.querySelectorAll('.etp .et').length,[...document.querySelectorAll('.rfila .et')].filter(e=>e.offsetHeight>26).map(e=>e.textContent)]"); ok('las etiquetas de la lista entran en un renglón y la repetida va una vez', r[0] == 1 and r[1] > 0 and not r[2], r); ok('sin errores de JavaScript, orden', not er, er)
print('TODO BIEN' if not mal else f'FALLARON {len(mal)}: {mal}'); sys.exit(1 if mal else 0)
