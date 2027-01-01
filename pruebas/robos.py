"""Robos calificados: se separan de los demás robos, con sus variantes, en la PC y en el celular. Todo inventado."""
import http.cookiejar, json, os, sqlite3, subprocess, sys, tempfile, time, urllib.request
from datetime import timedelta
from pathlib import Path
os.environ["PARTES_PERFIL"] = "coordinacion"
from playwright.sync_api import sync_playwright
import partes_inventados as P, servir_movil
R = Path(__file__).resolve().parent.parent
SAL = R / "salida"; SAL.mkdir(exist_ok=True); MAL = []; A = "http://127.0.0.1:9402"; U = "http://127.0.0.1:8020"; DPC = tempfile.mkdtemp(); RC = "Robo calificado"
def ok(n, c, d=""): print("OK " if c else "MAL", n, "" if c else d, flush=True); c or MAL.append(n)
def hasta(f, s=40):
    t = time.time()
    while time.time() - t < s:
        try:
            if r := f(): return r
        except Exception: pass
        time.sleep(.4)
def gf(ruta, b=""): return json.load(urllib.request.urlopen(urllib.request.Request(A + ruta, b.encode())))
D = lambda n: P.HOY - timedelta(days=n)
# número, CPR, extracto, modalidad, relato, tipo que corresponde, variantes
C = [(1, "Azul", "ROBO CALIFICADO POR EL USO DE ARMA DE FUEGO", "", "Dos sujetos ingresan al campo y esgrimiendo un revólver le exigen dinero.", RC, "fuego"),
     (2, "Azul", "ROBO", "", "Cuatro masculinos ingresan a la vivienda, lo maniatan y se llevan herramientas.", RC, "libertad banda"),
     (3, "Tandil", "ROBO AGRAVADO", "", "Le propinan golpes de puño y se retiran.", RC, "lesion"),
     (4, "Tandil", "ROBO ART. 164 DEL C.P.", "", "Autores ignorados rompen el candado y sustraen una carabina y una pistola guardadas en el galpón.", "Robo", None),
     (5, "Rauch", "ROBO AUTOMOTOR Y PRIV. ILEGITIMA DE LA LIBERTAD", "", "Abordan al denunciante y se llevan la camioneta.", RC, "libertad vehi"),
     (6, "Rauch", "ABIGEATO", "", "Faltan cinco novillos.", "Abigeato", None),
     (7, "Bolívar", "ROBO", "En despoblado y en banda", "Se llevan un generador.", RC, "banda despo"),
     (8, "Bolívar", "ABIGEATO Y ROBO CALIFICADO", "", "Faltan animales. El casero fue amenazado con un cuchillo.", "Abigeato", "blanca"),
     (9, "Laprida", "ROBO CON VIOLENCIA", "", "Le arrebatan la mochila y huyen.", "Robo", None),
     (10, "Laprida", "HURTO", "", "Falta una batería. Sin lesiones.", "Hurto", None),
     (11, "Laprida", "CAPTURA POR ROBO CALIFICADO", "", "En un control se identifica a una persona con pedido de captura activo.", "Robo", None)]
def parte(x):
    n, cpr, ext, mod, rel, *_ = x; f = D(n + 1); return P.docx([f"Comando de Prevención Rural {cpr}", f"P.U. N°: {n}/{f.year}", f"Extracto: {ext}", *([f"Modalidad: {mod}"] if mod else []), f"Fecha y hora del hecho: {f:%d/%m/%Y} 22:00 hs", f"Lugar del hecho: Establecimiento Ficticio {n}", f"Localidad: {cpr}", f"Partido: {cpr}", "Cuartel: 5", f"Coordenadas: -37.{300000 + n * 111}, -59.{100000 + n * 77}",
        f"VICTIMA: PRODUCTOR FICTICIO {n}, argentino, 50 años, DNI 90.000.{n:03d}, domiciliado en calle Inventada {n}.", "RESEÑA DEL HECHO: " + rel])
