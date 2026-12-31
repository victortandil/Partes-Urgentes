"""La app de la Coordinación: once CPR y varias casillas, en PC y en celular. Todo inventado."""
import base64, http.cookiejar, json, os, subprocess, sys, tempfile, time, unicodedata, urllib.request
from datetime import timedelta
from pathlib import Path
os.environ["PARTES_PERFIL"] = "coordinacion"
from playwright.sync_api import sync_playwright
import partes_inventados as P, servir_movil
R = Path(__file__).resolve().parent.parent; SAL = R / "salida"; SAL.mkdir(exist_ok=True); MAL = []; A, B = "http://127.0.0.1:9401", "http://127.0.0.1:9402"
def ok(n, c, d=""): print("OK " if c else "MAL", n, d, flush=True); c or MAL.append(n)
def hasta(f, s=40):
    t = time.time()
    while time.time() - t < s:
        try:
            if r := f(): return r
        except Exception: pass
        time.sleep(.4)
def gf(u, ruta, b=""): return json.load(urllib.request.urlopen(urllib.request.Request(u + ruta, b.encode())))
C11 = ["Azul", "Tandil", "Benito Juárez", "Rauch", "Las Flores", "Olavarría", "Bolívar", "Laprida", "General La Madrid", "Tapalqué", "General Alvear"]
CORTO = ["Azul", "Tandil", "Juárez", "Rauch", "Las Flores", "Olavarría", "Bolívar", "Laprida", "Lamadrid", "Tapalqué", "Alvear"]
llano = lambda s: "".join(c for c in unicodedata.normalize("NFD", s.lower()) if c.isalpha())
de = lambda c: '"LAPRIDA OPERACIONES" <c.r.p.lapridainventada@ejemplo.test>' if c == "Laprida" else f'"CPR {c}" <cpr{llano(c)}@ejemplo.test>'; D = lambda n: P.HOY - timedelta(days=n)
def armar():
    a, b = [], []
    for i in range(33):
        c = C11[i % 11]; a.append({**P.mail(3000 + i, de(c), f"P.U. {i + 1} abigeato", D(i * 3 + 1), [(f"PU {i + 1}.docx", P.parte(c, i + 1, D(i * 3 + 1), i + 1))]), "mid": f"op{i}"})
    b += [{**m, "id": f"{0x19b000000000 + k:016x}"} for k, m in enumerate(a[:11])]  # los mismos mails, en la otra oficina
    b.append(P.mail(3500, '"SCZSR TANDIL" <sczsr@ejemplo.test>', "Reenvio P.U. 12", D(30), [("PU 12.docx", base64.b64decode(a[11]["adj"][0]["b64"]))]))  # el mismo archivo, reenviado
    b.append(P.mail(3501, '"OPERACIONES" <operaciones@ejemplo.test>', "P.U. interno", D(2), [("PU 13.docx", base64.b64decode(a[12]["adj"][0]["b64"]))]))  # de la propia Coordinación
    for i in range(6): c = C11[5 + i]; b.append(P.mail(3600 + i, de(c), f"P.U. {90 + i} hurto", D(i + 2), [(f"PU {90 + i}.docx", P.parte(c, 90 + i, D(i + 2), 90 + i))]))
    b.append(P.mail(3700, '"SCZSR OLAVARRIA" <subolavarria@ejemplo.test>', "CONTROL DIARIO AVL", D(1), [("AVL.docx", P.planilla("Laprida", D(1), [("93001", "SARGENTO LEG. 930.001 LEJANA FALSA"), ("93002", "RADIADO")]))]))
    b.append(P.mail(3701, de("Laprida"), "CONTROL DIARIO", D(2), [("CHOFERES.docx", P.planilla("Laprida", D(2), [("93001", "SARGENTO LEG. 930.001 LEJANA FALSA"), ("93002", "RADIADO")]))]))  # hay casillas escritas CRP en vez de CPR
    rp = P.xlsx({"Hoja1": [["0RD", "TIPO", "DESTINO", "PARTIDO", "JERARQUIA", "LEG.", "APELLIDO Y NOMBRES", "FUNCION", "SIT REVISTA", "REG. SCIO.", "HORARIO", "TELEFONO"], *[[k, "CDO", "CDO PREV RURAL " + c.upper(), c.upper(), "SARGENTO", 930001 + k, "INVENTO " + "ABCDEFGHIJK"[k] * 5, "OFICIAL DE SERVICIO", "ACTIVO", "48 HS", "DISCONTINUO", ""] for k, c in enumerate(C11)]]})
    b.append(P.mail(3800, '"SCZSR OLAVARRIA" <subolavarria@ejemplo.test>', "CUMPLIMIENTO QUINCENAL PERSONAL", D(3), [("ANEXO RP2100.xlsx", rp)])); return a, b
