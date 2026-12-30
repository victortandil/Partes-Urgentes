"""Avisos de partes urgentes: qué es grave, cuándo suena, cuándo se calla y que PC y celular decidan lo mismo. Todo con textos inventados."""
import os, sys, tempfile, time
from datetime import datetime, timedelta
from pathlib import Path
R = Path(__file__).resolve().parent.parent; sys.path[:0] = [str(R / "pruebas"), str(R / "pc")]; os.environ["PARTES_DATOS"] = tempfile.mkdtemp(); os.environ["PARTES_PRUEBA_AVISO"] = "300"
import app, avisos, lector, servir_movil
from playwright.sync_api import sync_playwright
MAL = []
def ok(n, c, d=""): print("OK " if c else "MAL", n, "" if c else str(d)[:700], flush=True); c or MAL.append(n)
CASOS = [
 (dict(tipo="Robo",calificacion="ROBO CALIFICADO POR EL USO DE ARMA"),"robo"),
 (dict(tipo="Robo",calificacion="ROBO",sintesis="Dos masculinos encapuchados ingresan a la vivienda y amenazan al encargado con un arma de fuego."),"robo"),
 (dict(tipo="Robo",calificacion="ROBO",sintesis="Autores ignorados rompen la puerta del galpon y sustraen una escopeta calibre 16."),""),
 (dict(tipo="Robo",calificacion="ROBO AGRAVADO EN POBLADO Y EN BANDA"),"robo"),
 (dict(tipo="Hurto",calificacion="HURTO",sintesis="Sustraen una bateria de un tractor."),""),
 (dict(tipo="Abigeato",calificacion="ABIGEATO ART. 167 TER C.P.",sintesis="Faenan dos vaquillonas."),""),
 (dict(tipo="Robo",calificacion="ROBO",sintesis="Los malvivientes maniatan al puestero y se llevan herramientas."),"libertad"),
 (dict(tipo="Otros",calificacion="PRIVACION ILEGITIMA DE LA LIBERTAD"),"libertad"),
 (dict(tipo="Robo",calificacion="ROBO",sintesis="El imputado quedo privado de su libertad y alojado en la comisaria."),""),
 (dict(tipo="Siniestro vial",extracto="ACCIDENTE DE MOVIL POLICIAL",sintesis=""),"movil"),
 (dict(tipo="Siniestro vial",extracto="VUELCO",sintesis="El movil R.O. 45.101 muerde la banquina y vuelca quedando sobre su lateral."),"movil"),
 (dict(tipo="Siniestro vial",extracto="COLISION",sintesis="Una camioneta colisiona contra el movil policial que se encontraba detenido."),"movil"),
 (dict(tipo="Siniestro vial",extracto="ACCIDENTE AUTOMOVIL",sintesis="Personal en movil 45.101 observa que un camion volco en la banquina."),""),
 (dict(tipo="Siniestro vial",extracto="ACCIDENTE",sintesis="Personal de esta dependencia se constituye en el lugar donde una moto colisiono con un automovil. Interviene movil 45.101."),""),
 (dict(tipo="Infracción SENASA",calificacion="RES. SENASA",sintesis="Personal de este elemento en movil 45.101 intercepta un camion con acoplado."),""),
 (dict(tipo="Desobediencia o resistencia",calificacion="RESISTENCIA A LA AUTORIDAD",sintesis="En el forcejeo el oficial Ficticio sufre una lesion en la mano derecha."),"herido"),
 (dict(tipo="Lesiones",calificacion="LESIONES",sintesis="El imputado agrede y lesiona al personal policial actuante."),"herido"),
 (dict(tipo="Lesiones",calificacion="LESIONES",sintesis="El oficial constata que la victima presenta lesiones en el rostro."),""),
 (dict(tipo="Lesiones",calificacion="LESIONES",sintesis="Personal policial entrevista a un masculino que presenta heridas."),""),
 (dict(tipo="Amenazas",calificacion="AMENAZAS",sintesis="Se presenta una femenina y radica denuncia contra un efectivo policial."),"denunciado"),
 (dict(tipo="Otros",calificacion="ABUSO DE AUTORIDAD"),"denunciado"),
 (dict(tipo="Otros",calificacion="ACTUACIONES",sintesis="Se da intervencion a A.G.A.I."),"denunciado"),
 (dict(tipo="Robo",calificacion="ROBO",sintesis="El sujeto fue aprehendido por personal policial y radico denuncia el damnificado."),""),
 (dict(tipo="Siniestro vial",extracto="ACCIDENTE",sintesis="El sargento Ficticio, en su vehiculo particular, pierde el control y vuelca."),"accidente"),
 (dict(tipo="Siniestro vial",extracto="ACCIDENTE IN ITINERE DE PERSONAL POLICIAL"),"accidente"),
]

