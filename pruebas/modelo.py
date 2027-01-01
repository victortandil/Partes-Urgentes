"""El modelo de parte que la Coordinación le manda a la Superintendencia: lista larga sin título de síntesis, dos números y calificación genérica. PC y celular, todo inventado."""
import json, os, sys, tempfile
from pathlib import Path
R = Path(__file__).resolve().parent.parent; sys.path[:0] = [str(R / "pruebas"), str(R / "pc")]; os.environ["PARTES_DATOS"] = tempfile.mkdtemp(); os.environ["PARTES_PERFIL"] = "coordinacion"
import app, lector, partes_inventados as P, servir_movil
from playwright.sync_api import sync_playwright
MAL = []
def ok(n, c, d=""): print("OK " if c else "MAL", n, "" if c else str(d)[:900], flush=True); c or MAL.append(n)
A = P.HOY.year; ELE = "01 BALANZA DE MANO, 01 TALADRO AZUL, 03 PALAS CON CABO DE MADERA, 02 TAMBORES DE COMBUSTIBLE DE DOSCIENTOS LITROS CADA UNO, 01 BOMBA DE AGUA, 01 JUEGO DE LLAVES, 01 SOLDADORA VERDE, 04 CUBIERTAS DE TRACTOR USADAS, 01 BOYERO ELECTRICO, FAENA DE 01 NOVILLO COLORADO. -"
REL = 'C.P.R. BOLIVAR: que fecha dció. FICTICIO PRODUCTOR, D.N.I. 90.000.123, ser propietario de Predio Rural "Inventado", ubicado en Cuartel IX, refiriendo que ignorados sustraen del interior de la vivienda, previo violentar la puerta de acceso, varios efectos personales y herramientas de trabajo. Además constata el faltante de lechones y la faena de terneros. Se investiga.'
L = ["COORDINACIÒN DE ZONA DE SEGURIDAD RURAL OLAVARRIA", "COMANDO DE PREVENCIÒN RURAL BOLIVAR", "P.U. Nro.: 367999", f"EXTRACTO: C.P.R. BOLÍVAR CCA. “ABIGEATO” PP-01-03-009999-{A % 100}/00", f"Hecho Ocurrido el día y Hora: {P.HOY:%d/%m/%Y} a las 00:10 hs.-", f"Toma de conocimiento por la dependencia día y Hora: {P.HOY:%d/%m/%Y} a las 00:10 hs.-",
     "Dependencia: Comando de Prevención Rural Bolívar. -", "Localidad: San Carlos de Bolívar. -", "Partido: San Carlos de Bolívar. -", f"Nro. Asignado al parte en la Dependencia: 9371/{A}.-", "Lugar donde aconteció el hecho: Est. Rural “Inventado”. - Nº Tranquera: -", "Cuartel: I coordenadas: -36.300000, -61.100000.-", "Juez/Juzgado interviniente: JUZGADO FICTICIO. -", "Calificación Penal/Contravencional: CONTRAVENCIONAL. -", "Modalidades: PENAL", "ZONA (RURAL, URBANA): RURAL",
     "Datos de VICTIMA:", "Nombre y apellido: FICTICIO PRODUCTOR", "D.N.I.: 90.000.123", "ELEMENTOS SUSTRAIDOS: " + ELE, REL, "ELEMENTOS SECUESTRADOS: 01 VAINA DE CUCHILLA. –", "PERSONAL INTERVINIENTE: OFICIAL INVENTADA ANA. –"]
