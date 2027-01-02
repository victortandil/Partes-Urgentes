"""Infracciones al Código Alimentario y límite oeste de la zona: partes nuevos y corrección de los ya guardados. PC y celular, todo inventado.
Con ALIM_VIEJA=carpeta de una versión anterior, guarda con esa versión y actualiza de verdad. Sin eso, deja los datos como los dejaba la 1.57.0."""
import http.cookiejar, json, os, sqlite3, subprocess, sys, tempfile, time, urllib.request
from datetime import timedelta
from pathlib import Path
os.environ["PARTES_PERFIL"] = "coordinacion"
from playwright.sync_api import sync_playwright
import partes_inventados as P, servir_movil
R = Path(__file__).resolve().parent.parent; VIEJA = Path(os.environ["ALIM_VIEJA"]) if os.environ.get("ALIM_VIEJA") else None
SAL = R / "salida"; SAL.mkdir(exist_ok=True); MAL = []; A = "http://127.0.0.1:9402"; U = "http://127.0.0.1:8020"; DPC = tempfile.mkdtemp(); AL = "Infracción de alimentos"; SINT, ZON = "No se pudo clasificar el tipo de hecho", "Las coordenadas caen fuera de la zona: verificar"
def ok(n, c, d=""): print("OK " if c else "MAL", n, "" if c else d, flush=True); c or MAL.append(n)
def hasta(f, s=40):
    t = time.time()
    while time.time() - t < s:
        try:
            if r := f(): return r
        except Exception: pass
        time.sleep(.4)
def gf(ruta, b=""): return json.load(urllib.request.urlopen(urllib.request.Request(A + ruta, b.encode())))
D = lambda n: P.HOY - timedelta(days=n); REL = "Se inspecciona una carnicería inventada. El responsable no poseía carnet de manipulador de alimentos."
def parte(cpr, nro, extracto, co, relato, n):
    f = D(n); return P.docx([f"Comando de Prevención Rural {cpr}", f"P.U. N°: {nro}/{f.year}", f"Extracto: {extracto}", f"Fecha y hora del hecho: {f:%d/%m/%Y} 10:00 hs", "Lugar del hecho: Carnicería Ficticia", f"Localidad: {cpr}", f"Partido: {cpr}", "Cuartel: 1", f"Coordenadas: {co[0]}, {co[1]}",
        f"IMPUTADO: PERSONA FICTICIA {nro}, argentino, 40 años, DNI 90.000.{nro:03d}, domiciliado en calle Inventada {nro}.", "RESEÑA DEL HECHO: " + relato])
def correo(i, cpr, nro, b, n): return P.mail(i, f'"CPR {cpr}" <cpr{nro}@ejemplo.test>', f"P.U. {nro}", D(n), [(f"PU {nro}.docx", b)])
CO = (-36.251111, -61.352222)  # partido de Bolívar, al oeste de -61: la 1.57.0 lo daba fuera de la zona
M = [correo(1, "Bolívar", 1, parte("Bolívar", 1, "INF. ART. 21 C.A.A", CO, REL, 12), 12), correo(2, "Bolívar", 2, parte("Bolívar", 2, "INF. ART 21 CAA", CO, REL, 11), 11), correo(3, "Bolívar", 3, parte("Bolívar", 3, "ABIGEATO", (-36.301111, -61.502222), "Faltan dos novillos inventados.", 10), 10),
     correo(4, "Bolívar", 4, parte("Bolívar", 4, "ABIGEATO", (-34.601111, -58.402222), "Faltan tres novillos inventados.", 9), 9), correo(5, "Azul", 5, parte("Azul", 5, "INF. ART. 40 INC. A LEY 24.449", (-36.801111, -59.902222), "Conducía sin carnet de conducir.", 8), 8)]
NUEVO = correo(6, "Bolívar", 6, parte("Bolívar", 6, "INF. ART. 21 C.A.A", CO, REL, 2), 2)
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def api(ruta, metodo="GET", d=None):
    try:
        with op.open(urllib.request.Request(U + "/api/" + ruta, None if d is None else json.dumps(d).encode(), {"X-Partes": "1", "Content-Type": "application/json"}, method=metodo), timeout=60) as r: return json.load(r)
    except urllib.error.HTTPError as e: return json.load(e)
