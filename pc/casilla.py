"""Lee la casilla con el lector que se instala dentro de la cuenta de Google (Apps Script), sin contraseña de Gmail.

Cada equipo vinculado tiene la dirección del lector y una clave. El lector guarda solo la huella de esa clave."""
import base64
import email.utils
import hashlib
import json
import os
import re
import secrets
import threading
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from correo import ErrorCorreo
from excel import OMITIR
from lector import norm
from perfil import PERFIL, cpr_en

PRUEBA = os.environ.get("PARTES_PRUEBA_LECTOR", "")  # solo para las pruebas automáticas
DIRECCION = re.compile(r"https://script\.google\.com/(?:a/macros/[\w.-]+/|macros/(?:u/\d+/)?)s/[\w-]{20,}/exec")
RUIDO = re.compile(r"PLANIL|CHOFER|\bAVL\b|\bALV\b|RADIOGRAMA|\bRAD\b|CIRCULAR|ORDEN(?:ES)?\s+(?:DE\s+)?SERV|SUSPEN|(?:BAJA|SALIDA|VIAJE)\s+(?:DE\s+)?MOVIL|\bJPK\b|\bRAT\b")
TANDA = 200  # mails por vuelta
DIAS_PLANILLAS = 100  # planillas, cumplimientos y radiogramas: solo los recientes
VERSION = 4  # la del código que se pega en Google; la 2 también entrega Excel la 3, el texto de las invitaciones, y la 4, quién contestó las órdenes
SENAL = re.compile(r"\bP\.?\s?U\b|PARTE\s+URG|INFRAC|ABIGEATO|HURTO|\bROBO|ILICITO|DENUNCIA")
# qué trae cada mail, según el asunto. La misma lista está en static/tipos_mail.js
TIPOS = [("par", SENAL), ("cop", re.compile(r"\bC\.?\s?O\.?\s?P\b")), ("ord", re.compile(r"ORDEN(?:ES)?\s+(?:DE\s+)?(?:SERV|SCIO)|\bO\.\s?S\b|\bO\.?\s?SCIO")),
         ("rad", re.compile(r"RADIOGRAMA|\bRAD\b|CIRCULAR|COBERTURA")), ("avl", re.compile(r"PLANIL|CHOFER|\bAVL\b|\bALV\b|VELOC|CONTROL DIARIO|(?:SALIDA|VIAJE)\s+(?:DE\s+)?MOVIL")),
         ("per", re.compile(r"PERSONAL|LICENCIA|CARPETA|CUMPL|MENSUAL|QUINCENAL|BIMESTRAL|LOGIST|ARMAMENT|SERVICE|MOVIL|SANCION|APERCIB|ASIST|\bJ\.?P\.?K|\bR\.?A\.?T\b|\bR\.?M\.?H\b|SUSPEN"))]
TIPOS_M = ("par", "avl", "per", "rad", "ord", "cop", "vad", "age", "pen", "otr")
ARGENTINA = timezone(timedelta(hours=-3))


def clave_nueva():
    return secrets.token_urlsafe(32)


def codigo(clave):
    base = Path(__file__).resolve().parent
    return {"codigo": (base / "lector_google.gs").read_text("utf-8").replace("__HUELLA__", hashlib.sha256(clave.encode()).hexdigest()).replace("SIPRE Gestión", PERFIL["app"]).replace("de la sub coordinación", "de la " + PERFIL["propia"].lower()).replace("czsro coordinacion", PERFIL["ordenan"]),
            "manifiesto": (base / "lector_google.json").read_text("utf-8")}


def direccion(t):
    t = str(t or "").strip()
    if PRUEBA and re.fullmatch(r"http://127\.0\.0\.1:\d+/exec", t):
        return t
    m = DIRECCION.search(t)
    if m:
        return m[0]
    if "script.google.com" in t and "/dev" in t:
        raise ErrorCorreo("Esa es la dirección de prueba. Copiar la que termina en /exec.")
    if "script.google.com" in t:
        raise ErrorCorreo("Esa es la dirección del editor. Copiar la URL de la aplicación web, que termina en /exec.")
    raise ErrorCorreo("Pegar la URL de la aplicación web. Empieza con https://script.google.com y termina en /exec.")


