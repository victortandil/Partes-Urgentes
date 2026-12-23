"""Prueba completa sin teléfono: PC (demo) -> Firebase simulado -> app del celular -> PC."""
import base64, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
import firebase_falso, servir_movil
R = Path(__file__).resolve().parent.parent; FB = "http://127.0.0.1:9400"; SAL = Path(os.environ.get("SALIDA", R / "salida")); SAL.mkdir(exist_ok=True); MAL = []
def ok(n, c, d=""): print("OK " if c else "MAL", n, d, flush=True); c or MAL.append(n)
def hasta(f, s=30):
    t = time.time()
    while time.time() - t < s:
        try:
            if r := f(): return r
        except Exception as e: u = e
        time.sleep(.4)
    return None
firebase_falso.abrir(9400); servir_movil.abrir(8200); D = tempfile.mkdtemp()
pc = subprocess.Popen([sys.executable, "app.py", "--demo"], cwd=R / "pc", env={**os.environ, "PARTES_DATOS": D, "PARTES_PRUEBA_NUBE": FB})
CFG = f'const firebaseConfig = {{ apiKey: "AIza{"x" * 35}", databaseURL: "{FB}" }};'
FILTRO = lambda t: any(x in t for x in ("ERR_", "Failed to load resource", "net::"))
try:
    assert hasta(lambda: urllib.request.urlopen("http://127.0.0.1:8011/api/estado").status == 200)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--enable-unsafe-swiftshader"]); E = []
        def pag(url, w, h, nombre, ini=""):
            c = b.new_context(viewport=dict(width=w, height=h)); ini and c.add_init_script(ini); g = c.new_page()
            g.on("pageerror", lambda e: E.append(f"{nombre}: {e}")); g.on("console", lambda m: m.type == "error" and not FILTRO(m.text) and E.append(f"{nombre}: {m.text}")); g.goto(url); return g
        a = pag("http://127.0.0.1:8011", 1280, 860, "pc"); a.fill("[name=usuario]", "demo"); a.fill("[name=clave]", "demo1234"); a.click("form .btn.p"); a.wait_for_selector("#marco"); a.evaluate("ir('ajustes')")
        a.wait_for_selector("textarea[name=texto]"); a.fill("textarea[name=texto]", CFG)
        firebase_falso.ABIERTAS["si"] = True; a.click("text=Probar y conectar"); ok("rechaza reglas abiertas", hasta(lambda: "Reglas de Firebase dejan" in a.inner_text("#avisos"), 8)); firebase_falso.ABIERTAS["si"] = False; time.sleep(1)
        a.click("text=Probar y conectar"); a.wait_for_selector("text=Vincular un celular", timeout=15000); ok("conecta Firebase", True)
        ok("sube la copia", hasta(lambda: any("m" in x for x in firebase_falso.ARBOL["p"].values()), 20)); crudo = json.dumps(firebase_falso.ARBOL); ok("nada legible en Firebase", not re.search("FICTICI|Azul|Abigeato|PRODUCTOR|novillos", crudo), f"{len(crudo)//1024} KB")
        a.click("text=Vincular un celular"); a.fill("[name=nombre]", "Jefe de turno"); a.click("text=Mostrar el código"); a.wait_for_selector("canvas.qr"); cod = a.evaluate("document.querySelector('.codigo').textContent"); time.sleep(.3); a.screenshot(path=SAL / "pc_qr.png"); png = a.evaluate("document.querySelector('canvas.qr').toDataURL()"); a.evaluate("document.querySelector('dialog').close()")
        INI = "window.__prueba=true"
        # la cámara se simula con un video del código, para probar la lectura real del QR
        cam = "navigator.mediaDevices.getUserMedia=async()=>{const i=new Image();i.src=%s;await i.decode();const c=document.createElement('canvas');c.width=1280;c.height=960;const g=c.getContext('2d');setInterval(()=>{g.fillStyle='#8a8a80';g.fillRect(0,0,1280,960);g.save();g.translate(640,480);g.rotate(.07);g.drawImage(i,-300,-300,600,600);g.restore()},60);return c.captureStream(15)}" % json.dumps(png)
        m = pag("http://127.0.0.1:8200/", 390, 844, "cel", INI + ";" + cam); m.wait_for_selector("text=Escanear el código"); m.screenshot(path=SAL / "cel_vincular.png")
        m.click("text=Pegar el código"); m.fill("[name=codigo]", "PU1.xxxx"); m.click("form .btn.p"); ok("código malo", hasta(lambda: "no es de Partes" in m.inner_text(".err"), 5))
        m.click("text=Escanear el código"); ok("lee el QR con la cámara", hasta(lambda: m.query_selector("#marco"), 30)); time.sleep(1); m.screenshot(path=SAL / "cel_inicio.png")
        n = lambda g: g.evaluate("(async()=>(await api('hechos')).length)()"); np = n(a); ok("mismos hechos en la PC y el celular", n(m) == np, f"{n(m)} {np}")
        for x in ("ajustes", "mapa", "prevencion", "personas", "datos", "revisar", "hechos"): m.evaluate(f"ir('{x}')"); time.sleep(1.5); m.screenshot(path=SAL / f"cel_{x}.png")
        ok("sin desborde", m.evaluate("document.documentElement.scrollWidth<=innerWidth"))
        # corrección desde el celular
        i = m.evaluate("S.hechos.find(h=>h.estado==='revisar').id"); m.evaluate(f"api('hechos/{i}','PUT',{{lugar:'Campo corregido',lat:'-37.3',lon:'-59.1',confirmar:true}})"); time.sleep(.2)
        ok("se ve al instante", m.evaluate(f"M.hechos.find(h=>h.id==={i}).lugar") == "Campo corregido"); g = lambda: a.evaluate(f"(async()=>api('hechos/{i}'))()")
        ok("llega a la PC", hasta(lambda: g()["lugar"] == "Campo corregido" and g()["estado"] == "ok" and g()["lat"] == -37.3)); ok("la PC confirma", hasta(lambda: m.evaluate("M.cola.length") == 0))
        m.evaluate("api('hechos','POST',{cpr:'Tandil',tipo:'Hurto',fecha:'2026-12-20',nro:'9001',lugar:'Alta desde el celular',personas:[{rol:'Víctima',nombre:'PRODUCTOR FICTICIO 99',telefono:'0000'}]})")
        ok("alta desde el celular", hasta(lambda: n(a) == np + 1) and hasta(lambda: m.evaluate("M.cola.length===0&&M.hechos.some(h=>h.nro===9001&&h.id>0&&h.personas.length===1)")))
        m.evaluate("api('fichas','PUT',{clave:'90000001',datos:{telefono:'0249',campo:'X',nota:'',lat:null,lon:null}})"); ok("contacto", hasta(lambda: a.evaluate("(async()=>(await api('fichas'))['90000001'].telefono)()") == "0249"))
        # cambios que no se permiten
        m.evaluate("mandar('DELETE',`hechos/%d`,{})" % i); ok("no borra desde el celular", hasta(lambda: "Cambio no permitido" in m.inner_text("#avisos"), 20) and n(a) == np + 1)
        ok("quién lo hizo", a.evaluate("(async()=>(await api('config')).auditoria.some(x=>x.usuario==='celular: Jefe de turno'))()"))
        # la PC cambia algo
        a.evaluate(f"api('hechos/{i}','PUT',{{lugar:'Cambio de la PC'}})"); ok("lo de la PC llega al celular", hasta(lambda: m.evaluate(f"M.hechos.find(h=>h.id==={i}).lugar") == "Cambio de la PC"))
        # sin internet
        m.context.route("**/127.0.0.1:9400/**", lambda r: r.abort()); m.reload(); ok("abre sin internet", hasta(lambda: m.query_selector("#marco"), 15) and n(m) == np + 1); m.evaluate(f"api('hechos/{i}','PUT',{{lugar:'Sin internet'}})"); time.sleep(5); m.evaluate("ir('hechos')"); m.screenshot(path=SAL / "cel_sinred.png"); ok("avisa", "Sin internet" in m.inner_text("#fred") and "1 cambio" in m.inner_text("#fred"), m.inner_text("#fred"))
        m.reload(); time.sleep(2); ok("no pierde el cambio", m.evaluate("M.cola.length") == 1); m.context.unroute("**/127.0.0.1:9400/**"); ok("lo manda al volver", hasta(lambda: g()["lugar"] == "Sin internet")); ok("sin avisos al final", hasta(lambda: not m.query_selector("#fred"), 15))
        claro = m.evaluate("(async()=>JSON.stringify(await G.op('readonly',s=>s.getAll())))()"); ok("guardado cifrado en el teléfono", len(claro) > 5000 and not re.search("FICTICI|Azul|Hurto", claro))
        # celular perdido
        a.evaluate("api('nube/baja','POST',{})"); ok("celular dado de baja borra todo", hasta(lambda: "desvinculado" in m.inner_text("#app"), 20) and m.evaluate("(async()=>(await G.op('readonly',s=>s.getAll())).length)()") == 0 and m.evaluate("localStorage.getItem('s-vinculo')") is None); m.screenshot(path=SAL / "cel_baja.png")
        c2 = a.evaluate("(async()=>(await api('nube/codigo','POST',{nombre:'Jefe'})).codigo)()"); m.click("text=Pegar el código"); m.fill("[name=codigo]", c2); m.click("form .btn.p"); ok("vuelve a vincularse", c2 != cod and hasta(lambda: m.query_selector("#marco") and n(m) == np + 1, 30))
        a.evaluate("ir('ajustes')"); time.sleep(1.5); a.screenshot(path=SAL / "pc_celulares.png", full_page=True); a.set_viewport_size(dict(width=1280, height=2400)); time.sleep(.5); a.screenshot(path=SAL / "pc_ajustes.png")
        ok("sin errores de pantalla", not E, E[:5]); b.close()
finally:
    pc.kill(); shutil.rmtree(D, ignore_errors=True)
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