def arrancar(base): return subprocess.Popen([sys.executable, "app.py"], cwd=base / "pc", env={**os.environ, "PARTES_DATOS": DPC, "PARTES_PRUEBA_LECTOR": A + "/exec"}, stdout=subprocess.DEVNULL)
mapa = lambda l: {h["nro"]: h for h in l}
def antes(l, donde): # así los dejaba la 1.57.0
    v = mapa(l); ok(f"antes de actualizar, en {donde}: en Otros y fuera de la zona", all(v[n]["tipo"] == "Otros" and ZON in v[n]["avisos"] and v[n]["estado"] == "revisar" for n in (1, 2)) and ZON in v[3]["avisos"], [(h["nro"], h["tipo"], h["avisos"]) for h in l])
def despues(l, donde):
    v = mapa(l); ok(f"los guardados en Otros pasan a alimentos, {donde}", v[1]["tipo"] == AL and SINT not in v[1]["avisos"], (v[1]["tipo"], v[1]["avisos"]))
    ok(f"el que se corrigió a mano queda como estaba, {donde}", v[2]["tipo"] == "Contravención municipal", v[2]["tipo"]); ok(f"se va el aviso de la zona, {donde}", not any(ZON in v[n]["avisos"] for n in (1, 2, 3)) and v[3]["estado"] == "ok" and v[1]["estado"] == "ok", [(h["nro"], h["avisos"], h["estado"]) for h in l])
    ok(f"el que está lejos sigue con aviso, {donde}", ZON in v[4]["avisos"] and v[4]["estado"] == "revisar", v[4]["avisos"]); ok(f"los demás no cambian, {donde}", v[3]["tipo"] == v[4]["tipo"] == "Abigeato" and v[5]["tipo"] == "Infracción de tránsito" and len(l) == 5, [(h["nro"], h["tipo"]) for h in l])
def nuevo(l, donde):
    h = mapa(l).get(6) or {}; ok(f"el parte de la carnicería de Bolívar, {donde}", h.get("tipo") == AL and h["cpr"] == "Bolívar" and abs(h["lon"] - CO[1]) < .001 and h["avisos"] == [] and h["estado"] == "ok", h)
def pantalla(g, donde):
    E = []; g.on("pageerror", lambda e: E.append(str(e)[:300])); g.evaluate("refrescar(true)"); hasta(lambda: g.evaluate("S.hechos.some(h=>h.nro===6)"))
    g.evaluate("ficha(S.hechos.find(h=>h.nro===6).id)"); g.wait_for_selector("dialog >> text=Carnicería Ficticia"); time.sleep(.6); t = g.inner_text("dialog"); ok(f"ficha, {donde}", AL in t and "undefined" not in t and "fuera de la zona" not in t, t[:600]); g.screenshot(path=SAL / f"alimentos_{donde}.png")
    r = g.evaluate("(()=>{const h=S.hechos.find(h=>h.nro===6),x=Encuadre.de?Encuadre.de(h):null;return [contrav(h),esDelito(h),x?JSON.stringify(x):''] })()"); ok(f"cuenta como infracción y no como delito, {donde}", r[0] and not r[1], r)
    g.evaluate("$('dialog')&&$('dialog').close();verTema('aman')"); g.wait_for_selector("text=Quién interviene"); t = g.inner_text("dialog"); ok(f"la guía nombra a SENASA y a Bromatología, {donde}", "Bromatología municipal y SENASA" in t and "697/2026" in t, t[-600:]); g.screenshot(path=SAL / f"alimentos_guia_{donde}.png"); ok(f"sin errores, {donde}", not E, E)
