"""Avisos de partes urgentes: una notificación por cada delito que llega y, si es grave, sonido fuerte cada cinco minutos hasta que alguien lo vea o lo cancele."""
import json
import logging
import math
import os
import struct
import sys
import threading
import time
import wave
from datetime import datetime, timedelta

import lector

CADA = int(os.environ.get("PARTES_PRUEBA_AVISO") or 300)  # segundos entre un sonido y otro
DIAS = 3  # un parte que llegó hace más no se avisa: es una lectura atrasada
CONF = {"delitos": True, "graves": True, "no": []}  # no: motivos de gravedad que se apagaron
MOTIVOS = {k: n for k, n, _, _ in lector._GRAVES}
_traba = threading.Lock()
_equipo = {}  # lo pone el programa de Windows: icono y abrir(ruta). Sin eso solo queda lo que se ve en la pantalla
_cajas = {}  # carteles abiertos: hecho -> título
ultimos = []  # partes de la última notificación común


def esquema(c):
    c.execute("CREATE TABLE IF NOT EXISTS avisos_pu(hecho_id INTEGER PRIMARY KEY, grave TEXT, cuando TEXT, visto TEXT, sonado REAL DEFAULT 0, veces INTEGER DEFAULT 0)")


def leer_conf(cfg, c):
    x = cfg(c, "avisos_pu") or {}
    return {"delitos": bool(x.get("delitos", True)), "graves": bool(x.get("graves", True)), "no": [k for k in x.get("no", []) if k in MOTIVOS]}


def sembrar(c):
    """Lo que ya estaba cargado no se avisa."""
    esquema(c)
    c.execute("INSERT OR IGNORE INTO avisos_pu(hecho_id,grave,cuando,visto) SELECT id,'','sembrado','sembrado' FROM hechos")


def _fch(f):
    return "/".join(reversed((f or "")[:10].split("-")))


def texto(h, grave):
    pu = f"PU {h['nro']}/{h['anio']}" if h["nro"] else "PU sin número"
    donde = ", ".join(x for x in (h["lugar"], h["localidad"] or h["partido"]) if x)
    t = f"CPR {h['cpr'] or 'sin identificar'}, {pu}. {h['tipo']}"
    return (f"{'PARTE GRAVE: ' + ', '.join(MOTIVOS[k] for k in grave) if grave else 'Nuevo delito: ' + h['tipo']}",
            f"{t}. {_fch(h['fecha'])}{' ' + h['hora'] if h['hora'] else ''}. {donde}"[:240])


def revisar(c, cfg):
    """Después de cada lectura: qué partes nuevos hay que avisar."""
    esquema(c)
    conf, lim = leer_conf(cfg, c), (datetime.now() - timedelta(days=DIAS)).strftime("%Y-%m-%d %H:%M")
    filas = c.execute("""SELECT h.*, a.hecho_id AS ya, a.grave AS g0, a.cuando AS c0 FROM hechos h LEFT JOIN avisos_pu a ON a.hecho_id=h.id
        WHERE h.origen='mail' AND EXISTS(SELECT 1 FROM correos m WHERE m.hecho_id=h.id AND m.fecha>=?)""", (lim,)).fetchall()
    comunes, n = [], 0
    for h in filas:
        if h["c0"] == "sembrado" or h["g0"]:
            continue
        ps = [dict(p) for p in c.execute("SELECT * FROM personas WHERE hecho_id=?", (h["id"],))]
        todos = lector.graves(dict(h), ps)
        g = [k for k in todos if k not in conf["no"]] if conf["graves"] else []
        delito = h["tipo"] not in lector.CONTRAVENCIONES and h["tipo"] not in lector.OTRAS
        if h["ya"] and not todos:
            continue
        # con un guion adelante, los motivos que están apagados. Queda anotado aunque los avisos estén apagados, para que al prenderlos no suenen los viejos
        avisa = bool(g) or conf["delitos"] and delito
        c.execute("INSERT INTO avisos_pu(hecho_id,grave,cuando,visto) VALUES(?,?,?,?) ON CONFLICT(hecho_id) DO UPDATE SET grave=excluded.grave,cuando=excluded.cuando,visto=excluded.visto,sonado=0",
                  (h["id"], ",".join(g) or (todos and "-" + ",".join(todos) or ""), datetime.now().strftime("%Y-%m-%d %H:%M:%S"), None if avisa else "no"))
        if avisa:
            n += 1
            if not g:
                comunes.append(h)
    c.commit()
    if comunes:
        if len(comunes) == 1:
            t, x = texto(comunes[0], [])
        else:
            t, x = f"{len(comunes)} delitos nuevos", "\n".join(texto(h, [])[1][:75] for h in comunes[:3])
        notificar(t, x, [h["id"] for h in comunes])
    return n


def pendientes(c, solo_graves=False):
    esquema(c)
    r = []
    for h in c.execute("SELECT h.*,a.grave,a.cuando,a.sonado,a.veces FROM avisos_pu a JOIN hechos h ON h.id=a.hecho_id WHERE a.visto IS NULL ORDER BY a.cuando DESC LIMIT 60").fetchall():
        g = [k for k in h["grave"].split(",") if k in MOTIVOS]
        if g or not solo_graves:
            t, x = texto(h, g)
            r.append({"id": h["id"], "grave": g, "titulo": t, "texto": x, "cuando": h["cuando"], "sonado": h["sonado"], "veces": h["veces"], "cpr": h["cpr"]})
    return r


