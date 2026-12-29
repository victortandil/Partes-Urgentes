"""Encuadre de las infracciones, vínculo de las noticias con los partes y fotos. Todo con textos inventados."""
import os, sys, tempfile, time
from pathlib import Path
R = Path(__file__).resolve().parent.parent; sys.path[:0] = [str(R / "pruebas"), str(R / "pc")]; os.environ["PARTES_DATOS"] = tempfile.mkdtemp()
import servir_movil
from playwright.sync_api import sync_playwright
MAL = []
def ok(n, c, d=""): print("OK " if c else "MAL", n, "" if c else str(d)[:600], flush=True); c or MAL.append(n)
S, T = "Infracción SENASA", "Infracción de tránsito"; HOY = "2026-12-20"
# tipo, cita, relato, resultado, faltas que tiene que reconocer (y no otras), texto que tiene que decir
C = [
 (S, "Art. 15 inc. B Res. 806/2025", "Se intercepta camión jaula, se constata que carece de certificado de lavado y desinfección.", "ok", "lav", ""),
 (S, "Art. 15 inc. C Resolución 806-2025", "Circulaba con certificado de lavado y desinfección vencido.", "ok", "lavv", ""),
 (S, "Art 5 RES. SENASA 806/2025", "Circulaba con certificado único de lavado y desinfección EN LAVADERO NO REGISTRADO.", "no", "lavn", "plazo para que se adecuen"),
 (S, "Art. 10 inc. A Ap. 9 Res. SENASA Nro. 503/22, art. 11 y 12 Res. SENASA Nro. 134/21", "Camión circulando vacío, careciendo último certificado de lavado y desinfección.", "vieja", "lav", "806/2025"),
 (S, "INF. ART. 11 RES. SENASA 134/11", "El acoplado carece el certificado de lavado y desinfección.", "vieja", "lav", "año puede estar mal"),
 (S, "art. 3 inc. C Res. 238/13 e Infracción art. 6 inc. D Res. 810/09", "El conductor exhibe certificado de lavado que no es el avalado por SENASA.", "vieja", "lavn", "18/03/2021"),
 (S, "ART. 10 INC. A RES. SENASA NRO. 503/22", "Pick up con habilitación sanitaria de SENASA vencida con fecha 01/10/2026, interviene oficina local.", "vieja", "hab", "723/2025"),
 (S, "ART. 28.8 DECRETO SENASA 4238/68", "Se intercepta camión, constatándose que carece de leyenda de SENASA.", "sinver", "ley", "hay una más nueva"),
 (S, "ART 1, RES. SENASA 0723/2025", "Transporte circulaba careciendo de DTE.", "no", "dte", "art. 6 inc. d"),
 (S, "ART. 6 INC. J RES. SENASA 723/25", "Entre los animales había vacunos con cornamenta sin separación.", "inciso", "bie", "6 inc. b"),
 ("Guías y marcas", "ART. 170 y 176 LEY 10.081/83", "Camioneta con carro transportando cuatro porcinos careciendo de guía única de traslado.", "ok", "guia", ""),
 ("Guías y marcas", "ART. 170 LEY 10.081", "La guía de traslado se encontraba vencida.", "no", "guiav", "art. 174"),
 ("Código Rural", "ART. 170 LEY 10.081", "Camión sin precintos en las puertas de carga, con guía.", "no", "prec", "Ley 10.891"),
 ("Código Rural", "ART. 112 Y 148 LEY 10.081", "Transportaba vacunos amparados por GUT, se constató infracción a los artículos mencionados.", "corto", "", "relato no cuenta"),
 ("Caza o pesca ilegal", "Arts. 268 y 274 de la Ley 10.081", "Tres masculinos practicando caza con perros galgos sin permiso del propietario ni licencia de caza.", "otras", "cper clic cgal", "273 inc. k"),
 ("Caza o pesca ilegal", "Arts. 268, 273 inc. K y 274 de la Ley 10.081", "Cazaban liebres con galgos en el campo, no poseen permiso escrito ni licencia de caza.", "ok", "cper clic cgal", ""),
 ("Caza o pesca ilegal", "Art. 274 Ley 10.081", "Caza furtiva en camino vecinal durante la noche con reflector, sin licencia de caza.", "otras", "clic cnoc", "273 inc. f"),
 ("Ingreso a campo sin permiso", "ART. 61 LEY 8031", "Observó en un potrero a un masculino con perros galgos, quien carecía de autorización para ingresar al campo.", "otras", "camp cgal cper", "A confirmar"),
 (T, "ART. 40 INC. B LEY 24.449", "Se constata que circula con cédula verde vencida.", "ok", "tced", ""),
 ("Ingreso a campo sin permiso", "ART. 61 DE LEY 8031/73", "Dos personas en el interior del establecimiento, ingresaron sin autorización del dueño.", "ok", "camp", ""),
 ("Contravención Ley 8031", "ART. 72 LEY 8031", "Masculino a la vera de la ruta con signos de ebriedad, incitando a la pelea a los efectivos.", "otras", "pele ebri", "art. 35"),
 (T, "INF. ART. 34 LEY 24.449", "Se constata que circula sin VTV.", "ok", "tvtv", ""),
 (T, "INF. ART. 34 LEY 24.449", "Transitaba en una camioneta por la ruta y se labra infracción.", "corto", "", ""),
 (T, 'ART. 40 INC. "A"; ART. 40 INC. "B"', "Conducía sin licencia de conducir y sin seguro.", "inciso", "tlic tseg", "40 inc. c"),
 (T, "Art. 34; 40 inc. “A”“C” ley de tránsito N° 24.449", "Al solicitarle la documentación se constató que carecía de licencia de conducir, seguro obligatorio y V.T.V. vigente.", "ok", "tlic tseg tvtv", ""),
 (T, "ART 34, 40 INC AC LEY 24.449", "Carecía de licencia de conducir, seguro obligatorio y V.T.V. vigente.", "ok", "tlic tseg tvtv", ""),
 (T, "ART. 34 Y 40 INC. A, B y C LEY 24.449", "No posee V.T.V., cédula de identificación del vehículo, comprobante de seguro obligatorio ni licencia de conducir.", "ok", "tced tlic tseg tvtv", ""),
 (T, "ART. 40 INC. A LEY 24.449", "Carecía de licencia de conducir, exhibiendo seguro obligatorio y V.T.V. vigente.", "ok", "tlic", ""),
 (T, "ART. 29 INC. F LEY 24.449", "Remolcaba carro de un eje y carecía de cadena de seguro en enganche.", "ok", "tcad", ""),
 (T, "ART. 40 INC. D LEY 24.449", "Circula sin chapa patente colocada y sin luces reglamentarias encendidas.", "otras", "tpat tlus", "47"),
 (T, "ART. 48 INC. S LEY 24.449", "Constata un vacuno suelto en la vía pública sin cuidador.", "ok", "suel", ""),
 (S, "ARTÍCULO 9 CÓDIGO ALIMENTARIO ARGENTINO LEY 18284", "Detiene un camión marca IVECO que transportaba sustancia alimenticia. Al solicitar la documentación requerida, se constató la falta del carnet de manipulación de alimentos.", "ok", "aman", ""),
 (S, "Art. 21 del Código Alimentario Argentino", "El conductor circula careciendo del carnet de manipulador de alimentos.", "ok", "aman", ""),
 (S, "ART. 40 INC. A LEY 24.449", "Transportaba alimentos. El chofer no posee carnet de manipulación de alimentos.", "no", "aman", "21"),
 (S, "ART. 9 LEY 18.284", "Transportaba alimentos con carnet de manipulador vencido.", "no", "amav", "no vence"),
 (S, "ART. 9 LEY 18.284", "Transportaba alimentos. Carece de carnet de manipulador y de licencia de conducir.", "otras", "aman tlic", "40 inc. a"),
 (T, "ART. 40 INC. A LEY 24.449", "Conducía sin carnet y sin seguro.", "inciso", "tlic tseg", ""),
 (T, "ART. 40 INC. A LEY 24.449", "Circulaba con carnet de conducir vencido.", "ok", "tlic", ""),
 (T, "ART. 40 INC. A LEY 24.449", "No posee registro.", "ok", "tlic", ""),
 (T, "Infracción Ley 24.449", "Circulaba por camino rural enlodado dentro de las 72 horas posteriores a las lluvias.", "no", "tbar", "ordenanza"),
]
# incisos escritos de cualquier forma: pegados, sin comas, sin comillas
I = [('Art. 34; 40 inc. “A”“C” ley de tránsito N° 24.449','34 40a 40c'),('ART 40 INC "A""C" LEY 24.449','40a 40c'),('ART 40 INC A C LEY 24.449','40a 40c'),('ART 40 INC AC LEY 24.449','40a 40c'),('ART 40 INC. ABC LEY 24.449','40a 40b 40c'),('ART 40 INC A,C Y D LEY 24.449','40a 40c 40d'),('ART 40 INC A-C LEY 24.449','40a 40c'),('ART 40 INC A/C LEY 24.449','40a 40c'),('ART. 40 INC. “A Y B” LEY 24.449','40a 40b'),('ART 40 INCISO A) C) LEY 24.449','40a 40c'),('ART 40 "A" "C" LEY 24.449','40a 40c'),('ART 40 A Y C LEY 24.449','40a 40c'),('ART. 40 INC A INC C LEY 24.449','40a 40c'),('INCISOS A Y C DEL ART. 40 LEY 24.449','40a 40c'),('ART 40 INC C Y A LEY 24.449','40c 40a'),('ART 40 INC. A. C. LEY 24.449','40a 40c'),
('ART 40 INC A Y 34 LEY 24.449','40a 34'),('ART 268 Y 277 INC AY 289 LEY 10.081/83','268 277a 289'),('ART 40 INC. DE LEY DE TRANSITO 24449','40'),('ART. 40 INC. A E INFRACCION ART 34 LEY 24.449','40a 34'),('ART 40 INC A DE LA LEY 24.449','40a'),('ART 40 INC A C.P.R. LEY 24.449','40a'),('ART 40 INC A N° 24.449 LEY 24.449','40a'),('ART. 10 INC. "A" AP. 1 Y 6 / INC. "B" AP. 1 Y 3 RES 503/22','10a 10b'),('ART. 10 INC. A AP. 9/ ART. 10 INC. B AP. 6 RES. SENASA 503/22','10a 10b'),('ART. 6 INC. “J”-RES. SENASA 723/25','6j'),('ART 40 A LA LEY 24.449','40'),('ART 34 Y 40 LEY 24.449','34 40'),('ART 273 INCISO K) DE LEY 10.081','273k'),('ART 40 INC A S/ LEY 24.449','40a'),('ART 5 INC 2 Y 12 LEY 24.449','52 12'),('ART. 40 INC. A Y ART. 77 INC. C Y 40 LEY 24.449','40a 77c 40')]
N = [ # noticia, parte, ¿se vinculan?
 ("Detectaron un murciélago con rabia y realizarán un operativo de vacunación en el centro", "Abigeato", "Faenaron un vacuno en el campo", "Camino al centro", False),
 ("Investigan un abigeato en un campo de Tandil", "Abigeato", "Faenaron un ternero", "Camino a La Pastora", False),
 ("Abigeato: robaron 15 vaquillonas de un campo", "Abigeato", "Sustrajeron 15 vaquillonas Angus", "Ruta 30", True),
 ("Abigeato: robaron 15 vaquillonas de un campo", "Abigeato", "Sustrajeron 3 vaquillonas Angus", "Ruta 30", False),
 ("Faenaron terneros en un campo de Gardey", "Abigeato", "Faenaron un ternero de 150 kg", "Camino vecinal, Gardey", True),
 ("Robaron una moto en el centro de Tandil", "Robo", "Sustraen un grupo electrógeno del galpón", "Camino a San Lorenzo", False),
 ("Condenaron a un hombre por robo de 24 años", "Robo", "Denuncia de un encargado de 24 años", "Ruta 226", False)]