G = [subprocess.Popen(["node", str(R / "pruebas/google_falso.js"), p, c]) for p, c in (("9401", "operaciones@ejemplo.test"), ("9402", "personal@ejemplo.test"))]; servir_movil.abrir(8201)
DPC = tempfile.mkdtemp()
pc = subprocess.Popen([sys.executable, "app.py"], cwd=R / "pc", env={**os.environ, "PARTES_DATOS": DPC, "PARTES_PRUEBA_LECTOR": A + "/exec"}, stdout=subprocess.DEVNULL)
U = "http://127.0.0.1:8020"; op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def api(ruta, metodo="GET", d=None):
    try:
        with op.open(urllib.request.Request(U + "/api/" + ruta, None if d is None else json.dumps(d).encode(), {"X-Partes": "1", "Content-Type": "application/json"}, method=metodo), timeout=60) as r: return json.load(r)
    except urllib.error.HTTPError as e: return json.load(e)
def cuentas(l): r = {}; [r.__setitem__(h["cpr"], r.get(h["cpr"], 0) + 1) for h in l]; return r
ESPERA = {c: 3 + (k >= 5) for k, c in enumerate(CORTO)}
try:
    assert hasta(lambda: "instalado" in api("estado")) and hasta(lambda: gf(B, "/cuenta")); a, b = armar(); gf(A, "/mails", json.dumps(a)); gf(B, "/mails", json.dumps(b))
    api("instalar", "POST", dict(usuario="prueba", nombre="Prueba", clave="12345678")); ok("once CPR", api("estado")["cprs"] == CORTO)
    cod = api("lector/codigo", "POST", {}); [gf(u, "/codigo", cod["codigo"]) for u in (A, B)]
    ok("no se suma otra sin la principal", "principal" in api("casillas", "POST", dict(url=B + "/exec")).get("error", "")); r = api("config/lector", "PUT", dict(url=A + "/exec", desde=(P.HOY - timedelta(days=350)).date().isoformat(), minutos=5, activo=True)); ok("casilla principal", r.get("casilla") == "operaciones@ejemplo.test", r)
    ok("lee la principal", hasta(lambda: len(api("hechos")) == 33), len(api("hechos"))); time.sleep(1)
    r = api("casillas", "POST", dict(url=B + "/exec", oficina="Personal")); ok("pide confirmar", r == {"casilla": "personal@ejemplo.test"}, r); r = api("casillas", "POST", dict(url=B + "/exec", oficina="Personal", confirmar=True)); ok("segunda casilla", r.get("ok"), r); ok("no se repite", "ya está" in api("casillas", "POST", dict(url=B + "/exec")).get("error", ""))
    ok("suma sin repetir, PC", hasta(lambda: cuentas(api("hechos")) == ESPERA), cuentas(api("hechos"))); hasta(lambda: api("config")["casillas"][0].get("ultima")); ok("planilla que mandó la sub coordinación", [x["cpr"] for x in api("planillas")] == ["Laprida", "Laprida"], [x["cpr"] for x in api("planillas")])
    r = api("lectura"); print(r); ok("resumen de la lectura, PC: la cuenta cierra", r["total"] == sum(x["n"] for x in r["casillas"]) and len(r["casillas"]) == 2 and r["cargados"] >= 36 and r["por"].get("rep", 0) > 0 and r["total"] == r["cargados"] + sum(r["por"].values()), r)
    def revisa(o, donde):
        ok("de qué casilla es cada parte, " + donde, len(o["cas"]) == 2 and len(o["h"]) >= 36 and all(o["l"][i]["g"] and o["l"][i]["d"] for v in o["h"].values() for i in v), [len(o["h"]), [x for x in o["l"] if not x["g"]][:3]])
        q = [{(":" in g) for g in x["g"]} for x in o["l"]]; ok("hay de una, de la otra y mails que están en las dos, " + donde, {False} in q and {True} in q and {False, True} in q, q)
    o1 = api("origenes"); revisa(o1, "PC"); import sqlite3; z = sqlite3.connect(Path(DPC) / "datos/partes.db", timeout=30); z.execute("DELETE FROM origen"); z.commit(); z.close(); hasta(lambda: "error" not in api("correo/leer", "POST", {})); revisa(api("origenes"), "PC, partes leídos con una versión anterior")
    r = api("lectura/antes", "POST", dict(t="")); ok("cuenta lo anterior al período, PC", r.get("n", -1) >= 0 and "pag" in r, r)
    gf(A, "/modo", "caido"); gf(B, "/mas", json.dumps([P.mail(3900, de("Tapalqué"), "P.U. 99 hurto", D(1), [("PU 99.docx", P.parte("Tapalqué", 99, D(1), 99))])])); r = api("correo/leer", "POST", {}); ok("una casilla caída no frena a la otra", len(api("hechos")) == 40 and "operaciones@" in " ".join(r.get("fallas", [])), r); gf(A, "/modo", ""); ESPERA["Tapalqué"] += 1
    r = api("mails", "POST", dict(q='"P.U."')); ids = {m["id"].partition(":")[0] for m in r["mails"] if ":" in m["id"]}; ok("busca en las dos, sin repetir", ids and any(":" not in m["id"] for m in r["mails"]) and len({(m["asunto"], m["de"]) for m in r["mails"]}) == len(r["mails"]), r)
    x = next(m for m in r["mails"] if ":" in m["id"]); ok("adjunto de la segunda", len(api("adjunto", "POST", dict(id=x["id"], n=0)).get("b64", "")) > 50)
    pu2 = api("celular", "POST", dict(nombre="Jefe inventado"))["codigo"]
    with sync_playwright() as p:
        n = p.chromium.launch(args=["--enable-unsafe-swiftshader"]); E = []
        def pag(url, w, h, ini=""):
            c = n.new_context(viewport=dict(width=w, height=h)); c.grant_permissions(["clipboard-read", "clipboard-write"], origin=url.rstrip("/")); ini and c.add_init_script(ini); g = c.new_page(); g.on("pageerror", lambda e: E.append(str(e)[:300])); g.on("console", lambda m: m.type == "error" and not any(k in m.text for k in ("ERR_", "Failed to load", "net::")) and E.append(m.text[:300])); g.goto(url); return g
        def recorrer(w, dn):
            r = w.evaluate("""(async()=>{await traerControl();return {pr:PROPIA,p:REC.personal.length,pc:new Set(REC.personal.map(x=>x.cpr)).size,m:cprMail('CPR OLAVARRIA <cprolavarriapersonal@x>'),n:cprMail('OPERACIONES CZSRO <czsrolavarria.operaciones@x>'),d:['CDO.PREV.RURAL GRAL. LA MADRID','C.P.R. ALVEAR','COORDINACION OLAVARRIA','CPR BOLIVAR','CPR TAPALQUE'].map(cprEn),po:CPRS_P.every(c=>POLI[c].length&&adentro(c,...BASES[c]))||CPRS_P.filter(c=>!adentro(c,...BASES[c])),dp:CPRS_P.every(c=>DATOS_P[c])}})()""")
            ok("reconoce las once dependencias, " + dn, r["pr"] == "Coordinación" and r["p"] == 11 and r["pc"] == 11 and r["m"] == "Olavarría" and r["n"] is None and r["d"] == ["Lamadrid", "Alvear", "Coordinación", "Bolívar", "Tapalqué"] and r["po"] is True and r["dp"], r)
            for v in w.evaluate("Object.keys(CABEZAS)") + ["inicio", "mapa", "prevencion"]:
                w.evaluate(f"S.f.per='todo';ir('{v}')"); time.sleep(.9); t = w.inner_text("#app"); ok(f"{v}, {dn}", len(t) > 60 and "undefined" not in t and "Sub Coordinación Zonal de Seguridad Rural Tandil" not in t and w.evaluate("document.documentElement.scrollWidth<=innerWidth"), t[:300] if "undefined" in t else "")
                if v in ("inicio", "ajustes", "localidades", "datos", "recursos"): w.screenshot(path=SAL / f"coord_{v}_{dn}.png")
            for v in w.evaluate("(()=>{ir('control');return 0})()") or ["ranking", "evol", "semana", "patrulla", "km", "salidas", "efectivos", "carga", "donde", "limites", "campos", "zonas", "destinos", "especiales", "vehi"]: w.evaluate(f"S.ctl.v='{v}';ir('control')"); time.sleep(.8); t = w.inner_text("#vista"); ok(f"control {v}, {dn}", len(t) > 30 and "undefined" not in t and "NaN" not in t, t[:200])
            for t in ("resu", "fren", "tpo", "hora", "veh", "trab"): w.evaluate(f"S.f.per='todo';S.dat.v='cmp';S.dat.c='D';S.dat.t='{t}';ir('datos')"); time.sleep(.6); x = w.inner_text("#cmpg"); ok(f"comparar {t}, {dn}", ("Alvear" in x or "no hay infracciones" in x) and "undefined" not in x and "NaN" not in x, x[:200])
            w.evaluate("S.dat.v='partes';S.dat.t='resu'")
            for c in CORTO: w.evaluate(f"S.loc.c='{c}';S.loc.v='resu';ir('localidades')"); time.sleep(.25); t = w.inner_text("#vista"); "undefined" in t and ok(f"localidad {c}, {dn}", False, t[:300])
            w.evaluate("S.ctl.v='alertas';ir('hechos')"); time.sleep(.5); w.evaluate("window.__g=guardarArchivo;window.__p=null;guardarArchivo=async(b,n)=>{const a=new Uint8Array(await b.arrayBuffer());let s='';for(const c of a)s+=String.fromCharCode(c);__p=btoa(s)};0"); w.click("#cabeza .cpdf"); hasta(lambda: w.evaluate("!!window.__p"), 20)
            f = SAL / f"coord_{dn}.pdf"; f.write_bytes(base64.b64decode(w.evaluate("__p"))); t = subprocess.run(["pdftotext", "-layout", str(f), "-"], capture_output=True, text=True).stdout; ok("PDF con el nombre de la Coordinación, " + dn, "Coordinación Zonal de Seguridad Rural Olavarría" in t and "Superintendencia de Seguridad Rural Cañuelas" in t and "SIPRE Coordinación" in t and "Sub Coordinación" not in t, t[:400]); w.evaluate("guardarArchivo=__g;ir('inicio')")
        w = pag(U + "/", 1280, 860); w.fill("[name=usuario]", "prueba"); w.fill("[name=clave]", "12345678"); w.screenshot(path=SAL / "coord_ingreso.png"); ok("portada", "Coordinación Zonal de Seguridad Rural Olavarría" in w.inner_text("#app") and "Coordinación" in w.title(), w.title()); w.keyboard.press("Enter"); w.wait_for_selector("#marco"); time.sleep(1.5); recorrer(w, "PC"); w.evaluate("ir('ajustes')"); ok("lista de casillas, PC", hasta(lambda: "personal@ejemplo.test" in w.inner_text("#vista") and "operaciones@ejemplo.test" in w.inner_text("#vista"), 8), w.inner_text("#vista")[:500])
        gf(A, "/modo", "sinordenes"); m = pag("http://127.0.0.1:8201/", 390, 844, "window.__prueba=true"); m.wait_for_selector("text=Escanear el código"); m.screenshot(path=SAL / "coord_cel_portada.png"); ok("portada del celular", "Coordinación Zonal de Seguridad Rural Olavarría" in m.inner_text("#app")); m.click("text=Pegar el código"); m.fill("[name=codigo]", pu2); m.click("form .btn.p"); m.wait_for_selector("#marco", timeout=30000)
        c = lambda: cuentas(m.evaluate("HECHOS.map(h=>({cpr:h.cpr}))")); ok("suma sin repetir, celular", hasta(lambda: c() == ESPERA and m.evaluate("SIN.estado") == "listo", 90), [c(), m.evaluate("[SIN,faltan(true).length,casillas()]")]); gf(A, "/modo", ""); revisa(m.evaluate("api('origenes')"), "celular")
        for g, z in ((w, "PC"), (m, "celular")):
            g.evaluate("traerOri().then(()=>{S.f.per='365';S.f.clase='D';ir('hechos')})"); time.sleep(1); t = g.inner_text("#vista"); ok("la casilla en la lista, " + z, "Casilla Personal" in t and "Casilla operaciones" in t and "@ejemplo.test" not in t, repr(t[:900])); g.screenshot(path=SAL / f"lista_{z}.png")
            g.evaluate("ficha(+Object.keys(ORI.h).find(k=>S.hechos.some(h=>h.id===+k)&&ORI.l[ORI.h[k][0]].g.length>1))"); time.sleep(1); t = g.inner_text("dialog"); ok("remitente, asunto y casillas en la ficha, " + z, "Lo mandó" in t and "Asunto: " in t and "Está en las casillas" in t and "Personal (personal@ejemplo.test)" in t, t[-1500:]); x = g.locator("dialog .origen a").first.get_attribute("href"); ok("enlace al mail en su cuenta, " + z, "authuser=" in x and ":" not in x.split("#all/")[1], x); g.locator("dialog .origen").first.scroll_into_view_if_needed(); g.screenshot(path=SAL / f"origen_{z}.png"); g.evaluate("$('dialog').close()")
        r = m.evaluate("api('lectura')"); print(r); ok("resumen de la lectura, celular: la cuenta cierra", r["total"] == sum(x["n"] for x in r["casillas"]) and r["cargados"] >= 36 and r["total"] == r["cargados"] + r["pend"] + sum(r["por"].values()), r); m.evaluate("verLectura()"); time.sleep(1); m.get_by_text("Contar los anteriores").click(); time.sleep(2); t = m.inner_text("dialog"); m.screenshot(path=SAL / "coord_lectura.png", full_page=True); ok("pantalla del resumen, celular", "anteriores al período" in t and "Quedaron afuera" in t, t); m.evaluate("$('dialog').close()"); ok("la segunda guarda aparte por dónde va", m.evaluate("casillas().every(b=>BD.mem.meta.get(mtDe(b,'ultima')))"))
        r = m.evaluate("(async()=>{const r=await api('mails','POST',{q:'\"P.U.\"'}),x=r.mails.find(m=>m.id.includes(':')),a=await api('adjunto','POST',{id:x.id,n:0});return [r.mails.length,new Set(r.mails.map(m=>m.asunto+m.de)).size,a.b64.length>50]})()"); ok("busca en las dos, celular", r[0] == r[1] and r[2], r); recorrer(m, "celular")
        m.evaluate("ir('ajustes')"); time.sleep(.5); m.click("text=Agregar otra casilla"); m.wait_for_selector("dialog >> text=Copiar appsscript.json"); m.fill("dialog [name=oficina]", "Repetida"); m.fill("dialog [name=url]", B + "/exec"); m.click("dialog >> text=Probar y agregar"); ok("no suma dos veces la misma, celular", hasta(lambda: "ya está conectada" in m.inner_text("dialog .err"), 10)); m.evaluate("$('dialog').close()")
        r = m.evaluate("(()=>{quitarCasilla(casillas()[1]);return [casillas().length,HECHOS.length]})()"); m.evaluate("traerCasillas(" + json.dumps(pu2) + ")"); ok("el código de la PC suma la casilla que falta sin borrar", r[0] == 1 and hasta(lambda: m.evaluate("[casillas().length,HECHOS.length]") == [2, r[1]] and m.evaluate("SIN.estado") == "listo", 60), m.evaluate("[casillas().length,HECHOS.length]")); ok("y no repite las que ya están", m.evaluate("traerCasillas(" + json.dumps(pu2) + ")") == 0)
        r = m.evaluate("(async()=>{const g=BD.mem.meta,k=[...g.keys()].filter(x=>/mes-/.test(x)),v=k.map(x=>[x,g.get(x)]);k.forEach(x=>g.delete(x));await contarTodo();const a=avanceCel(),q=[...BD.mem.mails].filter(([,x])=>x.listo&&!x.env&&!x.manual).length;v.forEach(([x,y])=>g.set(x,y));CUENTA=null;return [a,q,textoLee([a[0]/2,a[1],600]).t]})()"); ok("el celular cuenta los mails de todas las casillas", r[0] and r[0][0] == r[0][1] and r[0][1] > 40 and r[2].startswith("50 % de los mails. Faltan unos 10"), r)
        # quién entra: la PC y el celular, cada uno con sus casillas
        api("equipos", "PUT", dict(n="PC Operaciones")); api("equipos"); m.evaluate("api('equipos','PUT',{n:'Celular Inventado'})"); m.evaluate("equiposCel()"); r = api("equipos"); q = r["r"]; ok("los dos equipos, en las dos casillas", len(q) == 2 and all({e["n"] for e in x["l"]} == {"PC Operaciones", "Celular Inventado"} for x in q) and all(len(e["c"]) == 2 for x in q for e in x["l"]) and not r["viejos"], r)
        for z, nz in ((m, "celular"), (w, "PC")):
            z.evaluate("document.querySelector('dialog')&&document.querySelector('dialog').close();S.est.correo_listo;verEquipos()"); hasta(lambda: "Entró" in z.inner_text("dialog"), 15); t = z.inner_text("dialog"); ok("lista de equipos, " + nz, all(x in t for x in ("PC Operaciones", "Celular Inventado", "(este equipo)", "App abierta", "operaciones@ejemplo.test", "personal@ejemplo.test")) and "sin identificar" not in t and z.evaluate("document.querySelector('dialog').scrollWidth<=innerWidth"), t[:1500]); time.sleep(.6); z.screenshot(path=SAL / f"equipos_{nz}.png"); z.evaluate("document.querySelector('dialog').close()")
        gf(B, "/codigo", cod["codigo"].replace("if (p.eq) r.eq = equipos(p);", "").replace("version: 5", "version: 4")); r = api("equipos"); ok("avisa qué casilla tiene el lector viejo, sin fallar", r["viejos"] == ["personal@ejemplo.test"] and len(r["r"]) == 1, r); gf(B, "/codigo", cod["codigo"])
        urllib.request.urlopen(urllib.request.Request(A + "/exec", json.dumps(dict(k="otra", t="quien")).encode(), {"Content-Type": "text/plain"})); r = api("equipos")["r"][0]; ok("anota el intento con otra clave", r["mal"] > 0 and not r["sin"], r)
        cc = m.evaluate("(async()=>{const b=await armarCopia(true,false,'ABCD-EFGH-JKLM');return aB64(new Uint8Array(await b.arrayBuffer()))})()"); k = pag("http://127.0.0.1:8201/", 390, 844, "window.__prueba=true"); k.wait_for_selector("text=Escanear el código"); r = k.evaluate("async x=>{await abrirCopia(deB64(x),'ABCD-EFGH-JKLM');return [casillas().length,HECHOS.length]}", cc); ok("la copia lleva las dos casillas", r == [2, 40], r)
        # tipos de mail: lo que no se marca no se baja, y si después se marca, se recupera
        for z, nz in ((w, "PC"), (m, "celular")):
            z.evaluate("document.querySelector('dialog')&&document.querySelector('dialog').close();elegirTipos()"); time.sleep(.6); z.screenshot(path=SAL / f"tipos_{nz}.png"); z.evaluate("document.querySelector('dialog [data-k=par]').click();[...document.querySelectorAll('dialog button')].find(b=>b.textContent==='Guardar').click()"); hasta(lambda: not z.evaluate("!!document.querySelector('dialog[open]')"), 10)
        ok("queda elegido, en los dos", api("estado")["tipos_no"] == ["par"] and m.evaluate("[...noLee()]") == ["par"], api("estado").get("tipos_no"))
        gf(B, "/mas", json.dumps([P.mail(3950, de("Rauch"), "P.U. 98 hurto", D(1), [("PU 98.docx", P.parte("Rauch", 98, D(1), 98))])])); c0 = [len(api("hechos")), m.evaluate("HECHOS.length")]; hasta(lambda: "error" not in api("correo/leer", "POST", {})); m.evaluate("sincronizar()")
        ok("no se baja lo que no se eligió", [len(api("hechos")), m.evaluate("HECHOS.length")] == c0 and api("lectura")["por"].get("tipo") == 1 and m.evaluate("[...BD.mem.mails.values()].filter(x=>x.por==='tipo').length") == 1, [c0, len(api("hechos")), m.evaluate("HECHOS.length"), api("lectura")["por"]])
        ok("no deja sacar todos", "error" in api("config/tipos", "PUT", dict(no=["par", "avl", "per", "rad", "ord", "cop", "vad", "age", "pen", "otr"]))); r = api("config/tipos", "PUT", dict(no=[])); m.evaluate("api('config/tipos','PUT',{no:[]})"); ok("al volver a marcarlo se recupera", r.get("vuelven") == 1 and hasta(lambda: [len(api("hechos")), m.evaluate("HECHOS.length")] == [c0[0] + 1, c0[1] + 1], 60), [r, c0, len(api("hechos")), m.evaluate("HECHOS.length")])
        # la barra, desde el primer momento de una lectura larga
        r = m.evaluate("(()=>{const g=BD.mem.meta,k=[...g.keys()].filter(x=>/mes-/.test(x)).slice(0,5),v=k.map(x=>[x,g.get(x)]),t=g.get('cuentaT');k.forEach(x=>g.delete(x));g.delete('cuentaT');SIN.estado='leyendo';CUENTA={ids:new Set(),fin:false};SACADOS.clear();barra();const a=document.querySelector('#fred').innerText,b=!!document.querySelector('#fred .bcol');g.set('cuentaT',5000);barra();const c=document.querySelector('#fred').innerText;v.forEach(([x,y])=>g.set(x,y));g.set('cuentaT',t);CUENTA=null;SIN.estado='listo';barra();return [a,b,c]})()"); ok("la barra aparece antes de terminar de contar", "% de los meses" in r[0] and r[1] and "% de los mails" in r[2] and "Calculando" in r[2], r)
        ok("sin errores de JavaScript", not E, E[:5]); n.close()
finally:
    pc.kill(); [g.kill() for g in G]
print("TODO BIEN" if not MAL else "MAL:", MAL); sys.exit(bool(MAL))
