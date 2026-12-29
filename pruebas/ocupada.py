"""La base ocupada por otro proceso no puede hacer que se pierda un parte."""
import os, sqlite3, sys, tempfile, threading, time
from datetime import timedelta
from pathlib import Path
R = Path(__file__).resolve().parent.parent; D = tempfile.mkdtemp(); os.environ["PARTES_DATOS"] = D; sys.path[:0] = [str(R / "pruebas"), str(R / "pc")]
import partes_inventados as P
import app, casilla
MAL = []
def ok(n, c, d=""): print("OK " if c else "MAL", n, str(d)[:400], flush=True); c or MAL.append(n)
getattr(app, "iniciar_bd", getattr(app, "preparar", lambda: None))()
N, HOY = 40, P.HOY
def mail(i): return dict(mid=f"m{i}", de="cpr.tandil@ejemplo.test", asunto=f"P.U. {i}", fecha=str(HOY) + " 10:00:00", cpr="Tandil"), [("word", f"PU {i}.docx", P.parte("Tandil", i, HOY - timedelta(days=i % 20 + 1), i, "HURTO"))]
def falso(conf, ya, conocido, procesar, avanzar, avance, parar):
    for i in range(1, N + 1): info, adj = mail(i); procesar(info, adj); avanzar([info["mid"]], None)
    return N
casilla.leer_nuevos = falso
for f in ("leer_agenda", "leer_enviados"): setattr(casilla, f, lambda *a, **k: [])
casilla.leer_ordenes = lambda *a, **k: []
app.casillas = lambda c, *a: [dict(metodo="google", casilla="prueba@ejemplo.test", tag="", url="x", clave="x")]
fin, base = threading.Event(), app.BD
def molesta():
    c = sqlite3.connect(base, timeout=30, isolation_level=None); c.execute("CREATE TABLE IF NOT EXISTS estorbo(x)")
    while not fin.is_set(): c.execute("BEGIN IMMEDIATE"); c.execute("INSERT INTO estorbo VALUES(1)"); time.sleep(.004); c.execute("COMMIT"); time.sleep(.001)
hilos = [threading.Thread(target=molesta, daemon=True) for _ in range(3)]; [h.start() for h in hilos]
# además, dos veces la base contesta "ocupada" en el acto, como pasó en Windows
real, veces = app.importar, []
def importar(*a, **k):
    veces.append(1)
    if len(veces) in (5, 6, 20): raise sqlite3.OperationalError("database is locked")
    return real(*a, **k)
app.importar = importar; r = app.leer_correo("prueba"); fin.set(); [h.join() for h in hilos]
c = app.abrir(); print([tuple(x) for x in c.execute("SELECT resultado,detalle,COUNT(*) FROM correos GROUP BY 1,2")]); n = c.execute("SELECT COUNT(*) FROM hechos").fetchone()[0]; s = c.execute("SELECT COUNT(*) FROM correos WHERE resultado='sin_leer'").fetchone()[0]
ok("con la base ocupada se cargan todos los partes", n == N and s == 0, (n, s, r)); ok("se reintentó", len(veces) == N + 3, len(veces)); ok("la cuenta no se duplica", (r or {}).get("nuevo") == N, r)
# lo que una versión anterior dejó sin cargar por esto se recupera solo
app.importar = real; info, adj = mail(77); ruta = app.guardar_archivo(adj[0][2], adj[0][1])[1]; LOC = "Error al leer el archivo: database is locked"
c.executemany("INSERT INTO correos(mid,de,asunto,fecha,archivo,ruta,resultado,detalle,pendiente) VALUES(?,?,?,?,?,?,?,?,1)", [("g:viejo1", info["de"], info["asunto"], info["fecha"], adj[0][1], ruta, "sin_leer", LOC), ("g:viejo2", info["de"], "Planilla", info["fecha"], "x.xlsx", None, "sin_leer", LOC)]); c.executemany("INSERT INTO mails_leidos VALUES(?)", [("viejo1",), ("viejo2",)]); app.cfg_poner(c, "correo", {"ultima": 123, "repaso": 3}); c.commit()
casilla.leer_nuevos = lambda *a, **k: 0; app.leer_correo("prueba")
ok("recupera el parte guardado", c.execute("SELECT COUNT(*) FROM hechos WHERE nro=77").fetchone()[0] == 1 and c.execute("SELECT resultado,pendiente FROM correos WHERE mid='g:viejo1'").fetchone()[:] == ("nuevo", 0), [tuple(x) for x in c.execute("SELECT mid,resultado,detalle,pendiente FROM correos WHERE mid LIKE '%viejo%'")])
ok("y repasa las planillas si alguna no quedó guardada", not c.execute("SELECT 1 FROM correos WHERE mid='g:viejo2'").fetchone() and app.cfg(c, "correo") == {"ultima": 123, "repaso": 0}, app.cfg(c, "correo"))
print("TODO BIEN" if not MAL else "MAL:", MAL); sys.exit(bool(MAL))
