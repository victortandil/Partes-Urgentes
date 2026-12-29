"""Registro de errores del programa de la PC: qué falló, cuándo y cuántas veces. Sin datos de los partes."""
import faulthandler
import json
import logging
import re
import sys
import threading
import time
import traceback

TOPE, DIAS = 200, 60
_traba = threading.RLock()
_arch = _marca = _caida = None
RED = re.compile(r"conexi[oó]n|conectar|internet|no responde|timed out|urlopen|getaddrinfo", re.I)


def limpio(t):
    t = re.sub(r"https?://([^\s/\"']+)[^\s\"']*", r"\1", str(t or ""))
    t = re.sub(r"[\w.+-]+@[\w.-]+", "(mail)", t)
    t = re.sub(r"([\"'“«])(.*?)([\"'”»])", lambda m: m[0] if re.fullmatch(r"[a-z_][\w.]{0,38}", m[2]) else f"{m[1]}…{m[3]}", t)
    return re.sub(r"\s+", " ", re.sub(r"\d[\d.]{4,}", "…", t)).strip()[:240]


def leer():
    try:
        l = json.loads(_arch.read_text("utf-8"))
        return l if isinstance(l, list) else []
    except (OSError, ValueError, AttributeError):
        return []


def _poner(l):
    tmp = _arch.with_suffix(".tmp")
    tmp.write_text(json.dumps(l, ensure_ascii=False), "utf-8")
    tmp.replace(_arch)


def anotar(tipo, donde, m, x=""):
    m = limpio(m)
    if not _arch or not m:
        return
    t = int(time.time() * 1000)
    with _traba:
        l = [y for y in leer() if t - y["t"] < DIAS * 864e5]
        y = next((y for y in l if (y["c"], y["d"], y["m"]) == (tipo, donde, m) and t - y["t"] < 864e5), None)
        if y:
            y.update(t=t, n=y["n"] + 1)
        else:
            import actualizar
            l.append({"t": t, "p": t, "n": 1, "c": tipo, "d": donde, "m": m, "x": limpio(x), "v": actualizar.VERSION})
        try:
            _poner(sorted(l, key=lambda y: -y["t"])[:TOPE])
        except OSError:
            pass  # sin lugar en el disco: no puede voltear la lectura


def borrar():
    with _traba:
        _poner([])


def _pila(e):
    return " < ".join(f"{f.filename.replace(chr(92), '/').rsplit('/', 1)[-1]}:{f.lineno}" for f in reversed(traceback.extract_tb(e.__traceback__)[-5:]))


class _Oyente(logging.Handler):
    """Toma lo que la app ya anota como advertencia o error. De los textos con datos (nombres de archivos) queda solo la parte fija."""
    def emit(self, r):
        try:
            if r.name.startswith("waitress") and r.levelno < logging.ERROR:
                return
            e = r.exc_info[1] if r.exc_info else None
            if e:
                m = re.sub(r"%\w", "…", str(r.msg)) + f": {type(e).__name__}: {e}"
                anotar("conexion" if isinstance(e, OSError) and RED.search(str(e)) else "falla", "programa", m, _pila(e))
            else:
                m = r.getMessage()
                anotar("conexion" if RED.search(m) else "lectura" if r.levelno < logging.ERROR else "falla", "programa", m)
        except Exception:
            pass


def iniciar(carpeta):
    """Al arrancar: si la vez anterior no se cerró como corresponde, queda anotado."""
    global _arch, _marca, _caida
    _arch, _marca = carpeta / "registro.json", carpeta / "abierta"
    caida = carpeta / "caida.txt"
    try:
        t = caida.read_text("utf-8", "replace") if caida.exists() else ""
        if t.strip():
            anotar("cierre", "programa", "El programa se cayó: " + t.strip().splitlines()[0], " < ".join(":".join(x) for x in re.findall(r'[\\/"](\w+\.py)", line (\d+)', t)[:5]))
        elif _marca.exists():
            anotar("aviso", "programa", "La vez anterior la app no se cerró con Salir: se apagó la PC o se cortó de golpe.")
        _marca.write_text(str(int(time.time())), "utf-8")
        _caida = open(caida, "w", encoding="utf-8")
        faulthandler.enable(_caida)
    except OSError:
        pass
    logging.getLogger().addHandler(_Oyente(logging.WARNING))
    antes = sys.excepthook

    def suelta(tipo, e, tb):
        if not issubclass(tipo, (KeyboardInterrupt, SystemExit)):
            anotar("cierre", "programa", f"{tipo.__name__}: {e}", _pila(e))
        antes(tipo, e, tb)
    sys.excepthook = suelta
    threading.excepthook = lambda a: a.exc_value and a.exc_type is not SystemExit and logging.error("Hilo caído", exc_info=(a.exc_type, a.exc_value, a.exc_traceback))


def cierre_normal():
    try:
        _marca and _marca.unlink()
    except OSError:
        pass
