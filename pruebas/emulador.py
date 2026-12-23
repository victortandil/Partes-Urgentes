"""Prueba la app instalada en un Android emulado, junto con la PC (demo) y un Firebase simulado."""
import json, os, re, subprocess, sys, tempfile, time, traceback, urllib.request, http.cookiejar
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
class Web:
    def __init__(s):
        for _ in range(40):
            m = re.findall(r"@(webview_devtools_remote_\d+)", sh("cat /proc/net/unix"))
            if m:
                adb("forward", "tcp:9222", "localabstract:" + m[-1])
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
def abrir(): sh(f"am start -n {PKG}/.MainActivity"); pin(); return Web()
def app():
    sys.path.insert(0, str(R / "pruebas")); import firebase_falso; firebase_falso.abrir(9400); FB = "http://127.0.0.1:9400"
    pc = subprocess.Popen([sys.executable, "app.py", "--demo"], cwd=R / "pc", env={**os.environ, "PARTES_DATOS": tempfile.mkdtemp(), "PARTES_PRUEBA_NUBE": FB})
    try:
        op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        def api(ruta, metodo="GET", d=None):
            with op.open(urllib.request.Request("http://127.0.0.1:8011/api/" + ruta, None if d is None else json.dumps(d).encode(), {"X-Partes": "1", "Content-Type": "application/json"}, method=metodo), timeout=60) as r: return json.load(r)
        ok("PC en marcha", hasta(lambda: api("estado"))); api("login", "POST", dict(usuario="demo", clave="demo1234")); api("nube", "PUT", dict(texto=f'AIza{"x" * 35} {FB}')); cod = api("nube/codigo", "POST", dict(nombre="Jefe"))["codigo"]
        log(adb("install", "-r", APK, t=300)); adb("reverse", "tcp:9400", "tcp:9400"); log(sh("dumpsys webviewupdate | grep -i 'current webview'").strip())
        sh(f"am start -n {PKG}/.MainActivity"); time.sleep(5); foto("a1_bloqueo"); ok("no abre sin el PIN", not re.search("webview_devtools", sh("cat /proc/net/unix")))
        sh("input text 1234"); time.sleep(1); sh("input keyevent 66"); w = Web(); time.sleep(3); foto("a2_vincular"); ok("pide vincular", "Escanear el código" in w.js("return document.body.innerText"))
        w.js(f"vincularCon({json.dumps(cod)}).catch(e=>console.error(e.message))"); ok("se vincula y baja los partes", hasta(lambda: w.js("return !!document.querySelector('#marco')&&M.hechos.length===240")), w.js("return document.querySelector('#app').innerText.slice(0,200)+' '+M.error")); time.sleep(2); foto("a3_inicio")
        ok("deja lugar a la barra de estado", w.js("return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--st'))") > 10)
        w.js("ir('mapa')"); time.sleep(12); foto("a4_mapa"); log("mapas de internet cargados", w.js("return document.querySelectorAll('.leaflet-tile-loaded').length")); w.js("ir('prevencion')"); time.sleep(6); foto("a5_prevencion"); w.js("ir('personas')"); time.sleep(3); foto("a6_personas"); w.js("ficha(S.hechos[0].id)"); time.sleep(2); foto("a7_ficha")
        sh("input keyevent 4"); time.sleep(1); ok("atrás cierra la ficha", w.js("return !document.querySelector('dialog')&&S.vista==='personas'")); sh("input keyevent 4"); time.sleep(1); ok("atrás vuelve al inicio", w.js("return S.vista") == "inicio")
        i = w.js("return S.hechos[0].id"); w.js(f"await api('hechos/{i}','PUT',{{lugar:'Desde Android'}})"); ok("la corrección llega a la PC", hasta(lambda: api(f"hechos/{i}")["lugar"] == "Desde Android")); ok("la PC confirma", hasta(lambda: w.js("return M.cola.length===0")))
        guardado = sh(f"run-as {PKG} cat shared_prefs/guardado.xml"); ok("clave guardada cifrada", "vinculo" in guardado and "AIza" not in guardado)
        w.js("N.compartir('prueba.gpx','application/gpx+xml',btoa('hola'))"); time.sleep(4); foto("a8_compartir"); ok("abre el menú para guardar o enviar", re.search("resolver|chooser|intentresolver", sh("dumpsys activity activities | grep -i -E 'topResumedActivity|mResumedActivity|ResumedActivity'"), re.I)); sh("input keyevent 4"); time.sleep(1)
        sh(f"am force-stop {PKG}"); w = abrir(); ok("vuelve a abrir con lo guardado", hasta(lambda: w.js("return !!document.querySelector('#marco')&&M.hechos.length===240"), 20)); w.js("ir('ajustes')"); time.sleep(2); foto("a9_ajustes")
        sh("svc wifi disable; svc data disable"); adb("reverse", "--remove-all"); time.sleep(2); sh(f"am force-stop {PKG}"); w = abrir(); ok("abre sin internet", hasta(lambda: w.js("return M.hechos.length===240"), 20) and hasta(lambda: w.js("return M.red==='sin'"), 60)); foto("b1_sinred"); sh("svc wifi enable; svc data enable"); adb("reverse", "tcp:9400", "tcp:9400")
        api("nube/baja", "POST", {}); ok("dado de baja borra los datos", hasta(lambda: w.js("return document.body.innerText.includes('desvinculado')&&(await G.op('readonly',s=>s.getAll())).length===0"), 60)); foto("b2_baja")
        e = [l for l in adb("logcat", "-d", "-s", "Partes:*", "AndroidRuntime:E").decode(errors="replace").splitlines() if "ERROR" in l or "FATAL" in l]; ok("sin errores", not e, e[:6])
    finally: pc.kill()