# Gmail permite 6000 unidades por minuto: listar gasta 5, los datos de un mail 20 y bajarlo con adjuntos unas 100. Se usa algo menos.
TOPE, VENTANA, _USOS = 4800, 1.2 if PRUEBA else 62, {}  # el límite es por cuenta


def _cupo(n, url=""):
    _usos = _USOS.setdefault(url, [])
    while True:
        h = time.monotonic()
        _usos[:] = [x for x in _usos if h - x[0] < VENTANA]
        if not _usos or sum(x[1] for x in _usos) + n <= TOPE:
            _usos.append((h, n))
            return
        time.sleep(max(0.05, _usos[0][0] + VENTANA - h + 0.05))


EQUIPO = ""  # identificador de este equipo, para la lista de los que entran


def pedir(url, clave, tipo, **d):
    for _ in range(7):
        try:
            return _pedir(url, clave, tipo, **d)
        except _MasDespacio:
            time.sleep(VENTANA)
    raise ErrorCorreo("Google pide ir más despacio. La lectura sigue sola en la próxima.")


class _MasDespacio(Exception):
    pass


def _pedir(url, clave, tipo, **d):
    _cupo({"datos": 20, "textos": 20, "hilos": 40, "buscar": 405, "adjunto": 45, "bajar": 100}.get(tipo, 5) * max(1, len(d.get("ids", ()))), url)
    cuerpo = json.dumps({"k": clave, "t": tipo, **({"e": EQUIPO} if EQUIPO else {}), **d}).encode()
    ultimo = "Google no responde. Se vuelve a intentar en la próxima lectura."
    for i in range(3):
        if i:
            time.sleep(0.5 if PRUEBA else 3 * i)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, cuerpo, {"Content-Type": "text/plain;charset=utf-8"}), timeout=330) as r:
                t = r.read()
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                raise ErrorCorreo("Google no deja entrar al lector. En Implementar, Administrar implementaciones, elegir en Quién tiene acceso: Cualquier persona.") from e
            if e.code == 404:
                raise ErrorCorreo("Google no encuentra el lector. Puede que se haya borrado o archivado la implementación.") from e
            continue
        except OSError:
            ultimo = "No se pudo conectar con Google. Revisar la conexión a internet."
            continue
        try:
            j = json.loads(t)
        except ValueError:
            if b"accounts.google.com" in t or b"ServiceLogin" in t:
                raise ErrorCorreo("Google pide iniciar sesión para usar el lector. En Implementar, Administrar implementaciones, elegir en Quién tiene acceso: Cualquier persona.") from None
            ultimo = "El lector respondió algo inesperado. Revisar que el código se haya pegado completo y que la implementación sea una versión nueva."
            continue
        if j.get("error") == "clave":
            raise ErrorCorreo("El lector tiene otro código. Copiar de nuevo el código que muestra la app, guardarlo y crear una versión nueva de la implementación.")
        if j.get("error"):
            x = str(j.get("detalle", ""))
            if re.search(r"Gmail is not defined|not enabled|has not been used", x):
                raise ErrorCorreo("Falta pegar el archivo appsscript.json en el lector, o no se creó una versión nueva después de pegarlo.")
            if re.search(r"permission|authoriz|scope", x, re.I):
                raise ErrorCorreo("Falta autorizar el lector. Volver a implementarlo y aceptar el permiso con la cuenta de la casilla.")
            if re.search(r"one day|per day|daily", x, re.I):
                raise ErrorCorreo("Se llegó al máximo de lecturas que Google permite en 24 horas. Lo cargado queda guardado y sigue sola desde ahí.")
            if re.search(r"too many|quota|limit|simultaneous", x, re.I):
                raise _MasDespacio()
            ultimo = f"Gmail respondió con un error: {x[:150]}"
            continue
        return j
    raise ErrorCorreo(ultimo)