for d, e in CASOS: r = lector.graves(d); ok(f"grave: {e or 'no'} | {(d.get('sintesis') or d.get('extracto') or d.get('calificacion'))[:70]}", e in r if e else not r, r)
P = lambda o, rol="Imputado": [dict(rol=rol, ocupacion=o)]; OCU = [(dict(tipo="Lesiones"), P("Policía"), ["denunciado"]), (dict(tipo="Lesiones"), P("Policía retirado"), []), (dict(tipo="Siniestro vial"), P("Empleado policial", "Víctima"), ["accidente"]), (dict(tipo="Hurto"), P("Policía", "Víctima"), [])]
for d, p, e in OCU: ok(f"por la ocupación: {d['tipo']}, {p[0]['ocupacion']}", lector.graves(d, p) == e, lector.graves(d, p))

# ---- la PC
c = app.abrir(); H = datetime.now(); f = lambda dias=0: (H - timedelta(days=dias)).strftime("%Y-%m-%d %H:%M")
def llega(nro, tipo, dias=0, **k):
    v = dict(cpr="Tandil", nro=nro, anio=H.year, tipo=tipo, fecha=f()[:10], hora="10:00", lugar="Camino Inventado", origen="mail", **k); i = c.execute(f"INSERT INTO hechos({','.join(v)}) VALUES({','.join('?' * len(v))})", list(v.values())).lastrowid
    c.execute("INSERT INTO correos(mid,fecha,archivo,hecho_id) VALUES(?,?,?,?)", (f"m{i}", f(dias), "x.docx", i)); c.commit(); return i
class Icono:
    def __init__(s): s.l = []; s._message_handlers = {1: s._on_notify}
    def _on_notify(s, w, l): return "menu"
    def notify(s, m, t=None): s.l.append((t, m))