servir_movil.abrir(8394)
with sync_playwright() as p:
    g = p.chromium.launch().new_page(); er = []; g.on("pageerror", lambda e: er.append(str(e))); g.goto("http://127.0.0.1:8394/"); time.sleep(1.5); g.evaluate("S.est={contravenciones:Lector.contravenciones,otras:Lector.otras,cprs:Lector.cprs};S.u={rol:'coordinacion'};0")
    for t, cita, rel, res, fal, dice in C:
        r = g.evaluate("h=>{const x=Encuadre.de(h);return [x.r,x.faltas.filter(f=>!f.leve).map(f=>f.k).sort().join(' '),textoEnc(h).join(' '),!!bloqueEncuadre(h)]}", dict(id=1, tipo=t, calificacion=cita, sintesis=rel, extracto="", modalidad="", fecha=HOY, cpr="Tandil"))
        ok(f"{cita[:44]} | {rel[:50]}", r[0] == res and r[1] == " ".join(sorted(fal.split())) and dice in r[2] and r[3], (res, fal, r))
    for tx, e in I: r = g.evaluate("s=>[...Citas.articulos(mayus(s))].map(a=>a.n+a.inc.toLowerCase()).join(' ')", tx); ok(f"incisos: {tx}", r == e, r)
    r = g.evaluate("h=>bloqueEncuadre(h)[1].textContent", dict(id=77, tipo=S, calificacion="ART. 9 LEY 18284", sintesis="Transportaba alimentos. Se constató la falta del carnet de manipulación de alimentos.", extracto="", modalidad="", fecha=HOY)); ok("la sanción y la exigencia del carnet", "Conviene agregar el art. 21" in r and "corregir" not in r and "24.449" not in r, r)
    ok("antes de la abrogación la norma valía", g.evaluate("h=>Encuadre.de(h).vieja.length", dict(tipo=S, calificacion="art. 10 Res. SENASA 503/22", sintesis="carece de certificado de lavado", fecha="2025-08-01")) == 0)
    niv = lambda **k: g.evaluate("h=>[Encuadre.de(h).nivel,(distEnc(h)||{}).textContent||'',puntosParte({personas:[],avisos:[],id:1,nro:1,anio:2026,cpr:'Tandil',...h}).filter(p=>/encuadre/.test(p.tit)).length]", dict(id=str(k), tipo=S, extracto="", modalidad="", fecha=HOY) | k)
    r = niv(calificacion="Art. 11 Res. SENASA 134/21", sintesis="Carece de certificado de lavado y desinfección."); ok("norma derogada: distintivo firme y se puede pedir la rectificación", r == ["mal", "Norma a corregir", 1], r)
    r = niv(tipo="Ingreso a campo sin permiso", calificacion="ART. 61 LEY 8031", sintesis="Un masculino con perros galgos carecía de autorización para ingresar al campo."); ok("si no es seguro queda como dudosa y no se pide nada", r == ["dud", "Norma dudosa", 0], r)
    r = niv(tipo=T, calificacion="ART. 34 LEY 24.449", sintesis="Circula sin VTV."); ok("si coincide no lleva distintivo", r == ["", "", 0], r)
    for k, d in [("AB123CD", "alrededor de 2017"), ("AE123CD", "alrededor de 2020"), ("HAB123", "alrededor de 2008"), ("VXA123", "anterior a 1995"), ("A123BCD", "Moto"), ("123ABC", "Moto"), ("ZZ9", "no reconocido")]: r = g.evaluate("textoPat", k); ok(f"época de la patente {k}", d in r, r)
    r = g.evaluate("[modeloRaro('CAMION MODELO 2019','HAB123'),modeloRaro('CAMION MODELO 2008','HAB123'),modeloRaro('MODELO 2010','VXA123')].map(Boolean)"); ok("modelo que no condice con la chapa", r == [True, False, True], r)
    r = g.evaluate("[cuitD('30-50001091-2'),cuitD('30-50001091-3')].map(x=>[x.ok,x.emp])"); ok("dígito verificador del CUIT", r == [[True, True], [False, True]], r)
    r = g.evaluate("[['30.111.222','20'],['30.111.222','43'],['92.111.222','20'],['','30']].map(([dni,edad])=>!!dniRaro({dni,edad},'2026-01-01'))"); ok("DNI que no condice con la edad", r == [True, False, False, False], r)
    r = g.evaluate("empresasEn('Imputando al propietario de la hacienda La Prueba Hermanos S.A. y a la firma responsable del transporte siendo Expreso Ñandú S.R.L (demas datos). Intervino personal de la zona.').map(x=>x.n)"); ok("empresas nombradas", r == ["LA PRUEBA HERMANOS S.A.", "EXPRESO NANDU S.R.L."], r)
    for tx, k, d in [("camión marca Mercedes Benz modelo 1114 dominio VXA123", "VXA123", "Mercedes-Benz|1114|11|140"), ("camión marca IVECO modelo 170E22, dominio AB123CD con acoplado marca Prueba dominio AC123CD", "AB123CD", "Iveco|170E22|17|220"), ("camión marca IVECO modelo 170E22, dominio AB123CD con acoplado marca Prueba dominio AC123CD", "AC123CD", "||0|0|Acoplado"), ("camión MERCEDES BENZ modelo 2012 dominio LAB123", "LAB123", "Mercedes-Benz||0|0"), ("camioneta Toyota Hilux dom: JLX-123", "JLX123", "Toyota|Hilux|0|0|Pick up mediana"), ("moto Honda Wave 110 dominio A123BCD", "A123BCD", "Honda||0|0|Motocicleta"), ("un vehículo dominio AB123CD", "AB123CD", "")]:
        r = g.evaluate("([s,k])=>{const f=fichaDe({sintesis:s},k);return f?[f.marca,f.mod,f.t||0,f.cv||0,f.tipo||''].join('|'):''}", [tx, k]); ok(f"ficha técnica: {tx[:50]}", r.startswith(d) and bool(r) == bool(d), r)
    r = g.evaluate("[['Fiat Toro','FAB123'],['Fiat Toro','AB123CD'],['Ford Falcon','AE123CD'],['Ford Falcon','VAB123']].map(([s,k])=>!!choqueV(fichaTexto(s),k))"); ok("modelo que no existía para esa chapa", r == [True, False, True, False], r)
    r = g.evaluate("['domiciliado en calle Belgrano N° 1234 de la ciudad de Azul, quien','domicilio en San Martín 55, quien','en calle 14 nro 532, procede','calles Rivadavia y Mitre de Tandil','calle Alsina y 9 de Julio, se','domiciliado en Calle Inventada 777, Las Flores','domiciliado en Barrio Falucho 23, Tandil','en calle Colón 25 de mayo de 2026','domiciliado en Inventada S/N, Tandil'].map(t=>domiciliosEn(t,'Tandil').map(x=>x.q+'/'+x.c).join())")
    ok("domicilios: solo los seguros van a Google Maps", r == ["Belgrano 1234, AZUL/", "", "Calle 14 532/Tandil", "RIVADAVIA y MITRE, TANDIL/", "ALSINA y 9 DE JULIO/Tandil", "Inventada 777, LAS FLORES/", "", "", ""], r)
    r = g.evaluate("[{lat:-37.1,lon:-59.1},{lat:null,lon:null}].map(c=>{const d=el('div',{},bloqueCatastro({sintesis:'Campo Circunscripción II, Sección B, Parcela 123 a, partido',cpr:'Tandil',...c}));return [...d.querySelectorAll('a')].map(a=>a.href.includes('google')?'maps':a.href.includes('arba.gov.ar')?'arba':'').join()})"); ok("dato catastral", r == ["maps,arba", "arba"], r)
    r = g.evaluate("['amparados por GUT N°0009-111222 emitida por','bajo guía N° 0009111222,','mediante GUT 9111222, transporte','GUT de traslado de ganado N°0009-111222.','G.U.T N°0009111222, DT-E N°032111222.','DTE N° 033111222-1 emitida','carece de guía. Intervino móvil 45678','guía de fecha 26/11/2026'].map(t=>[...guiasEn(t)].map(x=>x.k).join())")
    ok("números de guía y DT-e, escritos de cualquier forma", r == ["G0009111222"] * 4 + ["G0009111222,E032111222", "E033111222", "", ""], r)
    for tx, k in [("procedió a interceptar vehículo SCANIA dominio colocado HAB123 conducido por PRUEBA JUAN, quien circulaba transportando animales vacunos con cornamenta", "HA"), ("intercepta MB dominio ABC123, sin animales", "CO"), ("intercepta vehículo M.B. 1114 dom ABC123, jaula vacía", "HS"), ("intercepta Toyota dominio AB123CD", "PA"), ("intercepta IVECO dom AB123CD", "CO"), ("intercepta Ford dominio ABC123 con jaula de hacienda", "HS"), ("intercepta Ford dominio ABC123, sin VTV", "PA"), ("intercepta HONDA 110 dominio A123BCD", "OV"), ("se entrevista con Mercedes Prueba en su domicilio", "ND"), ("denuncia el robo ocurrido en FORD S.A.", "ND")]:
        r = g.evaluate("claseV", tx); ok(f"vehículo por la marca: {tx[:45]}", r == k, r)
    r = g.evaluate("fichaDe({sintesis:'vehículo SCANIA dominio colocado HAB123'},'HAB123').tipo+'/'+fichaDe({sintesis:'intercepta IVECO dominio HAB123'},'HAB123').tipo"); ok("marca sola: tipo en la ficha", r == "Camión, por la marca/Camión, por la marca", r)
    r = g.evaluate("['OSI','OSA','SGTO','SUBTTE','TTE','TTE 1RO','CAP','CRIO','SUBCRIO','CRIO INSP','CRIO. MY.','OFL. PPAL.','OFICIAL','OIP X'].map(jerK).join()"); ok("siglas de jerarquía", r == "os,ob,sg,st,te,t1,ca,co,sc,ci,cm,op,po,", r)
    g.evaluate("""()=>{REC=Object.fromEntries('movil auto personal conducir licencia arma chaleco fono datos carrera equipo radios'.split(' ').map(x=>[x,[]]));REC.personal=[{legajo:'900001',nombre:'FICTICIO JUAN CRISTIAN',jer:'',cpr:'Rauch'},{legajo:'900002',nombre:'INVENTADA MELINA',jer:'',cpr:'Rauch'},{legajo:'900003',nombre:'REPETIDO JOSE LUIS',jer:'',cpr:'Rauch'},{legajo:'900004',nombre:'REPETIDO JOSE MARIO',jer:'',cpr:'Rauch'}];EFE=null;GENTE=null;PLAN=[]}""")
    r = g.evaluate("""t=>{const d=el('div',{},conVinculos(t,'Rauch',[],false));return [...d.querySelectorAll('.vin')].filter(v=>v.querySelector('.ins')).map(v=>[v.textContent,v.querySelector('.ins').title,v.dataset.leg||''])}""", "Oficial (E.G) Leg. 990.001 Ficticio, Juan; Oficial (E.G) Leg. 990.002 Supuesto, Pedro\nOficial de policía (E.G) Leg. 990.003 Supuesto, Ana Clara\nSubcomisario (CDO) Leg. 990.004 Inventado, Luis")
    ok("jerarquía, escalafón y legajo delante del nombre", r == [["Ficticio, Juan", "Oficial de Policía", "990001"], ["Supuesto, Pedro", "Oficial de Policía", "990002"], ["Supuesto, Ana Clara", "Oficial de Policía", "990003"], ["Inventado, Luis", "Subcomisario", "990004"]], r)
    # dirección, mapa y teléfono de cada dependencia, con los tres encabezados que usan
    V = [(["DEPENDENCIA", "JEFE", "LEGAJO", "TELEFONO PARTICULAR", "NEXTEL", "TELEFONO DE DEPENDENCIA", "DIRECCION DE CORREO ELECTRONICO", "DIRECCION", "LOCALIDAD"], ["C.P.R. AZUL", "CRIO. FICTICIO UNO", "990001", "02281-15000001", "NO POSEE", "02281-400111", "azul@ejemplo.test", "RUTA FICTICIA KM 1", "AZUL"], ["Azul", "Ruta Ficticia Km 1", "azul@ejemplo.test", "02281-400111", None, ""]),
         (["DEPENDENCIA", "TITULAR", "LEGAJO", "TELEFONO PARTICULAR", "TELEFONO DE DEPENDENCIA", "CORREO ELECTRONICO DEPENDENCIA", "DIRECCION DEPENDENCIA", "LOCALIDAD", "GEOLOCALIZACIÓN (MAPS)", "GEOLOCALIZACIÓN (LATITUD - LONGITUD)"], ["C.P.R. TANDIL", "SUBCRIO. FICTICIO DOS", "990002", "", "0249-4000222", "tandil@ejemplo.test", "CALLE FALSA 123", "TANDIL", "https://maps.app.goo.gl/Inventado1", "-37.1234567, -59.7654321"], ["Tandil", "Calle Falsa 123", "tandil@ejemplo.test", "0249-4000222", -37.1234567, "https://maps.app.goo.gl/Inventado1"]),
         (["DEPENDENCIA", "TITULAR", "LEGAJO", "TELEFONO PARTICULAR", "TELEFONO DE DEPENDENCIA", "CORREO ELECTRONICO DEPENDENCIA", "DIRECCION DEPENDENCIA", "LOCALIDAD", "GEOLOCALIZACIÓN", "COORDENADAS"], ["C.P.R. RAUCH", "SUBCRIO. FICTICIO TRES", "990003", "", "02297-400333", "rauch@ejemplo.test", "CALLE FALSA 456", "RAUCH", "https://maps.app.goo.gl/Inventado2", "-36.765432, -59.123456"], ["Rauch", "Calle Falsa 456", "rauch@ejemplo.test", "02297-400333", -36.765432, "https://maps.app.goo.gl/Inventado2"])]
    for cab, fila, e in V:
        r = g.evaluate("([c,f])=>Recursos.estado({libros:[{cpr:cprEn(f[0]),recibido:iso(new Date())+' 08:00',nombre:'VADEMECUM.xlsx',asunto:'',de:'',hojas:[{h:'Hoja1',f:[['VADEMECUM 2026'],c,['C.Z.S.R. PEHUAJO','X','1','','02396-400000','x@ejemplo.test','OTRA 1','PEHUAJO'],f]}]}],radios:[]},[],iso(new Date())).contacto.map(x=>[x.cpr,x.direccion,x.correo,x.telefono,x.lat,x.mapa])", [cab, fila]); ok("dónde queda la dependencia: " + e[0], r == [e], r)
    r = g.evaluate("""()=>{const d=el('div',{},datosDep({direccion:'Calle Falsa 123',localidad:'Tandil',lat:-37.1234567,lon:-59.7654321,telefono:'0249-4000222'},'Tandil','a@ejemplo.test'),datosDep(null,'Rauch',''));return [d.textContent,[...d.querySelectorAll('a.btn')].map(a=>a.href)]}"""); ok("cómo llegar a la dependencia", "Calle Falsa 123, Tandil" in r[0] and "No la informó" in r[0] and any("destination=-37.1234567,-59.7654321" in x for x in r[1]) and any("Prevenci%C3%B3n%20Rural%20Rauch" in x for x in r[1]), r)
    # autoridad que interviene
    for j, e in (("OFICINA DE SENASA LOCAL. Rauch", "Alberti 37"), ("Juzgado de Falta local", "Vila"), ("JUZGADO DE FALTAS LOCAL.- Fiscal", "Vila"), ("Juz. garantías N° 1. Dr. Ficticio", ""), ("Oficina Senasa Azul", "Av. Mitre 691"), ("Ministerio Desarrollo Agrario- Juzgado Faltas local", "Vila"), ("", "")):
        r = g.evaluate("j=>{DOCS=new Map([['VAD|Rauch',{rec:'2026-12-01',ent:[{g:'prod',t:'OFICINA DE SENASA',d:['Jefe: FICTICIO CUATRO','TE: 02297-400444']}]}]]);const x=bloqueOrganismos({juzgado:j,cpr:'Tandil',partido:'Tandil'});DOCS=null;return x?x.textContent:''}", j); ok(f"autoridad que interviene: {j or 'nada'}", (e in r) if e else not r, r); "Rauch" in j and ok("suma lo que dice el vademécum", "FICTICIO CUATRO" in r and "Según el vademécum" in r, r)
    ok("cada dato publicado tiene su fuente", g.evaluate("Object.values(ORG_D).every(o=>Object.entries(o).every(([c,x])=>DATOS_P&&FTE_O[x.f]&&/^https?:/.test(FTE_O[x.f][1])))"))
    r = g.evaluate("""t=>{const d=el('div',{},conVinculos(t,'Rauch',[],true));return [...d.querySelectorAll('.vin')].map(v=>[v.textContent,(v.querySelector('.ins')||{}).title||'',v.dataset.leg||''])}""", "OSI FICTICIO CRISTIAN, OFICIAL SUPUESTO LAUTARO. OSA INVENTADA MELINA\nCRIO INSP REPETIDO JOSE. JEFE A/CD del C.P.R RAUCH")
    ok("efectivos por la jerarquía escrita, con su insignia", r == [["FICTICIO CRISTIAN", "Oficial Subinspector", "900001"], ["SUPUESTO LAUTARO", "Oficial de Policía", ""], ["INVENTADA MELINA", "Oficial Subayudante", "900002"], ["REPETIDO JOSE", "Comisario Inspector", ""]], r)
    r = g.evaluate("[...document.createRange().createContextualFragment('').childNodes].length+notaSiglas('CCA que el masc arg inst emp ddo en calle Prueba 123').textContent"); ok("abreviaturas explicadas", all(x in r for x in ("comunica", "argentino", "instruido", "empleado", "domiciliado")), r)
    r = g.evaluate("domiciliosEn('masc arg ddo calle Inventada 777, Rauch','Tandil').map(x=>x.q).join()"); ok("domicilio abreviado", r == "Inventada 777, RAUCH", r)
    r = g.evaluate("Encuadre.de({tipo:'Infracción SENASA',calificacion:'Art. 15 inc. B Res. 806/2025',sintesis:'Carece de cert. de lavado y desinf.',fecha:'2026-12-20'}).faltas.map(f=>f.k).join()"); ok("falta escrita con abreviaturas", "lav" in r.split(","), r)
    b = dict(tipo=S, calificacion="", extracto="", modalidad="", cpr="Tandil", anio=2026, fecha=HOY, lat=None, lon=None, localidad="", lugar="Ruta", partido="Tandil"); hs = [dict(b, id="e%d" % i, nro=i, sintesis=f"Camión marca Scania modelo G340 dominio HAB12{i}, propiedad de Transporte Ficticio S.R.L., CUIT 30-50001091-2, GUT 0009-111222, sin certificado.") for i in (1, 2)]
    g.evaluate("async hs=>{await precargar();S.hechos=hs;PERS={v:[],i:[],todas:[]};document.body.append(el('div',{id:'zz'},bloqueVerificar(hs[0],[])));}", hs); t = g.inner_text("#zz"); ok("ficha: datos para verificar", all(x in t for x in ("alrededor de 2008", "FICTICIO S.R.L.", "Figura en 1 infracción más", "Consultas oficiales", "Ficha técnica orientativa")), t)
    r = g.evaluate("[...document.querySelectorAll('#zz a')].map(a=>a.href)"); r = [x for x in r if "google" not in x]; ok("las consultas oficiales no llevan el dato en la dirección", len(r) == 3 and all(x.startswith("https://") and "HAB12" not in x and ".gob.ar" in x or "dnrpa.gov.ar" in x for x in r), r)
    g.evaluate("traerPersonas=async()=>PERS;traerRecursos=async()=>REC||(REC={movil:[],auto:[]});informeEmpresa(empresasB()[0].k)"); t = g.inner_text("dialog"); ok("informe de la empresa", "30-50001091-2" in t and "2 partes" in t or "2 infracciones" in t, t); g.evaluate("document.querySelector('dialog').close()")
    g.evaluate("informeGuia('G0009111222')"); t = g.inner_text("dialog"); ok("la misma guía en dos partes", "Está en más de un parte" in t and "Verificar la guía" in t, t); g.evaluate("document.querySelector('dialog').close()")
    # errores que no son de la norma: qué tiene que marcar y qué no
    BQ = dict(calificacion="", extracto="", modalidad="", secuestrados="", juzgado="Juzgado de Faltas", lugar="", localidad="", partido="", lat=None, lon=None, anio=2026, personas=[], avisos=[], fecha=HOY, tipo=T, cpr="Juárez")
    Q = [ # datos del parte, lo que tiene que avisar
     (dict(sintesis="Intercepta auto dominio HAB123, circula con VTV vencida."), "Falta la fecha de vencimiento"),
     (dict(sintesis="Intercepta auto dominio HAB123, circula con VTV vencida el 10/11/2026."), ""),
     (dict(sintesis="Con certificado vencido N°1, con fecha 04/08/2026. Dominio HAB123. Se constata certificado de lavado VENCIDO.", tipo=S), ""),
     (dict(sintesis="Intercepta auto dominio HAB123, circula con VTV vencida el 10/01/2027."), "Vencimiento posterior al hecho"),
     (dict(sintesis="Camión dominio HAB123 transportando animales vacunos con cornamenta sin separación.", tipo=S), "Falta la cantidad de animales"),
     (dict(sintesis="Camión dominio HAB123 transportando 30 animales vacunos con cornamenta sin separación.", tipo=S), ""),
     (dict(sintesis="Auto dominio HAB123 sin seguro obligatorio. Se procede al secuestro del rodado."), "Falta dónde quedó lo secuestrado"),
     (dict(sintesis="Auto dominio HAB123 sin seguro obligatorio. Se procede al secuestro del rodado, alojado en este CPR."), ""),
     (dict(sintesis="Intercepta pick up dominio AA 11 BB sin seguro obligatorio."), "Patente mal escrita o incompleta"),
     (dict(sintesis="Intercepta pick up color blanco sin seguro obligatorio."), "Falta la patente"),
     (dict(sintesis="Intercepta auto dominio HAB123 sin seguro obligatorio.", juzgado=""), "Falta la autoridad que interviene"),
     (dict(extracto="Inf. art. 34 Ley 24.449", sintesis="Auto dominio HAB123 sin seguro obligatorio. Se infringe art. 40 inc. C Ley 24.449."), "Cita artículos distintos arriba y en la síntesis"),
     (dict(extracto='Inf. art. 40 inc. "A""B" Ley 24.449', sintesis="Auto dominio HAB123 sin seguro obligatorio ni licencia de conducir. Art. 40 inc. A y C Ley 24.449."), "Cita incisos distintos arriba y en la síntesis"),
     (dict(extracto='Inf. art. 40 inc. "A""C" Ley 24.449', sintesis="Auto dominio HAB123 sin seguro obligatorio ni licencia de conducir. Art. 40 inc. C y A Ley 24.449."), ""),
     (dict(secuestrados="Auto dominio HAB132", sintesis="Auto dominio HAB123 sin seguro obligatorio, alojado y secuestrado en este CPR."), "La misma patente escrita de dos formas"),
     (dict(sintesis="En Ruta Nacional 3 km 693 intercepta auto dominio HAB123 sin seguro obligatorio."), "Kilómetro que no es de ese partido"),
     (dict(sintesis="En Ruta Nacional 3 km 401 intercepta camión dominio HAB123 con certificado de un lavadero de Ruta Nacional 3 km 693, sin seguro obligatorio."), ""),
     (dict(sintesis="En Ruta Nacional 74 intercepta auto dominio HAB123 sin seguro obligatorio."), "Ruta nacional y provincial confundidas"),
     (dict(sintesis="En el parque se infracciona a una persona que vendía aves sin habilitación de SENASA.", tipo=S), "")]
    g.evaluate("PERS=null;S.est.cprs=Lector.cprs")
    for d, e in Q: r = g.evaluate("h=>{S.hechos=[h];return firmesQ(h).map(p=>p.c)}", dict(BQ, id=1, nro=5, **d)); ok(f"control del parte: {d['sintesis'][:55]} -> {e or 'nada'}", (e in r) if e else not r, r)
    # delitos que surgen del relato: qué tiene que ver y qué no (firme: sin signo; indicio: con ?)
    CZ = "Caza o pesca ilegal"
    DL = [
     (CZ, "Interceptan a dos masculinos con cinco perros galgos en el interior del campo, quienes rompieron un alambrado para ingresar.", "dano"),
     (CZ, "Masculinos cazando con galgos dentro del establecimiento, no poseen permiso del propietario. Se observa el alambrado perimetral cortado por los mismos.", "dano caza?"),
     (CZ, "Tres masculinos con galgos en el interior del campo. No poseen permiso del propietario.", "caza?"),
     (CZ, "Personas cazando en camino vecinal sin licencia de caza.", ""),
     (CZ, "Observan que forzaron el candado de la tranquera para ingresar.", "dano"),
     (CZ, "Ingresaron al campo sin cortar alambrados ni forzar tranqueras.", ""),
     (CZ, "Se constata que el alambrado se encuentra en buen estado, sin daños.", ""),
     (CZ, "En el vehículo se halla una carabina calibre 22, sin poseer credencial de legítimo usuario.", "arma"),
     (CZ, "Llevaban un rifle de aire comprimido 5,5.", ""),
     (CZ, "Llevaban una escopeta calibre 16.", "arma?"),
     (CZ, "Exhiben escopeta calibre 16 con credencial CLU vigente.", ""),
     (CZ, "Se encontraban realizando una carrera de galgos en una pista improvisada.", "cane"),
     (CZ, "Al notar al personal policial emprenden la fuga a campo traviesa.", "resi?"),
     (CZ, "Los galgos salieron a la carrera detrás de una liebre.", ""),
     (T, "Al momento de controlar, exhibe cédula de identificación apócrifa.", "docf"),
     (T, "Se observa la numeración de chasis limada.", "nume"),
     (T, "Consultado el dominio, no registra pedido de secuestro.", ""),
     (T, "Consultado el dominio, registra pedido de secuestro activo por robo.", "encu?"),
     (T, "El conductor ofreció una suma de dinero al personal para evitar la infracción.", "coim"),
     (T, "Circulaba haciendo caso omiso a la cartelería de peso máximo.", ""),
     (T, "Hizo caso omiso a la voz de alto del personal.", "resi"),
     (T, "Se produjo un vuelco y el acompañante sufrió fractura de brazo.", "lesc?"),
     (T, "Tras la colisión los ocupantes resultaron ilesos, con daños materiales en ambos rodados.", ""),
     (T, "Vehículo con luces rotas y paragolpes dañado.", ""),
     (T, "Interviene personal en la rotonda de Ruta 226. Conducido por Roberto Corte, domiciliado cerca de la ruta.", ""),
     (S, "Transportaba 20 vacunos con marca que no corresponde al titular de la guía.", "abig"),
     (S, "Se hallan animales en estado de desnutrición, sin agua ni alimento.", "malt?"),
     (S, "Exhibe certificado de lavado y desinfección falsificado.", "docf"),
     (S, "Exhibe certificado de lavado no avalado por SENASA.", ""),
     (S, "Transportaba hacienda con destino a planta de faena.", ""),
     ("Contravención Ley 8031", "El masculino amenaza de muerte al personal actuante.", "amen"),
     ("Contravención Ley 8031", "Se tornó agresivo verbalmente, incitando a la pelea.", ""),
     ("Averiguación de ilícito", "Constata que cortaron el alambrado y sustrajeron cuatro terneras. Interviene UFI 11.", "dano abig"),
     ("Abigeato", "Sustrajeron cuatro terneras cortando el alambrado.", ""),
     ("Daño", "Rompieron el alambrado perimetral.", "")]
    for tp, tx, e in DL: r = g.evaluate("h=>Delitos.de(h).map(x=>x.r.k+(x.dud?'?':'')).join(' ')", dict(BQ, id=1, nro=5, tipo=tp, sintesis=tx)); ok(f"delito en el relato: {tx[:62]} -> {e or 'nada'}", sorted(r.split()) == sorted(e.split()), r)
    r = g.evaluate("hs=>hs.map(h=>(distDel(h)||{}).textContent||'')", [dict(BQ, id=1, nro=5, tipo=CZ, sintesis=DL[0][1]), dict(BQ, id=2, nro=6, tipo=CZ, sintesis=DL[0][1] + " Interviene UFI 11."), dict(BQ, id=3, nro=7, tipo=CZ, sintesis=DL[8][1])]); ok("distintivo solo si es claro y no hay fiscalía", r == ["Posible delito", "", ""], r)
    r = g.evaluate("h=>{const d=el('div',{},bloqueDelitos(h));document.body.append(d);const t=d.innerText;d.remove();return t}", dict(BQ, id=1, nro=5, tipo=CZ, sintesis="Tres masculinos con galgos rompieron un alambrado para ingresar al campo.")); ok("ficha: artículo, motivo, prueba y agravante", all(x in r for x in ("art. 183, Código Penal", "rompieron un alambrado", "184 inc. 4", "fiscalía")), r)
    LAR = "personal de este elemento en operativo de control bajo orden de servicio en el acceso a la ciudad procede a interceptar un automóvil dominio %s conducido por el ciudadano %s, DNI %s, quien circulaba sin el seguro obligatorio, por lo que se labra acta con intervención del juzgado local"
    r = g.evaluate("hs=>{S.hechos=hs;return hs.map(h=>Calidad.de(h).filter(p=>p.q==='copia').map(p=>p.c+(p.o?p.o.nro:'')).join())}", [dict(BQ, id=1, nro=5, sintesis=LAR % ("HAB123", "Prueba Uno", "30.111.222"), **{"fecha": "2026-12-01"} if False else {}), dict(BQ, id=2, nro=6, sintesis=LAR % ("HAB123", "Prueba Dos", "31.222.333")), dict(BQ, id=3, nro=7, sintesis=LAR % ("JKL456", "Prueba Tres", "32.333.444"))]); ok("resto de otro parte: patente repetida con otra persona, y no por usar el mismo texto", r == ["", "Una patente que viene de otro parte5", ""], r)
    h = dict(BQ, id=1, nro=5, sintesis=LAR % ("HAB123", "Prueba Uno", "30.111.222"), hora="10:30", lugar="Ruta 3 km 401", cuartel="II"); r = g.evaluate("h=>{S.hechos=[h];return textoModelo(h,['tseg','tvtv'])}", h); ok("texto modelo: usa lo que hay y deja entre corchetes lo que falta", all(x in r for x in ("10:30", "HAB123", "[MARCA]", "art. 40 inc. c", "34", "[APELLIDO Y NOMBRE]")) and "undefined" not in r and "null" not in r, r)
    r = g.evaluate("Encuadre.FALTAS.map(f=>textoModelo(null,[f.k])).filter(t=>/undefined|null|\\[object/.test(t)).length"); ok("texto modelo de todas las faltas", r == 0, r)
    r = g.evaluate("hs=>{S.hechos=hs;const b=bloquesMensual(armarMensual('Juárez','2026-12'));return b.map(x=>x[1]).join('\\n')}", [dict(h, nro=n, id=n, sintesis="Auto dominio HAB12%d conducido por Prueba Uno DNI 30.111.222 con VTV vencida." % n, extracto="Art. 40 inc. A Ley 24.449") for n in (1, 2, 3)]); ok("informe mensual: agrupa, da el ejemplo y no lleva nombres ni DNI", "3 partes" in r and "Cómo corresponde" in r and "30.111" not in r and "Prueba Uno" not in r, r)
    r = g.evaluate("h=>puntosEnc(h)[0]", dict(id="z", tipo=T, calificacion="ART. 48 LEY 24.449", sintesis="Intercepta pick up que remolcaba acoplado. Se constató que circula sin cadenas de seguridad colocadas.", extracto="", modalidad="", fecha=HOY)); ok("explica por qué y muestra dónde lo leyó", "enganche" in r["porque"] and "cadenas" in r["prueba"] and len(r["prueba"]) < 60, r)
    ms = g.evaluate("(H)=>{const t=performance.now();let i=0;for(let k=0;k<40;k++)for(const h of H)Encuadre.de({...h,id:'v'+i++});return (performance.now()-t)/i}", [dict(tipo=t, calificacion=c, sintesis=r, extracto="", modalidad="", fecha=HOY) for t, c, r, *_ in C]); print("ms por parte:", round(ms, 2)); ok("es rápido", ms < 4, ms)
    ing = lambda f, x="", t="Ingreso a campo sin permiso": g.evaluate("h=>[Encuadre.de(h).nivel,textoEnc(h).join(' ')]", dict(id=f + x, tipo=t, calificacion="ART. 61 LEY 8031" + x, sintesis="Un masculino ingresó al establecimiento rural sin autorización del dueño, por el alambrado.", extracto="", modalidad="", fecha=f))
    r = ing("2026-12-20"); ok("ley 27.837: no alcanza a hechos anteriores", r == ["", ""], r); r = ing("2027-01-05"); ok("ley 27.837: después puede ser delito, a confirmar", r[0] == "dud" and "150 bis" in r[1] and "fiscalía" in r[1] and "empieza a regir" not in r[1], r); r = ing("2026-12-29"); ok("ley 27.837: el primer día avisa la duda de vigencia", "empieza a regir" in r[1], r); r = ing("2027-01-05", " y ART. 150 BIS CODIGO PENAL"); ok("ley 27.837: si ya la citan, coincide", r == ["", ""], r)
    r = g.evaluate("[['Daño','Autores ignorados cortaron alambrado y dañaron silobolsa.','2027-01-05'],['Daño','Autores ignorados cortaron alambrado y dañaron silobolsa.','2026-12-10'],['Daño','Rompieron el vidrio de un auto.','2027-01-05'],['Abigeato','Cortaron alambrado y sustrajeron un ternero.','2027-01-05']].map(([tipo,sintesis,fecha])=>!!bloquePenal({tipo,sintesis,fecha}))"); ok("daños a la producción: art. 184 bis solo cuando corresponde", r == [True, False, False, False], r)
    malas = g.evaluate("Encuadre.FALTAS.filter(f=>!f.n||!f.g||!f.p&&f.k!=='tbar'||typeof f.si!=='function'||!Array.isArray(f.c)||!f.c.length&&!f.txt).map(f=>f.k)"); ok("cada falta tiene nombre, norma y guía para el acta", not malas, malas)
    for t, tipo, rel, lug, si in N:
        r = g.evaluate("""([t,tipo,rel,lug])=>{S.hechos=[{id:1,cpr:'Tandil',partido:'Tandil',tipo,sintesis:rel,sustraidos:rel,lugar:lug,localidad:'',fecha:iso(new Date()),nro:1,anio:2026,extracto:'',modalidad:''}];const x=interesN({t,d:'',f:Date.now(),u:'https://a.test/1'},'Tandil');return !!x.p}""", [t, tipo, rel, lug]); ok(f"noticia: {t[:60]} / {rel[:40]}", r == si, r)
    r = g.evaluate("H=>{S.est.cprs=['Tandil','Azul'];S.hechos=H;const c=cuentaN(H),D=S.est.cprs.map(c=>({c,hs:H.filter(h=>h.cpr===c)})),v=el('div',{},[vistaNormasG(D),cajaNormas(H)].flat(9));return [c.bien.length,c.dud.length,c.mal.length,c.nada.length,v.textContent]}", [dict(id=900 + i, nro=i + 1, anio=2026, cpr=c, tipo=S, calificacion=k, sintesis=x, extracto="", modalidad="", fecha=HOY) for i, (c, k, x) in enumerate([("Tandil", "Art. 15 inc. B Res. 806/2025", "Carece de certificado de lavado."), ("Tandil", "Art. 11 Res. SENASA 134/21", "Carece de certificado de lavado."), ("Azul", "ART. 28.8 DECRETO SENASA 4238/68", "Carece de leyenda de SENASA."), ("Azul", "Art. 11 Res. SENASA 134/21", "Carece de certificado de lavado.")])])
    ok("estadística: bien, dudosas y a corregir por CPR", r[:4] == [1, 1, 2, 0] and "Total: 4 infracciones" in r[4] and "Tandil21 (50 %)01 (50 %)" in r[4] and "Azul 1, Tandil 1" in r[4].replace("Tandil 1, Azul 1", "Azul 1, Tandil 1"), r)
    V = [("Detectaron un murciélago con rabia y realizarán un operativo de vacunación", 0), ("Dengue: realizarán un nuevo operativo preventivo", 0), ("Vacaciones de verano: vuelos baratos", 0), ("Patrulla Rural recuperó hacienda robada", 1), ("Aprehendieron a dos hombres por robo", 1)]
    for t, si in V: ok("policial: " + t, g.evaluate("t=>Prensa.vale({t,d:'La denuncia y el operativo',u:'https://eldiariodetandil.com/a',s:'https://eldiariodetandil.com',f:Date.now()},'Tandil')", t) == bool(si))
    f = g.evaluate("""async()=>{const px='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',cv=document.createElement('canvas');cv.width=800;cv.height=500;cv.getContext('2d').fillRect(0,0,800,500);const grande=cv.toDataURL('image/png').split(',')[1],ped=[];
      const fecha=new Date().toUTCString(),rss=`<rss xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Diario Inventado | Tandil</title><item><title>Aprehendieron a dos hombres por robo en Tandil</title><link>https://www.eldiariodetandil.com/nota-1</link><pubDate>${fecha}</pubDate><description>Texto</description><media:content url="https://fotos.test/1.png" type="image/png"/></item><item><title>Incendio en un galpón de Tandil sin heridos</title><link>https://www.eldiariodetandil.com/nota-2</link><pubDate>${fecha}</pubDate><description>Texto</description></item></channel></rss>`;
      window.API_PROPIA=async(r,m,d)=>{ped.push(r+' '+d.u);if(r==='web'&&/eldiariodetandil\\.com\\/feed/.test(d.u))return{b64:btoa(unescape(encodeURIComponent(rss))),tipo:'text/xml'};if(r==='foto')return{b64:/nota-2|fotos/.test(d.u)?grande:px,tipo:'image/png'};throw new Error('Sin conexión a internet.')};
      const x=await Prensa.traer('Tandil',true),fs=[];for(const n of x.l)fs.push((await Prensa.foto(n)).slice(0,23));const s=await Prensa.foto({t:'x',u:'https://a.test/sinfoto',i:''});return{l:x.l.map(n=>[n.t,n.m]),fs,s}}""")
    lento = g.evaluate("""async()=>{const fecha=new Date().toUTCString(),rss=`<rss><channel><title>x</title><item><title>Policía de Olavarría detuvo a un hombre por robo</title><link>https://otro.test/1</link><pubDate>${fecha}</pubDate></item></channel></rss>`;window.API_PROPIA=(r,m,d)=>/bing|google/.test(d.u)?Promise.resolve({b64:btoa(unescape(encodeURIComponent(rss))),tipo:''}):new Promise(()=>{});const t=Date.now(),x=await Prensa.traer('Olavarría',true);return [x.l.length,Date.now()-t]}"""); ok("un medio que no contesta no frena las noticias", lento[0] == 1 and lento[1] < 6000, lento)
    ok("lee el canal del medio aunque fallen los buscadores", len(f["l"]) == 2 and f["l"][0][1] == "Diario Inventado", f); ok("la foto sale del canal o de la propia nota, achicada", f["fs"] == ["data:image/jpeg;base64,"] * 2, f); ok("un punto de un píxel no es una foto", f["s"] == "", f); ok("sin errores de pantalla", not er, er)
import app, lector
r = [lector.clasificar(x) for x in ('ART. 150 BIS CODIGO PENAL, INGRESO A CAMPO', 'INF. ART. 61 LEY 8031', 'ART. 61 LEY 8031 Y ART. 150 BIS CP', 'DAÑOS ART. 184 BIS CP')]; ok('clasifica las figuras nuevas', r == ['Ingreso a campo (delito)', 'Ingreso a campo sin permiso', 'Ingreso a campo (delito)', 'Daño'], r)
ok("reconoce la foto que declara una nota", all(app.META_FOTO.search(x) for x in ('<meta property="og:image" content="https://a/b.jpg"/>', "<meta content='x' name='twitter:image' >", '<meta name="twitter:image:src" content="u">')) and not app.META_FOTO.search('<meta property="og:image:width" content="800">')); ok("nunca pide a un equipo de la red propia", not any(map(app.publica, ("https://127.0.0.1/x", "https://192.168.0.1/", "https://10.1.1.1/a", "http://8.8.8.8/", "https://[::1]/"))) and app.publica("https://8.8.8.8/x"))
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