M = [P.mail(x[0], f'"CPR {x[1]}" <cpr{x[0]}@ejemplo.test>', f"P.U. {x[0]}", D(x[0]), [(f"PU {x[0]}.docx", parte(x))]) for x in C]; NR = sum(x[6] is not None for x in C)
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def api(ruta, metodo="GET", d=None):
    try:
        with op.open(urllib.request.Request(U + "/api/" + ruta, None if d is None else json.dumps(d).encode(), {"X-Partes": "1", "Content-Type": "application/json"}, method=metodo), timeout=60) as r: return json.load(r)
    except urllib.error.HTTPError as e: return json.load(e)
mapa = lambda l: {h["nro"]: h for h in l}
def revisa(l, donde): v = mapa(l); m = [(x[0], x[5], v[x[0]]["tipo"]) for x in C if v[x[0]]["tipo"] != x[5]]; ok("el tipo de cada uno, " + donde, not m and len(l) == len(C), m)
def pantalla(g, donde):
    E = []; g.on("pageerror", lambda e: E.append(str(e)[:300])); g.evaluate("refrescar(true)"); hasta(lambda: g.evaluate("S.hechos.length") == len(C))
    r = g.evaluate("Object.fromEntries(S.hechos.map(h=>[h.nro,Robos.de(h)&&Robos.de(h).v.map(x=>x.k).join(' ')]))"); m = [(x[0], x[6], r[str(x[0])]) for x in C if r[str(x[0])] != x[6]]; ok("las variantes, " + donde, not m, m)
    sin = lambda: g.evaluate("document.documentElement.scrollWidth<=innerWidth")
    g.evaluate("ponerInter({per:'90'});ir('inicio')"); g.wait_for_selector(".franjar"); t = g.inner_text(".franjar"); ok("destacado en el inicio, " + donde, f"{NR} robos calificados" in t and "privación de la libertad" in t and sin(), t)
    g.locator(".franjar").scroll_into_view_if_needed(); time.sleep(.5); g.screenshot(path=SAL / f"robos_inicio_{donde}.png"); g.click(".franjar"); g.wait_for_selector("dialog"); t = g.inner_text("dialog"); ok("la lista por variante, " + donde, all(x in t for x in ("Con arma de fuego", "Con lesiones", "Con privación de la libertad", "En despoblado", "la define la fiscalía")) and "undefined" not in t, t[:500]); g.evaluate("$('dialog').close()")
    g.evaluate("S.f.clase='D';S.dat.v='partes';ir('datos')"); g.wait_for_selector(".robc"); time.sleep(.3); t = g.inner_text(".robc"); ok("en Estadísticas, aparte, " + donde, str(NR) in t and "Con arma de fuego" in t and sin() and "undefined" not in t, t); g.locator(".robc").scroll_into_view_if_needed(); g.evaluate("document.querySelector('.robc').scrollIntoView()"); time.sleep(1); g.screenshot(path=SAL / f"robos_datos_{donde}.png")
    b = g.evaluate("[...document.querySelectorAll('.caja h2')].map(x=>x.textContent)"); ok("cada CPR por variante, " + donde, "Robos calificados: cada CPR" in b, b)
    g.evaluate("S.dat.v='cmp';S.dat.t='resu';ir('datos')"); g.wait_for_selector(".tortas"); ok("la torta por CPR, " + donde, "Robos calificados por CPR" in g.inner_text(".tortas"))
    g.evaluate("ir('hechos')"); g.wait_for_selector(".hbar + .franjar"); g.wait_for_selector(".fila .etr"); t = g.text_content("#vista"); ok("en la lista de hechos, " + donde, "Con arma de fuego" in t and "También robo calificado" in t and sin(), [sin(), g.evaluate("[...document.querySelectorAll('#vista *')].filter(x=>x.getBoundingClientRect().right>innerWidth+1).slice(0,3).map(x=>x.className)"), t[:300]]); g.screenshot(path=SAL / f"robos_hechos_{donde}.png")
    g.evaluate("ficha(S.hechos.find(h=>h.nro===2).id)"); g.wait_for_selector("dialog .robv"); t = g.inner_text("dialog"); ok("en la ficha, " + donde, "Según el relato" in t and "arts. 141 y 142" in t and "La carátula no dice" in t, t[:900]); g.locator("dialog .robv").scroll_into_view_if_needed(); g.screenshot(path=SAL / f"robos_ficha_{donde}.png"); g.evaluate("$('dialog').close()")
    ok("sin errores, " + donde, not E, E)
