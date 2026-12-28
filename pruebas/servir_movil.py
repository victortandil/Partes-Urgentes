"""Sirve la app del celular en el navegador, igual que lo hace Android, para probarla sin teléfono."""
import os
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

R = Path(__file__).resolve().parent.parent


class S(SimpleHTTPRequestHandler):
    def translate_path(self, p):
        p = p.split("?")[0].lstrip("/") or "index.html"
        if p == "static/perfil.js":
            return str(R / "perfiles" / (os.environ.get("PARTES_PERFIL", "tandil") + ".js"))
        return str(R / "pc" / p if p.startswith(("static/", "lector_google.")) else R / "android/www" / p)

    def log_message(self, *a):
        pass


def abrir(puerto):
    s = ThreadingHTTPServer(("127.0.0.1", puerto), partial(S))
    s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()


if __name__ == "__main__":
    abrir(int(sys.argv[1]))
    threading.Event().wait()
