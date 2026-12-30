"""Arranque de la app instalada en Windows: servidor, ventana e ícono junto al reloj."""
import json
import logging
import os
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser

from perfil import PERFIL

PUERTO = PERFIL["puerto"] + (1 if "--demo" in sys.argv else 0)
URL = f"http://localhost:{PUERTO}"


def viva():
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PUERTO}/api/estado", timeout=3) as r:
            return "instalado" in json.load(r)
    except (OSError, ValueError):
        return False


def ventana(ruta=""):
    """Abre la app en una ventana propia de Edge; si no está, en el navegador."""
    for v in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
        e = os.path.join(os.environ.get(v, ""), "Microsoft", "Edge", "Application", "msedge.exe")
        if os.path.isfile(e):
            subprocess.Popen([e, f"--app={URL}/{ruta}", "--window-size=1320,880"])
            return
    webbrowser.open(f"{URL}/{ruta}")


def main():
    if viva():
        ventana()
        return
    import app as m
    import actualizar
    m.preparar()
    threading.Thread(target=m.servir, daemon=True).start()
    if not m.DEMO:
        threading.Thread(target=actualizar.vigilar, args=(m.CASA / "actualizacion", m.se_puede_actualizar), daemon=True).start()
    for _ in range(60):
        if viva():
            break
        time.sleep(.5)
    else:
        logging.error("El servidor no arrancó")
        os._exit(1)
    logging.info("Versión %s en marcha", actualizar.VERSION)
    if "--fondo" not in sys.argv:
        ventana()
    if "--sin-icono" in sys.argv:
        threading.Event().wait()
    import pystray
    from PIL import Image
    i = pystray.Icon("partes", Image.open(m.BASE / "static" / "icono.png"), PERFIL["app"], pystray.Menu(
        pystray.MenuItem("Abrir " + PERFIL["app"], lambda i, _: ventana(), default=True),
        pystray.MenuItem("Salir (deja de leer mails)", lambda i, _: (m.registro.cierre_normal(), i.stop(), os._exit(0)))))
    import avisos
    avisos.equipo(i, ventana)
    i.run()


if __name__ == "__main__":
    main()
