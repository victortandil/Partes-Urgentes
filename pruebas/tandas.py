"""La lectura de la casilla en la PC: lo más nuevo primero, con avance desde el principio, sin repetir lo revisado si se corta y sin que una versión vieja pise a la corregida. Todo inventado."""
import base64, os, sys, tempfile, time
from pathlib import Path
os.environ["PARTES_PERFIL"] = "coordinacion"; os.environ["PARTES_DATOS"] = tempfile.mkdtemp()
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pc")); sys.path.insert(0, str(Path(__file__).resolve().parent))
import app, casilla, partes_inventados as P
from datetime import timedelta
mal = []
def ok(t, v, x=''):
    print('OK ' if v else 'MAL', t, '' if v else x)
    if not v: mal.append(t)
N, HOY, casilla.TANDA = 60, int(time.time()), 20; pedidos, corte = [], [None]
def hablar(conf, tipo, **d):
    pedidos.append((tipo, tuple(d.get("ids", ()))))
    if tipo == "listar":
        i = int(d.get("pag") or 0); return {"ids": [str(x) for x in range(i, min(i + 25, N))], "pag": str(i + 25) if i + 25 < N else None}
    if tipo == "datos": return {"mails": [{"id": i, "de": "CPR AZUL <cprazul@ejemplo.test>" if int(i) % 2 else "OTRO <otro@ejemplo.test>", "asunto": "PU" if int(i) % 2 else "nada", "mid": "m" + i, "fecha": (HOY - int(i) * 3600) * 1000} for i in d["ids"]]}
    return {"mails": [{"id": i, "adj": [{"nombre": "a.docx", "pdf": False, "b64": base64.b64encode(b"x" + i.encode()).decode()}]} for i in d["ids"]]}
casilla.hablar = hablar; leidos, orden, av, afuera = set(), [], [], {}
def corre():
    return casilla.leer_nuevos({"desde": "2020-01-01", "version": casilla.VERSION, "casilla": "yo@ejemplo.test"}, lambda i: i in leidos, casilla.cpr_de, lambda info, adj: orden.append(int(info["mid"][1:])), lambda ids, u, por=None: (leidos.update(ids), afuera.update(por or {})), lambda n, t: av.append((n, t)), lambda: corte[0] is not None and len(orden) >= corte[0])
corte[0] = 14
try: corre(); ok('se corta al cambiar la configuración', False)
except casilla.ErrorCorreo: ok('se corta al cambiar la configuración', True)
ok('primero lo más nuevo', set(orden[:10]) == set(range(1, 20, 2)), orden); ok('en cada tanda, de lo viejo a lo nuevo', orden[:10] == sorted(orden[:10], reverse=True), orden[:10]); ok('avance desde que busca', av[0] == (25, 0) and (0, N) in av, av[:5])
a = len(orden); corte[0] = None; pedidos.clear(); n = corre()
ok('al seguir no repite ninguno', sorted(orden) == list(range(1, N, 2)), sorted(orden)); ok('ni vuelve a mirar lo revisado', not {i for t, l in pedidos if t == "datos" for i in l} & {str(i) for i in range(20)}, pedidos[:6]); ok('llega al final', av[-1][0] == av[-1][1], av[-1]); ok('anota los que quedan afuera', set(afuera.values()) == {'otro'} and len(afuera) == N // 2, len(afuera))
# porcentaje del total y tiempo que falta
h = [0]; r = casilla.Ritmo(lambda: h[0]); r.total = 1000; r.base = 100; x = r.dato(0, 900); ok('empieza en lo ya leído y sin inventar el tiempo', x == [100, 1000, None], x)
for i in range(1, 11): h[0] += 10; x = r.dato(i * 10, 900)
ok('tiempo según el ritmo', x == [200, 1000, 800], x); h[0] += 3000; x = r.dato(110, 900); ok('después de una pausa larga no inventa', x == [210, 1000, None], x)
leidos.clear(); orden.clear(); pedidos.clear(); cf = {"desde": "2020-01-01", "version": casilla.VERSION, "casilla": "yo@ejemplo.test"}; cf["_lista"] = casilla.contar(cf, lambda: False); n1 = len(pedidos); ok('cuenta todos los del período', len(cf["_lista"]) == N and n1 == 3, [len(cf["_lista"]), n1])
casilla.leer_nuevos(cf, lambda i: i in leidos, casilla.cpr_de, lambda info, adj: orden.append(1), lambda ids, u, por=None: leidos.update(ids), lambda n, t: None, lambda: False); ok('y no los vuelve a listar', len(leidos) == N and sum(t == "listar" for t, _ in pedidos) == 3 and "_lista" not in cf, len(leidos))
# la versión corregida se cargó primero; después aparece la original
c = app.abrir(); c.executescript(app.ESQUEMA); f = P.HOY - timedelta(days=5)
nueva, vieja = P.parte("Azul", 7, f, 7), P.parte("Azul", 7, f, 7); ok('las dos versiones son archivos', bool(nueva and vieja))
r = app.lector.leer_parte(*app.lector.texto_de_archivo(nueva)); real = app.lector.leer_parte; ver = [None]
def leer(*a, **k): x = real(*a, **k); x["datos"] = {**x["datos"], **ver[0]}; return x
app.lector.leer_parte = leer
ver[0] = {"tipo": "Abigeato", "modalidad": "Corregida", "ipp": ""}; x = app.importar(c, nueva, "PU 7 corregido.docx", "mail", "PU 7", "Azul", (), recibido="2026-12-20 10:00"); hid = x[2]; ok('se carga la corregida', x[0] == "nuevo", x)
c.execute("INSERT INTO correos(mid,fecha,resultado,hecho_id) VALUES('m','2026-12-20 10:00','nuevo',?)", (hid,))
ver[0] = {"tipo": "Hurto", "modalidad": "Original", "ipp": "01-02-009999-26/00"}; x = app.importar(c, vieja + b" ", "PU 7.docx", "mail", "PU 7", "Azul", (), recibido="2026-12-19 10:00"); h = c.execute("SELECT * FROM hechos WHERE id=?", (hid,)).fetchone()
ok('la original no pisa a la corregida', x[0] == "repetido" and h["tipo"] == "Abigeato" and h["modalidad"] == "Corregida", [x, h["tipo"], h["modalidad"]]); ok('pero completa lo que faltaba', h["ipp"] == "01-02-009999-26/00", h["ipp"])
ver[0] = {"tipo": "Robo", "modalidad": "Segunda corrección"}; x = app.importar(c, vieja + b"  ", "PU 7 rect.docx", "mail", "PU 7", "Azul", (), recibido="2026-12-22 10:00"); h = c.execute("SELECT * FROM hechos WHERE id=?", (hid,)).fetchone(); ok('una corrección más nueva sí actualiza', x[0] == "actualizado" and h["tipo"] == "Robo", [x, h["tipo"]])
print('TODO BIEN' if not mal else f'FALLARON {len(mal)}: {mal}'); sys.stdout.flush(); os._exit(1 if mal else 0)
