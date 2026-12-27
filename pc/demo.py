"""Datos INVENTADOS para mostrar la app. Se guardan aparte, en datos_demo."""
import json
import random
from datetime import date, timedelta

from werkzeug.security import generate_password_hash

FOCOS = {"Azul": (-36.90, -59.80), "Tandil": (-37.38, -59.05), "Juárez": (-37.72, -59.75),
         "Rauch": (-36.72, -59.05), "Las Flores": (-36.08, -59.15)}
CASOS = [("Abigeato", 26, "Faltante de vacunos del potrero", "6 novillos Angus"), ("Hurto", 22, "Faltante de elementos en puesto rural", "1 panel solar y 2 baterías"),
         ("Robo", 9, "Ingreso forzado a galpón", "Herramientas varias"), ("Caza o pesca ilegal", 14, "Cazadores sin permiso en campo ajeno", ""),
         ("Daño", 8, "Corte de alambrado", ""), ("Estupefacientes", 4, "Plantación hallada en recorrida", ""), ("Incendio", 6, "Incendio de pastizal", ""),
         ("Infracción SENASA", 24, "Traslado de hacienda sin documentación", ""), ("Siniestro vial", 5, "Vuelco en camino rural", "")]


FLOTA = ["Azul", "Tandil", "Juárez", "Rauch", "Las Flores"]