def marca(direccion_):
    """Con varias casillas, cada una lleva su marca adelante de los identificadores. La misma que arma el celular."""
    h = 2166136261
    for x in direccion_.lower():
        h = ((h ^ ord(x)) * 16777619) & 0xFFFFFFFF
    return f"k{h:08x}"


PAUSA, HILO = threading.Event(), threading.local()  # la pausa frena solo la lectura, no lo que se busca o se abre a mano


def hablar(conf, tipo, **d):
    """Pide a la casilla de conf. Si no es la principal, los identificadores entran y salen con su marca."""
    if PAUSA.is_set() and getattr(HILO, "lee", False):
        raise ErrorCorreo("La lectura está en pausa.")
    t = conf.get("tag")
    if not t:
        return pedir(conf["url"], conf["clave"], tipo, **d)
    n = len(t) + 1
    if d.get("id"):
        d["id"] = d["id"][n:]
    if d.get("ids"):
        d["ids"] = [i[n:] for i in d["ids"]]
    j = pedir(conf["url"], conf["clave"], tipo, **d)
    if j.get("ids"):
        j["ids"] = [f"{t}:{i}" for i in j["ids"]]
    for m in j.get("mails", ()):
        m["id"] = f"{t}:{m['id']}"
    for o in j.get("hilos", ()):
        o["id"], o["hilo"] = f"{t}:{o['id']}", f"{t}:{o['hilo']}"
    return j


def propias(conf):
    return {x.lower() for x in (conf.get("casilla", ""), *conf.get("todas", ())) if x}


def cpr_de(de):
    """CPR que figura en el nombre o la dirección del remitente."""
    q = norm(" ".join(email.utils.parseaddr(de))).replace(".", "")
    if not re.search(r"CPR|CRP|(?:PREVENCION|PATRULLA) RURAL", q) or "CZSR" in q or "COORDINACION" in q:
        return None
    return cpr_en(q)


def superior(de):
    """En la Coordinación también interesan los mails de las sub coordinaciones: el CPR sale del contenido."""
    q = norm(de).replace(".", "")
    return PERFIL["varias"] and bool(re.search(r"CZSR|COORDINACION|SUB ?COORD", q))


def interesa(de, asunto, conocido, fecha=0):
    """fecha: del mail, en milisegundos. Planillas, cumplimientos y radiogramas solo se leen si son recientes."""
    a = norm(asunto)
    if SENAL.search(a):
        return True
    return bool(conocido) and (not RUIDO.search(a) or fecha / 1000 > time.time() - (400 if re.search(r"EXCES\w*.{0,20}VELOC", a) else DIAS_PLANILLAS) * 86400)


def porque(de, propio, conocido):
    """Por qué un mail con adjuntos quedó afuera: es propio, no es de un CPR ni parece un parte, o es una planilla vieja."""
    return "propio" if propio else "viejo" if conocido else "otro"


def leer_agenda(conf, ya):
    """Invitaciones, reuniones y actos del último año. Hace falta el lector 3."""
    if conf.get("version", 1) < 3:
        return []
    desde, faltan, pag, r = int(time.time()) - 365 * 86400, [], None, []
    if conf.get("agenda"):
        desde = max(desde, int(conf["agenda"]) - 5 * 86400)
    empezo = int(time.time())
    while True:
        j = hablar(conf, "listar", desde=desde, pag=pag, agenda=True)
        faltan += [i for i in j["ids"] if not ya(i)]
        pag = j.get("pag")
        if not pag:
            break
    casilla = propias(conf)
    for k in range(0, len(faltan), 20):
        r += [m for m in hablar(conf, "textos", ids=faltan[k:k + 20])["mails"] if email.utils.parseaddr(m["de"])[1].lower() not in casilla]
    conf["agenda"] = empezo
    return r


PROPIA = PERFIL["propia"]