def visto(c, ids=None):
    """Lo vieron, lo tocaron o lo cancelaron: no suena más."""
    esquema(c)
    f = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    if ids is None:
        c.execute("UPDATE avisos_pu SET visto=? WHERE visto IS NULL", (f,))
    else:
        c.executemany("UPDATE avisos_pu SET visto=? WHERE hecho_id=? AND visto IS NULL", [(f, int(i)) for i in ids])
    c.commit()
    for i in list(_cajas) if ids is None else ids:
        _cerrar(int(i))


# ------------------------------------------------------------ Windows
def equipo(icono, abrir):
    """Engancha el ícono junto al reloj: tocar el globo abre el parte."""
    _equipo.update(icono=icono, abrir=abrir)
    try:
        m = icono._message_handlers
        for k, f in list(m.items()):
            if getattr(f, "__name__", "") == "_on_notify":
                def otro(w, l, f=f):
                    if l == 0x0405:  # NIN_BALLOONUSERCLICK
                        ids = list(ultimos)
                        abrir("#pu=" + str(ids[0]) if len(ids) == 1 else "")
                        _marcar(ids)
                        return 0
                    return f(w, l)
                m[k] = otro
    except AttributeError:
        logging.warning("El ícono no permite reconocer el toque del aviso")


_marcar = lambda ids: None  # lo reemplaza vigilar, que tiene la base


def notificar(titulo, tx, ids=()):
    ultimos[:] = ids
    i = _equipo.get("icono")
    if i:
        try:
            i.notify(tx[:250], titulo[:60])
        except Exception:
            logging.exception("No se pudo mostrar el aviso")


def sirena(ruta):
    """Dos tonos alternados y fuertes, ocho segundos."""
    if not ruta.exists():
        with wave.open(str(ruta), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(16000)
            q = 0.0
            b = bytearray()
            for n in range(16000 * 8):
                t = n / 16000
                q += 2 * math.pi * (960 if int(t / .35) % 2 else 720) / 16000
                s = math.sin(q) + .35 * math.sin(3 * q)
                b += struct.pack("<h", int(24000 * max(-1, min(1, s)) * (0 if t % 2.8 > 2.45 else 1)))
            w.writeframes(bytes(b))
    return str(ruta)


def sonar(ruta):
    if sys.platform != "win32":
        return
    try:
        import winsound
        winsound.PlaySound(sirena(ruta), winsound.SND_FILENAME | winsound.SND_ASYNC)
    except Exception:
        logging.exception("No se pudo hacer sonar el aviso")


def _callar():
    if sys.platform == "win32":
        try:
            import winsound
            winsound.PlaySound(None, 0)
        except Exception:
            pass


def _cerrar(i):
    t = _cajas.get(i)
    if t and sys.platform == "win32":
        import ctypes
        v = ctypes.windll.user32.FindWindowW(None, t)
        if v:
            ctypes.windll.user32.PostMessageW(v, 0x10, 0, 0)


def _cartel(p, minutos):
    """Un cartel siempre arriba. Aceptar abre el parte y Cancelar apaga el aviso."""
    t = f"{p['titulo'][:90]} ({p['id']})"
    _cajas[p["id"]] = t

    def f():
        import ctypes
        r = 2
        try:
            r = ctypes.windll.user32.MessageBoxW(None, f"{p['texto']}\n\nSuena cada {minutos} minutos hasta que se vea o se cancele.\n\nAceptar: abrir el parte.\nCancelar: apagar este aviso.", t, 0x1 | 0x30 | 0x40000 | 0x10000)
        finally:
            _cajas.pop(p["id"], None)
            _callar()
            _marcar([p["id"]])
            if r == 1 and _equipo.get("abrir"):
                _equipo["abrir"](f"#pu={p['id']}")
    threading.Thread(target=f, daemon=True).start()


def vuelta(c, carpeta, ahora=None):
    """Una pasada: hace sonar los graves que siguen sin ver. Devuelve cuántos sonaron."""
    ahora = ahora or time.time()
    toca = [p for p in pendientes(c, True) if ahora - (p["sonado"] or 0) >= CADA]
    for p in toca:
        c.execute("UPDATE avisos_pu SET sonado=?,veces=veces+1 WHERE hecho_id=?", (ahora, p["id"]))
    c.commit()
    if toca:
        sonar(carpeta / "aviso.wav")
        if _equipo:
            p = toca[0]
            notificar(p["titulo"], p["texto"], [x["id"] for x in toca])
            for p in toca[:4]:
                if sys.platform == "win32" and p["id"] not in _cajas:
                    _cartel(p, max(1, CADA // 60))
    return len(toca)


def vigilar(abrir_base, carpeta):
    global _marcar

    def marcar(ids):
        c = abrir_base()
        try:
            visto(c, ids)
        finally:
            c.close()
    _marcar = marcar
    while True:
        try:
            c = abrir_base()
            try:
                vuelta(c, carpeta)
            finally:
                c.close()
        except Exception:
            logging.exception("Error en los avisos de partes")
        time.sleep(3)