def pc_(): return subprocess.Popen([sys.executable, "app.py"], cwd=R / "pc", env={**os.environ, "PARTES_DATOS": DPC, "PARTES_PRUEBA_LECTOR": A + "/exec"}, stdout=subprocess.DEVNULL)
G = subprocess.Popen(["node", str(R / "pruebas/google_falso.js"), "9402", "coordinacion@ejemplo.test"]); pc = pc_(); servir_movil.abrir(8223)
try:
    assert hasta(lambda: "instalado" in api("estado")) and hasta(lambda: gf("/cuenta")); gf("/mails", json.dumps(M)); api("instalar", "POST", dict(usuario="prueba", nombre="Prueba", clave="12345678")); cod = api("lector/codigo", "POST", {}); gf("/codigo", cod["codigo"]); time.sleep(3)
    api("config/lector", "PUT", dict(url=A + "/exec", desde=D(100).date().isoformat(), minutos=5, activo=True)); hasta(lambda: len(api("hechos")) == len(C)); time.sleep(1); revisa(api("hechos"), "PC"); pu = api("celular", "POST", dict(nombre="Jefe inventado"))["codigo"]
    with sync_playwright() as p:
        n = p.chromium.launch(); c = n.new_context(viewport=dict(width=390, height=844)); c.add_init_script("window.__prueba=true"); m = c.new_page(); m.goto("http://127.0.0.1:8223/"); m.wait_for_selector("text=Escanear el código"); m.click("text=Pegar el código"); m.fill("[name=codigo]", pu); m.click("form .btn.p"); m.wait_for_selector("#marco", timeout=30000)
        hasta(lambda: m.evaluate("SIN.estado") == "listo" and m.evaluate("HECHOS.length") == len(C), 60); revisa(m.evaluate("HECHOS"), "celular"); pantalla(m, "celular")
        # los guardados con la versión anterior, donde quedaban en Robo, Armas o Violencia, se corrigen al actualizar
        pc.terminate(); pc.wait(20); b = sqlite3.connect(Path(DPC) / "datos/partes.db", timeout=20); [b.execute("UPDATE hechos SET tipo=? WHERE nro=?", x) for x in (("Armas", 1), ("Robo", 2), ("Robo", 3), ("Robo", 5), ("Robo", 7), ("Violencia de género o familiar", 9))]; b.execute("UPDATE hechos SET editado=1 WHERE nro=3"); b.execute("UPDATE config SET valor='4' WHERE clave='tipos_v'"); b.commit(); b.close(); pc = pc_()
        assert hasta(lambda: "instalado" in api("estado")); hasta(lambda: mapa(api("hechos"))[1]["tipo"] == RC); time.sleep(1); v = mapa(api("hechos")); ok("los guardados se corrigen, PC", [v[k]["tipo"] for k in (1, 2, 5, 7, 9)] == [RC] * 4 + ["Robo"], [v[k]["tipo"] for k in (1, 2, 5, 7, 9)]); ok("el corregido a mano no se toca", v[3]["tipo"] == "Robo")
        m.evaluate("()=>{for(const[k,x]of[...BD.mem.docs])if(x.r&&x.r.es_parte){if(x.r.datos.nro===1)x.r.datos.tipo='Armas';x.v=7;BD.poner('docs',k,x)}return BD.cola}"); m.reload(); m.wait_for_selector("#marco", timeout=30000); hasta(lambda: mapa(m.evaluate("HECHOS"))[1]["tipo"] == RC, 30); revisa(m.evaluate("HECHOS"), "celular, guardados")
        api(f"hechos/{v[3]['id']}", "PUT", {**api(f"hechos/{v[3]['id']}"), "tipo": RC}); g = n.new_context(viewport=dict(width=1280, height=900)).new_page(); g.goto(U); g.fill("[name=usuario]", "prueba"); g.fill("[name=clave]", "12345678"); g.click("form .btn.p"); g.wait_for_selector("#marco"); time.sleep(1); pantalla(g, "PC")
finally:
    pc.kill(); G.kill()
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