def leer_ordenes(conf, guardados):
    """Órdenes y radiogramas de los últimos 90 días y quién los contestó. guardados: {hilo: datos}. Hace falta el lector 4."""
    if conf.get("version", 1) < 4:
        return []
    empezo, r, vistos = int(time.time()), [], {d["id"] for d in guardados.values()}
    desde = max(empezo - 90 * 86400, int(conf.get("ordenes") or 0) - 3 * 86400)
    ids = []
    for cual in ("env", "rec"):
        pag = None
        while True:
            j = hablar(conf, "listar", desde=desde, pag=pag, ordenes=cual)
            ids += [i for i in j["ids"] if i not in vistos]
            pag = j.get("pag")
            if not pag:
                break
    if empezo - int(conf.get("ordenes_repaso") or 0) > (0 if PRUEBA else 3000):  # las recientes se vuelven a mirar: pueden haber contestado
        ids += [d["id"] for d in guardados.values() if d["fecha"] / 1000 > empezo - 21 * 86400 and str(d["id"]).partition(":")[0] == (conf.get("tag") or str(d["id"]))]
        conf["ordenes_repaso"] = empezo
    ids = list(dict.fromkeys(ids))
    for k in range(0, len(ids), 20):
        r += hablar(conf, "hilos", ids=ids[k:k + 20])["hilos"]
    conf["ordenes"] = empezo
    return r


def leer_enviados(conf, ya, procesar, anotar):
    """Cumplimientos y radiogramas que mandó la propia sub coordinación, de los últimos 100 días. Hace falta el lector 3."""
    if conf.get("version", 1) < 3:
        return
    empezo, faltan, pag, xls = int(time.time()), [], None, {"xls": True, "omitir": OMITIR.pattern}
    desde = max(empezo - DIAS_PLANILLAS * 86400, int(conf.get("enviados") or 0) - 3 * 86400)
    while True:
        j = hablar(conf, "listar", desde=desde, pag=pag, enviados=True, **xls)
        faltan += [i for i in j["ids"] if not ya(i)]
        pag = j.get("pag")
        if not pag:
            break
    for k in range(0, len(faltan), 50):
        cola = {m["id"]: m for m in hablar(conf, "datos", ids=faltan[k:k + 50])["mails"]}
        while cola:
            r = hablar(conf, "bajar", ids=list(cola)[:8], **xls)["mails"]
            if not r:
                raise ErrorCorreo("El lector no entregó los adjuntos enviados. Se reintenta en la próxima lectura.")
            for m in r:
                d = cola.pop(m["id"])
                f = datetime.fromtimestamp(d["fecha"] / 1000, ARGENTINA).strftime("%Y-%m-%d %H:%M")
                for a in m["adj"]:
                    if a.get("b64") and not a["pdf"]:
                        procesar(base64.b64decode(a["b64"] + "=="), a["nombre"], d["asunto"][:300], f)
                anotar(m["id"])
    conf["enviados"] = empezo


A_SUPER = re.compile(r"SUPERINT|SUPER\s*(?:\d|OPER|AVL|SEG)|(?:OPER\w*|AVL|ESTADISTICA\w*)\s+SUPER")  # destinatario: la Superintendencia


def leer_definitivos(conf, ya, procesar, anotar, parar=lambda: False):
    """Partes que la propia casilla mandó a la Superintendencia, de todo el período: son la versión definitiva. Hace falta el lector 4."""
    if conf.get("version", 1) < 4 or not PERFIL["superior"]:
        return
    empezo, faltan, pag, va = int(time.time()), [], None, []
    desde = int(datetime.combine(date.fromisoformat(conf["desde"]), datetime.min.time(), ARGENTINA).timestamp())
    if conf.get("definitivos"):
        desde = max(desde, int(conf["definitivos"]) - 3 * 86400)
    while True:
        j = hablar(conf, "listar", desde=desde, pag=pag, enviados=True)
        faltan += [i for i in j["ids"] if not ya(i)]
        pag = j.get("pag")
        if not pag:
            break
    for k in range(0, len(faltan), 50):
        ms = hablar(conf, "datos", ids=faltan[k:k + 50])["mails"]
        si = {m["id"]: m for m in ms if SENAL.search(norm(m["asunto"]))}
        for m in ms:
            if m["id"] not in si:
                anotar(m["id"])
        l = list(si)
        for n in range(0, len(l), 20):
            for h in hablar(conf, "hilos", ids=l[n:n + 20])["hilos"]:
                if A_SUPER.search(norm(h.get("para") or "")):
                    va.append((si[h["id"]]["fecha"], h["id"], si[h["id"]]["asunto"]))
                else:
                    anotar(h["id"])  # a un CPR se le puede devolver un parte para corregir: esa no es la definitiva
    va = sorted(set(va))
    while va:
        if parar():
            raise ErrorCorreo("La lectura se detuvo para cambiar la configuración.")
        g = {x[1]: x for x in va[:6]}
        r = hablar(conf, "bajar", ids=list(g))["mails"]
        if not r:
            raise ErrorCorreo("El lector no entregó los partes enviados. Se reintenta en la próxima lectura.")
        for m in r:
            f, i, asunto = g[m["id"]]
            for a in m["adj"]:
                if a.get("b64") and not a["pdf"]:
                    procesar(i, base64.b64decode(a["b64"] + "=="), a["nombre"], asunto[:300], datetime.fromtimestamp(f / 1000, ARGENTINA).strftime("%Y-%m-%d %H:%M"))
            anotar(i)
        hechos = {m["id"] for m in r}
        va = [x for x in va if x[1] not in hechos]
    conf["definitivos"] = empezo


