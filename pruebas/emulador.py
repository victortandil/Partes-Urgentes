"""Prueba la app instalada en un Android emulado, con el lector de Google verdadero sobre un Gmail inventado."""
import json, re, subprocess, sys, time, traceback, urllib.request
from pathlib import Path
import websocket
R = Path(__file__).resolve().parent.parent; PKG = "com.victortandil.partesurgentes"; OUT = R / "salida"; OUT.mkdir(exist_ok=True); LOG, MAL = [], []; APK = str(R / "android/app/build/outputs/apk/debug/app-debug.apk")
def log(*a): s = " ".join(map(str, a)); print(s, flush=True); LOG.append(s)
def ok(n, c, d=""): log("OK " if c else "MAL", n, d); c or MAL.append(n)
def adb(*a, t=120): return subprocess.run(["adb", *a], capture_output=True, timeout=t).stdout
def sh(c, t=120): return adb("shell", c, t=t).decode(errors="replace")
def foto(n): (OUT / f"{n}.png").write_bytes(adb("exec-out", "screencap", "-p"))
def hasta(f, s=40):
    t = time.time()
    while time.time() - t < s:
        try:
            if r := f(): return r
        except Exception: pass
        time.sleep(1)
def propias():  # en el emulador también se ven las pantallas web de otras apps
    p = sh(f"pidof {PKG}").split(); return [x for x in re.findall(r"@(webview_devtools_remote_(?:\d+))", sh("cat /proc/net/unix")) if x.rsplit("_", 1)[1] in p]
class Web:
    def __init__(s):
        for i in range(130):
            if i in (30, 65, 100): log('no responde, se vuelve a abrir', sh('cat /proc/net/unix | grep webview_devtools')); foto(f'sinrespuesta{i}'); sh('input keyevent 224; input keyevent 82'); time.sleep(2); sh('input text 1234; input keyevent 66'); time.sleep(3); sh(f'am force-stop {PKG}; am start -n {PKG}/com.victortandil.partesurgentes.MainActivity'); pin()
            m = propias()
            for q in reversed(m):
                adb("forward", "tcp:9222", "localabstract:" + q)
                try:
                    t = [x for x in json.load(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=5)) if x["type"] == "page"]
                    if t: s.w = websocket.create_connection(t[0]["webSocketDebuggerUrl"], timeout=120, suppress_origin=True); s.n = 0; return
                except Exception as e: log("espera", e)
            time.sleep(2)
        raise SystemExit("no apareció la pantalla")
    def js(s, code):
        s.n += 1; s.w.send(json.dumps(dict(id=s.n, method="Runtime.evaluate", params=dict(expression="(async()=>{" + code + "})()", awaitPromise=True, returnByValue=True))))
        while True:
            r = json.loads(s.w.recv())
            if r.get("id") == s.n:
                q = r["result"]
                if "exceptionDetails" in q: raise RuntimeError(json.dumps(q["exceptionDetails"])[:900])
                return q["result"].get("value")
