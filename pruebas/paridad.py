"""Las cuatro apps (Gestión y Coordinación, en PC y en Android) tienen que salir con lo mismo. Si algo quedó en una sola, no se publica."""
import json, re, subprocess, sys, zipfile
from pathlib import Path
R = Path(__file__).resolve().parent.parent; MAL = []; lee = lambda p: (R / p).read_text("utf-8")
def ok(n, c, d=""): print("OK " if c else "MAL", n, "" if c else d, flush=True); c or MAL.append(n)
sc = lambda p: [x.split("/")[-1] for x in re.findall(r'<script[^>]*src="([^"]+)"', lee(p))]
PC, AN = sc("pc/static/index.html"), sc("android/www/index.html"); SOLO_PC, SOLO_AN = {"arranque.js", "celulares.js", "qrcode.js"}, {"antes.js", "aparte.js", "qrcode.js", "excel.js", "jsqr.js", "lector.js", "movil.js", "reglas.js"}
hay = {p.name for p in (R / "pc/static").glob("*.js")}
ok("las mismas pantallas, en el mismo orden", [x for x in PC if x not in SOLO_PC] == [x for x in AN if x not in SOLO_AN], set(PC) ^ set(AN)); ok("ningún archivo quedó afuera", hay <= set(PC), hay - set(PC))
P = {n: json.loads(re.search(r"PERFIL = (\{.*\})", lee(f"perfiles/{n}.js"), re.S)[1]) for n in ("tandil", "coordinacion")}; A, B = P["tandil"], P["coordinacion"]
ok("los dos perfiles tienen los mismos datos", set(A) == set(B), set(A) ^ set(B)); ok("no se pisan entre sí", all(A[k] != B[k] for k in ("id", "app", "puerto", "carpeta", "instalador", "apk"))); ok("el perfil de Gestión es el de siempre", lee("perfiles/tandil.js") == lee("pc/static/perfil.js"))
nf = re.findall(r"^(?:async )?function (\w+)", "\n".join(lee(f"pc/static/{x}") for x in PC if x in hay), re.M); ok("ninguna función pisa a otra con el mismo nombre", len(nf) == len(set(nf)), sorted({x for x in nf if nf.count(x) > 1}))
# lo que pide la pantalla lo tienen que atender la PC y el celular
comun = "".join(lee(f"pc/static/{x}") for x in PC if x in hay and x not in SOLO_PC); pide = {re.split(r"[/$]", x)[0] for x in re.findall(r"api\([`'\"]([\w/${}.]+)", comun)}
atiende = {x.split("/")[0] for x in re.findall(r'@app\.\w+\("/api/([^"]+)"', lee("pc/app.py"))}; cel = {x.split("/")[0] for x in re.findall(r"(?:ruta|a) === '([\w/]+)'", lee("android/www/movil.js"))}
PROPIO = {"usuarios", "clave", "salir", "config", "celular", "correo", "lector", "casillas", "cerrar", "actualizar", "login", "instalar", "copia", "abrir"}  # cuentas, casillas y actualización: cada equipo tiene lo suyo
ok("la PC atiende todo lo que pide la pantalla", pide <= atiende, pide - atiende); ok("el celular atiende todo lo que pide la pantalla", pide - PROPIO <= cel, pide - PROPIO - cel)
# cada partido, con todo
JS = """const fs=require('fs'),l=f=>fs.readFileSync(process.argv[1]+'/pc/static/'+f,'utf8'),corta=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));const d=l('partidos.js'),t=l('dependencias.js'),p=l('localidades.js');
const [D,F]=new Function(corta(d,'const FUENTES_P','const EDITA_P')+';return [DATOS_P,FUENTES_P]')(),T=new Function(corta(t,'const CPR_T','const CPRS_P')+';return CPR_T')(),L=new Function(corta(p,'const LUG','  const POL')+';return LUG')();
console.log(JSON.stringify(Object.keys(T).map(c=>{const x=D[c];return [c,!!x&&['hab','km2','cab','est'].every(k=>x[k]>0)&&x.cam.length===3,!!x&&x.rutas.length>0&&x.fiestas.length>0,!!x&&!!x.int[0]&&!!x.web[0],!!x&&[...x.rutas,...x.fiestas].every(r=>r[3]&&F[r[3]]),!!L[c]&&L[c].q.length>0&&!!L[c].rx]})))"""
r = json.loads(subprocess.run(["node", "-e", JS, str(R)], capture_output=True, text=True, check=True).stdout); ok("los once partidos tienen datos, rutas, fiestas, fuentes y prensa", {x[0] for x in r} == set(B["cprs"]) and all(all(x) for x in r), [x for x in r if not all(x)])
sit = lambda t: set(re.findall(r'"([\w-]+(?:\.[\w-]+){2,})"', t)); a, b = sit(re.search(r"SITIOS = \{.*\}", lee("pc/app.py"))[0]), sit(re.search(r"SITIOS = .*;", lee("android/app/src/main/java/com/victortandil/partesurgentes/MainActivity.java"))[0]); ok("las mismas páginas permitidas en PC y Android", a == b and len(a) > 4, a ^ b)
med = lambda t: set(re.findall(r'"([\w.-]+\.\w+)"', t)); a, b = med(re.search(r"MEDIOS = \{.*\}", lee("pc/app.py"))[0]), med(re.search(r"MEDIOS = .*;", lee("android/app/src/main/java/com/victortandil/partesurgentes/MainActivity.java"))[0]); c = {x for y in re.findall(r"dom: \[([^\]]*)\]", lee("pc/static/localidades.js")) for x in re.findall(r"'([^']+)'", y)}; ok("los mismos medios locales en todas", a == b == c and len(a) > 15, a ^ b | a ^ c)
y = lee(".github/workflows/build.yml"); ok("se publican los cuatro archivos juntos", all(x in y for x in (A["instalador"], B["instalador"], A["apk"], B["apk"])))
for x in sys.argv[1:]:  # con los .apk ya armados: por dentro solo cambia el perfil
    w = [{i.filename: i.CRC for i in zipfile.ZipFile(f).infolist() if i.filename.startswith("assets/www/")} for f in x.split(",")]; d = {k for k in {*w[0], *w[1]} if w[0].get(k) != w[1].get(k)}; ok("los dos .apk llevan lo mismo adentro", d == {"assets/www/static/perfil.js"} and len(w[0]) > 40, d)
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
