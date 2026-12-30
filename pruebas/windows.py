"""En Windows real: instala, usa, actualiza y comprueba que no se pierda nada."""
import hashlib, json, os, subprocess, sys, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import http.cookiejar
import partes_inventados
R = Path(__file__).resolve().parent.parent; COORD = "coord" in sys.argv; N = dict(exe="SIPRE-Coordinacion-instalador.exe", dir="SIPRE Coordinacion", proc="SipreCoordinacion.exe", datos="SIPRE Coordinacion Datos", puerto=8020, app="SIPRE Coordinación") if COORD else dict(exe="Partes-Urgentes-instalador.exe", dir="Partes Urgentes", proc="PartesUrgentes.exe", datos="Partes Urgentes Datos", puerto=8010, app="SIPRE Gestión"); EXE = R / "dist" / N["exe"]; VER = (R / "version.properties").read_text().split("name=")[1].split()[0]
L = Path(os.environ["LOCALAPPDATA"]); APP = L / "Programs" / N["dir"]; MAL = []
def ok(n, c, d=""): print("OK " if c else "MAL", n, d, flush=True); c or MAL.append(n)
b = EXE.read_bytes()
class V(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        r = b if self.path == "/exe" else json.dumps({"tag_name": "v" + VER, "body": "prueba", "assets": [{"name": "Otra-app-instalador.exe", "size": 5, "digest": "sha256:00", "browser_download_url": "http://127.0.0.1:9500/otra"}, {"name": EXE.name, "size": len(b), "digest": "sha256:" + hashlib.sha256(b).hexdigest(), "browser_download_url": "http://127.0.0.1:9500/exe"}]}).encode()
        self.send_response(200); self.send_header("Content-Length", str(len(r))); self.end_headers(); self.wfile.write(r)
threading.Thread(target=HTTPServer(("127.0.0.1", 9500), V).serve_forever, daemon=True).start(); G = [subprocess.Popen(["node", str(R / "pruebas/google_falso.js"), *x]) for x in (["9400"], ["9401", "otra@ejemplo.test"])]
os.environ.update(PARTES_PRUEBA_VERSIONES="http://127.0.0.1:9500/v", PARTES_PRUEBA_LECTOR="http://127.0.0.1:9400/exec", PARTES_PRUEBA_OCIO="25", PARTES_PRUEBA_AVISO="10")
def gf(ruta, b="", p=9400): return json.load(urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{p}" + ruta, b.encode())))
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def api(ruta, metodo="GET", d=None, p=N["puerto"]):
    q = urllib.request.Request(f"http://127.0.0.1:{p}" + ruta, None if d is None else json.dumps(d).encode(), {"X-Partes": "1", "Content-Type": "application/json"}, method=metodo)
    with op.open(q, timeout=60) as r: t = r.read(); return json.loads(t) if ruta.startswith("/api") else t
def hasta(f, s=90):
    t = time.time()
    while time.time() - t < s:
        try:
            if r := f(): return r
        except OSError: pass
        time.sleep(1)
try:
    viejo = Path(os.environ["APPDATA"]) / "Microsoft/Windows/Start Menu/Programs/Startup/Partes Urgentes.lnk"; viejo.parent.mkdir(parents=True, exist_ok=True); COORD or viejo.write_bytes(b"x")
    ok("instala sin preguntar", subprocess.run([str(EXE), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"], timeout=300).returncode == 0)
    ok("inicio con Windows", (Path(os.environ["APPDATA"]) / "Microsoft/Windows/Start Menu/Programs/Startup" / (N["app"] + ".lnk")).exists())
    ok("saca el acceso directo con el nombre anterior", not viejo.exists())
    (APP / "_internal/version.properties").write_text("name=0.0.1\ncode=1\n")  # se hace pasar por una versión vieja
    subprocess.Popen([str(APP / N["proc"]), "--fondo"])
    ok("arranca", hasta(lambda: api("/api/estado")["version"] == "0.0.1")); ok("pantalla", (N["app"].encode() in api("/") or N["app"].encode() in api("/static/perfil.js")) and len(api("/static/app.js")) > 50000)
    api("/api/instalar", "POST", dict(usuario="prueba", nombre="Prueba", clave="12345678"))
    i = api("/api/hechos", "POST", dict(cpr="Tandil", tipo="Hurto", fecha="2026-12-01", nro="1", personas=[]))["id"]
    cod = api("/api/lector/codigo", "POST", {})["codigo"]; ok("el lector lleva el nombre de la app", N["app"] in cod); [(gf("/mails", json.dumps(partes_inventados.casilla(12)), p), gf("/codigo", cod, p)) for p in (9400, 9401)]
    api("/api/config/lector", "PUT", dict(url="http://127.0.0.1:9400/exec", desde="2024-01-01", minutos=5, activo=True)); ok("clave protegida por Windows", api("/api/celular", "POST", dict(nombre="x"))["codigo"].startswith("PU2."))
    ok("lee la casilla", hasta(lambda: len(api("/api/hechos")) == 13, 40), len(api("/api/hechos")))
    if COORD:  # con la otra app instalada en la misma PC: las dos andan a la vez y entrar en una no cierra la otra
        ok("once CPR", len(api("/api/estado")["cprs"]) == 11, api("/api/estado")["cprs"]); x = api("/api/casillas", "POST", dict(url="http://127.0.0.1:9401/exec", oficina="Otra", confirmar=True)); ok("suma otra casilla", x.get("ok"), x); ok("sin repetir partes", hasta(lambda: any(c.get("ultima") for c in api("/api/config")["casillas"]), 60) and len(api("/api/hechos")) == 13, len(api("/api/hechos")))
        subprocess.Popen([str(L / "Programs/Partes Urgentes/PartesUrgentes.exe"), "--fondo"]); ok("las dos en marcha", hasta(lambda: api("/api/estado", p=8010)["version"]) and api("/api/estado")["version"]); api("/api/login", "POST", dict(usuario="prueba", clave="12345678"), 8010); ok("entrar en una no cierra la otra", len(api("/api/hechos")) == 13 and len(api("/api/hechos", p=8010)) == 14 and len(api("/api/estado", p=8010)["cprs"]) == 5); subprocess.run(["taskkill", "/F", "/IM", "PartesUrgentes.exe"], capture_output=True)
    # llega un robo calificado: notificación, cartel siempre arriba y sonido que se repite hasta cancelarlo
    import ctypes; from datetime import timedelta; HO = partes_inventados.HOY; vent = lambda t: ctypes.windll.user32.FindWindowW(None, t); ok("la primera lectura no avisa", api("/api/avisos")["pend"] == [], api("/api/avisos")["pend"]); cu = len(api("/api/hechos"))
    gf("/mas", json.dumps([partes_inventados.mail(2950, '"CPR Tandil" <cpr.tandil@ejemplo.test>', "P.U. 950", HO, [("PU 950.docx", partes_inventados.parte("Tandil", 950, HO - timedelta(days=1), 950, "ROBO CALIFICADO"))])])); hasta(lambda: api("/api/correo/leer", "POST", {}))
    pg = hasta(lambda: api("/api/avisos")["pend"], 400) or []; ok("avisa el parte grave", len(pg) == 1 and pg[0]["grave"] == ["robo"], pg)
    if pg:
        tit = f"{pg[0]['titulo'][:90]} ({pg[0]['id']})"; ok("cartel en pantalla", hasta(lambda: vent(tit), 30)); ok("se repite", hasta(lambda: api("/api/avisos")["pend"][0]["veces"] >= 3, 60), api("/api/avisos")["pend"]); api("/api/avisos/visto", "POST", dict(id=pg[0]["id"])); ok("al verlo se cierra y se calla", hasta(lambda: not vent(tit), 20) and api("/api/avisos")["pend"] == [])
    n = subprocess.run(["tasklist", "/FI", "IMAGENAME eq " + N["proc"]], capture_output=True, text=True).stdout.count(N["proc"][:20]); ok("queda en marcha junto al reloj", n >= 1, n)
    api("/api/config/auto", "PUT", dict(auto=False)); time.sleep(40); ok("con la automática apagada no se toca", api("/api/estado")["version"] == "0.0.1")
    api("/api/actualizar", "POST", dict(buscar=True)); e = api("/api/estado"); ok("ve la versión nueva", e["actualizacion"]["nueva"] == VER and e["actualizacion"]["puede"])
    api("/api/actualizar", "POST", {}); ok("se actualiza y se abre sola", hasta(lambda: api("/api/estado")["version"] == VER, 180))
    ok("conserva datos y sesión", api(f"/api/hechos/{i}")["nro"] == 1 and len(api("/api/hechos")) == cu + 1 and api("/api/config")["correo"]["metodo"] == "google")
    subprocess.run(["taskkill", "/F", "/IM", N["proc"]], capture_output=True); time.sleep(2); (APP / "_internal/version.properties").write_text("name=0.0.1\ncode=1\n"); (L / N["datos"] / "actualizacion/intentos.json").unlink(missing_ok=True)
    subprocess.Popen([str(APP / N["proc"]), "--fondo"]); ok("vieja otra vez", hasta(lambda: api("/api/estado")["version"] == "0.0.1")); api("/api/config/auto", "PUT", dict(auto=True)); v = APP / "_internal/version.properties"
    ok("sin uso, se actualiza sola", hasta(lambda: VER in v.read_text(), 200)); ok("y vuelve a abrirse", hasta(lambda: api("/api/estado")["version"] == VER, 90))
    api("/api/cerrar", "POST", {}); time.sleep(5); ok("Salir la cierra del todo", N["proc"][:20] not in subprocess.run(["tasklist", "/FI", "IMAGENAME eq " + N["proc"]], capture_output=True, text=True).stdout)
finally:
    for f in (L / N["datos"]).rglob("*.log"): print("----", f.name); print(f.read_text(errors="replace")[-2500:])
    subprocess.run(["taskkill", "/F", "/IM", N["proc"]], capture_output=True); [g.kill() for g in G]
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