def pin(): time.sleep(4); sh("input text 1234"); time.sleep(1); sh("input keyevent 66"); time.sleep(3)
def abrir(): sh(f"am start -n {PKG}/com.victortandil.partesurgentes.MainActivity"); pin(); return Web()
def app():
    sys.path[:0] = [str(R / "pruebas"), str(R / "pc")]; import base64, casilla, partes_inventados as P
    G = subprocess.Popen(["node", str(R / "pruebas/google_falso.js"), "9400"]); gf = lambda ruta, b="": json.load(urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:9400" + ruta, b.encode())))
    try:
        k = casilla.clave_nueva(); hasta(lambda: gf("/codigo", casilla.codigo(k)["codigo"]) == {}); gf("/mails", json.dumps(P.casilla())); cod = "PU2." + base64.urlsafe_b64encode(json.dumps(dict(u="http://127.0.0.1:9400/exec", k=k, n="Jefe", c="casilla@ejemplo.test")).encode()).decode().rstrip("=")
        log(adb("install", "-r", APK, t=300)); sh(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS"); adb("reverse", "tcp:9400", "tcp:9400"); log(sh("dumpsys webviewupdate | grep -i 'current webview'").strip())
        sh(f"am start -n {PKG}/com.victortandil.partesurgentes.MainActivity"); time.sleep(5); ok("no abre sin el PIN", not propias())
        sh("input text 1234"); time.sleep(1); sh("input keyevent 66"); w = Web(); time.sleep(3); foto("a2_vincular"); ok("pide vincular", "Escanear el código" in w.js("return document.body.innerText")); w.js("await conectarAca()"); time.sleep(1); foto("a2_conectar"); ok("arma el código del lector en el teléfono", w.js("return /const HUELLA = '[0-9a-f]{64}'/.test((await codigoLector(guardado.leer('clavenueva'))).codigo)")); w.js("bienvenida('')")
        n = lambda: w.js("return HECHOS.length"); w.js(f"vincularCon({json.dumps(cod)}).catch(e=>console.error(e.message))"); ok("se vincula y lee la casilla solo", hasta(lambda: n() == 40 and w.js("return SIN.estado") == "listo", 120), w.js("return [HECHOS.length,SIN.estado,SIN.error]")); time.sleep(3); foto("a3_inicio")
        ok("deja lugar a la barra de estado", w.js("return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--st'))") > 10)
        ok("las planillas se abren en un hilo aparte", w.js("await Aparte.excel(new Uint8Array([1,2,3]));return Aparte.anda()") is True)
        w.js("ir('mapa')"); time.sleep(12); foto("a4_mapa"); log("mapas de internet cargados", w.js("return document.querySelectorAll('.leaflet-tile-loaded').length")); w.js("ir('prevencion')"); time.sleep(6); foto("a5_prevencion"); w.js("ir('personas')"); time.sleep(3); foto("a6_personas"); w.js("ficha(S.hechos[0].id)"); time.sleep(2); foto("a7_ficha")
        for k in ("24449", "11179", "23737", "14346", "8031", "10081", "8785", "11922", "13982", "D1050/09", "R503/2022", "R723/2025", "R806/2025"): log("ley", k, w.js("const a={'24449':'40','11179':'164','23737':'5','14346':'3','8031':'61','10081':'266','8785':'3','11922':'60','13982':'3','D1050/09':'196','R503/2022':'10','R723/2025':'5','R806/2025':'15'};try{const t=await textoLey('%s');return t.length+' '+Ley.articulo(t,a['%s']).slice(0,110)}catch(e){return e.message}" % (k, k)))
        for c in ("Tandil", "Azul", "Olavarría", "Rauch", "Laprida", "Bolívar", "Juárez", "Las Flores", "Lamadrid", "Tapalqué", "Alvear"):
            t0 = time.time(); r = w.js("try{const x=await Promise.race([Prensa.traer(" + json.dumps(c) + "),new Promise((a,b)=>setTimeout(()=>b(new Error('más de 60 s')),60000))]);return [x.l.length,x.mes.length,[...x.l,...x.mes].filter(n=>n.i).length,x.l.filter(n=>interesN(n," + json.dumps(c) + ").k).map(n=>n.t.slice(0,60)).slice(0,4)]}catch(e){return e.message}"); log("prensa", c, round(time.time() - t0), "s", r)
        log("fotos de noticias", w.js("const r={},tope=new Promise(a=>setTimeout(a,90000));await Promise.race([tope,Promise.all(['Tandil','Olavarría','Rauch','Laprida','Azul','Bolívar'].map(async c=>{try{const l=(await Prensa.traer(c)).l.slice(0,12),f=await Promise.all(l.map(n=>Prensa.foto(n).catch(()=>'')));r[c]=f.filter(Boolean).length+' de '+l.length+(l.length?' | sin foto: '+l.filter((n,i)=>!f[i]).map(n=>n.u.slice(8,48)).slice(0,4).join(' '):'')}catch(e){r[c]=e.message}}))]);return JSON.stringify(r)"))
        ok("el registro de errores recibe lo que anota Android", w.js("return Array.isArray(JSON.parse(N.sucesos()))&&Array.isArray(Registro.leer())")); ok("no baja nada de la red propia", w.js("return new Promise(si=>{const n=++WEBN;WEBS.set(n,b=>si(b===''));NP.foto(n,'https://192.168.1.1/a.png')})"))
        log("fuentes", w.js("const r=[];for(const u of [Prensa.url('policiales Tandil'),Prensa.url2('policiales Tandil')])try{const t=new TextDecoder().decode(Uint8Array.from(atob((await api('web','POST',{u})).b64),x=>x.charCodeAt(0)));r.push(t.length+' '+t.replace(/\\s+/g,' ').slice(0,260)+' ... items '+(t.match(/<item>/g)||[]).length)}catch(e){r.push(e.message)}return r.join(' ## ')"))
        sh("input keyevent 4"); [time.sleep(.5) for _ in range(16) if w.js("return !!document.querySelector('dialog')")]; ok("atrás cierra la ficha", w.js("return !document.querySelector('dialog')&&S.vista==='personas'")); esp = w.js("return PASOS.map(p=>p.vista).reverse()"); vio = []
        for e in esp: sh("input keyevent 4"); time.sleep(.6); [time.sleep(.5) for _ in range(16) if w.js("return S.vista") != e]; vio.append(w.js("return S.vista"))
        ok("atrás recorre las páginas de a una hasta el inicio", len(esp) > 0 and vio == esp and vio[-1] == "inicio", [esp, vio]); w.js("PASOS.length=0;ir('inicio')")
        i = w.js("return S.hechos[0].id"); w.js(f"await api('hechos/{i}','PUT',{{lugar:'Desde Android'}});await BD.cola")
        g = sh(f"run-as {PKG} cat shared_prefs/guardado.xml"); ok("clave guardada cifrada", "vinculo" in g and k not in g and "9400" not in g)
        w.js("NP.compartir('prueba.gpx','application/gpx+xml',btoa('hola'))"); time.sleep(4); foto("a8_compartir"); ok("abre el menú para guardar o enviar", re.search("resolver|chooser|intentresolver", sh("dumpsys activity activities | grep -i -E 'topResumedActivity|mResumedActivity|ResumedActivity'"), re.I)); sh("input keyevent 4"); time.sleep(1)
        w.js("const a=document.createElement('a');a.href=Sms.enlace('CPE AB123CD');document.body.append(a);setTimeout(()=>{a.click();a.remove()},300);return N.telefono()"); time.sleep(6); arriba = sh("dumpsys activity activities | grep -m1 -i resumedactivity"); sh("uiautomator dump /sdcard/v.xml"); v = sh("cat /sdcard/v.xml"); foto("a9_mensaje"); log("mensaje a ARCA", arriba, "texto a la vista:", "CPE AB123CD" in v, "destinatario:", "2347" in v)
        ok("la consulta de carta de porte abre la app de mensajes", "partesurgentes" not in arriba and "sipre" not in arriba.lower(), arriba)
        for _ in range(4):
            if "partesurgentes" in sh("dumpsys activity activities | grep -m1 -i resumedactivity"): break
            sh("input keyevent 4"); time.sleep(1.5)
        gf("/cuenta"); gf("/mas", json.dumps([P.mail(501, '"CPR Tandil" <cpr.tandil@ejemplo.test>', "P.U. 501", P.HOY, [("PU 501.docx", P.parte("Tandil", 501, P.HOY - P.timedelta(days=1), 501))])]))
        sh(f"am force-stop {PKG}"); w = abrir(); ok("al volver a abrir trae el parte nuevo solo", hasta(lambda: n() == 41, 60), n()); q = gf("/cuenta"); ok("sin volver a bajar todo", q["bajar"] == 1, q); ok("conserva la corrección", w.js(f"return HECHOS.find(h=>h.id==={i}).lugar") == "Desde Android"); w.js("ir('ajustes')"); time.sleep(2); foto("a9_ajustes")
        sh("svc wifi disable; svc data disable"); adb("reverse", "--remove-all"); time.sleep(2); sh(f"am force-stop {PKG}"); w = abrir(); ok("abre sin internet", hasta(lambda: n() == 41, 20) and hasta(lambda: w.js("return SIN.estado==='sinred'"), 90)); time.sleep(2); foto("b1_sinred"); sh("svc wifi enable; svc data enable"); adb("reverse", "tcp:9400", "tcp:9400")
        # en segundo plano: minimizada, cerrada desde recientes y salida definitiva
        serv = lambda: "isForeground=true" in sh(f"dumpsys activity services {PKG}"); nota = lambda: " ".join(re.findall(r"android\.(?:text|bigText)=\S+ \(([^)]*)", next((x for x in sh("dumpsys notification --noredact").split("mArchive")[0].split("NotificationRecord(")[1:] if "pkg=" + PKG in x and "channel=lectura" in x), ""))); arriba = lambda: PKG in sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'"); nuevo = lambda i: gf("/mas", json.dumps([P.mail(i, '"CPR Tandil" <cpr.tandil@ejemplo.test>', f"P.U. {i}", P.HOY, [(f"PU {i}.docx", P.parte("Tandil", i, P.HOY - P.timedelta(days=1), i))])]))
        w.js("ir('inicio');actualizarPartes().catch(()=>0)"); ok("servicio con notificación", hasta(lambda: serv() and "En espera" in nota(), 60), nota()); w.js("N.ponerMinutos(1)"); sh("input keyevent 4"); time.sleep(3); ok("atrás en el inicio minimiza y sigue en memoria", not arriba() and serv() and sh(f"pidof {PKG}").strip())
        nuevo(502); ok("lee minimizada", hasta(lambda: n() == 42, 150), n()); ok("la notificación avisa", hasta(lambda: "1 parte nuevo" in nota(), 20), nota()); sh("cmd statusbar expand-notifications"); time.sleep(3); foto("b3_notificacion"); sh("cmd statusbar collapse"); time.sleep(1)
        t = re.search(r"taskId=(\d+): " + re.escape(PKG), sh("am stack list")); log("tarea", t and t[1]); sh(f"am stack remove {t[1]}"); time.sleep(6); ok("cerrada desde recientes, sigue el servicio", serv() and not arriba()); w = Web(); nuevo(503); ok("lee sin pantalla", hasta(lambda: n() == 43, 150), n()); w = abrir(); ok("al abrir está todo", hasta(lambda: n() == 43, 40), n()); foto("b4_reabierta")
        w.js("setTimeout(()=>NP.salir(),200)"); ok("salir corta todo", hasta(lambda: not serv() and not nota() and not arriba(), 20), nota()); time.sleep(75); ok("no vuelve sola", not serv()); w = abrir(); ok("al abrir vuelve a leer", hasta(lambda: serv() and n() == 43, 60)); w.js("ir('ajustes')"); time.sleep(1); foto("b5_segundoplano")
        w.js("N.alerta('Alerta de control','CPR Inventado: prueba de aviso')"); time.sleep(3); x = sh("dumpsys notification --noredact"); ok("aviso de alerta grave", "channel=alertas" in x and "prueba de aviso" in x); sh("cmd statusbar expand-notifications"); time.sleep(3); foto("b8_alerta"); sh("cmd statusbar collapse"); time.sleep(1)
        # parte grave: suena como alarma, se repite sola y se calla al verlo
        gp = lambda: w.js("return N.puPend()"); w.js("N.pu('4242','PARTE GRAVE: prueba','CPR Inventado, PU 1',true);N.pu('4343','Nuevo delito: prueba','CPR Inventado, PU 2',false)"); time.sleep(3); x = sh("dumpsys notification --noredact"); ok("aviso de parte grave y de delito", "channel=graves" in x and "channel=delitos" in x and "PARTE GRAVE" in x); sh("cmd statusbar expand-notifications"); time.sleep(3); foto("c3_grave"); sh("cmd statusbar collapse")
        ok("el grave se repite solo", hasta(lambda: '"n":3' in gp(), 90), gp()); ok("queda programado", any(PKG in x and "repetir" in x for x in re.split(r"\n\s*(?=(?:RTC|ELAPSED)[A-Z_]* #)", sh("dumpsys alarm"))), [x.strip()[:200] for x in sh("dumpsys alarm").splitlines() if "repetir" in x or "AvisoPU" in x][:4]); w.js("N.puVisto('4242')"); time.sleep(2); x = sh("dumpsys notification --noredact").split("mArchive")[0]; ok("al verlo se calla", gp() == "[]" and "tag=pu4242" not in x, gp())
        hid = w.js("return HECHOS[0].id"); w.js(f"N.pu('{hid}','PARTE GRAVE: prueba','CPR Inventado, PU 1',true)"); time.sleep(2); sh("input keyevent 3"); time.sleep(1); sh(f"am start -n {PKG}/com.victortandil.partesurgentes.MainActivity --es ir pu:{hid}"); ok("tocar el aviso abre el parte y lo cancela", hasta(lambda: gp() == "[]" and w.js("return !!document.querySelector('dialog')"), 30), gp()); time.sleep(1); foto("c4_parte"); w.js("document.querySelectorAll('dialog').forEach(d=>d.close())"); w.js("ir('ajustes')"); time.sleep(2); w.js("[...document.querySelectorAll('h2')].find(x=>x.textContent==='Avisos de partes urgentes').scrollIntoView()"); time.sleep(1); foto("c5_avisos")
        sh(f"am start -n {PKG}/com.victortandil.partesurgentes.MainActivity --es ir control"); ok("el aviso abre Control", hasta(lambda: w.js("return S.vista") == "control", 20)); time.sleep(3); foto("b9_control"); w.js("ir('inicio')")
        w.js("compartirApp()"); time.sleep(2); foto("b6_compartir"); w.js("document.querySelector('dialog').close()"); h = w.js("await ficha(HECHOS.find(h=>h.nro===501).id);const b=document.querySelector('dialog h3 + p button');return b&&b.textContent"); ok("el original se ofrece como botón", h, h)
        w.js("location.href='/api/hechos/1'"); time.sleep(2); ok("ningún enlace saca de la app", w.js("return location.pathname==='/index.html'&&!!document.querySelector('#marco')")); w.js("document.querySelector('dialog')?.close()")
        # copia: se arma, se borra todo y se vuelve a abrir tocando el archivo
        b = w.js("return aB64(new Uint8Array(await (await armarCopia(true)).arrayBuffer()))"); (OUT / "x.sipre").write_bytes(base64.b64decode(b)); adb("push", str(OUT / "x.sipre"), "/sdcard/Download/x.sipre"); (OUT / "x.sipre").unlink(); w.js("BD.mem.docs.clear();BD.mem.meta.delete('ultima');await BD.vaciar('docs');armar()"); ok("quedó vacío", n() == 0)
        sh("content call --uri content://media --method scan_file --arg /sdcard/Download/x.sipre 2>&1"); time.sleep(3); q = sh("content query --uri content://media/external/file --projection _id:_data 2>&1 | grep x.sipre"); m = re.search(r"_id=(\d+)", q); log("archivo", q.strip()[:120])
        r = sh(f"am start --grant-read-uri-permission -a android.intent.action.VIEW -t application/octet-stream -d content://media/external/file/{m[1] if m else 0} -n {PKG}/com.victortandil.partesurgentes.MainActivity 2>&1"); log(r.strip()[:500]); si = hasta(lambda: n() == 43, 30)
        if not si and "ecurityException" in r: log("la herramienta no pudo dar permiso al archivo: se prueba solo la carga"); w.js(f"await abrirCopia(deB64('{b}'))"); si = hasta(lambda: n() == 43, 30)
        ok("abre la copia al tocar el archivo", si, [n(), w.js("return document.querySelector('#avisos').innerText")]); foto("b7_copia")
        gf("/codigo", casilla.codigo(casilla.clave_nueva())["codigo"]); time.sleep(5); w.js("sincronizar()"); ok("con la clave cambiada deja de mostrar", hasta(lambda: w.js("return document.body.innerText.includes('desvinculado')&&!document.querySelector('#marco')"), 60)); time.sleep(3); foto("b2_baja")
        e = [l for l in adb("logcat", "-d", "-s", "Partes:*", "AndroidRuntime:E").decode(errors="replace").splitlines() if " ERROR " in l or f"Process: {PKG}" in l]; ok("sin errores", not e, e[:6])
    finally: G.kill()
def coord():  # SIPRE Coordinación en el mismo teléfono que SIPRE Gestión
    global PKG, APK
    otra = PKG; PKG, APK = "com.victortandil.sipre.coordinacion", str(R / "coord-debug.apk"); sys.path[:0] = [str(R / "pruebas"), str(R / "pc")]; import base64, casilla, partes_inventados as P
    G = [subprocess.Popen(["node", str(R / "pruebas/google_falso.js"), *x]) for x in (["9400"], ["9401", "otra@ejemplo.test"])]; gf = lambda ruta, b="", p=9400: json.load(urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{p}" + ruta, b.encode())))
    try:
        C = ["Azul", "Tandil", "Benito Juárez", "Rauch", "Las Flores", "Olavarría", "Bolívar", "Laprida", "General La Madrid", "Tapalqué", "General Alvear"]; M = [P.mail(i, f'"CPR {C[i % 11]}" <cpr{i % 11}@ejemplo.test>', f"P.U. {i + 1}", P.HOY - P.timedelta(days=i + 1), [(f"PU {i + 1}.docx", P.parte(C[i % 11], i + 1, P.HOY - P.timedelta(days=i + 2), i + 1))]) for i in range(22)]
        k = casilla.clave_nueva(); [hasta(lambda: gf("/codigo", casilla.codigo(k)["codigo"], p) == {}) for p in (9400, 9401)]; gf("/mails", json.dumps(M[:11])); gf("/mails", json.dumps(M), 9401); cod = "PU2." + base64.urlsafe_b64encode(json.dumps(dict(u="http://127.0.0.1:9400/exec", k=k, n="Jefe", c="casilla@ejemplo.test", mas=[dict(u="http://127.0.0.1:9401/exec", c="otra@ejemplo.test", o="Otra")])).encode()).decode().rstrip("=")
        x = adb("install", "-r", APK, t=300); ok("se instala junto a la otra", b"Success" in x and otra in sh("pm list packages") and PKG in sh("pm list packages"), x); sh(f"am force-stop {otra}"); sh(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS"); [adb("reverse", f"tcp:{p}", f"tcp:{p}") for p in (9400, 9401)]
        w = abrir(); time.sleep(3); foto("d1_portada"); ok("portada de la Coordinación", "Coordinación Zonal de Seguridad Rural Olavarría" in w.js("return document.body.innerText")); w.js(f"vincularCon({json.dumps(cod)}).catch(e=>console.error(e.message))")
        ok("lee las dos casillas sin repetir", hasta(lambda: w.js("return HECHOS.length") == 22 and w.js("return SIN.estado") == "listo", 150), w.js("return [HECHOS.length,SIN.estado,SIN.error,casillas().length]")); ok("once CPR", w.js("return new Set(HECHOS.map(h=>h.cpr)).size") == 11); time.sleep(3); foto("d2_inicio")
        for v in ("mapa", "hechos", "datos", "localidades", "control", "recursos", "ajustes"): w.js(f"ir('{v}')"); time.sleep(4); foto("d3_" + v); t = w.js("return document.querySelector('#vista').innerText"); ok("pantalla " + v, len(t) > 40 and "undefined" not in t, t[:200])
        w.js("S.loc.c='Laprida';S.loc.v='prensa';ir('localidades')"); time.sleep(25); foto("d4_prensa"); log("noticias con foto", w.js("return [document.querySelectorAll('.noti').length,document.querySelectorAll('.nfoto img').length]")); ok("busca su propia versión", "SIPRE-Coordinacion.apk" in w.js("return PERFIL.apk")); log("versión publicada", w.js("try{await buscarVersion();return 'ok'}catch(e){return e.message}"))
        e = [l for l in adb("logcat", "-d", "-s", "Partes:*", "AndroidRuntime:E").decode(errors="replace").splitlines() if " ERROR " in l or f"Process: {PKG}" in l]; ok("sin errores en la Coordinación", not e, e[:6])
    finally: [g.kill() for g in G]; PKG = otra
def actualizar():
    adb("uninstall", PKG); log(adb("install", APK, t=300)); sh(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS"); sh(f"appops set {PKG} REQUEST_INSTALL_PACKAGES allow"); ver = lambda: (re.search(r"versionName=(\S+)", sh(f"dumpsys package {PKG}")) or [0, ""])[1]; log("antes", ver()); w = abrir(); time.sleep(4)
    ok("ve la versión nueva", hasta(lambda: w.js("try{const n=await buscarVersion();return n&&n.v}catch(e){window.__ultimo=e.message;return ''}") or time.sleep(12), 240), w.js("return NUEVA?NUEVA.url:window.__ultimo")); log("instalación", w.js("return NP.callada()")); ok("empieza sola", hasta(lambda: w.js("ABRIO=Date.now();vigilarVersion();return !!BAJA") or ver() not in ("", "0.0.1"), 45), w.js("return [VIN&&1,!!NUEVA,NP.callada(),desocupada(),Date.now()-ABRIO]")) or w.js("NP.instalar(NUEVA.url)")
    for _ in range(60):
        time.sleep(3); x = sh("uiautomator dump /sdcard/u.xml >/dev/null; cat /sdcard/u.xml"); m = re.search(r'text="(?:Update|Actualizar|Install|Instalar)"[^>]*package="[^"]*packageinstaller[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x)
        if m: foto("c1_confirmar"); a = list(map(int, m.groups())); sh(f"input tap {(a[0] + a[2]) // 2} {(a[1] + a[3]) // 2}")
        if ver() not in ("", "0.0.1"): break
    ok("se actualizó", ver() not in ("", "0.0.1"), ver()); time.sleep(6); foto("c2_final"); log("al frente", sh("dumpsys activity activities | grep -m1 topResumedActivity").strip()); log("aviso", "se actualiz" in sh("dumpsys notification --noredact"))
sh("echo '_ --disable-gpu-rasterization' > /data/local/tmp/webview-command-line")  # el dibujado por GPU del WebView voltea al emulador
sh("wm size 540x1200; wm density 210; settings put global hide_error_dialogs 1; settings put global heads_up_notifications_enabled 0; pm disable-user --user 0 com.google.android.gms; locksettings set-pin 1234; svc power stayon true"); time.sleep(20); sh("input keyevent 224; input keyevent 82"); time.sleep(2); sh("input text 1234; input keyevent 66"); time.sleep(3)
try:
    for f in sys.argv[1:]: globals()[f]()
except BaseException: MAL.append("falla"); log(traceback.format_exc()); log("emulador vivo" if b"device" in adb("get-state") else "SE CERRÓ EL EMULADOR"); foto("falla")
(OUT / f"{sys.argv[1]}.txt").write_text("\n".join(LOG + [f"MAL {MAL}" if MAL else "TODO BIEN"])); (OUT / f"{sys.argv[1]}_logcat.txt").write_text("\n".join(l for l in adb("logcat", "-d").decode(errors="replace").splitlines() if re.search("Partes|AndroidRuntime|chromium|PackageInst|Biometric", l))[-80000:]); sys.exit(bool(MAL))