def cargar(m):
    c = m.abrir()
    if c.execute("SELECT 1 FROM hechos LIMIT 1").fetchone():
        return
    r = random.Random(7)
    for u, n, rol, cpr in (("demo", "Usuario Demo", "coordinacion", None), ("cprazul", "CPR Azul Demo", "cpr", "Azul")):
        c.execute("INSERT OR IGNORE INTO usuarios(usuario,nombre,clave,rol,cpr) VALUES(?,?,?,?,?)", (u, n, generate_password_hash("demo1234"), rol, cpr))
    focos = [(k, a + r.gauss(0, .16), b + r.gauss(0, .2)) for k, (a, b) in FOCOS.items() for _ in range(3)]
    for i in range(240):
        cpr, la, lo = r.choices(focos, [9, 5, 3, 9, 9, 3, 5, 3, 3, 6, 2, 2, 4, 3, 2])[0]
        tipo, _, ext, sus = r.choices(CASOS, [x[1] for x in CASOS])[0]
        f = date.today() - timedelta(days=int(r.random() * 500))
        sin = r.random() < .06
        av = ["Sin coordenadas: hay que ubicarlo en el mapa"] if sin else []
        cur = c.execute("INSERT INTO hechos(cpr,nro,anio,extracto,tipo,fecha,hora,lugar,partido,localidad,cuartel,lat,lon,calificacion,zona,sustraidos,sintesis,avisos,estado,origen,creado,modificado) VALUES(" + ",".join("?" * 22) + ")",
                        (cpr, i + 1, f.year, ext, tipo, f.isoformat(), f"{r.choices(range(24), [5, 6, 6, 6, 5, 3] + [2] * 12 + [3, 3, 4, 5, 6, 6])[0]:02d}:{r.choice((0, 15, 30, 45)):02d}",
                         f"Establecimiento Ficticio {r.randint(1, 60)}", "Benito Juárez" if cpr == "Juárez" else cpr, cpr, r.choice(["II", "III", "IV", "V", "VII", "IX"]),
                         None if sin else round(la + r.gauss(0, .035), 6), None if sin else round(lo + r.gauss(0, .045), 6), tipo, "Rural", sus,
                         "Texto de demostración. Este hecho es inventado.", json.dumps(av, ensure_ascii=False), "revisar" if av else "ok", "demo", m.ahora(), m.ahora()))
        if sus or tipo == "Daño":
            v = r.randint(1, 45)
            c.execute("INSERT INTO personas(hecho_id,rol,nombre,dni,edad,telefono,domicilio) VALUES(?,'Víctima',?,?,?,?,?)", (cur.lastrowid, f"PRODUCTOR FICTICIO {v}", str(90000000 + v), str(30 + v), f"0000{v:06d}", f"Calle Inventada {v}"))
        if r.random() < .3:
            c.execute("INSERT INTO personas(hecho_id,rol,nombre,dni,edad) VALUES(?,'Imputado',?,?,?)", (cur.lastrowid, f"PERSONA FICTICIA {i % 40}", str(80000000 + i % 40), str(16 if i % 40 == 5 else r.randint(19, 60))))
    # móviles y choferes inventados, para ver la sección Móviles
    for k, cpr in enumerate(FLOTA):
        for d in range(45):
            f = date.today() - timedelta(days=d)
            if r.random() < .12 and d:
                continue
            mv = []
            for i in range(6):
                e = r.choices(["recorre", "radiado", "combustible", "mecanica", "base"], [6, 1, 2, 1, 1])[0]
                ch = r.randint(1, 14)
                mv.append({"ro": f"9{k}{i + 1:03d}", "estado": e, "lugar": "", "detalle": "", "choferes": [{"grado": "OFICIAL", "legajo": f"9{k}0{ch:03d}", "nombre": f"Efectivo Ficticio {ch}"}] if e == "recorre" else []})
            n = sum(x["estado"] == "recorre" for x in mv)
            p = {"cpr": cpr, "fecha": f.isoformat(), "efectivos": r.randint(6, 14), "superficie": 400000, "recorren": n, "total": 6, "km": r.randint(300, 900) if d and k < 3 else None, "moviles": mv, "avisos": []}
            c.execute("INSERT OR IGNORE INTO planillas VALUES(?,?,?,?,?,?)", (f"demo{k}-{d}", cpr, p["fecha"], p["fecha"] + " 07:30", "planilla demo.docx", json.dumps(p, ensure_ascii=False)))
    # cumplimientos y radiogramas inventados
    d = lambda k: (date.today() + timedelta(days=k)).isoformat()
    for k, cpr in enumerate(FLOTA[:4]):
        D = "C.P.R. " + cpr.upper()
        gente = [[D, "OFICIAL", f"9{k}0{i:03d}", f"EFECTIVO FICTICIO {chr(64 + i)}", "CHOFER" if i % 2 else "OFICIAL DE SERVICIO", "ACTIVO", "48 HS SEMANALES"] for i in range(1, 15)]
        libro = [{"h": "PERSONAL", "f": [["DESTINO", "JERARQUIA", "LEG.", "APELLIDO Y NOMBRES", "FUNCION", "SIT REVISTA", "REG. SCIO."], *gente]},
                 {"h": "1229", "f": [["DEPENDENCIA", "O.I", "MARCA", "MODELO", "DOMINIO", "SIT"], *[[D, f"9{k}{i:03d}", "TOYOTA", "HILUX", f"ZZ{k}{i:02d}ZZ", r.choice(["SERVICIO", "SERVICIO", "RADIADO"])] for i in range(1, 7)]]},
                 {"h": "SITUACION DE REVISTA", "f": [["DESTINO", "JERARQUIA", "LEGAJO", "APELLIDO Y NOMBRE", "SITUACION DE REVISTA", "FECHA INICIO", "FECHA FINALIZACION"], [*gente[2][:4], "J.P.K", d(-9), d(5)], [*gente[5][:4], "R.A.T", d(-30), d(12)]]},
                 {"h": "D.A.O", "f": [["DEPENDENCIA", "JERARQUIA", "LEGAJO", "APELLIDO Y NOMBRE", "CATEGORIAS", "FECHA VTO.", "DAO"], *[[*g_[:4], "B.1", d(r.randint(-10, 900)), "SI"] for g_ in gente]]},
                 {"h": "CHALECOS", "f": [["DEPENDENCIA", "N° SERIE", "MARCA", "NIVEL", "AÑO FAB.", "VTO"], *[[D, f"{70000 + k * 100 + i}", "FICTICIA", "RB2", "2022", "2027"] for i in range(12)]]}]
        c.execute("INSERT OR IGNORE INTO recursos VALUES(?,?,?,?,?,?,?,'')", (f"demo-l{k}", "libro", cpr, d(-3 - k) + " 09:00", "Cumplimiento demo.xlsx", "", json.dumps(libro, ensure_ascii=False)))
        c.execute("INSERT OR IGNORE INTO recursos VALUES(?,?,?,?,?,?,?,'')", (f"demo-r{k}", "radio", cpr, d(-k) + " 10:00", "RADIOGRAMA demo.docx", "", f"RADIOGRAMA N° {40 + k}/26\nPROCEDENCIA: CPR {cpr.upper()}\nDESTINATARIO: SUB COORDINACION\nHORARIO: 10:00\nTEXTO: Se informa que el móvil R.O. 9{k}001 sale de jurisdicción a cargo de personal ficticio."))
    c.commit()
    c.close()
