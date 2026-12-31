"""Partes enviados a la Superintendencia (versión definitiva, sin contar dos veces) y comparación con el año anterior. PC y celular, todo inventado."""
import http.cookiejar, json, os, subprocess, sys, tempfile, time, urllib.request
from datetime import datetime, timedelta
from pathlib import Path
os.environ["PARTES_PERFIL"] = "coordinacion"
from playwright.sync_api import sync_playwright
import partes_inventados as P, servir_movil
R = Path(__file__).resolve().parent.parent; SAL = R / "salida"; SAL.mkdir(exist_ok=True); MAL = []; A = "http://127.0.0.1:9402"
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
def parte(cpr, nro, f, n, robo="4 novillos.", dep=None):
    return P.docx([f"Comando de Prevención Rural {cpr}", f"P.U. N°: {nro}/{f.year}", *([f"Nro. Asignado al parte en la Dependencia: {dep}/{f.year}"] if dep else []), "Extracto: ABIGEATO", f"Fecha y hora del hecho: {f:%d/%m/%Y} 22:00 hs", f"Lugar del hecho: Establecimiento Ficticio {n}", f"Localidad: {cpr}", f"Partido: {cpr}", "Cuartel: 5", f"Coordenadas: -37.{300000 + n * 111}, -59.{100000 + n * 77}",
                   f"VICTIMA: PRODUCTOR FICTICIO {n}, argentino, 50 años, DNI 90.000.{n:03d}, domiciliado en calle Inventada {n}.", "ELEMENTOS SUSTRAÍDOS: " + robo, "RESEÑA DEL HECHO: Texto inventado para la prueba automática."])
de = lambda c: f'"CPR {c}" <cpr{c.lower().replace(" ", "")}@ejemplo.test>'; SUP, YO = '"OPERACIONES SUPER 2023" <arriba@ejemplo.test>', '"Coordinacion" <coordinacion@ejemplo.test>'
rec = lambda i, c, n, f, b: P.mail(i, de(c), f"P.U. {n} abigeato", f, [(f"PU {n}.docx", b)])
env = lambda i, n, f, b, para=SUP: {**P.mail(i, YO, f"Fwd: P.U. {n} abigeato", f, [(f"PU {n} FINAL.docx", b)]), "env": True, "para": para}
igual = parte("Tandil", 2, D(20), 2)
M = [rec(1, "Azul", 1, D(9.9), parte("Azul", 1, D(10), 1)), env(2, 701, D(9.5), parte("Azul", 701, D(10), 1, "6 novillos.", 1)),
     rec(3, "Tandil", 2, D(19.9), igual), env(4, 2, D(19.5), igual),
     rec(5, "Rauch", 3, D(29.9), parte("Rauch", 3, D(30), 3)), env(6, 703, D(29.5), parte("Rauch", 703, D(30), 3, "7 vaquillonas.")),
     env(7, 704, D(39.5), parte("Laprida", 704, D(40), 4, "8 toros.", 4)),
     rec(8, "Tapalqué", 5, D(49.9), parte("Tapalqué", 5, D(50), 5)), env(9, 5, D(49.5), parte("Tapalqué", 5, D(50), 5, "NADA, CORREGIR."), de("Tapalqué")),
     rec(10, "Olavarría", 6, D(59.9), parte("Olavarría", 6, D(60), 6)), env(11, 706, D(59.5), parte("Olavarría", 706, D(60), 6, "9 lechones.", 6)), rec(12, "Olavarría", 6, D(58), parte("Olavarría", 6, D(60), 6, "1 lechón.")),
     rec(13, "Azul", 20, D(69.9), parte("Azul", 20, D(70), 20)), rec(14, "Azul", 21, D(69.8), parte("Azul", 21, D(70), 21)), env(15, 707, D(69.5), parte("Azul", 707, D(70), 21, "10 potros.")),
     {**P.mail(16, YO, "RAD 9 partes", D(5), [("RAD 9.docx", parte("Azul", 900, D(5), 90))]), "env": True, "para": SUP}]