I, abiertas, sonidos = Icono(), [], []; avisos.equipo(I, abiertas.append); avisos.sonar = lambda r: sonidos.append(1); avisos._marcar = lambda ids: avisos.visto(c, ids); carp = Path(os.environ["PARTES_DATOS"])
viejo = llega(1, "Robo", calificacion="ROBO CALIFICADO"); avisos.sembrar(c); c.commit(); avisos.revisar(c, app.cfg); ok("lo que ya estaba cargado no se avisa", not I.l and not avisos.pendientes(c))
h = llega(2, "Hurto"); llega(3, "Infracción SENASA"); llega(4, "Hurto", 9); avisos.revisar(c, app.cfg); ok("avisa el delito; no la infracción ni lo atrasado", len(I.l) == 1 and "Hurto" in I.l[0][0] and "PU 2/" in I.l[0][1] and "CPR Tandil" in I.l[0][1], I.l)
avisos.revisar(c, app.cfg); ok("una sola vez", len(I.l) == 1); avisos.vuelta(c, carp); ok("el común no suena fuerte", not sonidos)
ok("tocar la notificación abre el parte y lo da por visto", I._message_handlers[1](0, 0x0405) == 0 and abiertas == [f"#pu={h}"] and not avisos.pendientes(c), (abiertas, avisos.pendientes(c))); ok("lo demás del ícono sigue igual", I._message_handlers[1](0, 1) == "menu")
g1 = llega(5, "Robo", calificacion="ROBO CALIFICADO"); avisos.revisar(c, app.cfg); t = time.time(); r = [avisos.vuelta(c, carp, t + x) for x in (0, 3, 200, 301, 420, 602)]; ok("el grave suena al llegar y cada cinco minutos", r == [1, 0, 0, 1, 0, 1] and len(sonidos) == 3, (r, sonidos)); ok("dice por qué es grave", avisos.pendientes(c)[0]["titulo"] == "PARTE GRAVE: Robo calificado", avisos.pendientes(c))
avisos.visto(c, [g1]); ok("al verlo o cancelarlo no suena más", avisos.vuelta(c, carp, t + 9999) == 0)
a = llega(6, "Siniestro vial", extracto="ACCIDENTE"); avisos.revisar(c, app.cfg); ok("un accidente común no se avisa", not avisos.pendientes(c)); c.execute("UPDATE hechos SET sintesis='El movil R.O. 45.101 vuelca en la banquina.' WHERE id=?", (a,)); c.commit(); avisos.revisar(c, app.cfg); ok("si llega otra versión y ahora es grave, avisa", [p["id"] for p in avisos.pendientes(c, True)] == [a]); avisos.visto(c)
app.cfg_poner(c, "avisos_pu", dict(delitos=False, graves=True, no=["robo"])); c.commit(); n = len(I.l); llega(7, "Hurto"); llega(8, "Robo", calificacion="ROBO CALIFICADO"); x = llega(9, "Otros", calificacion="PRIVACION ILEGITIMA DE LA LIBERTAD"); avisos.revisar(c, app.cfg); ok("respeta la configuración", len(I.l) == n and [p["id"] for p in avisos.pendientes(c)] == [x], avisos.pendientes(c))
app.cfg_poner(c, "avisos_pu", {}); c.commit(); avisos.revisar(c, app.cfg); ok("al prenderlos no suenan los que llegaron apagados", [p["id"] for p in avisos.pendientes(c)] == [x]); app.cfg_poner(c, "avisos_pu", dict(delitos=True, graves=True, no=["robo"])); c.commit(); avisos.visto(c); n = len(I.l); llega(10, "Robo", calificacion="ROBO CALIFICADO"); [avisos.revisar(c, app.cfg) for _ in range(3)]; ok("motivo apagado: avisa como un delito común, una vez", len(I.l) == n + 1 and not avisos.pendientes(c)[0]["grave"], I.l[n:]); avisos.visto(c); [llega(20 + i, "Hurto") for i in range(4)]; n = len(I.l); avisos.revisar(c, app.cfg); ok("varios juntos, una sola notificación", len(I.l) == n + 1 and I.l[-1][0] == "4 delitos nuevos", I.l[-1])
import wave; r = Path(tempfile.mkdtemp()) / "s.wav"; avisos.sirena(r); w = wave.open(str(r)); ok("el sonido se arma solo", w.getnframes() == 128000 and r.stat().st_size > 2e5)

