"""Copia cifrada para los celulares, por Firebase Realtime Database.

Google guarda solo texto cifrado (AES-256-GCM). La clave nace en esta PC y pasa a cada celular por el QR.
  p/<sala>/m       índice cifrado: qué partes hay, de cuándo son y qué cambios de los celulares ya se aplicaron
  p/<sala>/d/<x>   los datos, un trozo por mes, para subir solo lo que cambia
  p/<sala>/c/<id>  cambios que mandan los celulares; la PC los aplica y los borra
  p/<sala>/e/<id>  celulares vinculados y cuándo se conectaron
  p/<sala>/x       aviso de baja: el celular que lo lee borra sus datos
"""
import base64
import gzip
import hashlib
import hmac
import io
import json
import logging
import os
import re
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

import secreto

PRUEBA = os.environ.get("PARTES_PRUEBA_NUBE", "")  # solo para las pruebas automáticas
CADA = 3 if PRUEBA else 20
LATIDO = 600
BASES = re.compile(r"https://[a-z0-9-]+(?:\.[a-z0-9-]+)?\.(?:firebaseio\.com|firebasedatabase\.app)")
RUTAS = [("PUT", r"hechos/\d+"), ("POST", r"hechos"), ("PUT", r"fichas"), ("POST", r"correos/\d+/resolver"), ("POST", r"subir")]


class ErrorNube(Exception):
    pass


def b64(b):
    return base64.b64encode(b).decode()


# ------------------------------------------------------------ cifrado
class Llave:
    def __init__(self, k):
        self.k = k
        self.sala = hashlib.sha256(k + b"|sala").hexdigest()
        self.aes = AESGCM(hashlib.sha256(k + b"|cifrado").digest())
        self.mac = hashlib.sha256(k + b"|nombres").digest()

    def nombre(self, x):
        return hmac.new(self.mac, x.encode(), hashlib.sha256).hexdigest()[:24]

    def huella(self, b):
        return hmac.new(self.mac, b, hashlib.sha256).hexdigest()[:24]

    def cerrar(self, objeto, uso):
        n = os.urandom(12)
        claro = gzip.compress(json.dumps(objeto, ensure_ascii=False, separators=(",", ":")).encode(), 6, mtime=0)
        return b64(n + self.aes.encrypt(n, claro, uso.encode()))

    def abrir(self, s, uso):
        b = base64.b64decode(s)
        with gzip.GzipFile(fileobj=io.BytesIO(self.aes.decrypt(b[:12], b[12:], uso.encode()))) as z:
            claro = z.read(30_000_001)
        if len(claro) > 30_000_000:
            raise ValueError("demasiado grande")
        return json.loads(claro)


# ------------------------------------------------------------ Firebase, por su interfaz web
class Fuego:
    def __init__(self, url, api):
        self.url, self.api, self.token, self.renovar, self.vence = url.rstrip("/"), api, None, None, 0

    def _http(self, metodo, url, datos=None):
        cuerpo = None if datos is None else json.dumps(datos).encode()
        p = urllib.request.Request(url, cuerpo, {"Content-Type": "application/json"}, method=metodo)
        try:
            with urllib.request.urlopen(p, timeout=40) as r:
                t = r.read()
                return r.status, json.loads(t) if t else None
        except urllib.error.HTTPError as e:
            try:
                return e.code, json.loads(e.read())
            except ValueError:
                return e.code, None
        except (OSError, ValueError) as e:
            raise ErrorNube("No se pudo conectar con Firebase. Revisar la conexión a internet.") from e

    def entrar(self):
        if self.token and time.time() < self.vence:
            return
        k = "?key=" + urllib.parse.quote(self.api)
        if self.renovar:
            c, r = self._http("POST", (PRUEBA or "https://securetoken.googleapis.com") + "/v1/token" + k,
                              {"grant_type": "refresh_token", "refresh_token": self.renovar})
            if c == 200:
                self.token, self.renovar, self.vence = r["id_token"], r["refresh_token"], time.time() + 3000
                return
        c, r = self._http("POST", (PRUEBA or "https://identitytoolkit.googleapis.com") + "/v1/accounts:signUp" + k, {"returnSecureToken": True})
        if c != 200:
            m = str(((r or {}).get("error") or {}).get("message", "")) if isinstance(r, dict) else ""
            if "API key" in m or "API_KEY" in m:
                raise ErrorNube("Firebase no reconoce la clave web (apiKey). Copiarla de nuevo.")
            if "ADMIN_ONLY" in m or "NOT_ALLOWED" in m or "CONFIGURATION_NOT_FOUND" in m:
                raise ErrorNube("Falta activar el acceso Anónimo en Firebase, sección Authentication.")
            raise ErrorNube(f"Firebase no permitió entrar ({c} {m[:80]}).")
        self.token, self.renovar, self.vence = r["idToken"], r["refreshToken"], time.time() + 3000

    def pedir(self, metodo, ruta, datos=None, extra=""):
        self.entrar()
        c, r = self._http(metodo, f"{self.url}/{ruta}.json?auth={self.token}{extra}", datos)
        if c == 401 and self.renovar:  # el pase venció antes de lo previsto
            self.vence = 0
            self.entrar()
            c, r = self._http(metodo, f"{self.url}/{ruta}.json?auth={self.token}{extra}", datos)
        return c, r

    def hacer(self, metodo, ruta, datos=None):
        c, r = self.pedir(metodo, ruta, datos)
        if c in (401, 403):
            raise ErrorNube("Firebase rechazó el acceso. Revisar las Reglas de la base.")
        if c == 404:
            raise ErrorNube("Firebase no encuentra la base. Revisar la dirección (databaseURL).")
        if c not in (200, 204):
            raise ErrorNube(f"Firebase respondió con un error ({c}).")
        return r


