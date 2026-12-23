"""Lectura de la casilla de Gmail por IMAP. Solo lee: no marca, mueve ni borra mails."""
import email
import email.policy
import email.utils
import imaplib
import re
from datetime import date, datetime, timedelta, timezone

MESES = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
SERVIDOR = "imap.gmail.com"
MAX_MAIL = 40_000_000


class ErrorCorreo(Exception):
    pass


def conectar(usuario, clave, carpeta="INBOX"):
    try:
        m = imaplib.IMAP4_SSL(SERVIDOR, 993, timeout=40)
    except OSError as e:
        raise ErrorCorreo(f"No se pudo conectar con Gmail. Revisar la conexión a internet. ({e})")
    try:
        m.login(usuario, clave.replace(" ", ""))
    except (imaplib.IMAP4.error, UnicodeError):
        raise ErrorCorreo("Gmail rechazó el usuario o la contraseña de aplicación.")
    nombre = '"' + carpeta.replace("\\", "").replace('"', "") + '"'
    try:
        ok, _ = m.select(nombre, readonly=True)
    except (imaplib.IMAP4.error, UnicodeError):
        ok = "NO"
    if ok != "OK":
        m.logout()
        raise ErrorCorreo(f"No existe la carpeta o etiqueta «{carpeta}» en Gmail.")
    return m


def adjuntos(msg):
    r = []
    for p in msg.walk():
        if p.is_multipart():
            continue
        nombre = p.get_filename() or ""
        tipo = p.get_content_type()
        ext = nombre.lower().rsplit(".", 1)[-1]
        if ext in ("doc", "docx", "rtf") or "msword" in tipo or "wordprocessingml" in tipo:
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
            if re.search(r"\.docx?|msword|wordprocessingml|\.rtf|octet-stream|rfc822\"|\"pdf\"", e) \
                    and int(tam[1] if tam else 0) < MAX_MAIL:
                _, dat = m.uid("FETCH", str(u), "(BODY.PEEK[])")
                crudo = next((x[1] for x in dat or [] if isinstance(x, tuple)), None)
                if crudo is None:
                    raise ErrorCorreo("Gmail cortó la descarga de un mail; se reintenta en la próxima lectura.")
                msg = email.message_from_bytes(crudo, policy=email.policy.default)
                adj = adjuntos(msg)
                if adj:
                    procesar(datos_mail(msg), adj)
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
