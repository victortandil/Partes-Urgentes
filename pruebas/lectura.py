"""Prueba completa: lector de Google -> PC, y lector de Google -> celular, sin que uno dependa del otro."""
import base64, http.cookiejar, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
from datetime import timedelta
from pathlib import Path
from playwright.sync_api import sync_playwright
import partes_inventados as P, servir_movil
R = Path(__file__).resolve().parent.parent; GF = "http://127.0.0.1:9400"; SAL = R / "salida"; SAL.mkdir(exist_ok=True); MAL = []
def ok(n, c, d=""): print("OK " if c else "MAL", n, d, flush=True); c or MAL.append(n)
def hasta(f, s=30):
    t = time.time()
    while time.time() - t < s:
        try:
            if r := f(): return r
        except Exception: pass
        time.sleep(.4)
def gf(ruta, b=""): return json.load(urllib.request.urlopen(urllib.request.Request(GF + ruta, b.encode())))
G = subprocess.Popen(["node", str(R / "pruebas/google_falso.js"), "9400"]); servir_movil.abrir(8200); D = tempfile.mkdtemp()
pc = subprocess.Popen([sys.executable, "app.py"], cwd=R / "pc", env={**os.environ, "PARTES_DATOS": D, "PARTES_PRUEBA_LECTOR": GF + "/exec"}, stdout=subprocess.DEVNULL)
U = "http://127.0.0.1:8010"; op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def api(ruta, metodo="GET", d=None):
    try:
        with op.open(urllib.request.Request(U + "/api/" + ruta, None if d is None else json.dumps(d).encode(), {"X-Partes": "1", "Content-Type": "application/json"}, method=metodo), timeout=60) as r: return json.load(r)
    except urllib.error.HTTPError as e: return json.load(e)