def leer_config(texto):
    """Acepta el bloque firebaseConfig entero o la dirección y la clave sueltas."""
    t = str(texto or "")
    u = re.search(r"http://127\.0\.0\.1:\d+", t) if PRUEBA else BASES.search(t)
    k = re.search(r"AIza[0-9A-Za-z_-]{35}", t)
    return u and u[0], k and k[0]


# ------------------------------------------------------------ sincronización
class Nube:
    def __init__(self, m):
        self.m, self.fuego, self.firma, self.subido, self.ultimo, self.estado = m, None, None, {}, 0, {"ok": None, "error": "", "cuando": ""}
        self.despertar, self.traba, self.datos_v, self.version, self.celulares, self.vistos = threading.Event(), threading.RLock(), None, 0, [], 0

    def conf(self, c):
        x = self.m.cfg(c, "nube")
        return x if x and x.get("activa") else None

    def llave(self, x):
        return Llave(base64.b64decode(secreto.descifrar(x["clave"])))

    def abrir(self, x):
        if not self.fuego or (self.fuego.url, self.fuego.api) != (x["url"], x["api"]):
            self.fuego = Fuego(x["url"], x["api"])
        return self.fuego

    # ---- ajustes
    def guardar(self, c, url, api):
        f, prueba = Fuego(url, api), "p/" + secrets.token_hex(32) + "/m"
        f.hacer("PUT", prueba, "prueba")
        if f.hacer("GET", prueba) != "prueba":
            raise ErrorNube("Firebase no guardó la prueba. Revisar las Reglas de la base.")
        f.hacer("DELETE", prueba)
        for ruta in ("", "p"):
            if f.pedir("GET", ruta, extra="&shallow=true")[0] == 200:
                raise ErrorNube("Las Reglas de Firebase dejan ver la lista completa de la base. Pegar las reglas indicadas y publicarlas antes de seguir.")
        if f._http("GET", f"{f.url}/{prueba}.json")[0] == 200:
            raise ErrorNube("Las Reglas de Firebase dejan leer sin iniciar sesión. Pegar las reglas indicadas y publicarlas antes de seguir.")
        with self.traba:
            viejo = self.m.cfg(c, "nube") or {}
            x = {"url": url, "api": api, "clave": viejo.get("clave") or secreto.cifrar(b64(os.urandom(32))), "activa": True, "version": viejo.get("version", 0)}
            self.m.cfg_poner(c, "nube", x)
            c.commit()
            self.fuego, self.subido, self.datos_v = f, {}, None
        self.despertar.set()

    def codigo(self, c, nombre):
        x = self.conf(c)
        if not x:
            raise ErrorNube("Primero hay que conectar Firebase.")
        j = {"u": x["url"], "k": x["api"], "c": b64(self.llave(x).k), "n": nombre[:60]}
        if PRUEBA:
            j["a"] = PRUEBA
        return "PU1." + base64.urlsafe_b64encode(json.dumps(j, ensure_ascii=False, separators=(",", ":")).encode()).decode().rstrip("=")

    def dar_de_baja(self, c, seguir):
        """Cambia la clave. Los celulares vinculados con la anterior borran sus datos al conectarse."""
        with self.traba:
            x = self.conf(c)
            if not x:
                return
            f, l = self.abrir(x), self.llave(x)
            f.hacer("PUT", "p/" + l.sala, {"x": l.cerrar({"baja": True}, "x")})
            if seguir:
                x["clave"], x["version"] = secreto.cifrar(b64(os.urandom(32))), 0
            else:
                x["activa"] = False
                x.pop("clave")
            self.m.cfg_poner(c, "nube", x)
            c.commit()
            self.subido, self.datos_v, self.celulares, self.version = {}, None, [], 0
        self.despertar.set()

    # ---- ida
    def trozos(self, c):
        per, t = {}, {}
        for p in c.execute("SELECT * FROM personas ORDER BY id"):
            per.setdefault(p["hecho_id"], []).append({k: p[k] for k in p.keys() if k not in ("id", "hecho_id") and p[k]})
        for h in c.execute("SELECT * FROM hechos ORDER BY id"):
            d = {k: h[k] for k in h.keys() if k not in ("archivo", "origen", "creado")}
            d["avisos"], d["personas"] = json.loads(d["avisos"] or "[]"), per.get(h["id"], [])
            t.setdefault("h" + (h["fecha"] or "sin")[:7], []).append(d)
        t["fichas"] = {x["clave"]: json.loads(x["datos"]) for x in c.execute("SELECT * FROM fichas ORDER BY clave")}
        t["correos"] = [dict(x) for x in c.execute("SELECT id,de,asunto,fecha,archivo,resultado,detalle,pendiente FROM correos WHERE pendiente=1 ORDER BY fecha DESC,id DESC LIMIT 200")]
        l = self.m.lector
        t["base"] = {"cprs": l.CPRS, "tipos": [[n, s] for n, s, _ in l.TIPOS], "contravenciones": l.CONTRAVENCIONES}
        return t

    def paso(self, c):
        """Una vuelta: aplica lo que mandaron los celulares y sube lo que cambió."""
        x = self.conf(c)
        if not x:
            return False
        f, l = self.abrir(x), self.llave(x)
        raiz = "p/" + l.sala + "/"
        if self.firma != l.sala:
            self.firma, self.subido, self.datos_v, self.version = l.sala, {}, None, x.get("version", 0)
            m = f.hacer("GET", raiz + "m")
            if m:
                try:
                    i = l.abrir(m, "m")
                    self.subido, self.version = dict(i["t"]), max(self.version, i["v"])
                except (InvalidTag, ValueError, KeyError, OSError):
                    logging.warning("El índice de Firebase no se pudo leer; se sube todo de nuevo")
        aplicados = self.recibir(c, f, l, raiz)
        # data_version cambia cuando otra conexión guarda algo; así no se arma todo en cada vuelta
        dv = (c.execute("PRAGMA data_version").fetchone()[0], c.total_changes)
        lectura = self.m.cfg(c, "ultima_lectura")
        if dv == self.datos_v and not aplicados and time.time() - self.ultimo < LATIDO:
            if time.time() - self.vistos > 60:
                self.ver_celulares(f, l, raiz)
            return True
        t = self.trozos(c)
        nuevos, cambio = {}, False
        for k, v in t.items():
            nuevos[k] = l.huella(json.dumps(v, ensure_ascii=False, sort_keys=True).encode())
            if self.subido.get(k) != nuevos[k]:
                f.hacer("PUT", raiz + "d/" + l.nombre(k), {"h": nuevos[k], "z": l.cerrar(v, "d/" + k)})
                self.subido[k] = nuevos[k]
                cambio = True
        sobran = [k for k in self.subido if k not in t]
        if cambio or sobran or aplicados or time.time() - self.ultimo >= LATIDO:
            self.version = max(self.version, x.get("version", 0)) + 1
            hechas = [{"id": o["id"], "e": o["error"]} for o in c.execute("SELECT id,error FROM nube_ops ORDER BY cuando DESC,rowid DESC LIMIT 200")]
            f.hacer("PUT", raiz + "m", l.cerrar({"v": self.version, "cuando": self.m.ahora(), "hora": int(time.time()), "t": nuevos, "hechas": hechas,
                                                 "lectura": lectura, "correo": bool((self.m.cfg(c, "correo") or {}).get("clave"))}, "m"))
            self.ultimo = time.time()
            for k in sobran:
                f.hacer("DELETE", raiz + "d/" + l.nombre(k))
                self.subido.pop(k)
            x["version"] = self.version
            self.m.cfg_poner(c, "nube", x)
            c.commit()
            self.ver_celulares(f, l, raiz)
        self.datos_v = (c.execute("PRAGMA data_version").fetchone()[0], c.total_changes)
        return True

    def ver_celulares(self, f, l, raiz):
        self.vistos = time.time()
        r = []
        for k, v in (f.hacer("GET", raiz + "e") or {}).items():
            try:
                d = l.abrir(v, "e")
                r.append({"nombre": str(d["nombre"])[:60], "cuando": int(d["hora"]), "version": str(d.get("version", ""))[:20], "equipo": str(d.get("equipo", ""))[:60]})
            except (InvalidTag, ValueError, KeyError, TypeError, OSError):
                continue
        self.celulares = sorted(r, key=lambda e: -e["cuando"])

    # ---- vuelta
    def recibir(self, c, f, l, raiz):
        ops, n = [], 0
        for k, v in (f.hacer("GET", raiz + "c") or {}).items():
            if not re.fullmatch(r"[A-Za-z0-9_-]{8,60}", k):
                continue
            try:
                o = l.abrir(v, "c")
                if o["id"] != k:
                    raise ValueError
                ops.append((int(o["hora"]), k, o))
            except (InvalidTag, ValueError, KeyError, TypeError, OSError):
                logging.warning("Se descartó un cambio que no se pudo abrir")
                f.hacer("DELETE", raiz + "c/" + k)
        for _, k, o in sorted(ops, key=lambda z: z[:2]):
            if not c.execute("SELECT 1 FROM nube_ops WHERE id=?", (k,)).fetchone():
                error = self.aplicar(o)
                c.execute("INSERT INTO nube_ops(id,cuando,error) VALUES(?,?,?)", (k, self.m.ahora(), error))
            else:
                c.execute("UPDATE nube_ops SET cuando=? WHERE id=?", (self.m.ahora(), k))
            c.commit()
            f.hacer("DELETE", raiz + "c/" + k)
            n += 1
        return n

    def aplicar(self, o):
        """Pasa el cambio por las mismas validaciones que usa la pantalla de la PC. Devuelve el error o vacío."""
        metodo, ruta, datos = o.get("metodo"), str(o.get("ruta", "")), o.get("datos")
        if not any(metodo == a and re.fullmatch(b, ruta) for a, b in RUTAS) or not isinstance(datos, dict):
            return "Cambio no permitido."
        m, quien = self.m, "celular: " + (str(o.get("quien") or "").strip()[:60] or "sin nombre")
        if ruta == "subir":
            try:
                contenido = {"archivos": (io.BytesIO(base64.b64decode(datos["b64"])), str(datos["nombre"])[:200])}
            except (KeyError, ValueError):
                return "El archivo llegó incompleto."
            ctx = m.app.test_request_context("/api/subir", method="POST", data=contenido, content_type="multipart/form-data", headers={"X-Partes": "1"})
        else:
            ctx = m.app.test_request_context("/api/" + ruta, method=metodo, json=datos, headers={"X-Partes": "1"})
        try:
            with ctx:
                m.g.celular = {"id": 0, "usuario": quien, "nombre": quien, "rol": "turno", "cpr": None, "version": 0, "activo": 1}
                r = m.app.full_dispatch_request()
                j = r.get_json(silent=True)
            if r.status_code >= 400:
                return str((j or {}).get("error") or "La PC no pudo guardar el cambio.")
            if ruta == "subir" and j and j[0]["resultado"] in ("sin_leer", "no_es_parte"):
                return f"{j[0]['archivo']}: {j[0]['detalle']}"
            return ""
        except Exception:
            logging.exception("Error aplicando un cambio del celular")
            return "La PC no pudo guardar el cambio."

    # ---- hilo
    def correr(self):
        c, espera = self.m.abrir(), CADA
        while True:
            try:
                with self.traba:
                    activa = self.paso(c)
                self.estado, espera = {"ok": True if activa else None, "error": "", "cuando": self.m.ahora()}, CADA
            except (ErrorNube, secreto.NoSePuede) as e:
                c.rollback()
                if self.estado["error"] != str(e):
                    logging.warning("Celulares: %s", e)
                self.estado, espera = {**self.estado, "ok": False, "error": str(e)}, min(300, espera * 2)
            except Exception:
                c.rollback()
                logging.exception("Error en la copia para celulares")
                self.estado, espera = {**self.estado, "ok": False, "error": "Error interno. Quedó anotado en el registro."}, min(300, espera * 2)
            self.despertar.wait(espera)
            self.despertar.clear()
