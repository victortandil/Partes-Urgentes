"""En Windows real: instala, usa, actualiza y comprueba que no se pierda nada."""
import hashlib, json, os, subprocess, sys, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import http.cookiejar
import partes_inventados
R = Path(__file__).resolve().parent.parent; EXE = R / "dist/Partes-Urgentes-instalador.exe"; VER = (R / "version.properties").read_text().split("name=")[1].split()[0]
L = Path(os.environ["LOCALAPPDATA"]); APP = L / "Programs/Partes Urgentes"; MAL = []
def ok(n, c, d=""): print("OK " if c else "MAL", n, d, flush=True); c or MAL.append(n)
b = EXE.read_bytes()
class V(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        r = b if self.path == "/exe" else json.dumps({"tag_name": "v" + VER, "body": "prueba", "assets": [{"name": EXE.name, "size": len(b), "digest": "sha256:" + hashlib.sha256(b).hexdigest(), "browser_download_url": "http://127.0.0.1:9500/exe"}]}).encode()
        self.send_response(200); self.send_header("Content-Length", str(len(r))); self.end_headers(); self.wfile.write(r)
threading.Thread(target=HTTPServer(("127.0.0.1", 9500), V).serve_forever, daemon=True).start(); G = subprocess.Popen(["node", str(R / "pruebas/google_falso.js"), "9400"])
os.environ.update(PARTES_PRUEBA_VERSIONES="http://127.0.0.1:9500/v", PARTES_PRUEBA_LECTOR="http://127.0.0.1:9400/exec", PARTES_PRUEBA_OCIO="25")
def gf(ruta, b=""): return json.load(urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:9400" + ruta, b.encode())))
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def api(ruta, metodo="GET", d=None):
    q = urllib.request.Request("http://127.0.0.1:8010" + ruta, None if d is None else json.dumps(d).encode(), {"X-Partes": "1", "Content-Type": "application/json"}, method=metodo)
    with op.open(q, timeout=60) as r: t = r.read(); return json.loads(t) if ruta.startswith("/api") else t
def hasta(f, s=90):
    t = time.time()
    while time.time() - t < s:
        try:
            if r := f(): return r
        except OSError: pass
        time.sleep(1)
try:
    viejo = Path(os.environ["APPDATA"]) / "Microsoft/Windows/Start Menu/Programs/Startup/Partes Urgentes.lnk"; viejo.parent.mkdir(parents=True, exist_ok=True); viejo.write_bytes(b"x")
    ok("instala sin preguntar", subprocess.run([str(EXE), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"], timeout=300).returncode == 0)
    ok("inicio con Windows", (Path(os.environ["APPDATA"]) / "Microsoft/Windows/Start Menu/Programs/Startup/SIPRE Gestión.lnk").exists())
    ok("saca el acceso directo con el nombre anterior", not viejo.exists())
    (APP / "_internal/version.properties").write_text("name=0.0.1\ncode=1\n")  # se hace pasar por una versión vieja
    subprocess.Popen([str(APP / "PartesUrgentes.exe"), "--fondo"])
    ok("arranca", hasta(lambda: api("/api/estado")["version"] == "0.0.1")); ok("pantalla", "SIPRE Gestión".encode() in api("/") and len(api("/static/app.js")) > 50000)
    api("/api/instalar", "POST", dict(usuario="prueba", nombre="Prueba", clave="12345678"))
    i = api("/api/hechos", "POST", dict(cpr="Tandil", tipo="Hurto", fecha="2026-12-01", nro="1", personas=[]))["id"]
    gf("/mails", json.dumps(partes_inventados.casilla(12))); gf("/codigo", api("/api/lector/codigo", "POST", {})["codigo"])
    api("/api/config/lector", "PUT", dict(url="http://127.0.0.1:9400/exec", desde="2024-01-01", minutos=5, activo=True)); ok("clave protegida por Windows", api("/api/celular", "POST", dict(nombre="x"))["codigo"].startswith("PU2."))
    ok("lee la casilla", hasta(lambda: len(api("/api/hechos")) == 13, 40), len(api("/api/hechos")))
    n = subprocess.run(["tasklist", "/FI", "IMAGENAME eq PartesUrgentes.exe"], capture_output=True, text=True).stdout.count("PartesUrgentes.exe"); ok("queda en marcha junto al reloj", n >= 1, n)
    api("/api/config/auto", "PUT", dict(auto=False)); time.sleep(40); ok("con la automática apagada no se toca", api("/api/estado")["version"] == "0.0.1")
    api("/api/actualizar", "POST", dict(buscar=True)); e = api("/api/estado"); ok("ve la versión nueva", e["actualizacion"]["nueva"] == VER and e["actualizacion"]["puede"])
    api("/api/actualizar", "POST", {}); ok("se actualiza y se abre sola", hasta(lambda: api("/api/estado")["version"] == VER, 180))
    ok("conserva datos y sesión", api(f"/api/hechos/{i}")["nro"] == 1 and len(api("/api/hechos")) == 13 and api("/api/config")["correo"]["metodo"] == "google")
    subprocess.run(["taskkill", "/F", "/IM", "PartesUrgentes.exe"], capture_output=True); time.sleep(2); (APP / "_internal/version.properties").write_text("name=0.0.1\ncode=1\n"); (L / "Partes Urgentes Datos/actualizacion/intentos.json").unlink(missing_ok=True)
    subprocess.Popen([str(APP / "PartesUrgentes.exe"), "--fondo"]); ok("vieja otra vez", hasta(lambda: api("/api/estado")["version"] == "0.0.1")); api("/api/config/auto", "PUT", dict(auto=True)); v = APP / "_internal/version.properties"
    ok("sin uso, se actualiza sola", hasta(lambda: VER in v.read_text(), 200)); ok("y vuelve a abrirse", hasta(lambda: api("/api/estado")["version"] == VER, 90))
    api("/api/cerrar", "POST", {}); time.sleep(5); ok("Salir la cierra del todo", "PartesUrgentes.exe" not in subprocess.run(["tasklist", "/FI", "IMAGENAME eq PartesUrgentes.exe"], capture_output=True, text=True).stdout)
finally:
    for f in (L / "Partes Urgentes Datos").rglob("*.log"): print("----", f.name); print(f.read_text(errors="replace")[-2500:])
    subprocess.run(["taskkill", "/F", "/IM", "PartesUrgentes.exe"], capture_output=True); G.kill()
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
