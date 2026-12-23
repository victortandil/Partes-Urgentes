"""Imita lo justo de Firebase (acceso anónimo, base en tiempo real y las reglas indicadas) para las pruebas."""
import json
import re
import sys
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ARBOL, TRABA, ABIERTAS = {}, threading.Lock(), {"si": False}


class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def salir(self, c, j):
        b = json.dumps(j).encode()
        self.send_response(c)
        for k, v in (("Content-Type", "application/json"), ("Content-Length", str(len(b))), ("Access-Control-Allow-Origin", "*"),
                     ("Access-Control-Allow-Methods", "*"), ("Access-Control-Allow-Headers", "*"), ("Access-Control-Allow-Private-Network", "true")):
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(b)

    def todo(self):
        n = int(self.headers.get("Content-Length") or 0)
        cuerpo = json.loads(self.rfile.read(n)) if n else None
        u = urllib.parse.urlsplit(self.path)
        q = dict(urllib.parse.parse_qsl(u.query))
        if self.command == "OPTIONS":
            return self.salir(200, {})
        if u.path == "/v1/accounts:signUp":
            return self.salir(200, {"idToken": "pase", "refreshToken": "renovar", "localId": "x"}) if q.get("key", "").startswith("AIza") else self.salir(400, {"error": {"message": "API key not valid"}})
        if u.path == "/v1/token":
            return self.salir(200, {"id_token": "pase", "refresh_token": "renovar"})
        p = [x for x in u.path.removesuffix(".json").split("/") if x]
        if not ABIERTAS["si"] and (q.get("auth") != "pase" or len(p) < 2 or p[0] != "p" or not re.fullmatch(".{64}", p[1])):
            return self.salir(401, {"error": "Permission denied"})
        with TRABA:
            nodo = ARBOL
            for x in p[:-1]:
                nodo = nodo.setdefault(x, {}) if self.command == "PUT" else (nodo.get(x) if isinstance(nodo, dict) else None) or {}
            if not p:
                return self.salir(200, ARBOL)
            if self.command == "PUT":
                nodo[p[-1]] = cuerpo
            elif self.command == "DELETE":
                nodo.pop(p[-1], None)
                cuerpo = None
            else:
                cuerpo = nodo.get(p[-1]) or None
            return self.salir(200, cuerpo)

    do_GET = do_PUT = do_DELETE = do_POST = do_OPTIONS = todo


def abrir(puerto):
    s = ThreadingHTTPServer(("0.0.0.0", puerto), H)
    s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


if __name__ == "__main__":
    abrir(int(sys.argv[1]))
    threading.Event().wait()
