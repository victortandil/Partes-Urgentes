"""El botón de pausa de la lectura, en la PC y en el celular: frena todas las casillas, queda guardado y sigue sin repetir. Y el fondo del inicio, quieto."""
import http.cookiejar, json, os, subprocess, sys, tempfile, time, urllib.request
from datetime import timedelta
from pathlib import Path
from playwright.sync_api import sync_playwright
import partes_inventados as P, servir_movil
R = Path(__file__).resolve().parent.parent; SAL = R / "salida"; SAL.mkdir(exist_ok=True); MAL = []; A = "http://127.0.0.1:9402"; N = 150
def ok(n, c, d=""): print("OK " if c else "MAL", n, "" if c else d, flush=True); c or MAL.append(n)
def hasta(f, s=60):
    t = time.time()
    while time.time() - t < s:
        try:
            if r := f(): return r
        except Exception: pass
        time.sleep(.3)
def gf(ruta, b=""): return json.load(urllib.request.urlopen(urllib.request.Request(A + ruta, b.encode())))
C = ["Azul", "Tandil", "Rauch", "Las Flores"]; D = lambda n: P.HOY - timedelta(days=n)
M = [P.mail(4000 + i, f'"CPR {C[i % 4]}" <cpr{C[i % 4].lower().replace(" ", "")}@ejemplo.test>', f"P.U. {i + 1} abigeato", D(1 + i * 1.5), [(f"PU {i + 1}.docx", P.parte(C[i % 4], i + 1, D(1 + i * 1.5), i + 1))]) for i in range(N)]
G = subprocess.Popen(["node", str(R / "pruebas/google_falso.js"), "9402", "casilla@ejemplo.test"]); servir_movil.abrir(8222); DPC = tempfile.mkdtemp(); ENV = {**os.environ, "PARTES_DATOS": DPC, "PARTES_PRUEBA_LECTOR": A + "/exec"}
arranca = lambda: subprocess.Popen([sys.executable, "app.py"], cwd=R / "pc", env=ENV, stdout=subprocess.DEVNULL); pc = arranca()
U = "http://127.0.0.1:8010" if (os.environ.get("PARTES_PERFIL") or "tandil") == "tandil" else "http://127.0.0.1:8020"; op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def api(ruta, metodo="GET", d=None):
    try:
        with op.open(urllib.request.Request(U + "/api/" + ruta, None if d is None else json.dumps(d).encode(), {"X-Partes": "1", "Content-Type": "application/json"}, method=metodo), timeout=60) as r: return json.load(r)
    except urllib.error.HTTPError as e: return json.load(e)
def quieto(f, dn):
    time.sleep(2.5); a = f(); gf("/cuenta"); time.sleep(4); q = gf("/cuenta"); ok("en pausa no baja nada, " + dn, a == f() and 0 < a < N and not q["bajar"] and not q["datos"], (a, f(), q)); return a
