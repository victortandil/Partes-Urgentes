"""Lee la casilla con el lector que se instala dentro de la cuenta de Google (Apps Script), sin contraseña de Gmail.

Cada equipo vinculado tiene la dirección del lector y una clave. El lector guarda solo la huella de esa clave."""
import base64
import email.utils
import hashlib
import json
import os
import re
import secrets
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from correo import ErrorCorreo
from excel import OMITIR
from lector import norm

PRUEBA = os.environ.get("PARTES_PRUEBA_LECTOR", "")  # solo para las pruebas automáticas
DIRECCION = re.compile(r"https://script\.google\.com/(?:a/macros/[\w.-]+/|macros/(?:u/\d+/)?)s/[\w-]{20,}/exec")
RUIDO = re.compile(r"PLANIL|CHOFER|\bAVL\b|\bALV\b|RADIOGRAMA|\bRAD\b|CIRCULAR|ORDEN DE SERVICIO|SUSPEN|(?:BAJA|SALIDA|VIAJE)\s+(?:DE\s+)?MOVIL|\bJPK\b|\bRAT\b")
DIAS_PLANILLAS = 100  # planillas, cumplimientos y radiogramas: solo los recientes
VERSION = 4  # la del código que se pega en Google; la 2 también entrega Excel la 3, el texto de las invitaciones, y la 4, quién contestó las órdenes
SENAL = re.compile(r"\bP\.?\s?U\b|PARTE\s+URG|INFRAC|ABIGEATO|HURTO|\bROBO|ILICITO|DENUNCIA")
ARGENTINA = timezone(timedelta(hours=-3))


def clave_nueva():
    return secrets.token_urlsafe(32)


def codigo(clave):
    base = Path(__file__).resolve().parent
    return {"codigo": (base / "lector_google.gs").read_text("utf-8").replace("__HUELLA__", hashlib.sha256(clave.encode()).hexdigest()),
            "manifiesto": (base / "lector_google.json").read_text("utf-8")}


def direccion(t):
    t = str(t or "").strip()
    if PRUEBA and t == PRUEBA:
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
TOPE, VENTANA, _usos = 4800, 1.2 if PRUEBA else 62, []


def _cupo(n):
    while True:
        h = time.monotonic()
        _usos[:] = [x for x in _usos if h - x[0] < VENTANA]
        if not _usos or sum(x[1] for x in _usos) + n <= TOPE:
            _usos.append((h, n))
            return
        time.sleep(max(0.05, _usos[0][0] + VENTANA - h + 0.05))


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
    _cupo({"datos": 20, "textos": 20, "hilos": 40, "buscar": 405, "adjunto": 45, "bajar": 100}.get(tipo, 5) * max(1, len(d.get("ids", ()))))
    cuerpo = json.dumps({"k": clave, "t": tipo, **d}).encode()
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


def cpr_de(de):
    """CPR que figura en el nombre o la dirección del remitente."""
    q = norm(" ".join(email.utils.parseaddr(de))).replace(".", "")
    if "CPR" not in q and "PREVENCION RURAL" not in q:
        return None
    return next((c for k, c in (("AZUL", "Azul"), ("JUAREZ", "Juárez"), ("RAUCH", "Rauch"), ("FLORES", "Las Flores"), ("TANDIL", "Tandil")) if k in q), None)


def interesa(de, asunto, conocido, fecha=0):
    """fecha: del mail, en milisegundos. Planillas, cumplimientos y radiogramas solo se leen si son recientes."""
    a = norm(asunto)
    if SENAL.search(a):
        return True
    return bool(conocido) and (not RUIDO.search(a) or fecha / 1000 > time.time() - (400 if re.search(r"EXCES\w*.{0,20}VELOC", a) else DIAS_PLANILLAS) * 86400)


def leer_agenda(conf, ya):
    """Invitaciones, reuniones y actos del último año. Hace falta el lector 3."""
    if conf.get("version", 1) < 3:
        return []
    desde, faltan, pag, r = int(time.time()) - 365 * 86400, [], None, []
    if conf.get("agenda"):
        desde = max(desde, int(conf["agenda"]) - 5 * 86400)
    empezo = int(time.time())
    while True:
        j = pedir(conf["url"], conf["clave"], "listar", desde=desde, pag=pag, agenda=True)
        faltan += [i for i in j["ids"] if not ya(i)]
        pag = j.get("pag")
        if not pag:
            break
    casilla = conf.get("casilla", "").lower()
    for k in range(0, len(faltan), 20):
        r += [m for m in pedir(conf["url"], conf["clave"], "textos", ids=faltan[k:k + 20])["mails"] if email.utils.parseaddr(m["de"])[1].lower() != casilla]
    conf["agenda"] = empezo
    return r


PROPIA = "Sub Coordinación"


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
            j = pedir(conf["url"], conf["clave"], "listar", desde=desde, pag=pag, ordenes=cual)
            ids += [i for i in j["ids"] if i not in vistos]
            pag = j.get("pag")
            if not pag:
                break
    if empezo - int(conf.get("ordenes_repaso") or 0) > (0 if PRUEBA else 3000):  # las recientes se vuelven a mirar: pueden haber contestado
        ids += [d["id"] for d in guardados.values() if d["fecha"] / 1000 > empezo - 21 * 86400]
        conf["ordenes_repaso"] = empezo
    ids = list(dict.fromkeys(ids))
    for k in range(0, len(ids), 20):
        r += pedir(conf["url"], conf["clave"], "hilos", ids=ids[k:k + 20])["hilos"]
    conf["ordenes"] = empezo
    return r