def actualizar():
    adb("uninstall", PKG); log(adb("install", APK, t=300)); sh(f"appops set {PKG} REQUEST_INSTALL_PACKAGES allow"); ver = lambda: (re.search(r"versionName=(\S+)", sh(f"dumpsys package {PKG}")) or [0, ""])[1]; log("antes", ver()); w = abrir(); time.sleep(4)
    ok("ve la versión nueva", hasta(lambda: w.js("try{const n=await buscarVersion();return n&&n.v}catch(e){return ''}") or time.sleep(12), 240), w.js("return NUEVA&&NUEVA.url")); w.js("N.instalar(NUEVA.url)")
    for _ in range(60):
        time.sleep(3); x = sh("uiautomator dump /sdcard/u.xml >/dev/null; cat /sdcard/u.xml"); m = re.search(r'text="(?:Update|Actualizar|Install|Instalar)"[^>]*package="[^"]*packageinstaller[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x)
        if m: foto("c1_confirmar"); a = list(map(int, m.groups())); sh(f"input tap {(a[0] + a[2]) // 2} {(a[1] + a[3]) // 2}")
        if ver() not in ("", "0.0.1"): break
    ok("se actualizó", ver() not in ("", "0.0.1"), ver()); foto("c2_final")
sh("settings put global hide_error_dialogs 1; settings put global heads_up_notifications_enabled 0; pm disable-user --user 0 com.google.android.gms; locksettings set-pin 1234; svc power stayon true"); time.sleep(20); sh("input keyevent 224; input keyevent 82"); time.sleep(2); sh("input text 1234; input keyevent 66"); time.sleep(3)
try: globals()[sys.argv[1]]()
except BaseException: MAL.append("falla"); log(traceback.format_exc()); log("emulador vivo" if b"device" in adb("get-state") else "SE CERRÓ EL EMULADOR"); foto("falla")
(OUT / f"{sys.argv[1]}.txt").write_text("\n".join(LOG + [f"MAL {MAL}" if MAL else "TODO BIEN"])); (OUT / f"{sys.argv[1]}_logcat.txt").write_text("\n".join(l for l in adb("logcat", "-d").decode(errors="replace").splitlines() if re.search("Partes|AndroidRuntime|chromium|PackageInst|Biometric", l))[-80000:]); sys.exit(bool(MAL))