try:
    assert hasta(lambda: "instalado" in api("estado")) and hasta(lambda: gf("/cuenta")); gf("/mails", json.dumps(M)); api("instalar", "POST", dict(usuario="prueba", nombre="Prueba", clave="12345678")); cod = api("lector/codigo", "POST", {}); gf("/codigo", cod["codigo"]); gf("/modo", "lento"); cu = lambda: len(api("hechos"))
    api("config/lector", "PUT", dict(url=A + "/exec", desde=D(300).date().isoformat(), minutos=5, activo=True))
    with sync_playwright() as p:
        n = p.chromium.launch(); E = []; g = n.new_context(viewport=dict(width=1280, height=900)).new_page(); g.on("pageerror", lambda e: E.append(str(e)[:300])); g.goto(U); g.fill("[name=usuario]", "prueba"); g.fill("[name=clave]", "12345678"); g.click("form .btn.p"); g.wait_for_selector("#marco")
        hasta(lambda: cu() > 15); g.evaluate("refrescar(true)"); g.wait_for_selector("[aria-label='Pausar la lectura de los mails']", timeout=20000); g.click("[aria-label='Pausar la lectura de los mails']"); g.wait_for_selector("text=Lectura en pausa"); a = quieto(cu, "PC"); g.screenshot(path=SAL / "pausa_PC.png")
        ok("la pausa no figura como falla, PC", not (api("estado").get("lectura") or {}).get("error") and api("correo/leer", "POST", {}) == {"pausa": True}, api("estado").get("lectura")); ok("en pausa se puede buscar un mail, PC", len(api("mails", "POST", dict(q='"P.U."')).get("mails", [])) > 0)
        g.close(); pc.kill(); pc.wait(); pc = arranca(); hasta(lambda: "instalado" in api("estado")); time.sleep(4); ok("sigue en pausa al volver a abrir la PC", api("estado")["pausa"] and cu() == a, (api("estado")["pausa"], cu(), a))
        g = n.new_context(viewport=dict(width=1280, height=900)).new_page(); g.on("pageerror", lambda e: E.append(str(e)[:300])); g.goto(U); g.fill("[name=usuario]", "prueba"); g.fill("[name=clave]", "12345678"); g.click("form .btn.p"); g.wait_for_selector("#marco"); time.sleep(9); g.click("[aria-label='Continuar la lectura de los mails']"); ok("sigue y termina, sin repetir, PC", hasta(lambda: cu() == N, 90) and not api("estado")["pausa"], cu())
        f = lambda: g.evaluate("(()=>{const p=document.querySelector('.porta .paisaje');return [getComputedStyle(p).animationName,getComputedStyle(p).transform,document.querySelectorAll('.cielo').length]})()"); g.evaluate("ir('inicio')"); a = f(); time.sleep(2); ok("el fondo no se mueve ni cambia con la hora", a == f() == ["none", "none", 0], a); ok("sin errores, PC", not E, E)
        pu = api("celular", "POST", dict(nombre="Celular"))["codigo"]; E.clear(); c = n.new_context(viewport=dict(width=390, height=844)); c.add_init_script("window.__prueba=true"); m = c.new_page(); m.on("pageerror", lambda e: E.append(str(e)[:300])); m.goto("http://127.0.0.1:8222/"); m.wait_for_selector("text=Escanear el código"); m.click("text=Pegar el código"); m.fill("[name=codigo]", pu); m.click("form .btn.p"); m.wait_for_selector("#marco", timeout=30000)
        ch = lambda: m.evaluate("[...BD.mem.docs.values()].length"); hasta(lambda: ch() > 15); m.wait_for_selector("[aria-label='Pausar la lectura de los mails']"); m.screenshot(path=SAL / "leyendo_cel.png"); m.click("[aria-label='Pausar la lectura de los mails']"); m.wait_for_selector("text=Lectura en pausa"); a = quieto(ch, "celular"); m.screenshot(path=SAL / "pausa_cel.png")
        time.sleep(5); ok("achicado, el botón sigue a la vista", m.locator("#flota .chica [aria-label='Continuar la lectura de los mails']").is_visible() and m.evaluate("document.documentElement.scrollWidth<=innerWidth")); m.screenshot(path=SAL / "pausa_chica.png"); ok("en pausa se puede buscar un mail, celular", m.evaluate("api('mails','POST',{q:'\"P.U.\"'}).then(r=>r.mails.length)") > 0); ok("la pausa no queda como error", m.evaluate("[SIN.estado,SIN.error]") == ["pausa", ""], m.evaluate("[SIN.estado,SIN.error]"))
        m.evaluate("window.__leer()"); time.sleep(1.5); ok("la lectura en segundo plano la respeta", ch() == a); m.reload(); m.wait_for_selector("#marco", timeout=30000); time.sleep(3); ok("sigue en pausa al volver a abrir el celular", ch() == a and m.locator("text=Lectura en pausa").count() > 0, (ch(), a))
        m.click("[aria-label='Continuar la lectura de los mails']"); ok("sigue y termina, sin repetir, celular", hasta(lambda: m.evaluate("SIN.estado") == "listo" and m.evaluate("HECHOS.length") == N, 120) and m.locator("text=Lectura en pausa").count() == 0, m.evaluate("[SIN.estado,SIN.error,HECHOS.length]")); ok("sin errores, celular", not E, E)
finally:
    pc.kill(); G.kill()
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
