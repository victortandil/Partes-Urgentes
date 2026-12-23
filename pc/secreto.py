"""Guarda la contraseña del mail cifrada con la cuenta de Windows (DPAPI)."""
import base64
import sys

CIFRA = sys.platform == "win32"


class NoSePuede(Exception):
    pass


def _dpapi(datos, cifrar):
    import ctypes
    from ctypes import wintypes

    class Blob(ctypes.Structure):
        _fields_ = [("largo", wintypes.DWORD), ("datos", ctypes.POINTER(ctypes.c_char))]
    buf = ctypes.create_string_buffer(datos, len(datos))
    ent = Blob(len(datos), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char)))
    sal = Blob()
    f = ctypes.windll.crypt32.CryptProtectData if cifrar else ctypes.windll.crypt32.CryptUnprotectData
    f.argtypes = [ctypes.POINTER(Blob), ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p,
                  wintypes.DWORD, ctypes.POINTER(Blob)]
    f.restype = wintypes.BOOL
    if not f(ctypes.byref(ent), None, None, None, None, 1, ctypes.byref(sal)):
        raise NoSePuede("No se pudo leer la contraseña guardada del mail. Volver a ponerla en Ajustes.")
    try:
        return ctypes.string_at(sal.datos, sal.largo)
    finally:
        libre = ctypes.windll.kernel32.LocalFree
        libre.argtypes = [ctypes.c_void_p]
        libre(ctypes.cast(sal.datos, ctypes.c_void_p))


def cifrar(s):
    if CIFRA:
        return "win:" + base64.b64encode(_dpapi(s.encode(), True)).decode()
    return "txt:" + s


def descifrar(s):
    if s.startswith("win:"):
        if not CIFRA:
            raise NoSePuede("La contraseña del mail se guardó en otra PC. Volver a ponerla en Ajustes.")
        return _dpapi(base64.b64decode(s[4:]), False).decode()
    return s[4:]
