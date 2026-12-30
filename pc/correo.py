"""Lectura de la casilla de Gmail por IMAP. Solo lee: no marca, mueve ni borra mails."""
import email
import email.policy
import email.utils
import imaplib
import re
from datetime import date, datetime, timedelta, timezone

from excel import OMITIR
from lector import norm

MESES = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
SERVIDOR = "imap.gmail.com"
MAX_MAIL = 40_000_000


class ErrorCorreo(Exception):
    pass


def limpiar(clave):
    """Google muestra la clave en grupos de cuatro; al copiarla vienen espacios, a veces de los que no se ven."""
    return re.sub(r"[\s\u00a0\u200b-\u200f\u202a-\u202e\u2060\ufeff-]+", "", clave)


def motivo(t):
    """Traduce la respuesta de Gmail a algo que se pueda resolver."""
    t = t.lower()
    if "application-specific" in t:
        return "Esa es la contraseña común de la cuenta. Gmail pide una contraseña de aplicación, de 16 letras."
    if "web login" in t or "webalert" in t or "web browser" in t:
        return "Gmail bloqueó el ingreso por seguridad. Entrar a esa casilla desde el navegador de esta PC, aceptar el aviso y probar de nuevo."
    if "too many" in t or "rate" in t:
        return "Gmail limitó las conexiones por un rato. Probar de nuevo en unos minutos."
    if "disabled" in t or "not enabled" in t:
        return "La cuenta no permite el acceso IMAP. Si es una cuenta institucional, lo habilita su administrador."
    return "Gmail no aceptó esa dirección con esa contraseña de aplicación. Revisar que la contraseña se haya creado en esta misma cuenta y que siga vigente: si se cambió la contraseña de la cuenta, hay que crear otra."


def todo_el_correo(m):
    """Nombre de la carpeta que reúne todo, también lo archivado y lo que está en etiquetas. Cambia con el idioma de la cuenta."""
    try:
        for x in m.list()[1] or []:
            t = re.search(rb'\(([^)]*)\) (?:"[^"]*"|NIL) (.+)$', x if isinstance(x, bytes) else b"")
            if t and b"\\All" in t[1].split():
                return t[2].strip().strip(b'"').decode("ascii")
    except (imaplib.IMAP4.error, UnicodeError, OSError):
        pass
    return None


def conectar(usuario, clave, carpeta="INBOX"):
    usuario, clave = limpiar(usuario), limpiar(clave)
    if not re.fullmatch(r"[A-Za-z]{16}", clave):
        raise ErrorCorreo(f"Eso no es una contraseña de aplicación: tiene que tener 16 letras, sin números, y la ingresada tiene {len(clave)} caracteres. "
                          "Se crea en myaccount.google.com/apppasswords, con la cuenta de la casilla.")
    try:
        m = imaplib.IMAP4_SSL(SERVIDOR, 993, timeout=40)
    except OSError as e:
        raise ErrorCorreo(f"No se pudo conectar con Gmail. Revisar la conexión a internet. ({e})")
    try:
        m.login(usuario, clave)
    except (imaplib.IMAP4.error, UnicodeError) as e:
        raise ErrorCorreo(motivo(str(e)))
    if carpeta.upper() == "INBOX":  # Recibidos no incluye los mails archivados en etiquetas
        carpeta = todo_el_correo(m) or carpeta
    nombre = '"' + carpeta.replace("\\", "").replace('"', "") + '"'
    try:
        ok, _ = m.select(nombre, readonly=True)
    except (imaplib.IMAP4.error, UnicodeError):
        ok = "NO"
    if ok != "OK":
        m.logout()
        raise ErrorCorreo(f"No existe la carpeta o etiqueta «{carpeta}» en Gmail.")
    m.carpeta_abierta = carpeta
    return m


def adjuntos(msg):
    r = []
    for p in msg.walk():
        if p.is_multipart():
            continue
        nombre = p.get_filename() or ""
        tipo = p.get_content_type()
        ext = nombre.lower().rsplit(".", 1)[-1]
        if ext in ("doc", "docx", "rtf") or "msword" in tipo or "wordprocessingml" in tipo or ext in ("xls", "xlsx") and not OMITIR.search(norm(nombre)):
            clase = "word"
        elif ext == "pdf" or tipo == "application/pdf":
            clase = "pdf"
        else:
            continue
        r.append((clase, nombre or "parte.docx", p.get_payload(decode=True) or b""))
    return r


def leer_nuevos(cfg, procesar, avanzar):
    """Recorre los mails nuevos. procesar(info, adjuntos) y avanzar(uidvalidity, uid) por cada uno."""
    m = conectar(cfg["usuario"], cfg["clave"], cfg["carpeta"])
    try:
        validez = (m.response("UIDVALIDITY")[1] or [b""])[0]
        validez = validez.decode() if isinstance(validez, bytes) else str(validez)
        validez = f"{m.carpeta_abierta}|{validez}"  # si cambia la carpeta, los números son otros
        ultimo = int(cfg.get("ultimo_uid") or 0) if cfg.get("uidvalidity") == validez else 0
        d = date.fromisoformat(cfg["desde"])
        desde = f"{d.day:02d}-{MESES[d.month - 1]}-{d.year}"
        rango = ["UID", f"{ultimo + 1}:*"] if ultimo else []
        ok, r = m.uid("SEARCH", None, *rango, "SINCE", desde)
        if ok != "OK":
            raise ErrorCorreo("Gmail no respondió a la búsqueda.")
        uids = sorted(u for u in map(int, (r[0] or b"").split()) if u > ultimo)
        for u in uids:
            _, est = m.uid("FETCH", str(u), "(RFC822.SIZE BODYSTRUCTURE)")
            e = str(est).lower()
            tam = re.search(r"rfc822\.size (\d+)", e)
            if re.search(r"\.docx?|msword|wordprocessingml|\.rtf|\.xlsx?|octet-stream|rfc822\"|\"pdf\"", e) \
                    and int(tam[1] if tam else 0) < MAX_MAIL:
                _, dat = m.uid("FETCH", str(u), "(BODY.PEEK[])")
                crudo = next((x[1] for x in dat or [] if isinstance(x, tuple)), None)
                if crudo is None:
                    raise ErrorCorreo("Gmail cortó la descarga de un mail; se reintenta en la próxima lectura.")
                msg = email.message_from_bytes(crudo, policy=email.policy.default)
                adj = adjuntos(msg)
                info = datos_mail(msg)
                if adj and info["de"] != limpiar(cfg["usuario"]).lower():  # lo que mandó la propia casilla no es un parte recibido
                    procesar(info, adj)
            avanzar(validez, u)
        return len(uids)
    except (imaplib.IMAP4.error, OSError) as e:
        raise ErrorCorreo(f"Se cortó la lectura de Gmail: {e}")
    finally:
        try:
            m.logout()
        except Exception:
            pass


def datos_mail(msg):
    def cab(n):
        try:
            return str(msg.get(n) or "")
        except Exception:
            return ""
    try:
        f = email.utils.parsedate_to_datetime(cab("Date"))
        if f.tzinfo:
            f = f.astimezone(timezone(timedelta(hours=-3)))
        f = f.strftime("%Y-%m-%d %H:%M")
    except Exception:
        f = datetime.now().strftime("%Y-%m-%d %H:%M")
    return {"mid": cab("Message-ID").strip(), "de": email.utils.parseaddr(cab("From"))[1].lower(),
            "asunto": cab("Subject")[:300], "fecha": f}