def leer_enviados(conf, ya, procesar, anotar):
    """Cumplimientos y radiogramas que mandó la propia sub coordinación, de los últimos 100 días. Hace falta el lector 3."""
    if conf.get("version", 1) < 3:
        return
    empezo, faltan, pag, xls = int(time.time()), [], None, {"xls": True, "omitir": OMITIR.pattern}
    desde = max(empezo - DIAS_PLANILLAS * 86400, int(conf.get("enviados") or 0) - 3 * 86400)
    while True:
        j = pedir(conf["url"], conf["clave"], "listar", desde=desde, pag=pag, enviados=True, **xls)
        faltan += [i for i in j["ids"] if not ya(i)]
        pag = j.get("pag")
        if not pag:
            break
    for k in range(0, len(faltan), 50):
        cola = {m["id"]: m for m in pedir(conf["url"], conf["clave"], "datos", ids=faltan[k:k + 50])["mails"]}
        while cola:
            r = pedir(conf["url"], conf["clave"], "bajar", ids=list(cola)[:8], **xls)["mails"]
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


def leer_nuevos(conf, ya_leido, conocido, procesar, avanzar, avance, parar):
    """ya_leido(id), conocido(de) -> CPR o None, procesar(info, adjuntos), avanzar(ids, ultima). Devuelve cuántos mails nuevos leyó."""
    def hablar(tipo, **d):
        if parar():
            raise ErrorCorreo("La lectura se detuvo para cambiar la configuración.")
        return pedir(conf["url"], conf["clave"], tipo, **d)
    empezo = int(time.time())
    if conf.get("version", 1) < VERSION:
        conf["version"] = hablar("quien").get("version", 1)
    xls = {"xls": True, "omitir": OMITIR.pattern} if conf["version"] >= 2 else {}
    desde = int(datetime.combine(date.fromisoformat(conf["desde"]), datetime.min.time(), ARGENTINA).timestamp())
    desde_conf = desde
    if conf.get("ultima"):
        desde = max(desde, int(conf["ultima"]) - 3 * 86400)  # margen por si un mail entró tarde
    faltan, pag = [], None
    while True:
        r = hablar("listar", desde=desde, pag=pag, **xls)
        faltan += [i for i in r["ids"] if not ya_leido(i)]
        pag = r.get("pag")
        if not pag:
            break
    if conf.get("ultima") and conf.get("repaso", 0) < (3 if conf["version"] >= 2 else 1):
        # primera lectura con esta versión: vuelve por lo que antes se salteaba (radiogramas y, con el lector nuevo, Excel)
        viejos, pag = [], None
        while True:
            r = hablar("listar", desde=max(empezo - DIAS_PLANILLAS * 86400, desde_conf), pag=pag, **xls)
            viejos += [i for i in r["ids"] if i not in faltan]
            pag = r.get("pag")
            if not pag:
                break
        for k in range(0, len(viejos), 50):
            faltan += [m["id"] for m in hablar("datos", ids=viejos[k:k + 50])["mails"] if conocido(m["de"]) and not SENAL.search(norm(m["asunto"]))]
    conf["repaso"] = 3 if conf["version"] >= 2 else 1  # 3: también traslados y carrera del personal
    casilla, cola = conf.get("casilla", "").lower(), []
    for k in range(0, len(faltan), 50):
        ajenos = []
        for m in hablar("datos", ids=faltan[k:k + 50])["mails"]:
            dir_ = email.utils.parseaddr(m["de"])[1].lower()
            cpr = conocido(m["de"])
            if dir_ != casilla and interesa(m["de"], m["asunto"], cpr, m["fecha"]):
                cola.append((m["fecha"], m["id"], m, dir_, cpr))
            else:
                ajenos.append(m["id"])
        avanzar(ajenos, None)
    cola = sorted({x[1]: x for x in cola}.values(), key=lambda x: x[:2])  # de lo más viejo a lo más nuevo: una versión corregida pisa a la anterior
    total = len(cola)
    avance(0, total)
    while cola:
        g = {x[1]: x for x in cola[:8]}
        r = hablar("bajar", ids=list(g), pdf=True, **xls)["mails"]
        if not r:
            raise ErrorCorreo("El lector no entregó los adjuntos. Se reintenta en la próxima lectura.")
        for m in r:
            f, i, d, dir_, cpr = g[m["id"]]
            adj = [("pdf" if a["pdf"] else "word", a["nombre"], base64.b64decode(a["b64"] + "==") if a.get("b64") else b"") for a in m["adj"]]
            if adj:
                procesar({"mid": d["mid"].strip() or "g:" + i, "de": dir_, "asunto": d["asunto"][:300], "cpr": cpr,
                          "fecha": datetime.fromtimestamp(f / 1000, ARGENTINA).strftime("%Y-%m-%d %H:%M")}, adj)
            avanzar([i], None)
        hechos = {m["id"] for m in r}
        cola = [x for x in cola if x[1] not in hechos]
        avance(total - len(cola), total)
    avanzar([], empezo)
    return total
