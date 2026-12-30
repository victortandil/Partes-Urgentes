import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pc"))
import correo
V = []
class Falso:
    r = None
    def __init__(s, *a, **k): pass
    def login(s, u, c):
        V.append((u, c)); c.encode("ascii"); u.encode("ascii")
        if s.r: raise correo.imaplib.IMAP4.error(s.r)
    carpetas, elegida = [], ""
    def list(s): return "OK", s.carpetas
    def select(s, n, **k): Falso.elegida = n; return "OK", []
    def logout(s): pass
correo.imaplib.IMAP4_SSL = Falso
def error(u, c, r=None):
    Falso.r = r
    try: correo.conectar(u, c); return ""
    except correo.ErrorCorreo as e: return str(e)
for c in ("abcd efgh ijkl mnop", "abcd\u00a0efgh\u00a0ijkl\u00a0mnop", "\u200babcdefghijklmnop\ufeff\n"):
    assert not error(" casilla@gmail.com\u00a0", c) and V[-1] == ("casilla@gmail.com", "abcdefghijklmnop"), c
n = len(V); assert "16 letras" in error("a@gmail.com", "MiClave2026") and len(V) == n  # no manda a Gmail la contraseña común
B = "abcdefghijklmnop"
assert "común" in error("a@gmail.com", B, "[ALERT] Application-specific password required"); assert "bloqueó" in error("a@gmail.com", B, "[ALERT] Please log in via your web browser"); assert "no aceptó" in error("a@gmail.com", B, "[AUTHENTICATIONFAILED] Invalid credentials (Failure)")
# lo archivado en etiquetas no está en Recibidos: se lee la carpeta con todo el correo, se llame como se llame
def abre(carpeta, *l): Falso.r = None; Falso.carpetas = list(l); correo.conectar("a@gmail.com", B, carpeta); return Falso.elegida
assert abre("INBOX", b'(\\HasNoChildren) "/" "INBOX"', b'(\\All \\HasNoChildren) "/" "[Gmail]/Todos"') == '"[Gmail]/Todos"', Falso.elegida
assert abre("INBOX", b'(\\HasNoChildren) "/" "INBOX"') == '"INBOX"' and abre("Partes", b'(\\All) "/" "[Gmail]/All Mail"') == '"Partes"'
print("TODO BIEN")