an = P.HOY.year - 1; J = lambda m, d: datetime(an, m, d)
L = [[J(1 + k % 12, 1 + k % 28), c, t, "", "", "", "X", "X" if k % 4 == 0 else "", "", "", "INVENTADO NOMBRE" if k % 4 == 0 else ""] for k, (c, t) in enumerate([("AZUL", "ABIGEATO"), ("BOLVIAR", "ROBO"), ("BTO. JUAREZ", "HURTO AGRAVADO"), ("LA MADRID", "ABIGEATO Y DAÑO"), ("GRAL. ALVEAR", "ROBO CALIFICADO"), ("TANDIL", "ABIGEATO AGRAVADO / HURTO")] * 4)]
LIB = lambda l: P.xlsx({"Hoja1": [[f"HECHOS DELICTIVOS AÑO {an}"], [], ["FECHA", "CPR", "CARATULACIÒN", "UFI", "JUZGADO", "IMP / DET", "COMETIDO", "ESCLARECIDO", "NO OTORGADO", "SECUESTROS", "DETENIDOS"], *l]})
M.append(P.mail(17, '"OPERACIONES" <oper@ejemplo.test>', f"HECHOS DELICTIVOS DEL AÑO {an}", D(300), [("HECHOS.xlsx", LIB(L))])); M.append(P.mail(18, de("Azul"), "HECHOS DELICTIVOS azul", D(200), [("HECHOS AZUL.xlsx", LIB(L[:6]))]))
def revisa(l, donde):
    v = {(h["cpr"], h["nro"]): h for h in l}; s = lambda c, n: ((v.get((c, n)) or {}).get("superior") or "||").split("|"); q = lambda c, n: (v.get((c, n)) or {}).get("sustraidos", "")
    ok("ningún parte se cuenta dos veces, " + donde, sorted(v) == sorted([("Azul", 1), ("Tandil", 2), ("Rauch", 3), ("Laprida", 4), ("Tapalqué", 5), ("Olavarría", 6), ("Azul", 20), ("Azul", 21)]) and len(l) == 8, sorted(v))
    ok("con los dos números en el documento, " + donde, s("Azul", 1)[1] == "701" and "6 novillos" in q("Azul", 1), v.get(("Azul", 1))); ok("el mismo archivo reenviado, " + donde, s("Tandil", 2)[1] == "2")
    ok("con otro número y nada más, " + donde, s("Rauch", 3)[1] == "703" and "7 vaquillonas" in q("Rauch", 3)); ok("el que solo está enviado, " + donde, s("Laprida", 4)[1] == "704" and "8 toros" in q("Laprida", 4))
    ok("lo devuelto a un CPR no es definitivo, " + donde, not s("Tapalqué", 5)[0] and "4 novillos" in q("Tapalqué", 5)); ok("la corrección posterior del CPR no pisa, y avisa, " + donde, "9 lechones" in q("Olavarría", 6) and any("después de la enviada" in a for a in v[("Olavarría", 6)]["avisos"]), v.get(("Olavarría", 6)))
    ok("dos hechos del mismo día: se une con el que corresponde, " + donde, not s("Azul", 20)[0] and s("Azul", 21)[1] == "707" and "10 potros" in q("Azul", 21))
    ok("no quedan avisos de más, " + donde, not any("no coincide" in a or "Llegó otra" in a or "ya usó" in a for h in l for a in h["avisos"]), [h["avisos"] for h in l])
G = subprocess.Popen(["node", str(R / "pruebas/google_falso.js"), "9402", "coordinacion@ejemplo.test"]); servir_movil.abrir(8221); DPC = tempfile.mkdtemp()
pc = subprocess.Popen([sys.executable, "app.py"], cwd=R / "pc", env={**os.environ, "PARTES_DATOS": DPC, "PARTES_PRUEBA_LECTOR": A + "/exec"}, stdout=subprocess.DEVNULL)
U = "http://127.0.0.1:8020"; op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def api(ruta, metodo="GET", d=None):
    try:
        with op.open(urllib.request.Request(U + "/api/" + ruta, None if d is None else json.dumps(d).encode(), {"X-Partes": "1", "Content-Type": "application/json"}, method=metodo), timeout=60) as r: return json.load(r)
    except urllib.error.HTTPError as e: return json.load(e)
