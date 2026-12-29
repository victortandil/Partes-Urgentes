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
 (T, "ART. 29 INC. F LEY 24.449", "Remolcaba carro de un eje y carecía de cadena de seguro en enganche.", "ok", "tcad", ""),
 (T, "ART. 40 INC. D LEY 24.449", "Circula sin chapa patente colocada y sin luces reglamentarias encendidas.", "otras", "tpat tlus", "47"),
 (T, "ART. 48 INC. S LEY 24.449", "Constata un vacuno suelto en la vía pública sin cuidador.", "ok", "suel", ""),
 (T, "Infracción Ley 24.449", "Circulaba por camino rural enlodado dentro de las 72 horas posteriores a las lluvias.", "no", "tbar", "ordenanza"),
]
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
    ok("antes de la abrogación la norma valía", g.evaluate("h=>Encuadre.de(h).vieja.length", dict(tipo=S, calificacion="art. 10 Res. SENASA 503/22", sintesis="carece de certificado de lavado", fecha="2025-08-01")) == 0)
    niv = lambda **k: g.evaluate("h=>[Encuadre.de(h).nivel,(distEnc(h)||{}).textContent||'',puntosParte({personas:[],avisos:[],id:1,nro:1,anio:2026,cpr:'Tandil',...h}).filter(p=>/encuadre/.test(p.tit)).length]", dict(id=str(k), tipo=S, extracto="", modalidad="", fecha=HOY) | k)
    r = niv(calificacion="Art. 11 Res. SENASA 134/21", sintesis="Carece de certificado de lavado y desinfección."); ok("norma derogada: distintivo firme y se puede pedir la rectificación", r == ["mal", "Norma a corregir", 1], r)
    r = niv(tipo="Ingreso a campo sin permiso", calificacion="ART. 61 LEY 8031", sintesis="Un masculino con perros galgos carecía de autorización para ingresar al campo."); ok("si no es seguro queda como dudosa y no se pide nada", r == ["dud", "Norma dudosa", 0], r)
    r = niv(tipo=T, calificacion="ART. 34 LEY 24.449", sintesis="Circula sin VTV."); ok("si coincide no lleva distintivo", r == ["", "", 0], r)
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