G = subprocess.Popen(["node", str(R / "pruebas/google_falso.js"), "9402", "coordinacion@ejemplo.test"]); pc = arrancar(VIEJA or R); servir_movil.R = VIEJA or R; servir_movil.abrir(8222)
F_CAB = servir_movil.S.end_headers; servir_movil.S.end_headers = lambda x: (x.send_header("Cache-Control", "no-store"), F_CAB(x))  # que al recargar use la app nueva
try:
    assert hasta(lambda: "instalado" in api("estado")) and hasta(lambda: gf("/cuenta")); gf("/mails", json.dumps(M)); api("instalar", "POST", dict(usuario="prueba", nombre="Prueba", clave="12345678")); cod = api("lector/codigo", "POST", {}); gf("/codigo", cod["codigo"]); time.sleep(3)
    api("config/lector", "PUT", dict(url=A + "/exec", desde=D(100).date().isoformat(), minutos=5, activo=True)); hasta(lambda: len(api("hechos")) == 5); time.sleep(1); pu = api("celular", "POST", dict(nombre="Jefe inventado"))["codigo"]
    def base(f):
        c = sqlite3.connect(Path(DPC) / "datos/partes.db", timeout=20); r = f(c); c.commit(); c.close(); return r
    if not VIEJA:
        def viejo(c):
            for n in (1, 2, 3): c.execute("UPDATE hechos SET tipo=CASE WHEN nro<3 THEN 'Otros' ELSE tipo END,avisos=?,estado='revisar' WHERE nro=?", (json.dumps([SINT, ZON] if n < 3 else [ZON], ensure_ascii=False), n))
            c.execute("UPDATE config SET valor='4' WHERE clave='tipos_v'")
        base(viejo)
    antes(api("hechos"), "la PC"); i2 = mapa(api("hechos"))[2]["id"]; x = api(f"hechos/{i2}"); r = api(f"hechos/{i2}", "PUT", {**x, "tipo": "Contravención municipal"}); ok("corregido a mano en la PC", mapa(api("hechos"))[2]["tipo"] == "Contravención municipal", r)
    with sync_playwright() as p:
        n = p.chromium.launch(); c = n.new_context(viewport=dict(width=390, height=844)); c.add_init_script("window.__prueba=true"); m = c.new_page(); m.goto("http://127.0.0.1:8222/"); m.wait_for_selector("text=Escanear el código"); m.click("text=Pegar el código"); m.fill("[name=codigo]", pu); m.click("form .btn.p"); m.wait_for_selector("#marco", timeout=30000)
        hasta(lambda: m.evaluate("SIN.estado") == "listo" and m.evaluate("HECHOS.length") == 5, 60)
        if not VIEJA: m.evaluate("""([s,z])=>{for(const[k,x]of[...BD.mem.docs])if(x.r&&x.r.es_parte){const n=x.r.datos.nro;if(n<3)x.r.datos.tipo='Otros';if(n<4)x.r.avisos=n<3?[s,z]:[z];x.v=6;BD.poner('docs',k,x)}armar()}""", [SINT, ZON])
        antes(m.evaluate("HECHOS"), "el celular"); m.evaluate("""async()=>{const h=HECHOS.find(h=>h.nro===2),x=await api('hechos/'+h.id);await api('hechos/'+h.id,'PUT',{...x,tipo:'Contravención municipal'});await BD.cola}"""); ok("corregido a mano en el celular", mapa(m.evaluate("HECHOS"))[2]["tipo"] == "Contravención municipal")
        # se actualiza la app, con los mismos datos
        pc.terminate(); pc.wait(20); pc = arrancar(R); servir_movil.R = R; assert hasta(lambda: "instalado" in api("estado")); hasta(lambda: mapa(api("hechos"))[1]["tipo"] == AL, 60); time.sleep(1); despues(api("hechos"), "PC"); ok("no se repite en cada arranque", base(lambda c: c.execute("SELECT valor FROM config WHERE clave='tipos_v'").fetchone()[0]) == "10")
        m.reload(); m.wait_for_selector("#marco", timeout=30000); hasta(lambda: mapa(m.evaluate("HECHOS"))[1]["tipo"] == AL, 30); despues(m.evaluate("HECHOS"), "celular")
        gf("/mas", json.dumps([NUEVO])); api("correo/leer", "POST", {}); hasta(lambda: len(api("hechos")) == 6); nuevo(api("hechos"), "PC"); m.evaluate("sincronizar()"); hasta(lambda: m.evaluate("HECHOS.length") == 6); nuevo(m.evaluate("HECHOS"), "celular"); pantalla(m, "celular")
        g = n.new_context(viewport=dict(width=1280, height=900)).new_page(); g.goto(U); g.fill("[name=usuario]", "prueba"); g.fill("[name=clave]", "12345678"); g.click("form .btn.p"); g.wait_for_selector("#marco"); time.sleep(1); pantalla(g, "PC")
        r = g.evaluate("CPRS_P.map(c=>getComputedStyle(document.documentElement).getPropertyValue('--'+CLASE_C[c]).trim())"); ok("cada CPR con su color", len(set(r)) == 11 and all(r), r)
finally:
    pc.kill(); G.kill()
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