def pantalla(g, donde):
    E = []; g.on("pageerror", lambda e: E.append(str(e)[:300]))
    r = g.evaluate("""async()=>{await leerDocs(true);await traerDocs();const x=[...DOCS.values()].filter(d=>d.t==='HD');return x.map(d=>[d.anio,d.f.length,d.mal,JSON.stringify(d).includes('INVENTADO'),[...new Set(d.f.map(f=>f[1]))].sort().join(),d.f.filter(f=>f[3]).length,contar(d.f,f=>f[2]).map(k=>k.join(' ')).join()])}""")
    ok("lista del año anterior: la completa, sin nombres, " + donde, r == [[an, 24, 0, False, "Alvear,Azul,Bolívar,Juárez,Lamadrid,Tandil", 6, "Abigeato 12,Robo 8,Hurto 4"]], r)
    g.evaluate("S.dat.v='cmp';S.dat.t='ant';ir('datos')"); g.wait_for_selector("text=Cómo leerlo"); time.sleep(.4); t = g.inner_text("#cmpg"); ok("comparación, " + donde, str(an) in t and "Por mes" in t and "undefined" not in t and "NaN" not in t and g.evaluate("document.documentElement.scrollWidth<=innerWidth"), t[:400])
    x = g.evaluate("(()=>{const D=datosA();return [D.V.length,D.B.length,D.ini.slice(5),D.fin.slice(5),D.V.every(f=>f[0].slice(5)>=D.ini.slice(5)&&f[0].slice(5)<=D.fin.slice(5))]})()"); ok("mismos días en los dos años, " + donde, x[4] and (x[1] > 0 or x[3] < '02-15'), x); g.screenshot(path=SAL / f"anterior_{donde}.png", full_page=True)
    b = g.evaluate("bloquesDe($('#cmpg')).filter(b=>b[0]==='graf').length"); ok("el PDF lleva los gráficos, " + donde, b >= 4, b)
    g.evaluate("verEnviados()"); time.sleep(.4); t = g.inner_text("dialog"); ok("lista de enviados, " + donde, "6 partes unidos" in t and "701" in t and "undefined" not in t, t[:400]); g.screenshot(path=SAL / f"enviados_{donde}.png")
    g.evaluate("ficha(S.hechos.find(h=>h.cpr==='Azul'&&h.nro===1).id)"); g.wait_for_selector("text=Los datos son los de esa versión"); t = g.inner_text("dialog"); ok("ficha del parte, " + donde, "N.º 701/" in t and "Enviado a la Superintendencia: PU 701 FINAL.docx" in t, t[:500])
    r = g.evaluate("buscarTodo('701').then(r=>r.map(x=>x[1].length))"); ok("se encuentra por el número enviado, " + donde, sum(r) >= 1, r); ok("sin errores, " + donde, not E, E)
try:
    assert hasta(lambda: "instalado" in api("estado")) and hasta(lambda: gf("/cuenta")); gf("/mails", json.dumps(M)); api("instalar", "POST", dict(usuario="prueba", nombre="Prueba", clave="12345678")); cod = api("lector/codigo", "POST", {}); gf("/codigo", cod["codigo"])
    api("config/lector", "PUT", dict(url=A + "/exec", desde=D(350).date().isoformat(), minutos=5, activo=True)); hasta(lambda: api("config").get("correo", {}).get("definitivos") or sum(bool(h.get("superior")) for h in api("hechos")) == 6 and not api("estado").get("carga")); time.sleep(1); revisa(api("hechos"), "PC")
    tarde = P.mail(30, de("Laprida"), "P.U. 4 abigeato", D(1), [("PU 4.docx", parte("Laprida", 4, D(40), 4))]); gf("/mas", json.dumps([tarde])); api("correo/leer", "POST", {}); l = [h for h in api("hechos") if h["cpr"] == "Laprida"]; ok("la del CPR que llega después no suma otro, PC", len(l) == 1 and "8 toros" in l[0]["sustraidos"], l); n0 = len(api("hechos")); api("correo/leer", "POST", {}); ok("leer de nuevo no cambia nada", len(api("hechos")) == n0 == 8)
    pu2 = api("celular", "POST", dict(nombre="Jefe inventado"))["codigo"]
    with sync_playwright() as p:
        n = p.chromium.launch(); g = n.new_context(viewport=dict(width=1280, height=900)).new_page(); g.goto(U); g.fill("[name=usuario]", "prueba"); g.fill("[name=clave]", "12345678"); g.click("form .btn.p"); g.wait_for_selector("#marco"); time.sleep(1); pantalla(g, "PC")
        gf("/mails", json.dumps(M)); c = n.new_context(viewport=dict(width=390, height=844)); c.add_init_script("window.__prueba=true"); m = c.new_page(); m.goto("http://127.0.0.1:8221/"); m.wait_for_selector("text=Escanear el código"); m.click("text=Pegar el código"); m.fill("[name=codigo]", pu2); m.click("form .btn.p"); m.wait_for_selector("#marco", timeout=30000)
        hasta(lambda: m.evaluate("SIN.estado") == "listo", 60); time.sleep(1); revisa(m.evaluate("HECHOS"), "celular"); m.evaluate("refrescar(true)"); time.sleep(.5); pantalla(m, "celular")
        gf("/mas", json.dumps([tarde])); m.evaluate("sincronizar()"); l = m.evaluate("HECHOS.filter(h=>h.cpr==='Laprida').map(h=>[h.nro,h.sustraidos])"); ok("la del CPR que llega después no suma otro, celular", len(l) == 1 and "8 toros" in l[0][1], l)
finally:
    pc.kill(); G.kill()
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
