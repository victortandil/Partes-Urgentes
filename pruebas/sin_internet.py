"""Qué pasa cuando se corta internet, y el registro de errores, en la PC y en el celular. Uso: sin_internet.py [coordinacion]"""
import http.cookiejar, json, os, signal, subprocess, sys, tempfile, time, urllib.error, urllib.request
from pathlib import Path
R = Path(__file__).resolve().parent.parent; PRF = sys.argv[1] if len(sys.argv) > 1 else "tandil"; os.environ["PARTES_PERFIL"] = PRF; sys.path[:0] = [str(R / "pruebas"), str(R / "pc")]
import servir_movil, partes_inventados as P, registro
from playwright.sync_api import sync_playwright
MAL = []
def ok(n, c, d=""): print("OK " if c else "MAL", n, str(d)[:300], flush=True); c or MAL.append(n)
def espera(f, s=30):
    t = time.time()
    while time.time() - t < s:
        x = f()
        if x: return x
        time.sleep(.5)
    return f()
google = lambda: subprocess.Popen(["node", str(R / "pruebas/google_falso.js"), "9400"])
gf = lambda r, b="": json.load(urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:9400" + r, b.encode())))
PU, D = {"tandil": 8010, "coordinacion": 8020}[PRF], tempfile.mkdtemp()
def servidor():
    p = subprocess.Popen([sys.executable, "app.py"], cwd=R / "pc", env={**os.environ, "PARTES_DATOS": D, "PARTES_PRUEBA_LECTOR": "http://127.0.0.1:9400/exec"}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(4); return p
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def api(r, m="GET", d=None):
    try: return json.load(op.open(urllib.request.Request(f"http://127.0.0.1:{PU}/api/" + r, None if d is None else json.dumps(d).encode(), {"X-Partes": "1", "Content-Type": "application/json"}, method=m), timeout=90))
    except urllib.error.HTTPError as e: return json.load(e)
G = google(); servir_movil.abrir(8391); pc = servidor(); time.sleep(1)
try:
    mails = P.casilla() + P.papeles(); gf("/mails", json.dumps(mails)); api("instalar", "POST", dict(usuario="prueba", nombre="P", clave="12345678")); cod = api("lector/codigo", "POST", {})["codigo"]; gf("/codigo", cod)
    api("config/lector", "PUT", dict(url="http://127.0.0.1:9400/exec", desde="2026-01-01", minutos=5, activo=True)); n = espera(lambda: (lambda x: x if x > 30 else 0)(len(api("hechos"))), 60); time.sleep(3); n = len(api("hechos")); codigo = api("celular", "POST", dict(nombre="x"))["codigo"]
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--enable-unsafe-swiftshader"]); err = []; c = b.new_context(viewport=dict(width=390, height=844)); c.add_init_script("window.__prueba=true"); g = c.new_page(); g.on("pageerror", lambda e: err.append(str(e))); g.goto("http://127.0.0.1:8391/"); g.wait_for_selector("text=Escanear el código"); g.evaluate("c=>{vincularCon(c)}", codigo)
        espera(lambda: g.evaluate("HECHOS.length>30&&SIN.estado==='listo'"), 60); w = b.new_context(viewport=dict(width=1280, height=860)).new_page(); w.on("pageerror", lambda e: err.append("PC " + str(e))); w.goto(f"http://127.0.0.1:{PU}/"); w.fill("[name=usuario]", "prueba"); w.fill("[name=clave]", "12345678"); w.keyboard.press("Enter"); w.wait_for_selector("#marco"); time.sleep(1)
        for q, x in (("PC", w), ("celular", g)):
            x.evaluate("ir('ajustes')"); ok(q + ": Ajustes tiene el registro", espera(lambda: "Registro de errores" in x.inner_text("#vista") and "Buscando" not in x.inner_text("#vista")))
            x.evaluate("Registro.borrar();0"); x.evaluate("probarConexion()"); espera(lambda: x.locator("dialog .regi").count() >= 3, 40); t = x.inner_text("dialog"); ok(q + ": la prueba encuentra el lector", "otro código" not in t and "Funciona" in t.split("Lector de")[1].split("Mapa")[0], t.replace("\n", " / ")); x.evaluate("$('dialog').close();Registro.borrar();0")
        G.kill(); G.wait(); c.set_offline(True); print("--- sin internet")
        for q, x in (("PC", w), ("celular", g)):
            x.evaluate("ir('inicio');actualizarPartes().catch(()=>0);0"); ok(q + ": avisa que está sin conexión", espera(lambda: "Sin conexión" in (x.inner_text("#fred") if x.locator("#fred").count() else ""), 60), x.inner_text("#fred") if x.locator("#fred").count() else ""); v0 = len(err)
            for v in x.evaluate("Object.keys(CABEZAS)") + ["inicio"]:
                x.evaluate("v=>ir(v)", v); time.sleep(.5); t = x.inner_text("#vista"); (len(t) < 40 or "undefined" in t or "Reintentar" in t and v != "localidades") and ok(f"{q}: {v} se ve sin internet", False, t)
            ok(q + ": todas las pantallas se ven sin internet", len(err) == v0, err); ok(q + ": siguen los hechos cargados", x.evaluate("S.hechos.length") == n)
            x.evaluate("setTimeout(()=>{null.nada},0);0"); time.sleep(.3); x.evaluate("Registro.anotar('falla','prueba','No se leyó \"PARTE de Pérez Juan.docx\" 30.123.456 de cpr@ejemplo.test en https://script.google.com/macros/s/ABC/exec?k=1');0")
            x.evaluate("ir('ajustes');verRegistro()"); espera(lambda: x.locator("dialog .regi").count() > 1); t = x.inner_text("dialog"); (q == "celular" or espera(lambda: any(y["c"] == "conexion" for y in api("registro")["l"]))); ok(q + ": el registro anota la falla y el corte", "Falla" in t and "Conexión" in t and "null" in t, t.replace("\n", " / ")); ok(q + ": sin datos personales", not any(k in t for k in ("Pérez", "30.123", "cpr@", "macros")) and "script.google.com" in t); time.sleep(.8); x.screenshot(path=f"/tmp/registro_{q}_{PRF}.png")
            if q == "PC": x.reload(); time.sleep(2); ok(q + ": queda guardado al reabrir", x.evaluate("Registro.leer().length") >= 2)
        err[:] = [e for e in err if "nada" not in e]; ok("sin errores de pantalla", not err, err)
        w.evaluate("ir('inicio')"); time.sleep(1); w.screenshot(path=f"/tmp/sinred_PC_{PRF}.png"); g.evaluate("$('dialog').close();ir('inicio')"); time.sleep(1); g.screenshot(path=f"/tmp/sinred_cel_{PRF}.png")
        G = google(); time.sleep(1); gf("/codigo", cod); gf("/mails", json.dumps(mails + [P.mail(501, '"CPR Tandil" <cpr.tandil@ejemplo.test>', "P.U. 501", P.HOY, [("PU 501.docx", P.parte("Tandil", 501, P.HOY - P.timedelta(days=1), 501))])])); c.set_offline(False); print("--- vuelve")
        t = time.time(); ok("el celular retoma solo", espera(lambda: g.evaluate("HECHOS.length") > n, 40), f"{time.time() - t:.0f} s"); ok("anota cuánto duró el corte", "Sin internet de" in g.evaluate("JSON.stringify(Registro.leer())"))
        t = time.time(); ok("la PC retoma sola", espera(lambda: len(api("hechos")) > n, 200), f"{time.time() - t:.0f} s"); ok("la PC saca el aviso", espera(lambda: (w.evaluate("refrescar(true)"), time.sleep(.7), w.locator("#fred").count() == 0)[2], 30))
        pc.send_signal(signal.SIGKILL); pc.wait(); w.evaluate("refrescar(false)"); ok("si el programa se corta, la pantalla lo dice", espera(lambda: w.locator("#fsrv").count(), 10)); pc = servidor(); w.evaluate("refrescar(false)"); ok("y se recupera", espera(lambda: not w.locator("#fsrv").count(), 10)); ok("queda anotado el cierre de golpe", any("no se cerró con Salir" in x["m"] for x in api("registro")["l"]), api("registro")["l"][:2])
        for q, x in (("PC", w), ("celular", g)):
            x.evaluate("ir('ajustes');verRegistro()"); time.sleep(1); y = x.locator("dialog button:has-text('Borrar')"); y.click(); x.locator("dialog button:has-text('Tocar otra vez')").click(); time.sleep(1); ok(q + ": se puede borrar", x.evaluate("Registro.leer().length") == 0)
        ok("y en el programa también", api("registro")["l"] == [])
    for t in ("Error leyendo 'PARTE Perez Juan.docx'", "DNI 30.123.456 y 30123456", "de a.b@c.com a https://x.com/s/clave?k=1"): ok("limpio en Python: " + registro.limpio(t), not any(k in registro.limpio(t) for k in ("Perez", "123", "a.b@", "clave")))
finally: G.kill(); pc.kill()
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