RUIDOS = ("ERR_", "Failed to load resource", "net::")
try:
    assert hasta(lambda: "instalado" in api("estado")) and hasta(lambda: gf("/cuenta")); M = P.casilla(); gf("/mails", json.dumps(M))
    api("instalar", "POST", dict(usuario="prueba", nombre="Prueba", clave="12345678")); desde = (P.HOY - timedelta(days=350)).date().isoformat()
    cod = api("lector/codigo", "POST", {}); ok("el código no lleva la clave", "__HUELLA__" not in cod["codigo"] and "gmail.readonly" in cod["manifiesto"] and json.loads(cod["manifiesto"])["oauthScopes"] == ["https://www.googleapis.com/auth/gmail.readonly"]); ok("el código es estable", api("lector/codigo", "POST", {}) == cod)
    pon = lambda **k: api("config/lector", "PUT", dict(url=GF + "/exec", desde=desde, minutos=5, activo=True) | k)
    ok("dirección mala", "termina en /exec" in pon(url="https://script.google.com/home/projects/abc/edit").get("error", "")); ok("dirección de prueba", "prueba" in pon(url="https://script.google.com/macros/s/" + "a" * 40 + "/dev").get("error", ""))
    gf("/codigo", cod["codigo"].replace("const HUELLA = '", "const HUELLA = 'x")); ok("código viejo", "otro código" in pon().get("error", "")); gf("/codigo", cod["codigo"].replace("Gmail.Users.getProfile", "Gmai1.Users.getProfile")); print("   sin manifiesto:", pon().get("error"))
    gf("/codigo", cod["codigo"]); gf("/modo", "ingreso"); ok("acceso cerrado", "Cualquier persona" in pon().get("error", "")); gf("/modo", "")
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--enable-unsafe-swiftshader"]); E = []
        def pag(url, w, h, nombre, ini=""):
            c = b.new_context(viewport=dict(width=w, height=h)); c.grant_permissions(["clipboard-read", "clipboard-write"], origin=url.rstrip("/")); ini and c.add_init_script(ini); g = c.new_page()
            g.on("pageerror", lambda e: E.append(f"{nombre}: {e}")); g.on("console", lambda m: m.type == "error" and not any(x in m.text for x in RUIDOS) and E.append(f"{nombre}: {m.text}")); g.goto(url); return g
        a = pag(U, 1280, 900, "pc"); a.fill("[name=usuario]", "prueba"); a.fill("[name=clave]", "12345678"); a.click("form .btn.p"); a.wait_for_selector("#marco"); time.sleep(.5); a.screenshot(path=SAL / "pc_sinconectar.png"); a.click("text=Conectar la casilla"); a.wait_for_selector("text=Otra forma de conectar"); a.screenshot(path=SAL / "pc_ajustes.png")
        a.click(".caja >> text=Conectar la casilla"); a.wait_for_selector("dialog [name=url]"); a.screenshot(path=SAL / "pc_asistente.png"); a.click("text=Copiar código"); time.sleep(.3); ok("copia el código entero", a.evaluate("navigator.clipboard.readText()") == cod["codigo"])
        a.fill("dialog [name=url]", GF + "/exec"); a.fill("dialog [name=desde]", desde); a.click("dialog >> text=Probar y conectar"); hs = lambda: api("hechos"); ok("la PC lee todo el año", hasta(lambda: len(hs()) == 40), len(hs())); hasta(lambda: api("estado")["lectura"])
        x = hs()[0]; ok("datos completos", x["nro"] and x["lat"] and x["cpr"] and x["tipo"] == "Abigeato", (x["cpr"], x["nro"], x["tipo"], x["lat"])); ok("teléfonos", len([p for p in api("personas") if p["telefono"]]) == 40)
        cs = api("correos"); ok("PDF para cargar a mano; planillas y ajenos no", [c["archivo"] for c in cs if c["pendiente"]] == ["PU 77.pdf"] and len(cs) == 46, len(cs))
        def revisar(ps, donde):
            z = {p["cpr"]: p for p in sorted(ps, key=lambda p: p["recibido"])}; ok(f"planillas de móviles, {donde}", sorted(p["cpr"] for p in ps) == ["Azul", "Azul", "Juárez", "Tandil"] and z["Azul"]["km"] == 641 and z["Azul"]["recorren"] == 2 and z["Azul"]["moviles"][1]["choferes"][0]["legajo"] == "900009" and [m["estado"] for m in z["Azul"]["moviles"]] == ["recorre", "recorre", "radiado", "mecanica"] and z["Juárez"]["moviles"][1]["estado"] == "puesto" and z["Tandil"]["moviles"][1]["estado"] == "combustible", [(p["cpr"], p["fecha"], p["km"]) for p in ps])
        revisar(api("planillas"), "PC"); a.evaluate("ir('inicio')"); a.wait_for_selector(".mres"); a.screenshot(path=SAL / "pc_inicio.png"); a.click(".mres"); a.wait_for_selector(".mdia"); a.screenshot(path=SAL / "pc_moviles.png", full_page=True); ok("aviso de planillas que faltan", re.search("Faltan [34] planillas", a.inner_text("#vista")) and "Rauch: ninguna" in a.inner_text("#vista"), a.inner_text(".ojo")); ok("chofer relevado", "Antes: SARGENTO Inventada Dos" in a.inner_text(".mdia"))
        import sqlite3; db = sqlite3.connect(next(Path(D).rglob("*.db")), timeout=30); k = json.loads(db.execute("SELECT valor FROM config WHERE clave='correo'").fetchone()[0]); k.pop("planillas"); db.execute("UPDATE config SET valor=? WHERE clave='correo'", (json.dumps(k),)); db.execute("DELETE FROM planillas"); db.commit()
        api("correo/leer", "POST", {}); revisar(api("planillas"), "PC que venía de la versión anterior"); ok("sin duplicar partes", len(hs()) == 40); db.execute("SELECT 1"); db.close(); a.evaluate("ir('ajustes')")
        gf("/cuenta"); r = api("correo/leer", "POST", {}); q = gf("/cuenta"); ok("la segunda lectura no baja nada", r.get("nuevo") == 0 and q["bajar"] == 0 and q["datos"] == 0, q)
        a.wait_for_selector("text=Vincular un celular"); a.screenshot(path=SAL / "pc_conectada.png"); a.click("text=Vincular un celular"); a.fill("[name=nombre]", "Jefe de turno"); a.click("text=Mostrar el código"); a.wait_for_selector("canvas.qr"); png = a.evaluate("document.querySelector('canvas.qr').toDataURL()"); a.evaluate("document.querySelector('dialog').close()")
        # ---- celular: con la PC apagada
        cam = "window.__prueba=true;navigator.mediaDevices.getUserMedia=async()=>{const i=new Image();i.src=%s;await i.decode();const c=document.createElement('canvas');c.width=1280;c.height=960;const g=c.getContext('2d');setInterval(()=>{g.fillStyle='#8a8a80';g.fillRect(0,0,1280,960);g.save();g.translate(640,480);g.rotate(.07);g.drawImage(i,-300,-300,600,600);g.restore()},60);return c.captureStream(15)}" % json.dumps(png)
        cod2 = api("celular", "POST", dict(nombre="Jefe"))["codigo"]; pcs = hs(); a.close(); pc.kill(); pc.wait()
        m = pag("http://127.0.0.1:8200/", 390, 844, "cel", cam); m.wait_for_selector("text=Escanear el código"); m.click("text=Pegar el código"); m.fill("[name=codigo]", "PU1.abc"); m.click("form .btn.p"); ok("código viejo del celular", hasta(lambda: "versión anterior" in m.inner_text(".err"), 5))
        m.click("text=Escanear el código"); ok("lee el QR con la cámara", hasta(lambda: m.query_selector("#marco"), 30)); m.screenshot(path=SAL / "cel_leyendo.png"); nm = lambda g=None: (g or m).evaluate("HECHOS.length"); ok("el celular lee todo, sin la PC", hasta(lambda: nm() == 40 and m.evaluate("SIN.estado") == "listo", 60), (nm(), m.evaluate("[SIN.estado,SIN.error]")))
        k = ("cpr", "nro", "fecha", "hora", "tipo", "lat", "lon", "lugar", "partido", "sustraidos"); c = lambda l: sorted(json.dumps([h[y] for y in k]) for h in l); ok("mismos datos que en la PC", c(pcs) == c(m.evaluate("HECHOS")))
        ok("PDF pendiente también", m.evaluate("PENDIENTES.map(x=>x.archivo)") == ["PU 77.pdf"]); time.sleep(1); m.screenshot(path=SAL / "cel_inicio.png")
        for v in ("mapa", "prevencion", "personas", "datos", "revisar", "ajustes", "hechos"): m.evaluate(f"ir('{v}')"); time.sleep(1.2); m.screenshot(path=SAL / f"cel_{v}.png"); m.evaluate("document.documentElement.scrollWidth<=innerWidth") or ok("sin desborde en " + v, False)
        revisar(m.evaluate("PLANILLAS"), "celular"); m.evaluate("ir('moviles')"); m.wait_for_selector(".mdia"); m.screenshot(path=SAL / "cel_moviles.png", full_page=True); m.evaluate("document.querySelector('#vista .pag').parentElement.scrollTop=700"); time.sleep(.3); m.screenshot(path=SAL / "cel_moviles2.png"); ok("móviles sin desborde", m.evaluate("document.documentElement.scrollWidth<=innerWidth"))
        m.evaluate("""(async()=>{BD.mem.meta.delete('planillas');for(const [k,x] of [...BD.mem.docs])if(x.plan){BD.mem.docs.delete(k);await BD.op('docs','readwrite',async o=>0)}for(const [k,x] of BD.mem.mails)if(x.cpr&&/PLANILLA|AVL/.test(x.asunto))BD.mem.mails.set(k,{listo:true,nada:true});await sincronizar()})()"""); revisar(m.evaluate("PLANILLAS"), "celular que venía de la versión anterior"); ok("sin duplicar en el celular", nm() == 40)
        # partes nuevos: con el botón y al volver a abrir
        N = lambda i: json.dumps([P.mail(500 + i, '"CPR Tandil" <cpr.tandil@ejemplo.test>', f"P.U. {500 + i}", P.HOY, [(f"PU {500 + i}.docx", P.parte("Tandil", 500 + i, P.HOY - timedelta(days=1), 500 + i, "HURTO"))])])
        m.evaluate("ir('inicio')"); gf("/cuenta"); gf("/mas", N(1)); m.click(".porta >> text=Actualizar partes"); ok("Actualizar partes trae el nuevo", hasta(lambda: "1 parte nuevo" in m.inner_text("#avisos"), 15) and nm() == 41); ok("solo baja lo nuevo", gf("/cuenta")["bajar"] == 1)
        i = m.evaluate("HECHOS.find(h=>h.nro===501).id"); m.evaluate(f"api('hechos/{i}','PUT',{{lugar:'Campo corregido'}})"); m.evaluate("api('fichas','PUT',{clave:'90000001',datos:{telefono:'0249',campo:'X',nota:'',lat:null,lon:null}})"); time.sleep(1); m.evaluate("BD.cola")
        gf("/cuenta"); gf("/mas", N(2)); m.reload(); ok("al abrir trae lo nuevo solo", hasta(lambda: nm() == 42, 20)); q = gf("/cuenta"); ok("sin volver a bajar el año", q["bajar"] == 1 and q["listar"] <= 2, q); ok("conserva correcciones", m.evaluate(f"HECHOS.find(h=>h.id==={i}).lugar") == "Campo corregido" and m.evaluate("(async()=>(await api('fichas'))['90000001'].telefono)()") == "0249")
        # sin conexión
        m.context.route("**/127.0.0.1:9400/**", lambda r: r.abort()); m.reload(); ok("abre sin internet", hasta(lambda: nm() == 42 and "Sin conexión" in m.inner_text("#fred"), 25), m.inner_text("#fred")); m.screenshot(path=SAL / "cel_sinred.png"); m.context.unroute("**/127.0.0.1:9400/**"); m.click("#fred >> text=Reintentar"); ok("se recupera", hasta(lambda: not m.query_selector("#fred"), 15))
        claro = m.evaluate("(async()=>{let t='';for(const s of Object.keys(BD.mem))for(const x of await BD.op(s,'readonly',o=>o.getAll()))t+=new TextDecoder('latin1').decode(x.z);return t})()"); ok("guardado cifrado en el teléfono", len(claro) > 50000 and not re.search("FICTICI|Azul|Hurto|cpr", claro), f"{len(claro) // 1024} KB")
        # celular perdido: se cambia la clave
        pc = subprocess.Popen([sys.executable, "app.py"], cwd=R / "pc", env={**os.environ, "PARTES_DATOS": D, "PARTES_PRUEBA_LECTOR": GF + "/exec"}, stdout=subprocess.DEVNULL); hasta(lambda: api("estado")["usuario"])
        ok("la PC lee al arrancar", hasta(lambda: len(hs()) == 42, 20)); nuevo = api("lector/codigo", "POST", dict(cambiar=True)); ok("clave nueva", nuevo["codigo"] != cod["codigo"]); gf("/codigo", nuevo["codigo"]); m.reload(); ok("el celular viejo deja de mostrar", hasta(lambda: "desvinculado" in m.inner_text("#app"), 20) and m.evaluate("localStorage.getItem('s-vinculo')") is None); m.reload(); time.sleep(1); ok("y sigue así al reabrir", "Escanear" in m.inner_text("#app") and "FICTICIO" not in m.inner_text("body"))
        ok("la PC sigue con la clave nueva", pon().get("ok") and hasta(lambda: api("correo/leer", "POST", {}).get("nuevo") == 0)); c3 = api("celular", "POST", dict(nombre="Jefe"))["codigo"]; m.click("text=Pegar el código"); m.fill("[name=codigo]", c3); m.click("form .btn.p"); ok("al volver a vincular recupera todo", c3 != cod2 and hasta(lambda: nm() == 42, 20) and m.evaluate("HECHOS.find(h=>h.nro===501).lugar") == "Campo corregido")
        gf("/modo", "caido"); ok("Google caído, aviso claro", "Google" in (api("correo/leer", "POST", {}).get("error") or "")); gf("/modo", ""); ok("sin errores de pantalla", not E, E[:5]); b.close()
finally:
    pc.kill(); G.kill(); shutil.rmtree(D, ignore_errors=True)
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
