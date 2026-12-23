"""En Windows real: instala, usa, actualiza y comprueba que no se pierda nada."""
import hashlib, json, os, subprocess, sys, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import http.cookiejar
import firebase_falso
R = Path(__file__).resolve().parent.parent; EXE = R / "dist/Partes-Urgentes-instalador.exe"; VER = (R / "version.properties").read_text().split("name=")[1].split()[0]
L = Path(os.environ["LOCALAPPDATA"]); APP = L / "Programs/Partes Urgentes"; MAL = []
def ok(n, c, d=""): print("OK " if c else "MAL", n, d, flush=True); c or MAL.append(n)
b = EXE.read_bytes()
class V(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        r = b if self.path == "/exe" else json.dumps({"tag_name": "v" + VER, "body": "prueba", "assets": [{"name": EXE.name, "size": len(b), "digest": "sha256:" + hashlib.sha256(b).hexdigest(), "browser_download_url": "http://127.0.0.1:9500/exe"}]}).encode()
        self.send_response(200); self.send_header("Content-Length", str(len(r))); self.end_headers(); self.wfile.write(r)
threading.Thread(target=HTTPServer(("127.0.0.1", 9500), V).serve_forever, daemon=True).start(); firebase_falso.abrir(9400)
os.environ.update(PARTES_PRUEBA_VERSIONES="http://127.0.0.1:9500/v", PARTES_PRUEBA_NUBE="http://127.0.0.1:9400")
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
    ok("instala sin preguntar", subprocess.run([str(EXE), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"], timeout=300).returncode == 0)
    ok("inicio con Windows", (Path(os.environ["APPDATA"]) / "Microsoft/Windows/Start Menu/Programs/Startup/Partes Urgentes.lnk").exists())
    (APP / "_internal/version.properties").write_text("name=0.0.1\ncode=1\n")  # se hace pasar por una versión vieja
    subprocess.Popen([str(APP / "PartesUrgentes.exe"), "--fondo"])
    ok("arranca", hasta(lambda: api("/api/estado")["version"] == "0.0.1")); ok("pantalla", b"Partes Urgentes" in api("/") and len(api("/static/app.js")) > 50000)
    api("/api/instalar", "POST", dict(usuario="prueba", nombre="Prueba", clave="12345678"))
    i = api("/api/hechos", "POST", dict(cpr="Tandil", tipo="Hurto", fecha="2026-12-01", nro="1", personas=[]))["id"]
    api("/api/nube", "PUT", dict(texto=f'apiKey:"AIza{"x" * 35}" databaseURL:"http://127.0.0.1:9400"')); ok("clave protegida por Windows", api("/api/nube/codigo", "POST", dict(nombre="x"))["codigo"].startswith("PU1."))
    ok("sube copia cifrada", hasta(lambda: any("m" in x for x in firebase_falso.ARBOL["p"].values()), 40))
    n = subprocess.run(["tasklist", "/FI", "IMAGENAME eq PartesUrgentes.exe"], capture_output=True, text=True).stdout.count("PartesUrgentes.exe"); ok("queda en marcha junto al reloj", n >= 1, n)
    api("/api/actualizar", "POST", dict(buscar=True)); e = api("/api/estado"); ok("ve la versión nueva", e["actualizacion"]["nueva"] == VER and e["actualizacion"]["puede"])
    api("/api/actualizar", "POST", {}); ok("se actualiza y se abre sola", hasta(lambda: api("/api/estado")["version"] == VER, 180))
    ok("conserva datos y sesión", api(f"/api/hechos/{i}")["nro"] == 1 and api("/api/nube")["activa"])
finally:
    for f in (L / "Partes Urgentes Datos").rglob("*.log"): print("----", f.name); print(f.read_text(errors="replace")[-2500:])
    subprocess.run(["taskkill", "/F", "/IM", "PartesUrgentes.exe"], capture_output=True)
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