b = P.docx(L); t, e = lector.texto_de_archivo(b); r = lector.leer_parte(t, e); d = r["datos"]
def revisa(r, q):
    d = r["datos"]; ok(f"{q}: el número del CPR, y el de la Superintendencia entero", (d["nro"], d["anio"], r["nros"]) == (9371, A, [367999, 9371]), (d["nro"], r["nros"])); ok(f"{q}: lo sustraído no se mezcla con el relato", d["sustraidos"].startswith("01 BALANZA") and "BALANZA" not in d["sintesis"] and "refiriendo" in d["sintesis"], d)
    ok(f"{q}: la calificación sale de la carátula", d["calificacion"] == "ABIGEATO" and d["tipo"] == "Abigeato" and d["extracto"] == "“ABIGEATO”", (d["calificacion"], d["tipo"], d["extracto"])); ok(f"{q}: avisa el cuartel distinto y nada más", r["avisos"] == ["El cuartel no coincide: I en los datos y IX en el relato"], r["avisos"])
revisa(r, "PC")
j2 = P.docx([x for x in L if x != REL and not x.startswith("ELEMENTOS SUS")] + ["ELEMENTOS SUSTRAIDOS: 3 novillos.", "Que el denunciante refiere que " + "se ausentó de la vivienda y al regresar notó el faltante de los animales, " * 4]); x = lector.leer_parte(*lector.texto_de_archivo(j2))["datos"]; ok("PC: el relato pegado a los elementos sigue yendo a la síntesis", x["sustraidos"] == "3 novillos" and "se ausentó" in x["sintesis"], x)
INF = lambda x: "\n".join(["COMANDO DE PREVENCIÒN RURAL BOLIVAR", "P.U. Nro.: 367998", f"EXTRACTO: C.P.R. BOLÍVAR CCA. {x}", "Calificación Penal/Contravencional: CONTRAVENCIONAL. -", "SINTESIS: Se labra infracción."])
CON = [("INF. ART. 34 DEC. 499/91 e INF. ART. 3 RES.46/16", "Infracción de agroquímicos"), ("INF. ART 1 LEY 13.564", "Chatarrería y metales"), ("INF. ART. 12 LEY 8.785", "Faltas agrarias")]
for x, tp in CON: y = lector.leer_parte(INF(x))["datos"]; ok(f"PC: {x} es {tp}", (y["tipo"], y["calificacion"], y["extracto"]) == (tp, x, x), (y["tipo"], y["calificacion"], y["extracto"]))
with sync_playwright() as p:
    servir_movil.abrir(8406); g = p.chromium.launch().new_page(); g.goto("http://127.0.0.1:8406/"); g.wait_for_timeout(1500); m = g.evaluate("([t,e])=>JSON.parse(JSON.stringify(Lector.parte(t,e)))", [t, e]); revisa(m, "celular"); [ok(f"celular: {x}", g.evaluate("t=>{const d=Lector.parte(t).datos;return [d.tipo,d.calificacion,d.extracto]}", INF(x)) == [tp, x, x]) for x, tp in CON]; ok("los dos leen igual", m["datos"] == json.loads(json.dumps(d)), m["datos"])
c = app.abrir(); hid = app.definitivo(c, "x1", b, "modelo.docx", "Fwd: P.U.", f"{P.HOY:%Y-%m-%d} 10:00"); c.commit()
c.execute("UPDATE hechos SET nro=67999,sustraidos='',sintesis=?,calificacion='CONTRAVENCIONAL' WHERE id=?", (ELE + "\n" + REL, hid)); c.execute("UPDATE definitivos SET nro=67999"); app.cfg_poner(c, "tipos_v", 6); c.commit(); app.reclasificar()
h = c.execute("SELECT * FROM hechos WHERE id=?", (hid,)).fetchone(); ok("PC: lo ya guardado se corrige solo, una vez", (h["nro"], h["calificacion"]) == (9371, "ABIGEATO") and h["sustraidos"].startswith("01 BALANZA") and "BALANZA" not in h["sintesis"] and c.execute("SELECT nro FROM definitivos").fetchone()[0] == 367999 and app.cfg(c, "tipos_v") == 8, dict(h))
print("TODO BIEN" if not MAL else f"FALLARON {len(MAL)}: {MAL}"); sys.exit(1 if MAL else 0)
