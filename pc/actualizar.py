"""Busca versiones nuevas en GitHub y las instala. Solo actúa en la app instalada en Windows."""
import hashlib
import json
import logging
import os
import re
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

import registro
from perfil import PERFIL

REPO = "victortandil/Partes-Urgentes"
API = os.environ.get("PARTES_PRUEBA_VERSIONES") or f"https://api.github.com/repos/{REPO}/releases/latest"
ARCHIVO = PERFIL["instalador"]
INSTALADA = bool(getattr(sys, "frozen", False)) and sys.platform == "win32"
RAIZ = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent))

try:
    VERSION = re.search(r"^name=(.+)$", (RAIZ / "version.properties").read_text(), re.M)[1].strip()
except (OSError, TypeError):
    VERSION = "0.0.0"

estado = {"version": VERSION, "nueva": None, "notas": "", "bajando": None, "error": ""}
_hallada = {}
_traba = threading.Lock()


def numeros(v):
    return tuple(int(x) for x in re.findall(r"\d+", v)[:3])


def _abrir(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Partes-Urgentes", "Accept": "application/vnd.github+json"}), timeout=30)


def buscar():
    with _abrir(API) as r:
        j = json.load(r)
    a = next((x for x in j.get("assets", []) if x["name"] == ARCHIVO), None)
    if a and numeros(j["tag_name"]) > numeros(VERSION):
        _hallada.update(url=a["browser_download_url"], tam=a["size"], sha=(a.get("digest") or "").removeprefix("sha256:"))
        estado.update(nueva=j["tag_name"].lstrip("v"), notas=str(j.get("body") or "")[:3000])
    else:
        estado.update(nueva=None, notas="")
    return estado["nueva"]


def _intentos(carpeta):
    try:
        j = json.loads((Path(carpeta) / "intentos.json").read_text())
        return j["n"] if j["v"] == estado["nueva"] else 0
    except (OSError, ValueError, KeyError, TypeError):
        return 0


def toca(carpeta):
    """Si corresponde actualizar sin que lo pidan. Después de dos intentos con la misma versión queda solo el botón."""
    return bool(INSTALADA and estado["nueva"] and estado["bajando"] is None and _intentos(carpeta) < 2)


def instalar(carpeta, al_salir):
    """Baja el instalador, comprueba que esté entero y lo corre. La app se cierra y vuelve a abrirse sola."""
    if not INSTALADA:
        raise RuntimeError("La actualización automática funciona en la app instalada en Windows.")
    if not _hallada:
        raise RuntimeError("No hay una versión nueva.")
    if not _traba.acquire(blocking=False):
        return

    def tarea():
        try:
            estado.update(bajando=0, error="")
            Path(carpeta).mkdir(parents=True, exist_ok=True)
            (Path(carpeta) / "intentos.json").write_text(json.dumps({"v": estado["nueva"], "n": _intentos(carpeta) + 1}))
            destino, h, n = Path(carpeta) / ARCHIVO, hashlib.sha256(), 0
            with _abrir(_hallada["url"]) as r, open(destino, "wb") as f:
                while b := r.read(1 << 18):
                    f.write(b)
                    h.update(b)
                    n += len(b)
                    estado["bajando"] = min(99, n * 100 // max(1, _hallada["tam"]))
            if n != _hallada["tam"] or not _hallada["sha"] or h.hexdigest() != _hallada["sha"]:
                raise ValueError("La descarga llegó incompleta. Probar de nuevo.")
            estado["bajando"] = 100
            time.sleep(1.5)  # deja que la pantalla muestre que está instalando
            subprocess.Popen([str(destino), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/ABRIR=1", f"/LOG={Path(carpeta) / 'instalacion.log'}"],
                             creationflags=0x00000008 | 0x00000200, close_fds=True)
            al_salir()
        except Exception as e:
            logging.exception("Error al actualizar")
            estado.update(bajando=None, error=str(e) if isinstance(e, ValueError) else "No se pudo descargar la versión nueva. Revisar internet y probar de nuevo.")
        finally:
            _traba.release()
    threading.Thread(target=tarea, daemon=True).start()


def vigilar(carpeta, libre):
    """Busca al arrancar y cada hora. Si nadie está usando la app, instala la versión nueva y se vuelve a abrir."""
    while True:
        try:
            buscar()
        except Exception as e:
            logging.info("No se pudo buscar una versión nueva: %s", e)
        for _ in range(60):
            time.sleep(60 if "PARTES_PRUEBA_OCIO" not in os.environ else 1)
            try:
                if toca(carpeta) and libre():
                    logging.info("Se actualiza sola a la %s", estado["nueva"])
                    instalar(carpeta, lambda: (registro.cierre_normal(), os._exit(0)))
            except Exception:
                logging.exception("Actualización automática")