class Ritmo:
    """Avance de la lectura entre todas las casillas y cuánto falta, según lo que se leyó en los últimos minutos."""

    def __init__(self, reloj=time.time):
        self.reloj, self.base, self.total, self.mues = reloj, 0, 0, []

    def dato(self, n, t):
        """[revisados, total, segundos que faltan o None]"""
        n, t = n + self.base, self.total or t
        h = self.reloj()
        if not t:
            return [n, 0, None]
        n = min(n, t)
        if not self.mues or n > self.mues[-1][1]:
            self.mues.append((h, n))
        while len(self.mues) > 2 and h - self.mues[1][0] > 600:
            self.mues.pop(0)
        dt, dn = h - self.mues[0][0], n - self.mues[0][1]
        s = round((t - n) * dt / dn) if dt >= 45 and dn >= 15 or dt >= 300 and dn >= 3 else None
        return [n, t, s if s is not None and s < 86400 else None]  # después de una pausa larga no se arriesga un número


def contar(conf, parar, avance=lambda n: None):
    """Los ids de todos los mails del período de una casilla que todavía no terminó su primera lectura."""
    if conf.get("version", 1) < VERSION:
        conf["version"] = hablar(conf, "quien").get("version", 1)
    xls = {"xls": True, "omitir": OMITIR.pattern} if conf["version"] >= 2 else {}
    desde = int(datetime.combine(date.fromisoformat(conf["desde"]), datetime.min.time(), ARGENTINA).timestamp())
    l, pag = [], None
    while True:
        if parar():
            raise ErrorCorreo("La lectura se detuvo para cambiar la configuración.")
        r = hablar(conf, "listar", desde=desde, pag=pag, **xls)
        l += r["ids"]
        avance(len(l))
        pag = r.get("pag")
        if not pag:
            return list(dict.fromkeys(l))


def tipo_mail(asunto):
    q = norm(asunto or "")
    return next((k for k, r in TIPOS if r.search(q)), "otr")


