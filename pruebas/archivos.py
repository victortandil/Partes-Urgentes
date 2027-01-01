"""Abrir las planillas y los archivos de las listas con la aplicación del equipo, en la PC y en el celular. Todo inventado."""
import http.cookiejar, json, os, sqlite3, subprocess, sys, tempfile, time, urllib.request
from datetime import timedelta
from pathlib import Path
os.environ["PARTES_PERFIL"] = "coordinacion"
from playwright.sync_api import sync_playwright
import partes_inventados as P, servir_movil
R = Path(__file__).resolve().parent.parent
SAL = R / "salida"; SAL.mkdir(exist_ok=True); MAL = []; A = "http://127.0.0.1:9402"; U = "http://127.0.0.1:8020"; DPC = tempfile.mkdtemp()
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
rp = P.xlsx({"Hoja1": [["0RD", "TIPO", "DESTINO", "PARTIDO", "JERARQUIA", "LEG.", "APELLIDO Y NOMBRES", "FUNCION", "SIT REVISTA", "REG. SCIO.", "HORARIO", "TELEFONO"], *[[k, "CDO", "CDO PREV RURAL " + c, c, "OF. SUBINSPECTOR", 900100 + k, f"INVENTADO {k}", "JEFE", "ACTIVO", "", "", ""] for k, c in enumerate(("AZUL", "TANDIL", "BOLIVAR"), 1)]]})
f0 = D(3); pu = P.docx(["Comando de Prevención Rural Azul", f"P.U. N°: 9/{f0.year}", "Extracto: ABIGEATO", f"Fecha y hora del hecho: {f0:%d/%m/%Y} 10:00 hs", "Lugar del hecho: Campo Ficticio", "Localidad: Azul", "Partido: Azul", "Cuartel: 1", "Coordenadas: -36.801111, -59.902222", "RESEÑA DEL HECHO: Faltan dos novillos inventados."])
M = [{**P.mail(1, "coordinacion@ejemplo.test", "PLANILLA ENVIADA", D(4), [("ANEXO RP2100 DIC.xlsx", rp)]), "env": True}, P.mail(2, '"CPR Azul" <cprazul@ejemplo.test>', "P.U. 9", D(2), [("PU 9.docx", pu)]), P.mail(3, '"CPR Azul" <cprazul@ejemplo.test>', "P.U. 10", D(2), [("P.U. 10.pdf", b"%PDF-1.4 inventado")])]
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def api(ruta, metodo="GET", d=None):
    try:
        with op.open(urllib.request.Request(U + "/api/" + ruta, None if d is None else json.dumps(d).encode(), {"X-Partes": "1", "Content-Type": "application/json"}, method=metodo), timeout=60) as r: return json.load(r)
    except urllib.error.HTTPError as e: return json.load(e)
def pantalla(g, donde):
    E = []; g.on("pageerror", lambda e: E.append(str(e)[:300])); g.evaluate("refrescar(true)"); time.sleep(1.5)
    g.evaluate("window.__ab=[];window.__real=abrirArchivo;abrirArchivo=async(b,n)=>{window.__ab.push([n,b.type,b.size])};0"); ab = lambda: g.evaluate("window.__ab.splice(0)")
    g.evaluate("S.rec.v='resumen';S.rec.c='';ir('recursos')"); g.wait_for_selector("button.rfila:has-text('ANEXO RP2100 DIC.xlsx')"); hasta(lambda: "Salió de esta casilla" in g.inner_text("button.rfila:has-text('ANEXO RP2100')") or g.evaluate("traerOri().then(()=>verRecursos(false))") and False, 8); t = g.inner_text("button.rfila:has-text('ANEXO RP2100')"); ok("no queda un remitente vacío, " + donde, "Lo mandó ." not in t and "Abrir" in t, t)
    g.locator("button.rfila:has-text('ANEXO RP2100')").scroll_into_view_if_needed(); g.screenshot(path=SAL / f"archivos_{donde}.png"); g.click("button.rfila:has-text('ANEXO RP2100')"); r = hasta(ab, 15); ok("la planilla se abre entera, " + donde, r == [["ANEXO RP2100 DIC.xlsx", XL, len(rp)]], r)
    g.evaluate("ficha(S.hechos[0].id)"); g.wait_for_selector("dialog button:has-text('PU 9.docx')"); g.click("dialog button:has-text('PU 9.docx')"); r = hasta(ab, 15); ok("el parte original, " + donde, r and r[0][0] == "PU 9.docx" and "wordprocessingml" in r[0][1] and r[0][2] == len(pu), r); g.evaluate("$('dialog').close()")
    g.evaluate("ir('revisar')"); g.wait_for_selector(".vin.arch:has-text('P.U. 10.pdf')"); g.click(".vin.arch:has-text('P.U. 10.pdf')"); r = hasta(ab, 15); ok("el PDF que no se pudo leer, " + donde, r and r[0][:2] == ["P.U. 10.pdf", "application/pdf"], r)
    r = g.evaluate("abrirDe('NO EXISTE.xlsx','2026-01-01').then(()=>'',e=>e.message)"); ok("si no está lo dice, " + donde, "no está" in r, r); ok("sin errores, " + donde, not E, E); g.evaluate("abrirArchivo=window.__real;0")