# ---- el celular
servir_movil.abrir(8396)
with sync_playwright() as p:
    g = p.chromium.launch().new_page(); er = []; g.on("pageerror", lambda e: er.append(str(e))); g.goto("http://127.0.0.1:8396/"); time.sleep(1.5)
    casos = [[d, []] for d, _ in CASOS] + [[d, q] for d, q, _ in OCU]; r = g.evaluate("l=>l.map(([d,p])=>Lector.graves(d,p))", casos); e = [lector.graves(d, q) for d, q in casos]; ok("el celular decide igual que la PC", [sorted(x) for x in r] == [sorted(x) for x in e], [z for z in zip(casos, r, e) if sorted(z[1]) != sorted(z[2])])
    r = g.evaluate("""async()=>{const F=n=>iso(mas(new Date(),-n))+' 10:00',l=[],vis=[],pend=new Set();S.u={rol:'coordinacion'};traerAvisos=async()=>null;const M=new Map();BD.poner=(a,k,v)=>{BD.mem[a].set(k,v)};
      const h=(id,tipo,o={})=>({id,cpr:'Tandil',nro:id,anio:2026,tipo,fecha:F(0).slice(0,10),hora:'10:00',lugar:'Camino Inventado',localidad:'',partido:'',calificacion:'',extracto:'',modalidad:'',sintesis:'',personas:[],avisos:[],archivos:[],recibido:F(0),...o});
      BD.mem.meta.delete('puAvis');HECHOS=[h(1,'Robo',{calificacion:'ROBO CALIFICADO'})];const a=[avisarPU(false)];HECHOS.push(h(2,'Hurto'),h(3,'Infracción SENASA'),h(4,'Hurto',{recibido:F(9)}));a.push(avisarPU(false),avisarPU(false));HECHOS.push(h(5,'Robo',{calificacion:'ROBO CALIFICADO'}),h(6,'Siniestro vial'));a.push(avisarPU(false));const q=(await API_PROPIA('avisos','GET')).pend.map(x=>[x.id,x.titulo]);
      HECHOS.find(x=>x.id===6).sintesis='El movil R.O. 45.101 vuelca.';a.push(avisarPU(false),avisarPU(false));await API_PROPIA('avisos/visto','POST',{id:5});const q2=(await API_PROPIA('avisos','GET')).pend.map(x=>x.id);await API_PROPIA('avisos','PUT',{delitos:false,graves:false,no:[]});const q3=(await API_PROPIA('avisos','GET')).pend.map(x=>x.id);HECHOS.push(h(7,'Hurto'),h(8,'Robo',{calificacion:'ROBO CALIFICADO'}));a.push(avisarPU(false));await API_PROPIA('avisos','PUT',{delitos:true,graves:true,no:[]});a.push(avisarPU(false));for(let i=20;i<28;i++)HECHOS.push(h(i,'Hurto'));a.push(avisarPU(false));return {a,q,q2,q3}}""")
    ok("celular: avisa lo nuevo, una vez, y lo que pasa a ser grave", r["a"][:6] == [0, 1, 0, 1, 1, 0] and r["q"] == [[5, "PARTE GRAVE: Robo calificado"], [2, "Nuevo delito: Hurto"]], r); ok("celular: cancelar y apagar", r["q2"] == [6, 2] and r["q3"] == [2] and r["a"][6] == 0, r); ok("celular: varios juntos", r["a"][7:] == [0, 8], r)
    r = g.evaluate("""async()=>{const d=cajaAvisosPU((t,...h)=>el('section',{},el('h2',{},t),h));document.body.append(d);await new Promise(r=>setTimeout(r,300));return [d.textContent,d.querySelectorAll('input[type=checkbox]').length]}"""); ok("configuración con los seis motivos", r[1] == 8 and "Personal policial herido" in r[0] and "Probar aviso fuerte" in r[0], r); ok("sin errores de pantalla", not er, er)
# ---- varias casillas: la que no conecta no calla a las otras, y la primera lectura de una nueva no suena
import correo
def lee(conf, *a, **k):
    x = app.abrir(); x.execute("PRAGMA busy_timeout=500"); x.execute("BEGIN IMMEDIATE"); x.rollback(); x.close()  # mientras se lee una casilla la base tiene que estar libre para el resto
    if conf.get("tag") == "mala": raise correo.ErrorCorreo("No conecta")
    if conf.get("tag") == "nueva": conf["ultima"] = 1; app.guardar_casilla(c, "nueva", ultima=1); c.commit()
    for q in cola: llega(*q)
    cola.clear(); return 0
app.casilla.leer_nuevos = lee; app.casilla.leer_agenda = lambda *a: []; app.casilla.leer_enviados = app.casilla.leer_ordenes = lambda *a: []; app.secreto.descifrar = lambda x: x; caja = lambda **k: dict(url="u", clave="k", metodo="google", desde="2026-01-01", **k); cola = []
app.cfg_poner(c, "correo", caja(casilla="a@x", ultima=1)); app.cfg_poner(c, "casillas", [dict(tag="mala", casilla="b@x", url="u")]); c.commit(); avisos.sembrar(c); c.commit(); avisos.visto(c); cola[:] = [(300, "Hurto")]; app.leer_correo(); ok("con una casilla que no conecta, las otras avisan", len(avisos.pendientes(c)) == 1, avisos.pendientes(c)); avisos.visto(c)
app.cfg_poner(c, "casillas", [dict(tag="nueva", casilla="b@x", url="u")]); c.commit(); cola[:] = [(301, "Hurto")]; app.leer_correo(); ok("la primera lectura de una casilla nueva no suena", not avisos.pendientes(c), avisos.pendientes(c)); cola[:] = [(302, "Hurto")]; app.leer_correo(); ok("la segunda sí", len(avisos.pendientes(c)) == 1, avisos.pendientes(c))
print("MAL:" if MAL else "TODO BIEN", MAL); sys.exit(bool(MAL))