def leer_nuevos(conf, ya_leido, conocido, procesar, avanzar, avance, parar):
    """ya_leido(id), conocido(de) -> CPR o None, procesar(info, adjuntos), avanzar(ids, ultima). Devuelve cuántos mails nuevos leyó."""
    def pide(tipo, **d):
        if parar():
            raise ErrorCorreo("La lectura se detuvo para cambiar la configuración.")
        return hablar(conf, tipo, **d)
    empezo = int(time.time())
    if conf.get("version", 1) < VERSION:
        conf["version"] = pide("quien").get("version", 1)
    xls = {"xls": True, "omitir": OMITIR.pattern} if conf["version"] >= 2 else {}
    desde = int(datetime.combine(date.fromisoformat(conf["desde"]), datetime.min.time(), ARGENTINA).timestamp())
    desde_conf = desde
    if conf.get("ultima"):
        desde = max(desde, int(conf["ultima"]) - 3 * 86400)  # margen por si un mail entró tarde
    lista = conf.pop("_lista", None)  # ya se contaron, para saber el total entre todas las casillas
    faltan, pag = [i for i in lista or [] if not ya_leido(i)], None
    while lista is None:
        r = pide("listar", desde=desde, pag=pag, **xls)
        faltan += [i for i in r["ids"] if not ya_leido(i)]
        avance(len(faltan), 0)
        pag = r.get("pag")
        if not pag:
            break
    if conf.get("ultima") and conf.get("repaso", 0) < (3 if conf["version"] >= 2 else 1):
        # primera lectura con esta versión: vuelve por lo que antes se salteaba (radiogramas y, con el lector nuevo, Excel)
        viejos, pag = [], None
        while True:
            r = pide("listar", desde=max(empezo - DIAS_PLANILLAS * 86400, desde_conf), pag=pag, **xls)
            viejos += [i for i in r["ids"] if i not in faltan]
            pag = r.get("pag")
            if not pag:
                break
        for k in range(0, len(viejos), 50):
            faltan += [m["id"] for m in pide("datos", ids=viejos[k:k + 50])["mails"] if conocido(m["de"]) and not SENAL.search(norm(m["asunto"]))]
    conf["repaso"] = 3 if conf["version"] >= 2 else 1  # 3: también traslados y carrera del personal
    # por tandas, de lo más nuevo a lo más viejo: lo reciente aparece enseguida, y si se corta no se repite lo ya revisado.
    # adentro de cada tanda, al revés: una versión corregida pisa a la anterior
    casilla, faltan, total, vistos = propias(conf), list(dict.fromkeys(faltan)), 0, 0
    avance(0, len(faltan))
    for k in range(0, len(faltan), TANDA):
        cola = []
        for n in range(k, min(k + TANDA, len(faltan)), 50):
            ajenos, por = [], {}
            for m in pide("datos", ids=faltan[n:min(n + 50, k + TANDA)])["mails"]:
                dir_ = email.utils.parseaddr(m["de"])[1].lower()
                cpr = conocido(m["de"])
                sirve = dir_ not in casilla and interesa(m["de"], m["asunto"], cpr or superior(m["de"]), m["fecha"])
                if sirve and tipo_mail(m["asunto"]) in conf.get("no", ()):  # un tipo que este equipo no lee
                    ajenos.append(m["id"])
                    por[m["id"]] = "tipo:" + tipo_mail(m["asunto"])
                elif sirve:
                    cola.append((m["fecha"], m["id"], m, dir_, cpr))
                else:
                    ajenos.append(m["id"])
                    por[m["id"]] = porque(m["de"], dir_ in casilla, cpr or superior(m["de"]))
            avanzar(ajenos, None, por)
            vistos += len(ajenos)
            avance(vistos, len(faltan))
        cola = sorted({x[1]: x for x in cola}.values(), key=lambda x: x[:2])
        total += len(cola)
        while cola:
            g = {x[1]: x for x in cola[:8]}
            r = pide("bajar", ids=list(g), pdf=True, **xls)["mails"]
            if not r:
                raise ErrorCorreo("El lector no entregó los adjuntos. Se reintenta en la próxima lectura.")
            for m in r:
                f, i, d, dir_, cpr = g[m["id"]]
                adj = [("pdf" if a["pdf"] else "word", a["nombre"], base64.b64decode(a["b64"] + "==") if a.get("b64") else b"") for a in m["adj"]]
                q = "sin"
                if adj:
                    q = procesar({"id": i, "mid": d["mid"].strip() or "g:" + i, "de": dir_, "asunto": d["asunto"][:300], "cpr": cpr,
                                  "fecha": datetime.fromtimestamp(f / 1000, ARGENTINA).strftime("%Y-%m-%d %H:%M")}, adj)
                avanzar([i], None, {i: q} if q else None)
            hechos = {m["id"] for m in r}
            cola = [x for x in cola if x[1] not in hechos]
            vistos += len(hechos)
            avance(vistos, len(faltan))
    avanzar([], empezo)
    return total