XL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
def pc_(): return subprocess.Popen([sys.executable, "app.py"], cwd=R / "pc", env={**os.environ, "PARTES_DATOS": DPC, "PARTES_PRUEBA_ABRIR": "1", "PARTES_PRUEBA_LECTOR": A + "/exec"}, stdout=subprocess.DEVNULL)
G = subprocess.Popen(["node", str(R / "pruebas/google_falso.js"), "9402", "coordinacion@ejemplo.test"]); pc = pc_(); servir_movil.abrir(8224)
try:
    assert hasta(lambda: "instalado" in api("estado")) and hasta(lambda: gf("/cuenta")); gf("/mails", json.dumps(M)); api("instalar", "POST", dict(usuario="prueba", nombre="Prueba", clave="12345678")); cod = api("lector/codigo", "POST", {}); gf("/codigo", cod["codigo"]); time.sleep(3)
    api("config/lector", "PUT", dict(url=A + "/exec", desde=D(100).date().isoformat(), minutos=5, activo=True)); hasta(lambda: len(api("hechos")) == 1 and api("recursos")["libros"]); time.sleep(1); qr = api("celular", "POST", dict(nombre="Jefe inventado"))["codigo"]
    with sync_playwright() as p:
        n = p.chromium.launch(); c = n.new_context(viewport=dict(width=390, height=844)); c.add_init_script("window.__prueba=true"); m = c.new_page(); m.goto("http://127.0.0.1:8224/"); m.wait_for_selector("text=Escanear el código"); m.click("text=Pegar el código"); m.fill("[name=codigo]", qr); m.click("form .btn.p"); m.wait_for_selector("#marco", timeout=30000)
        hasta(lambda: m.evaluate("SIN.estado") == "listo" and m.evaluate("HECHOS.length") == 1, 60); pantalla(m, "celular")
        g = n.new_context(viewport=dict(width=1280, height=900)).new_page(); g.goto(U); g.fill("[name=usuario]", "prueba"); g.fill("[name=clave]", "12345678"); g.click("form .btn.p"); g.wait_for_selector("#marco"); time.sleep(1); pantalla(g, "PC")
        ok("la PC sabe que puede abrirlo", api("estado")["abre"] is True); g.evaluate("traerRecursos().then(R=>abrirDe('ANEXO RP2100 DIC.xlsx',R.entregas[0].recibido))"); l = list(Path(DPC).rglob("abiertos/*/*")); ok("Windows recibe el archivo con su nombre", len(l) == 1 and l[0].name == "ANEXO RP2100 DIC.xlsx" and l[0].read_bytes() == rp, l)
        for x in ("virus.exe", "macro.xlsm", "a.xlsx.bat", ".docx", "..\\..\\x.cmd"): ok("no abre " + x, api("abrir", "POST", dict(nombre=x, b64="aG9sYQ=="))["abierto"] is False)
        r = api("abrir", "POST", dict(nombre="../../fuera.pdf", b64="aG9sYQ==")); ok("no escribe fuera de su carpeta", r["abierto"] and not list(Path(DPC).parent.glob("fuera.pdf")) and len(list(Path(DPC).rglob("abiertos/*/*"))) == 2)
finally:
    pc.kill(); G.kill()
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
