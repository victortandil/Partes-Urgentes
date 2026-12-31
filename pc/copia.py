"""Carga en la PC la copia de los datos que preparó un celular. Lo que ya estaba en la PC no se pisa."""
import json
import re
import zlib
from datetime import date

import casilla
import excel
import lector
import secreto
from correo import ErrorCorreo
from perfil import PERFIL

TOPE = 400_000_000


def abrir(gz):
    d = zlib.decompressobj(31)
    try:
        t = d.decompress(gz, TOPE)
        if d.unconsumed_tail or not d.eof:
            raise ValueError
        j = json.loads(t)
        if not all(isinstance(j.get(k), list) for k in ("docs", "mails", "edits", "meta")):
            raise ValueError
    except (zlib.error, ValueError, AttributeError):
        raise ErrorCorreo("La copia está incompleta o no es de esta app.") from None
    if j.get("app", "tandil") != PERFIL["id"]:
        raise ErrorCorreo(f"Esa copia es de otra app SIPRE. En {PERFIL['app']} se abren solo las suyas.")
    return j


def meses_de(j):
    """Los meses que lee el celular, de este para atrás. El mes va de 0 a 11, como lo anota el celular."""
    n = j.get("meses")
    n = n if isinstance(n, int) and 1 <= n <= 13 else 12
    h = date.today()
    return [(h.year + (h.month - 1 - i) // 12, (h.month - 1 - i) % 12) for i in range(n)]


def conectar(m, c, j):
    """Deja la casilla conectada con el mismo lector del celular, si la PC todavía no tenía una."""
    conf, suya = m.cfg(c, "correo") or {}, str(j.get("c") or "").lower()
    if conf.get("clave"):
        mia = str(conf.get("casilla") or conf.get("usuario") or "").lower()
        if mia and suya and mia != suya:
            raise ErrorCorreo("La copia es de otra casilla.")
        return False
    v = j.get("v") or {}
    if not re.fullmatch(r"[\w-]{40,60}", str(v.get("k"))):
        raise ErrorCorreo("La copia no trae la conexión con la casilla. Prepararla de nuevo en el celular, eligiendo «Para una PC».")
    url = casilla.direccion(v.get("u"))
    q = casilla.pedir(url, v["k"], "quien")
    if suya and q["casilla"].lower() != suya:
        raise ErrorCorreo("La copia es de otra casilla.")
    desde = date(*[(a, q + 1, 1) for a, q in meses_de(j)][-1])
    k = secreto.cifrar(v["k"])
    m.cfg_poner(c, "lector_clave", k)
    m.cfg_poner(c, "correo", {"metodo": "google", "minutos": 5, "desde": desde.isoformat(), "activo": True, "url": url, "clave": k, "casilla": q["casilla"], "version": q.get("version", 1)})
    return True


def _t(x, n=300):
    return str(x or "")[:n]


def cargar(m, c, j):
    """m: módulo de la app. Devuelve cuántos partes, planillas y datos a mano se sumaron."""
    meta = {k: v for k, v in j["meta"] if isinstance(k, str)}
    previos = {x[0] for x in c.execute("SELECT id FROM hechos")}
    mails = {k: v for k, v in j["mails"] if isinstance(v, dict)}
    edits = {k: v for k, v in j["edits"] if isinstance(v, dict) and not v.get("nulo")}
    n, hid_de, malos = {"partes": 0, "planillas": 0, "mano": 0}, {}, set()

    def anotar_mail(x, res, det, pend, hid):
        mid = "g:" + _t(x.get("mid"), 40)
        if not c.execute("SELECT 1 FROM correos WHERE mid=? AND archivo=?", (mid, _t(x.get("archivo")))).fetchone():
            c.execute("INSERT INTO correos(mid,de,asunto,fecha,archivo,ruta,resultado,detalle,pendiente,hecho_id) VALUES(?,?,?,?,?,?,?,?,?,?)",
                      (mid, _t(x.get("de")), _t(x.get("asunto")), _t(x.get("hora") or x.get("fecha"), 16), _t(x.get("archivo")), None, res, det, pend, hid))

    docs = sorted(((k, x) for k, x in j["docs"] if isinstance(x, dict)), key=lambda d: (d[1].get("recibido") or 0, d[0]))
    for k, x in docs:
        marca, nombre, cpr = "cel-" + _t(k, 60).replace("#", "-"), _t(x.get("archivo"), 200), x.get("cprMail") if x.get("cprMail") in (*lector.CPRS, casilla.PROPIA) else None
        cuando = _t(x.get("hora") or x.get("fecha"), 16)
        if not c.in_transaction:
            c.execute("BEGIN IMMEDIATE")
        c.execute("SAVEPOINT doc")
        try:
            if x.get("personal") or x.get("omitida") or x.get("def"):  # lo enviado a la Superintendencia lo lee la PC por su cuenta
                pass
            elif x.get("error"):
                if x.get("importa") and "R|" + k not in edits:
                    anotar_mail(x, "sin_leer", _t(x["error"]), 1, None)
            elif x.get("libro") or x.get("radio"):
                clase, cp = ("libro" if x.get("libro") else "radio"), cpr or x.get("cprDoc")
                if not c.execute("SELECT 1 FROM recursos WHERE hash=? OR (clase=? AND nombre=? AND recibido=? AND COALESCE(cpr,'')=?)", (marca, clase, nombre, cuando, cp or "")).fetchone():
                    d = json.dumps(x["libro"], ensure_ascii=False) if clase == "libro" else str(x["radio"])
                    c.execute("INSERT INTO recursos VALUES(?,?,?,?,?,?,?,?)", (marca, clase, cp, cuando, nombre, _t(x.get("asunto")), d, _t(x.get("de")) if cpr else ""))
                    n["planillas"] += 1
            elif x.get("plan"):
                p = x["plan"]
                if not c.execute("SELECT 1 FROM planillas WHERE hash=? OR (cpr=? AND fecha=? AND recibido=? AND nombre=?)", (marca, p["cpr"], p["fecha"], cuando, nombre)).fetchone():
                    c.execute("INSERT INTO planillas VALUES(?,?,?,?,?,?)", (marca, p["cpr"], p["fecha"], cuando, nombre, json.dumps(p, ensure_ascii=False)))
                    n["planillas"] += 1
            elif (x.get("r") or {}).get("es_parte") and x.get("texto"):
                ya = c.execute("SELECT a.hecho_id, h.id FROM archivos a LEFT JOIN hechos h ON h.id=a.hecho_id WHERE a.hash=?", (marca,)).fetchone()
                if ya:
                    hid_de[k] = ya["id"]
                else:
                    ruta = "" if (mails.get(x.get("mid")) or {}).get("manual") else "mail:" + _t(k, 60)
                    res, det, hid = m.guardar_parte(c, str(x["texto"]), str(x.get("cab") or ""), marca, ruta, nombre, "celular", _t(x.get("asunto")), cpr, previos=previos)
                    hid_de[k] = hid
                    if hid:
                        anotar_mail(x, res, det, 0, hid)
                        n["partes"] += res == "nuevo"
            elif x.get("importa") and "R|" + k not in edits:
                anotar_mail(x, "no_es_parte", "El documento no parece un parte urgente", 1, None)
            c.execute("RELEASE doc")
        except Exception:
            m.logging.exception("Copia del celular: no se pudo cargar un documento")
            c.execute("ROLLBACK TO doc")
            c.execute("RELEASE doc")
            malos.add(x.get("mid"))

    # ---- lo cargado o corregido a mano en el celular
    for k, e in edits.items():
        if k.startswith("F|"):
            d = e.get("datos") or {}
            v, mal = m.validar({q: d.get(q) for q in ("lat", "lon")})
            limpio = {**({"lat": None, "lon": None} if mal else v), **{q: str(d.get(q) or "").strip()[:1000] for q in ("telefono", "campo", "nota")}}
            n["mano"] += c.execute("INSERT OR IGNORE INTO fichas VALUES(?,?,?,?)", (k[2:202], json.dumps(limpio, ensure_ascii=False), "celular", m.ahora())).rowcount
            continue
        if e.get("resuelto"):
            continue
        v, mal = m.validar(e.get("datos") or {})
        if mal:
            continue
        ps = [p for p in e.get("personas") or [] if isinstance(p, dict)]
        if e.get("nuevo"):
            marca = "cel-" + _t(k, 60).replace("#", "-")
            if e.get("borrado") or not v.get("fecha") or c.execute("SELECT 1 FROM archivos WHERE hash=?", (marca,)).fetchone():
                continue
            igual = c.execute("SELECT id FROM hechos WHERE cpr=? AND fecha=? AND COALESCE(nro,-1)=COALESCE(?,-1) AND tipo=? AND COALESCE(lugar,'')=?", (v.get("cpr"), v["fecha"], v.get("nro"), v.get("tipo"), v.get("lugar") or "")).fetchone()
            hid = igual["id"] if igual else None
            if not hid:
                v.update(origen="manual", editado=1, estado="ok", creado=m.ahora(), modificado=m.ahora())
                hid = c.execute(f"INSERT INTO hechos({','.join(v)}) VALUES({','.join('?' * len(v))})", list(v.values())).lastrowid
                m.poner_personas(c, hid, ps)
                n["partes"] += 1
            c.execute("INSERT INTO archivos VALUES(?,?,?,?,?)", (marca, hid, "Cargado a mano", "", m.ahora()))
            continue
        h = c.execute("SELECT * FROM hechos WHERE id=?", (hid_de.get(k),)).fetchone()
        if not h or h["editado"]:
            continue
        if e.get("borrado"):
            if h["id"] not in previos:
                c.execute("DELETE FROM personas WHERE hecho_id=?", (h["id"],))
                c.execute("UPDATE definitivos SET hecho_id=NULL WHERE hecho_id=?", (h["id"],))
                c.execute("DELETE FROM hechos WHERE id=?", (h["id"],))
            continue
        av = json.loads(h["avisos"])
        if e.get("visto") is not None:
            av = []
        elif v.get("lat") is not None:
            av = [a for a in av if "oordenadas" not in a]
        v.update(editado=int(bool(v) or bool(ps)), avisos=json.dumps(av, ensure_ascii=False), estado="revisar" if av else "ok", modificado=m.ahora())
        c.execute(f"UPDATE hechos SET {','.join(q + '=?' for q in v)} WHERE id=?", [*v.values(), h["id"]])
        if isinstance(e.get("personas"), list):
            m.poner_personas(c, h["id"], ps)
        n["mano"] += 1

    # ---- agenda, órdenes y documentos ya leídos
    c.executemany("INSERT OR IGNORE INTO agenda VALUES(?,?,?)", [(a["id"], a["fecha"], json.dumps(a, ensure_ascii=False)) for a in meta.get("agenda") or []])
    c.executemany("INSERT OR IGNORE INTO ordenes VALUES(?,?,?)", [(o["hilo"], o["fecha"], json.dumps(o, ensure_ascii=False)) for o in meta.get("ordenes") or []])
    c.executemany("INSERT OR IGNORE INTO documentos VALUES(?,?)", [(k[4:204], json.dumps(v, ensure_ascii=False)) for k, v in meta.items() if k.startswith("doc|") and v])

    # ---- marcas de lo leído: al final, para que lo que no entró se vuelva a leer de la casilla
    c.executemany("INSERT OR IGNORE INTO mails_leidos VALUES(?)", [(str(k)[:40],) for k, v in mails.items() if v.get("listo") and not v.get("manual") and k not in malos])
    conf = m.cfg(c, "correo") or {}
    if conf.get("metodo") == "google" and not conf.get("ultima"):
        meses = meses_de(j)
        seg = lambda k: int((meta.get(k) or 0) / 1000)
        if seg("ultima") and not malos and all(v.get("listo") for v in mails.values()) and all(f"mes-{a}-{q}" in meta for a, q in meses):
            conf["ultima"] = seg("ultima")
            conf["repaso"] = 3 if (meta.get("repaso") or 0) >= 2 else 1
        for de, a in (("agendaUlt", "agenda"), ("ordUlt", "ordenes"), ("envUlt", "enviados")):
            if seg(de) and not malos:
                conf[a] = seg(de)
        m.cfg_poner(c, "correo", conf)
    # ---- las casillas de las otras oficinas, con el mismo lector
    if conf.get("metodo") == "google":
        l = m.cfg(c, "casillas", [])
        hay = {str(conf.get("casilla", "")).lower(), *(x["casilla"].lower() for x in l)}
        todo = not malos and all(v.get("listo") for v in mails.values()) and all(f"mes-{a}-{q}" in meta for a, q in meses_de(j))
        for b in (j.get("mas") or [])[:14]:
            try:
                x = {"url": casilla.direccion(b.get("u")), "casilla": _t(b.get("c"), 200), "oficina": _t(b.get("o"), 40), "tag": casilla.marca(_t(b.get("c"), 200)), "version": 4}
            except (ErrorCorreo, AttributeError):
                continue
            if not x["casilla"] or x["casilla"].lower() in hay:
                continue
            u = int((meta.get(x["tag"] + "~ultima") or 0) / 1000)
            if u and todo and all(f"{x['tag']}~mes-{a}-{q}" in meta for a, q in meses_de(j)):
                x.update(ultima=u, repaso=3)
            l.append(x)
            hay.add(x["casilla"].lower())
        m.cfg_poner(c, "casillas", l)
    return n
