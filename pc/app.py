"""SIPRE Gestión - servidor web. Uso: python app.py [--demo]"""
import base64
import calendar
import csv
import email.utils
import hashlib
import html
import io
import ipaddress
import json
import logging
import os
import re
import platform
import secrets
import shutil
import socket
import sqlite3
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta
from functools import wraps
from pathlib import Path

from flask import Flask, Response, abort, g, jsonify, request, send_file, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

import actualizar
import avisos as avisos_pu
import casilla
import copia
import correo
import excel
import lector
import perfil
import registro
from perfil import CLAVES, PERFIL
import secreto

DEMO = "--demo" in sys.argv
BASE = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
# instalada, los datos van fuera de la carpeta del programa: una actualización nunca los toca
CASA = Path(os.environ.get("PARTES_DATOS") or (Path(os.environ["LOCALAPPDATA"]) / PERFIL["carpeta"] if actualizar.INSTALADA else BASE))
DATOS = CASA / ("datos_demo" if DEMO else "datos")
DATOS.mkdir(parents=True, exist_ok=True)
(DATOS / "originales").mkdir(exist_ok=True)
(DATOS / "respaldos").mkdir(exist_ok=True)
BD = DATOS / "partes.db"
PUERTO = PERFIL["puerto"] + (1 if DEMO else 0)

CAMPOS = ["cpr", "nro", "anio", "extracto", "tipo", "fecha", "hora", "fecha_conocimiento", "lugar", "localidad",
          "partido", "cuartel", "lat", "lon", "jurisdiccion", "juzgado", "fiscalia", "calificacion", "ipp",
          "modalidad", "zona", "periodo", "esclarecido", "sustraidos", "secuestrados", "sintesis", "personal", "confeccion", "firma"]
CAMPOS_PERSONA = ["rol", "nombre", "dni", "edad", "nacimiento", "nacionalidad", "domicilio", "localidad",
                  "ocupacion", "apodo", "telefono"]
REMITENTES = {}  # se cargan en Ajustes; mientras esté vacío, el CPR sale de la dirección o del texto del parte
ROLES = ("coordinacion", "turno", "cpr")

ESQUEMA = f"""
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS usuarios(id INTEGER PRIMARY KEY, usuario TEXT UNIQUE COLLATE NOCASE, nombre TEXT,
  clave TEXT, rol TEXT, cpr TEXT, activo INTEGER DEFAULT 1, version INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS hechos(id INTEGER PRIMARY KEY, {", ".join(
    c + (" REAL" if c in ("lat", "lon") else " INTEGER" if c in ("nro", "anio") else " TEXT") for c in CAMPOS)},
  avisos TEXT DEFAULT '[]', estado TEXT DEFAULT 'ok', editado INTEGER DEFAULT 0, origen TEXT, archivo TEXT,
  nombre_archivo TEXT, creado TEXT, modificado TEXT);
CREATE INDEX IF NOT EXISTS i_hechos ON hechos(cpr, anio, nro);
CREATE TABLE IF NOT EXISTS personas(id INTEGER PRIMARY KEY, hecho_id INTEGER, {", ".join(c + " TEXT" for c in CAMPOS_PERSONA)});
CREATE INDEX IF NOT EXISTS i_personas ON personas(hecho_id);
CREATE TABLE IF NOT EXISTS archivos(hash TEXT PRIMARY KEY, hecho_id INTEGER, nombre TEXT, ruta TEXT, recibido TEXT);
CREATE TABLE IF NOT EXISTS correos(id INTEGER PRIMARY KEY, mid TEXT, de TEXT, asunto TEXT, fecha TEXT, archivo TEXT,
  ruta TEXT, resultado TEXT, detalle TEXT, pendiente INTEGER DEFAULT 0, hecho_id INTEGER);
CREATE TABLE IF NOT EXISTS fichas(clave TEXT PRIMARY KEY, datos TEXT, quien TEXT, modificado TEXT);
CREATE TABLE IF NOT EXISTS planillas(hash TEXT PRIMARY KEY, cpr TEXT, fecha TEXT, recibido TEXT, nombre TEXT, datos TEXT);
CREATE TABLE IF NOT EXISTS recursos(hash TEXT PRIMARY KEY, clase TEXT, cpr TEXT, recibido TEXT, nombre TEXT, asunto TEXT, datos TEXT, de TEXT);
CREATE TABLE IF NOT EXISTS definitivos(id TEXT PRIMARY KEY, hecho_id INTEGER, fecha TEXT, nro INTEGER, anio INTEGER, nombre TEXT, solo INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS ordenes(id TEXT PRIMARY KEY, fecha INTEGER, datos TEXT);
CREATE TABLE IF NOT EXISTS documentos(clave TEXT PRIMARY KEY, datos TEXT);
CREATE TABLE IF NOT EXISTS agenda(id TEXT PRIMARY KEY, fecha INTEGER, datos TEXT);
CREATE TABLE IF NOT EXISTS mails_leidos(id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS origen(id TEXT PRIMARY KEY, mid TEXT);
CREATE INDEX IF NOT EXISTS i_origen ON origen(mid);
CREATE TABLE IF NOT EXISTS mails_afuera(id TEXT PRIMARY KEY, por TEXT);
CREATE TABLE IF NOT EXISTS config(clave TEXT PRIMARY KEY, valor TEXT);
CREATE TABLE IF NOT EXISTS auditoria(id INTEGER PRIMARY KEY, cuando TEXT, usuario TEXT, accion TEXT, detalle TEXT);
"""


def abrir():
    c = sqlite3.connect(BD, timeout=30, isolation_level="IMMEDIATE")  # si otro está escribiendo espera su turno, en vez de fallar en el acto
    c.row_factory = sqlite3.Row
    return c


def ocupada(e):
    return isinstance(e, sqlite3.OperationalError) and re.search(r"locked|busy", str(e)) is not None


def ahora():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def cfg(c, clave, defecto=None):
    r = c.execute("SELECT valor FROM config WHERE clave=?", (clave,)).fetchone()
    return json.loads(r[0]) if r else defecto


def cfg_poner(c, clave, valor):
    c.execute("INSERT INTO config VALUES(?,?) ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor",
              (clave, json.dumps(valor, ensure_ascii=False)))


def auditar(c, usuario, accion, detalle=""):
    c.execute("INSERT INTO auditoria(cuando,usuario,accion,detalle) VALUES(?,?,?,?)", (ahora(), usuario, accion, detalle))


with abrir() as _c:
    _c.executescript(ESQUEMA)
    _hay = {x[1] for x in _c.execute("PRAGMA table_info(hechos)")}
    for _k in CAMPOS:  # bases creadas con una versión anterior
        if _k not in _hay:
            _c.execute(f"ALTER TABLE hechos ADD COLUMN {_k} TEXT")
    if not cfg(_c, "secreto"):
        cfg_poner(_c, "secreto", secrets.token_hex(32))
    _SECRETO = cfg(_c, "secreto")
    if cfg(_c, "pausa"):
        casilla.PAUSA.set()

app = Flask(__name__, static_folder=None)
app.secret_key = _SECRETO
app.config.update(MAX_CONTENT_LENGTH=60_000_000, SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax",
                  SESSION_COOKIE_NAME="partes" + ("_demo" if DEMO else "") + ("" if PERFIL["id"] == "tandil" else "_" + PERFIL["id"]), PERMANENT_SESSION_LIFETIME=timedelta(days=7))
OCIO = int(os.environ.get("PARTES_PRUEBA_OCIO") or 300)
candado = threading.Lock()  # una sola importación por vez
LECTURA, PARAR, AVANCE = threading.Lock(), threading.Event(), {}  # una sola lectura de la casilla por vez


# ------------------------------------------------------------ guardar partes
def guardar_archivo(datos, nombre):
    h = hashlib.sha256(datos).hexdigest()
    ext = {b"PK": ".docx", b"\xd0\xcf": ".doc", b"{\\": ".rtf", b"%P": ".pdf"}.get(datos[:2], ".bin")
    ruta = h + ext
    destino = DATOS / "originales" / ruta
    if not destino.exists():
        destino.write_bytes(datos)
    return h, ruta


def canon(direccion):
    """Gmail y otros ignoran los puntos: c.p.r.azul@ y cprazul@ son la misma casilla."""
    usuario, _, dominio = direccion.lower().strip().partition("@")
    return usuario.replace(".", "") + "@" + dominio


def cpr_por_direccion(d):
    u = canon(d).partition("@")[0]
    hallado = [c for c in lector.CPRS if CLAVES[c].lower() in u]
    return hallado[0] if u.startswith("cpr") and len(hallado) == 1 else None


def mismo_hecho(c, h, d, personas):
    """Los CPR a veces repiten el número para otro hecho: el número solo no alcanza."""
    if h["ipp"] and d["ipp"]:
        return h["ipp"][-15:] == d["ipp"][-15:]
    dnis = {p.get("dni") for p in personas if p.get("dni")}
    comunes = dnis & {x[0] for x in c.execute("SELECT dni FROM personas WHERE hecho_id=? AND dni<>''", (h["id"],))}
    if h["fecha"] and d["fecha"] and h["fecha"] != d["fecha"]:
        return bool(comunes) and h["tipo"] == d["tipo"]
    return bool(comunes) or (h["tipo"] == d["tipo"] and h["hora"] == d["hora"])


def palabras(t):
    return set(re.findall(r"[A-Z0-9]{4,}", lector.norm(t or "")))


def parecido(a, b):
    a, b = palabras(a), palabras(b)
    return len(a & b) / len(a | b) if a and b else 0


def mismo_por_contenido(c, d, personas, solo=False):
    """El hecho ya cargado que cuenta lo mismo aunque tenga otro número. solo: nada más que los que entraron por lo enviado a la Superintendencia."""
    if not d["fecha"] or not d["cpr"]:
        return None
    dnis, mejor = {p.get("dni") for p in personas if p.get("dni")}, (0, None)
    for h in c.execute("SELECT h.*,(SELECT MIN(solo) FROM definitivos f WHERE f.hecho_id=h.id) solo FROM hechos h WHERE h.cpr=? AND h.fecha=?", (d["cpr"], d["fecha"])).fetchall():
        if h["solo"] == 0 and not solo or solo and h["solo"] != 1:
            continue  # ya tiene su versión enviada: no puede ser de otro parte
        s = parecido(h["sintesis"], d["sintesis"])
        otros = {x[0] for x in c.execute("SELECT dni FROM personas WHERE hecho_id=? AND dni<>''", (h["id"],))}
        ipp = bool(h["ipp"] and d["ipp"])
        if ipp and h["ipp"][-15:] != d["ipp"][-15:]:
            continue
        igual = h["tipo"] == d["tipo"] and (ipp or h["hora"] == d["hora"] and bool(dnis & otros or not dnis or not otros) or bool(dnis & otros) and s >= .4)
        largo = min(len(palabras(h["sintesis"])), len(palabras(d["sintesis"])))
        relato = s >= .7 and largo >= 12 and bool(dnis & otros or not dnis or not otros) or s >= .85 and largo >= 25  # un relato corto se repite entre partes distintos
        if (relato or igual and (s >= .3 or not h["sintesis"] or not d["sintesis"])) and s + .01 > mejor[0]:
            mejor = (s + .01, h)
    return mejor[1]


def definitivo(c, ident, datos, nombre, asunto, fecha):
    """La versión que la Coordinación mandó a la Superintendencia manda sobre la del CPR, y no cuenta como otro parte."""
    if excel.es_excel(datos):
        return None
    marca, ident = hashlib.sha256(datos).hexdigest(), f"{ident}#{hashlib.sha256(datos).hexdigest()[:8]}"
    texto, encabezado = lector.texto_de_archivo(datos)
    if excel.radiograma(texto) or lector.leer_planilla(texto, encabezado, fecha):
        return None
    r = lector.leer_parte(texto, encabezado, nombre, asunto, None)
    if not r["es_parte"]:
        return None
    d, previo = r["datos"], c.execute("SELECT h.* FROM archivos a JOIN hechos h ON h.id=a.hecho_id WHERE a.hash=?", (marca,)).fetchone()
    pu, dep = r["nros"]
    viejo = previo
    for n in dict.fromkeys(x for x in (dep, pu, d["nro"]) if x):
        if not viejo and d["cpr"]:
            l = c.execute("SELECT * FROM hechos WHERE cpr=? AND nro=? AND anio=?", (d["cpr"], n, d["anio"])).fetchall()
            viejo = next((x for x in l if mismo_hecho(c, x, d, r["personas"])), None)
    if not viejo and d["cpr"] and pu:  # ya se había enviado con ese número y ahora se manda corregida
        l = c.execute("SELECT h.* FROM definitivos f JOIN hechos h ON h.id=f.hecho_id WHERE f.nro=? AND f.anio=? AND h.cpr=?", (pu, d["anio"], d["cpr"])).fetchall()
        viejo = next((x for x in l if mismo_hecho(c, x, d, r["personas"])), None)
    viejo = viejo or mismo_por_contenido(c, d, r["personas"])
    if viejo and c.execute("SELECT 1 FROM definitivos WHERE hecho_id=? AND fecha>?", (viejo["id"], fecha)).fetchone():
        return viejo["id"]  # ya está la que se mandó después
    ruta, solo = guardar_archivo(datos, nombre)[1], 0
    if viejo:
        hid = viejo["id"]
        ant = c.execute("SELECT MAX(solo) FROM definitivos WHERE hecho_id=?", (hid,)).fetchone()[0]
        solo = ant or 0
        if viejo["editado"]:
            av = json.loads(viejo["avisos"]) + (["Se envió otra versión a la Superintendencia; no se pisaron las correcciones hechas a mano: comparar con el original"] if any(d[k] not in (None, "") and d[k] != viejo[k] for k in CAMPOS if k not in ("cpr", "nro", "anio")) else [])
            c.execute("UPDATE hechos SET avisos=?,estado=? WHERE id=?", (json.dumps(list(dict.fromkeys(av)), ensure_ascii=False), "revisar" if av else "ok", hid))
        elif not previo or previo["archivo"] != ruta:
            nuevos = {k: v for k, v in d.items() if v not in (None, "") and k not in ("cpr", "nro", "anio") and not (k == "tipo" and v == "Otros")}
            tiene = nuevos.get("lat") is not None or viejo["lat"] is not None
            av = [] if viejo["estado"] == "ok" else [a for a in r["avisos"] if not (tiene and a.startswith("Sin coordenadas")) and not a.startswith("El número de parte no coincide")]
            c.execute(f"UPDATE hechos SET {','.join(k + '=?' for k in nuevos)},avisos=?,estado=?,archivo=?,nombre_archivo=?,modificado=? WHERE id=?",
                      [*nuevos.values(), json.dumps(av, ensure_ascii=False), "revisar" if av else "ok", ruta, nombre, ahora(), hid])
            if r["personas"]:
                poner_personas(c, hid, r["personas"])
    else:
        solo, d["nro"] = 1, dep or d["nro"]
        av = [a for a in r["avisos"] if not a.startswith("El número de parte no coincide")]
        hid = c.execute(f"INSERT INTO hechos({','.join(CAMPOS)},avisos,estado,origen,archivo,nombre_archivo,creado,modificado) VALUES({','.join('?' * (len(CAMPOS) + 7))})",
                        [d[k] for k in CAMPOS] + [json.dumps(av, ensure_ascii=False), "revisar" if av else "ok", "mail", ruta, nombre, ahora(), ahora()]).lastrowid
        poner_personas(c, hid, r["personas"])
    c.execute("INSERT OR REPLACE INTO archivos VALUES(?,?,?,?,?)", (marca, hid, nombre, ruta, ahora()))
    if viejo and (c.execute("SELECT MAX(fecha) FROM correos WHERE hecho_id=? AND archivo<>?", (hid, nombre)).fetchone()[0] or "") > fecha:
        av = json.loads(c.execute("SELECT avisos FROM hechos WHERE id=?", (hid,)).fetchone()[0]) + ["El CPR mandó otra versión después de la enviada a la Superintendencia: comparar"]
        c.execute("UPDATE hechos SET avisos=?,estado='revisar' WHERE id=?", (json.dumps(list(dict.fromkeys(av)), ensure_ascii=False), hid))
    c.execute("INSERT OR REPLACE INTO definitivos VALUES(?,?,?,?,?,?,?)", (ident, hid, fecha, pu or d["nro"], d["anio"], nombre, solo))
    return hid


def poner_personas(c, hid, personas):
    c.execute("DELETE FROM personas WHERE hecho_id=?", (hid,))
    for p in personas:
        v = [str(p.get(k) or "").strip()[:300] for k in CAMPOS_PERSONA]
        if v[1] or v[2]:
            c.execute(f"INSERT INTO personas(hecho_id,{','.join(CAMPOS_PERSONA)}) VALUES(?{',?' * len(v)})", [hid] + v)


def importar(c, *a, **k):
    """Importa un archivo; si algo falla no deja nada a medio guardar."""
    if not c.in_transaction:
        c.execute("BEGIN IMMEDIATE")  # reserva la escritura desde el principio: si primero lee y otro escribe en el medio, SQLite falla sin esperar
    c.execute("SAVEPOINT parte")
    try:
        r = _importar(c, *a, **k)
        c.execute("RELEASE parte")
        return r
    except Exception:
        c.execute("ROLLBACK TO parte")
        c.execute("RELEASE parte")
        raise


def varios_cpr(hojas):
    """El CPR de la planilla si nombra a uno solo; si reúne a varios, queda a nombre de la Coordinación."""
    v = set()
    for x in hojas:
        for f in x["f"]:
            q = lector.norm(" ".join(f)).replace(".", " ")
            if re.search(r"\b(?:C ?P ?R|CDO|CMDO|COMANDO|PREV\w*|RURAL)\b", q):
                v |= {k for k, rx in lector._CPR_RE.items() if re.search(rf"\b{rx}\b", q)}
    return casilla.PROPIA if len(v) > 1 else v.pop() if v else None


def recurso(c, datos, nombre, asunto="", cpr=None, recibido=None, de=""):
    """Cumplimientos en Excel y radiogramas. Se guarda lo leído, no el archivo: el original trae datos privados del personal."""
    h = hashlib.sha256(datos).hexdigest()
    if excel.es_excel(datos):
        if excel.OMITIR.search(lector.norm(nombre)):
            return "omitida", "Trae sobre todo datos privados o totales repetidos: no se guarda", None
        hojas = excel.leer(datos)
        if PERFIL["varias"] and cpr in (None, casilla.PROPIA):  # listados de la Coordinación: cada fila dice de qué CPR es
            cpr = varios_cpr(hojas)
        cpr = cpr or lector.detectar_cpr(*(" ".join(f) for x in hojas for f in x["f"][:40]))
        if not hojas or not cpr:
            return "no_es_parte", "La planilla no tiene datos de un CPR", None
        clase, d = "libro", json.dumps(hojas, ensure_ascii=False)
    else:
        try:
            d = excel.radiograma(lector.texto_de_archivo(datos)[0])
        except lector.NoLegible:
            return None
        if not d:
            return None
        clase = "radio"
        cpr = cpr or lector.detectar_cpr(*re.findall(r"(?i)proce\w*\.? ?:([^\n]*)", d[:400])) or (casilla.PROPIA if PERFIL["varias"] else None)
    ya = c.execute("SELECT 1 FROM recursos WHERE hash=?", (h,)).fetchone()
    if ya and recibido:  # el mismo archivo mandado otra vez confirma que sigue vigente
        c.execute("UPDATE recursos SET recibido=MAX(recibido,?) WHERE hash=?", (recibido, h))
    elif not ya:
        c.execute("INSERT INTO recursos VALUES(?,?,?,?,?,?,?,?)", (h, clase, cpr, recibido or ahora(), nombre, asunto, d, de if cpr else ""))
    return "repetido" if ya else "cumplimiento" if clase == "libro" else "radiograma", (f"CPR {cpr}" if cpr else ""), None


def _importar(c, datos, nombre, origen, asunto="", cpr_remitente=None, avisos_extra=(), manual=False, exigir_parte=True, recibido=None, de=""):
    """Devuelve (resultado, detalle, hecho_id). Resultado: nuevo, actualizado, repetido, no_es_parte."""
    rec = recurso(c, datos, nombre, asunto, cpr_remitente, recibido, de)
    if rec:
        return rec
    h, ruta = guardar_archivo(datos, nombre)
    previo = c.execute("SELECT a.hecho_id, h.id FROM archivos a LEFT JOIN hechos h ON h.id=a.hecho_id WHERE a.hash=?", (h,)).fetchone()
    if previo and (previo["id"] or not manual):
        return "repetido", "Este archivo ya estaba cargado", previo["id"]
    texto, encabezado = lector.texto_de_archivo(datos)
    pl = lector.leer_planilla(texto, encabezado, recibido)
    if pl:
        ya = c.execute("SELECT 1 FROM planillas WHERE hash=?", (h,)).fetchone()
        c.execute("INSERT OR IGNORE INTO planillas VALUES(?,?,?,?,?,?)", (h, pl["cpr"], pl["fecha"], recibido or ahora(), nombre, json.dumps(pl, ensure_ascii=False)))
        return "repetido" if ya else "planilla", f"Móviles de CPR {pl['cpr']} del {'/'.join(reversed(pl['fecha'].split('-')))}", None
    return guardar_parte(c, texto, encabezado, h, ruta, nombre, origen, asunto, cpr_remitente, avisos_extra, exigir_parte, recibido=recibido)


def guardar_parte(c, texto, encabezado, h, ruta, nombre, origen, asunto="", cpr_remitente=None, avisos_extra=(), exigir_parte=True, previos=(), recibido=None):
    """previos: hechos que ya estaban en la PC y que una copia del celular no tiene que cambiar."""
    archivo = None if not ruta or ruta.startswith("mail:") else ruta
    r = lector.leer_parte(texto, encabezado, nombre, asunto, cpr_remitente)
    if exigir_parte and r["orden"]:
        return "orden", "Es una orden de servicio: está en Más, Órdenes de servicio", None
    if exigir_parte and not r["es_parte"]:
        return "no_es_parte", f"Es de otro CPR ({r['otro_cpr']})" if r["otro_cpr"] else "El documento no parece un parte urgente", None
    d, avisos = r["datos"], r["avisos"] + list(avisos_extra)
    viejo = None
    if d["cpr"] and d["nro"] and d["anio"]:
        iguales = c.execute("SELECT * FROM hechos WHERE cpr=? AND nro=? AND anio=?", (d["cpr"], d["nro"], d["anio"])).fetchall()
        viejo = next((x for x in iguales if mismo_hecho(c, x, d, r["personas"])), None)
        if iguales and not viejo:
            avisos.append(f"El CPR ya usó el número {d['nro']} para otro hecho ({iguales[0]['tipo']}, {'/'.join(reversed((iguales[0]['fecha'] or '').split('-')))})")
    if not viejo:  # si ya entró por lo enviado a la Superintendencia, es ese y no otro
        viejo = mismo_por_contenido(c, d, r["personas"], True)
        if viejo:
            avisos = []
            if d["nro"]:
                c.execute("UPDATE hechos SET nro=?,anio=? WHERE id=?", (d["nro"], d["anio"], viejo["id"]))
    enviado = viejo and c.execute("SELECT MAX(fecha) FROM definitivos WHERE hecho_id=?", (viejo["id"],)).fetchone()[0]
    if enviado:  # la versión enviada a la Superintendencia no se pisa: la del CPR solo completa lo que falta
        c.execute("UPDATE definitivos SET solo=0 WHERE hecho_id=?", (viejo["id"],))
        nuevos = {k: d[k] for k in CAMPOS if d[k] not in (None, "") and viejo[k] in (None, "")} if not viejo["editado"] else {}
        if nuevos:
            c.execute(f"UPDATE hechos SET {','.join(k + '=?' for k in nuevos)} WHERE id=?", [*nuevos.values(), viejo["id"]])
        if r["personas"] and not viejo["editado"] and not c.execute("SELECT 1 FROM personas WHERE hecho_id=?", (viejo["id"],)).fetchone():
            poner_personas(c, viejo["id"], r["personas"])
        if recibido and recibido > enviado and h not in {x[0] for x in c.execute("SELECT hash FROM archivos WHERE hecho_id=?", (viejo["id"],))}:
            av = list(dict.fromkeys(json.loads(viejo["avisos"]) + ["El CPR mandó otra versión después de la enviada a la Superintendencia: comparar"]))
            c.execute("UPDATE hechos SET avisos=?,estado='revisar' WHERE id=?", (json.dumps(av, ensure_ascii=False), viejo["id"]))
        c.execute("INSERT OR REPLACE INTO archivos VALUES(?,?,?,?,?)", (h, viejo["id"], nombre, ruta, ahora()))
        return "repetido", "Vale la versión enviada a la Superintendencia", viejo["id"]
    if viejo and viejo["id"] in previos:
        c.execute("INSERT OR IGNORE INTO archivos VALUES(?,?,?,?,?)", (h, viejo["id"], nombre, "", ahora()))
        return "repetido", "Ya estaba cargado en la PC", viejo["id"]
    if viejo and not viejo["editado"] and all((d[k] or None) == (viejo[k] or None) for k in CAMPOS):
        c.execute("INSERT OR REPLACE INTO archivos VALUES(?,?,?,?,?)", (h, viejo["id"], nombre, ruta, ahora()))
        return "repetido", "Mismo parte, sin cambios", viejo["id"]
    if viejo and recibido and (c.execute("SELECT MAX(fecha) FROM correos WHERE hecho_id=?", (viejo["id"],)).fetchone()[0] or "") > recibido:
        # llegó antes que la versión ya cargada: solo completa lo que a la nueva le falta
        if not viejo["editado"]:
            nuevos = {k: d[k] for k in CAMPOS if d[k] not in (None, "") and viejo[k] in (None, "")}
            if nuevos:
                c.execute(f"UPDATE hechos SET {','.join(k + '=?' for k in nuevos)} WHERE id=?", [*nuevos.values(), viejo["id"]])
            if r["personas"] and not c.execute("SELECT 1 FROM personas WHERE hecho_id=?", (viejo["id"],)).fetchone():
                poner_personas(c, viejo["id"], r["personas"])
        c.execute("INSERT OR REPLACE INTO archivos VALUES(?,?,?,?,?)", (h, viejo["id"], nombre, ruta, ahora()))
        return "repetido", "Es una versión anterior de un parte ya cargado", viejo["id"]
    if viejo:
        hid, resultado = viejo["id"], "actualizado"
        avisos = json.loads(viejo["avisos"]) if viejo["editado"] else avisos
        if viejo["editado"]:
            avisos.append("Llegó otra versión de este parte; no se pisaron las correcciones hechas a mano: comparar con el original")
        else:
            avisos.append("Llegó otra versión de este parte y se actualizaron los datos: verificar")
            nuevos = {k: v for k, v in d.items() if v not in (None, "") and k not in ("cpr", "nro", "anio")}
            if d["tipo"] == "Otros":
                nuevos.pop("tipo", None)
            c.execute(f"UPDATE hechos SET {','.join(k + '=?' for k in nuevos)} WHERE id=?", [*nuevos.values(), hid])
            if nuevos.get("lat") is None and viejo["lat"] is not None:
                avisos = [a for a in avisos if not a.startswith("Sin coordenadas")]
            if r["personas"]:
                poner_personas(c, hid, r["personas"])
        c.execute("UPDATE hechos SET avisos=?,estado='revisar',archivo=?,nombre_archivo=?,modificado=? WHERE id=?",
                  (json.dumps(list(dict.fromkeys(avisos)), ensure_ascii=False), archivo, nombre, ahora(), hid))
    else:
        resultado = "nuevo"
        cur = c.execute(
            f"INSERT INTO hechos({','.join(CAMPOS)},avisos,estado,origen,archivo,nombre_archivo,creado,modificado) "
            f"VALUES({','.join('?' * (len(CAMPOS) + 7))})",
            [d[k] for k in CAMPOS] + [json.dumps(avisos, ensure_ascii=False), "revisar" if avisos else "ok",
                                      origen, archivo, nombre, ahora(), ahora()])
        hid = cur.lastrowid
        poner_personas(c, hid, r["personas"])
    c.execute("INSERT OR REPLACE INTO archivos VALUES(?,?,?,?,?)", (h, hid, nombre, ruta, ahora()))
    return resultado, "; ".join(avisos), hid


# ------------------------------------------------------------ lectura del mail
def casillas(c, claras=False):
    """La principal y las de las otras oficinas. Comparten la clave del lector, desde cuándo se lee y cada cuánto."""
    p = cfg(c, "correo") or {}
    if not p.get("clave"):
        return []
    clave = secreto.descifrar(p["clave"]) if claras else p["clave"]
    l = [dict(p, clave=clave)]
    if p.get("metodo") == "google":
        l += [dict(x, clave=clave, desde=p["desde"], metodo="google") for x in cfg(c, "casillas", [])]
    todas = [x.get("casilla", "") for x in l]
    for x in l:
        x["todas"] = todas
    return l


def guardar_casilla(c, tag, **k):
    """Anota por dónde va la lectura de una casilla."""
    if not tag:
        cfg_poner(c, "correo", {**cfg(c, "correo"), **k})
        return
    l = cfg(c, "casillas", [])
    for x in l:
        if x["tag"] == tag:
            x.update(k)
    cfg_poner(c, "casillas", l)


def casilla_de(c, ident):
    """La casilla de la que vino un mail, por la marca de su identificador."""
    t = str(ident).partition(":")[0] if ":" in str(ident) else ""
    return next((x for x in casillas(c, True) if x.get("tag", "") == t), None)


def recuperar_ocupadas(c):
    """Versiones anteriores daban por ilegible un archivo si la base estaba ocupada en ese instante. Se vuelven a cargar solos."""
    filas = c.execute("SELECT id,mid,de,asunto,fecha,archivo,ruta FROM correos WHERE resultado='sin_leer' AND detalle LIKE '%database is locked%'").fetchall()
    volver = False
    for f in filas:
        origen = DATOS / "originales" / f["ruta"] if f["ruta"] else None
        if origen and origen.exists():
            cpr = cpr_por_direccion(f["de"])
            try:
                res, det, hid = importar(c, origen.read_bytes(), f["archivo"], "mail", f["asunto"], cpr, (), recibido=f["fecha"], de=f["de"] if cpr else "")
            except Exception as e:
                if ocupada(e):
                    raise
                res, det, hid = "sin_leer", f"Error al leer el archivo: {e}", None
            c.execute("UPDATE correos SET resultado=?,detalle=?,pendiente=?,hecho_id=? WHERE id=?", (res, det, int(res in ("sin_leer", "no_es_parte")), hid, f["id"]))
        else:  # no quedó guardado: se repasan las planillas de los últimos días
            c.execute("DELETE FROM correos WHERE id=?", (f["id"],))
            volver = True
    if volver:
        cfg_poner(c, "correo", {**cfg(c, "correo", {}), "repaso": 0})
        l = cfg(c, "casillas", [])
        if l:
            cfg_poner(c, "casillas", [{**x, "repaso": 0} for x in l])
    if filas:
        logging.info("Se recuperaron %s archivos que habían quedado sin cargar por la base ocupada", len(filas))
    c.commit()


def sin_leer(x):
    """Casilla que todavía no terminó su primera lectura."""
    return not x.get("ultima") if x.get("metodo") == "google" else not x.get("ultimo_uid")


def leer_correo(quien="automático"):
    if not LECTURA.acquire(timeout=1):
        return {"error": "Ya se está leyendo la casilla. Los partes van apareciendo a medida que se leen."}
    if casilla.PAUSA.is_set():
        LECTURA.release()
        return {"pausa": True}
    casilla.HILO.lee = True
    parar = lambda: PARAR.is_set() or casilla.PAUSA.is_set()
    c, siguen, empiezan = abrir(), [], []
    try:
        try:
            with candado:
                recuperar_ocupadas(c)
        except Exception:
            c.rollback()
            logging.exception("No se pudieron recuperar archivos sin cargar")
        try:
            todas = casillas(c, True)
        except secreto.NoSePuede as e:
            return {"error": str(e)}
        if not todas:
            return {"error": "Falta configurar la casilla de Gmail."}
        cas_no = cfg(c, "cas_no", [])  # las que este equipo no lee siguen conectadas
        todas = [x for x in todas if x.get("tag", "") not in cas_no] or todas
        conf = todas[0]
        siguen += [x.get("tag", "") for x in todas if not sin_leer(x)]  # casillas que ya se venían leyendo
        empiezan += [x.get("tag", "") for x in todas if sin_leer(x)]
        remitentes = {canon(k): v for k, v in cfg(c, "remitentes", REMITENTES).items()}
        cuenta = {"nuevo": 0, "actualizado": 0, "repetido": 0, "pendiente": 0, "planilla": 0, "cumplimiento": 0, "radiograma": 0}

        def procesar(info, adj):
            if casilla.PAUSA.is_set():
                raise correo.ErrorCorreo("La lectura está en pausa.")
            antes = dict(cuenta)
            for i in range(6):  # base ocupada: se deshace ese mail y se vuelve a intentar entero, para no perder un parte
                try:
                    with candado:
                        return _procesar(info, adj)
                except sqlite3.OperationalError as e:
                    c.rollback()
                    cuenta.clear()
                    cuenta.update(antes)
                    if i == 5 or not ocupada(e):
                        raise  # el mail no queda como leído: se toma en la próxima lectura
                    logging.warning("Base ocupada: se reintenta")
                    time.sleep(.3 * (i + 1))

        def _procesar(info, adj):
            cpr = remitentes.get(canon(info["de"])) if remitentes else info.get("cpr") or cpr_por_direccion(info["de"])
            conocido = bool(cpr)
            hay_word = any(k == "word" for k, _, _ in adj)
            if info.get("id"):  # el mismo mail puede estar en más de una casilla
                c.execute("INSERT OR REPLACE INTO origen VALUES(?,?)", (info["id"], info["mid"]))
            queda = "pdf"  # por qué quedó afuera, si no deja nada
            for clase, nombre, datos in adj:
                # por la misma casilla llegan planillas y radiogramas: solo reclama lo que se anuncia como parte
                rotulo = lector.norm(info["asunto"] + " " + nombre)
                sospecha = re.search(r"\bP\.?\s?U\b|PARTE\s+URG", rotulo) and not re.search(r"PLANILLA|RADIOGRAMA|\bRAD\b|\bAVL\b", rotulo)
                ruta = hid = None
                pendiente = 0
                if clase == "pdf":
                    if hay_word or not sospecha:
                        continue
                    res, det = "sin_leer", "Llegó en PDF: hay que cargarlo a mano"
                else:
                    try:
                        extra = () if conocido or not remitentes else (f"El remitente {info['de']} no está registrado como CPR",)
                        res, det, hid = importar(c, datos, nombre, "mail", info["asunto"], cpr, extra, recibido=info["fecha"], de=info["de"] if conocido else "")
                    except lector.NoLegible as e:
                        res, det = "sin_leer", str(e)
                    except Exception as e:
                        if ocupada(e):
                            raise
                        logging.exception("Error leyendo %s", nombre)
                        res, det = "sin_leer", f"Error al leer el archivo: {e}"
                if res in ("sin_leer", "no_es_parte") and sospecha:
                    pendiente = 1
                    ruta = guardar_archivo(datos, nombre)[1]
                    cuenta["pendiente"] += 1
                if res in cuenta:
                    cuenta[res] += 1
                ya = c.execute("SELECT 1 FROM correos WHERE mid=? AND archivo=?", (info["mid"], nombre)).fetchone()
                if ya:
                    queda = queda and "rep"
                else:
                    queda = ""
                    c.execute("INSERT INTO correos(mid,de,asunto,fecha,archivo,ruta,resultado,detalle,pendiente,hecho_id) "
                              "VALUES(?,?,?,?,?,?,?,?,?,?)", (info["mid"], info["de"], info["asunto"], info["fecha"], nombre,
                                                              ruta, res, det, pendiente, hid))
            c.commit()
            return queda

        def avanzar(validez, uid):
            guardado = cfg(c, "correo")
            guardado.update(uidvalidity=validez, ultimo_uid=uid)
            cfg_poner(c, "correo", guardado)
            c.commit()

        def anotar(ids, ultima, por=None):
            c.executemany("INSERT OR IGNORE INTO mails_leidos VALUES(?)", [(i,) for i in ids])
            c.executemany("INSERT OR REPLACE INTO mails_afuera VALUES(?,?)", list((por or {}).items()))
            if ultima:
                guardar_casilla(c, conf.get("tag"), ultima=ultima, **{k: conf[k] for k in ("repaso", "version") if k in conf})
            c.commit()

        try:
            if conf.get("metodo") == "google":
                no = cfg(c, "tipos_no", [])
                for conf in todas:
                    conf["no"] = no
                fallas, ritmo = [], casilla.Ritmo()
                visto = lambda i: c.execute("SELECT 1 FROM mails_leidos WHERE id=?", (i,)).fetchone()
                ya = {}  # primero se cuentan los mails de todas las casillas que faltan leer: así el porcentaje es del total
                for conf in [x for x in todas if sin_leer(x)]:
                    try:
                        van = sum(len(x.get("_lista") or ()) for x in todas)
                        conf["_lista"] = casilla.contar(conf, parar, lambda n: AVANCE.update(x=[van + n, 0, None]))
                        ya[conf.get("tag", "")] = sum(1 for i in conf["_lista"] if visto(i))
                    except Exception as e:  # contar es un dato de más: si falla, se lee igual y la falla se informa ahí
                        if parar():
                            raise
                        logging.warning("Contar los mails: %s", e)
                ritmo.total, antes_ = sum(len(x.get("_lista") or ()) for x in todas), 0
                if ritmo.total <= 8:
                    ritmo.total = 0

                def avance(n, t):
                    if ritmo.total:
                        if conf.get("tag", "") in ya and (t or n):
                            AVANCE.update(x=ritmo.dato(n if t else 0, t or ritmo.total))
                    else:
                        AVANCE.update(x=ritmo.dato(n, t) if max(n, t) > 8 else None)

                for conf in todas:
                    tag_ = conf.get("tag", "")
                    ritmo.base, propios_ = antes_ + ya.get(tag_, 0), len(conf.get("_lista") or ())
                    antes_ += propios_
                    if not ritmo.total:
                        ritmo.base, ritmo.mues = 0, []
                    try:
                        cuenta["mails"] = cuenta.get("mails", 0) + casilla.leer_nuevos(
                            conf, visto,
                            lambda de: (remitentes.get(canon(email.utils.parseaddr(de)[1])) if remitentes else None) or casilla.cpr_de(de),
                            procesar, anotar, avance, parar)
                        try:
                            faltan_origen(c, conf, len(todas))
                        except Exception as e:  # es un dato de más: no puede frenar la lectura
                            c.rollback()
                            logging.warning("Origen de los mails: %s", e)
                        try:  # la agenda va aparte: si falla, los partes ya están
                            ev = [] if "age" in no else casilla.leer_agenda(conf, lambda i: c.execute("SELECT 1 FROM agenda WHERE id=?", (i,)).fetchone())
                            c.executemany("INSERT OR REPLACE INTO agenda VALUES(?,?,?)", [(m["id"], m["fecha"], json.dumps(m, ensure_ascii=False)) for m in ev])
                            if conf.get("agenda"):
                                guardar_casilla(c, conf.get("tag"), agenda=conf["agenda"])
                            c.commit()  # la base no puede quedar tomada mientras se espera a Google
                            cuenta["agenda"] = cuenta.get("agenda", 0) + len(ev)

                            def propio(datos, nombre, asunto, f):
                                try:
                                    with candado:
                                        recurso(c, datos, nombre, asunto, casilla.PROPIA, f)
                                except lector.NoLegible:
                                    pass
                                except Exception:
                                    logging.exception("Error leyendo un enviado")

                            def leido(i):
                                c.execute("INSERT OR IGNORE INTO mails_leidos VALUES(?)", (i,))
                                c.execute("INSERT OR REPLACE INTO mails_afuera VALUES(?,?)", (i, "env"))
                                c.commit()
                            if not {"per", "rad", "avl"} <= set(no):
                                casilla.leer_enviados(conf, lambda i: c.execute("SELECT 1 FROM mails_leidos WHERE id=?", (i,)).fetchone(), propio, leido)
                            if conf.get("enviados"):
                                guardar_casilla(c, conf.get("tag"), enviados=conf["enviados"])
                            c.commit()

                            def enviado(i, datos, nombre, asunto, f):
                                try:
                                    with candado:
                                        definitivo(c, i, datos, nombre, asunto, f)
                                        c.commit()
                                except lector.NoLegible:
                                    pass
                                except Exception as e:
                                    c.rollback()
                                    if ocupada(e):
                                        raise
                                    logging.exception("Error leyendo un parte enviado a la Superintendencia")

                            def visto_env(i):
                                c.execute("INSERT OR IGNORE INTO definitivos(id) VALUES(?)", (i,))
                                c.commit()
                            if "par" not in no:
                                casilla.leer_definitivos(conf, lambda i: c.execute("SELECT 1 FROM definitivos WHERE id=?", (i,)).fetchone(), enviado, visto_env, parar)
                                if conf.get("definitivos"):
                                    guardar_casilla(c, conf.get("tag"), definitivos=conf["definitivos"])
                                c.commit()
                            hl = [] if "pen" in no else casilla.leer_ordenes(conf, {x[0]: json.loads(x[1]) for x in c.execute("SELECT id,datos FROM ordenes")})
                            for o in sorted(hl, key=lambda o: -o["fecha"]):  # del mismo hilo queda el primer mail
                                c.execute("INSERT INTO ordenes VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET fecha=excluded.fecha,datos=excluded.datos WHERE excluded.fecha<=ordenes.fecha", (o["hilo"], o["fecha"], json.dumps(o, ensure_ascii=False)))
                            if conf.get("ordenes"):
                                guardar_casilla(c, conf.get("tag"), **{k: conf[k] for k in ("ordenes", "ordenes_repaso") if k in conf})
                            c.commit()
                        except correo.ErrorCorreo as e:
                            logging.warning("Agenda y enviados: %s", e)
                    except correo.ErrorCorreo as e:  # una casilla con problemas no frena a las otras
                        if len(todas) == 1 or parar():
                            raise
                        c.rollback()
                        logging.warning("%s: %s", conf.get("casilla"), e)
                        fallas.append(f"{conf.get('casilla')}: {e}")
                if len(fallas) == len(todas):
                    raise correo.ErrorCorreo(fallas[0])
                if fallas:
                    cuenta["fallas"] = fallas
            else:
                cuenta["mails"] = correo.leer_nuevos(conf, procesar, avanzar)
            cfg_poner(c, "ultima_lectura", {"cuando": ahora(), "ok": True, **cuenta})
            c.commit()
            return cuenta
        except (correo.ErrorCorreo, secreto.NoSePuede) as e:
            c.rollback()
            logging.warning("Lectura de mail: %s", e)
            if not parar():  # si se cortó para cambiar la configuración no es una falla: arranca de nuevo sola
                cfg_poner(c, "ultima_lectura", {"cuando": ahora(), "ok": False, "error": str(e)})
                c.commit()
            return {"pausa": True} if casilla.PAUSA.is_set() else {"error": str(e)}
    finally:
        try:
            c.rollback()
            with candado:
                # la primera lectura de una casilla trae todo el año: eso no se avisa. Una que no conecta no frena los avisos de las otras
                if empiezan and any(x.get("tag", "") in empiezan and not sin_leer(x) for x in casillas(c)):
                    avisos_pu.sembrar(c)
                    c.commit()
                elif siguen:
                    avisos_pu.revisar(c, cfg)
        except Exception:
            logging.exception("No se pudieron revisar los avisos de partes")
        c.close()
        casilla.HILO.lee = False
        AVANCE.clear()
        LECTURA.release()


def faltan_origen(c, conf, cuantas):
    """De los mails leídos antes de que se anotara la casilla, averigua en cuál está cada uno. De a poco: no apura a Google."""
    t = conf.get("tag") or ""
    cond = "l.id LIKE ? || ':%'" if t else "instr(l.id,':')=0 AND ?=''"
    ids = [x[0] for x in c.execute(f"SELECT l.id FROM mails_leidos l LEFT JOIN origen o ON o.id=l.id LEFT JOIN mails_afuera a ON a.id=l.id WHERE o.id IS NULL AND (a.por IS NULL OR a.por='rep') AND {cond} LIMIT 400", (t,))]
    for k in range(0, len(ids), 50):
        if PARAR.is_set():
            return
        hay = {m["id"]: m["mid"].strip() or "g:" + m["id"] for m in casilla.hablar(conf, "datos", ids=ids[k:k + 50])["mails"]}
        c.executemany("INSERT OR REPLACE INTO origen VALUES(?,?)", [(i, hay.get(i, "")) for i in ids[k:k + 50]])  # vacío: ya no está en la casilla
        c.commit()


def respaldar():
    destino = DATOS / "respaldos" / f"partes-{date.today().isoformat()}.db"
    if destino.exists():
        return
    tmp = destino.with_suffix(".tmp")
    o, d = sqlite3.connect(BD), sqlite3.connect(tmp)
    try:
        o.backup(d)
    finally:
        d.close()
        o.close()
    tmp.replace(destino)
    for v in sorted((DATOS / "respaldos").glob("partes-*.db"))[:-30]:
        v.unlink()


def sacar_ordenes():
    """Una sola vez: las órdenes de servicio que habían entrado como partes dejan de contarse como hechos."""
    c = abrir()
    try:
        if cfg(c, "sin_ordenes") == 2:
            return
        campos = "COALESCE(extracto,'')||' '||COALESCE(sintesis,'')||' '||COALESCE(modalidad,'')||' '||COALESCE(calificacion,'')||' '||COALESCE(personal,'')"
        for h in c.execute(f"SELECT id,archivo,{campos} t FROM hechos WHERE editado=0 AND archivo IS NOT NULL AND ({campos} LIKE '%JURISDICCIONAL%' OR {campos} LIKE '%EJECUCI%' OR {campos} LIKE '%MEDIOS AFECTADOS%' OR {campos} LIKE '%COORDINACION%')").fetchall():
            try:
                t = " ".join(lector.texto_de_archivo((DATOS / "originales" / h["archivo"]).read_bytes()))
            except (OSError, lector.NoLegible):
                t = h["t"]
            if lector.es_orden(lector.norm(t)):
                c.execute("DELETE FROM personas WHERE hecho_id=?", (h["id"],))
                c.execute("UPDATE definitivos SET hecho_id=NULL WHERE hecho_id=?", (h["id"],))
                c.execute("DELETE FROM hechos WHERE id=?", (h["id"],))
                c.execute("UPDATE correos SET resultado='orden',pendiente=0,hecho_id=NULL WHERE hecho_id=?", (h["id"],))
        cfg_poner(c, "sin_ordenes", 2)
        c.commit()
    finally:
        c.close()


def completar_telefonos():
    """Una sola vez: agrega los teléfonos a los partes cargados con el lector anterior."""
    c = abrir()
    try:
        if cfg(c, "telefonos"):
            return
        for h in c.execute("SELECT id,archivo FROM hechos WHERE archivo IS NOT NULL").fetchall():
            try:
                r = lector.leer_parte(*lector.texto_de_archivo((DATOS / "originales" / h["archivo"]).read_bytes()))
            except (OSError, lector.NoLegible):
                continue
            for p in r["personas"]:
                if p.get("telefono"):
                    c.execute("UPDATE personas SET telefono=? WHERE hecho_id=? AND COALESCE(telefono,'')='' AND (dni=? OR nombre=?)",
                              (p["telefono"], h["id"], p.get("dni") or "-", p.get("nombre") or "-"))
        cfg_poner(c, "telefonos", True)
        c.commit()
    finally:
        c.close()


def reclasificar():
    """Una vez por versión del lector: los partes sin tipo o con infracciones, y sin tocar, se vuelven a interpretar."""
    c = abrir()
    try:
        if cfg(c, "tipos_v") == 10:
            return
        # el nombre pegado al título no se leía, y la ocupación arrastraba "Estado" y "Tipo de imputado"
        for h in c.execute("SELECT DISTINCT h.id,h.archivo FROM hechos h JOIN personas p ON p.hecho_id=h.id WHERE h.archivo IS NOT NULL AND NOT COALESCE(h.editado,0) AND (COALESCE(p.nombre,'')='' OR p.ocupacion LIKE '%Tipo de%' OR p.domicilio LIKE '%Tipo de%')").fetchall():
            try:
                ps = lector.leer_parte(*lector.texto_de_archivo((DATOS / "originales" / h["archivo"]).read_bytes()))["personas"]
            except (OSError, lector.NoLegible):
                continue
            if ps and all(p.get("nombre") for p in ps):
                poner_personas(c, h["id"], ps)
                c.execute("UPDATE hechos SET modificado=? WHERE id=?", (ahora(), h["id"]))
        for h in c.execute("SELECT id,avisos,lat,lon FROM hechos WHERE avisos LIKE '%fuera de la zona%' AND lat IS NOT NULL").fetchall():  # el límite oeste dejaba afuera parte de Bolívar, Olavarría, Laprida y Lamadrid
            if lector.en_zona(h["lat"], h["lon"]):
                av = [a for a in json.loads(h["avisos"] or "[]") if "fuera de la zona" not in a]
                c.execute("UPDATE hechos SET avisos=?,estado=CASE WHEN estado='revisar' AND ? THEN 'ok' ELSE estado END,modificado=? WHERE id=?", (json.dumps(av, ensure_ascii=False), not av, ahora(), h["id"]))
        ROB = ("Robo", "Armas", "Violencia de género o familiar")  # un robo con armas o con violencia quedaba en uno de estos
        a_ver = ["Otros", *ROB, *lector.OTRAS[:-1], *lector.CONTRAVENCIONES]
        for h in c.execute(f"SELECT id,archivo,avisos,estado,tipo FROM hechos WHERE tipo IN ({','.join('?' * len(a_ver))}) AND NOT COALESCE(editado,0) AND archivo IS NOT NULL", a_ver).fetchall():
            try:
                tipo = lector.leer_parte(*lector.texto_de_archivo((DATOS / "originales" / h["archivo"]).read_bytes()))["datos"]["tipo"]
            except (OSError, lector.NoLegible):
                continue
            if tipo not in ("Otros", h["tipo"]) and (h["tipo"] not in ROB or tipo.startswith("Robo")):
                av = [a for a in json.loads(h["avisos"] or "[]") if a != "No se pudo clasificar el tipo de hecho"]
                c.execute("UPDATE hechos SET tipo=?,avisos=?,estado=?,modificado=? WHERE id=?", (tipo, json.dumps(av, ensure_ascii=False), "revisar" if av else "ok", ahora(), h["id"]))
        # en el modelo que va a la Superintendencia, la lista larga de lo sustraído quedaba en el relato, el número de seis cifras se cortaba y la calificación decía solo "contravencional"
        for h in c.execute("SELECT h.*,EXISTS(SELECT 1 FROM definitivos f WHERE f.hecho_id=h.id) def FROM hechos h WHERE h.archivo IS NOT NULL AND NOT COALESCE(h.editado,0)").fetchall():
            generica = lector.norm(h["calificacion"] or "") in ("PENAL", "CONTRAVENCIONAL", "CONTRAVENCION")
            if not (h["def"] or generica or not h["sustraidos"] and re.search("SUSTRAID|SUSTRAEN", lector.norm(h["sintesis"] or "")) or not h["sustraidos"] and len(h["sintesis"] or "") > 220):
                continue
            try:
                r = lector.leer_parte(*lector.texto_de_archivo((DATOS / "originales" / h["archivo"]).read_bytes()))
            except (OSError, lector.NoLegible):
                continue
            d, (pu, dep) = r["datos"], r["nros"]
            if h["def"] and (pu or 0) > 99999:
                c.execute("UPDATE definitivos SET nro=? WHERE hecho_id=? AND nro=?", (pu, h["id"], pu % 100000))
                if h["nro"] == pu % 100000 and dep and not c.execute("SELECT 1 FROM hechos WHERE cpr=? AND nro=? AND anio=?", (h["cpr"], dep, h["anio"])).fetchone():
                    c.execute("UPDATE hechos SET nro=? WHERE id=?", (dep, h["id"]))
            n = {}
            if d["sustraidos"] and not h["sustraidos"]:
                n.update(sustraidos=d["sustraidos"], sintesis=d["sintesis"] or h["sintesis"])
            if generica and d["calificacion"]:
                n["calificacion"] = d["calificacion"]
            if n:
                c.execute(f"UPDATE hechos SET {','.join(k + '=?' for k in n)},modificado=? WHERE id=?", [*n.values(), ahora(), h["id"]])
        cfg_poner(c, "tipos_v", 10)
        c.commit()
    finally:
        c.close()


def tarea_periodica():
    try:
        completar_telefonos()
        sacar_ordenes()
        reclasificar()
    except Exception:
        logging.exception("Error completando teléfonos")
    while True:
        espera = 5
        try:
            respaldar()
            c = abrir()
            conf = cfg(c, "correo")
            c.close()
            if conf and conf.get("activo"):
                espera = max(1, int(conf.get("minutos", 5)))
                r = leer_correo()
                if r.get("error"):
                    if registro.RED.search(r["error"]):
                        espera = min(espera, 2)  # sin internet: se prueba más seguido hasta que vuelva
        except Exception:
            logging.exception("Error en la tarea periódica")
        fin = time.time() + espera * 60
        while time.time() < fin:  # si la última lectura falló por la conexión, no espera el turno completo
            time.sleep(5 if casilla.PRUEBA else 30)
            try:
                c = abrir()
                u = cfg(c, "ultima_lectura") or {}
                c.close()
                if not u.get("ok", True) and registro.RED.search(u.get("error", "")) and (datetime.now() - datetime.fromisoformat(u["cuando"])).total_seconds() > (8 if casilla.PRUEBA else 90):
                    break
            except (sqlite3.Error, KeyError, ValueError):
                pass


# ------------------------------------------------------------ web
def bd():
    if "bd" not in g:
        g.bd = abrir()
    return g.bd


@app.teardown_appcontext
def _cerrar(_):
    c = g.pop("bd", None)
    if c:
        c.close()


USO = {"t": time.time()}  # último pedido de una ventana abierta: la app no se reinicia mientras se usa


@app.before_request
def _anti_csrf():
    USO["t"] = time.time()
    if request.method not in ("GET", "HEAD") and request.headers.get("X-Partes") != "1":
        abort(403)


@app.after_request
def _cabeceras(r):
    r.headers["X-Content-Type-Options"] = "nosniff"
    r.headers["X-Frame-Options"] = "DENY"
    r.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    r.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data: https://tile.openstreetmap.org https://server.arcgisonline.com https://wms.ign.gob.ar https://geo.arba.gov.ar; "
        "style-src 'self' 'unsafe-inline'; connect-src 'self' https://api.open-meteo.com; frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
    if request.path.startswith("/api/"):
        r.headers["Cache-Control"] = "no-store"
    return r


def falla(msg, codigo=400):
    return jsonify(error=msg), codigo


@app.errorhandler(Exception)
def _error(e):
    codigo = getattr(e, "code", 500)
    if codigo == 500:
        logging.exception("Error interno")
    textos = {403: "No tiene permiso para esto.", 404: "No se encontró.", 413: "El archivo es demasiado grande.",
              500: "Error interno. Quedó anotado en el registro del servidor."}
    return falla(textos.get(codigo, "Pedido no válido."), codigo)


def usuario_actual():
    if "uid" not in session:
        return None
    u = bd().execute("SELECT * FROM usuarios WHERE id=? AND activo=1", (session["uid"],)).fetchone()
    return u if u and u["version"] == session.get("v") else None


def requiere(*roles):
    def deco(f):
        @wraps(f)
        def w(*a, **k):
            g.u = usuario_actual()
            if not g.u:
                return falla("Hay que iniciar sesión.", 401)
            if roles and g.u["rol"] not in roles:
                return falla("No tiene permiso para esto.", 403)
            return f(*a, **k)
        return w
    return deco


GESTION = ("coordinacion", "turno")


def cuerpo():
    j = request.get_json(silent=True)
    if not isinstance(j, dict):
        abort(400)
    return j


def es_local():
    """True solo si se abre desde la misma PC, sin pasar por un proxy (Tailscale, etc.)."""
    return request.remote_addr in ("127.0.0.1", "::1") and not any(
        request.headers.get(h) for h in ("X-Forwarded-For", "X-Forwarded-Host", "Forwarded", "Tailscale-User-Login"))


@app.get("/")
def inicio():
    return send_from_directory(BASE / "static", "index.html", max_age=0)


@app.get("/static/<path:p>")
def estaticos(p):
    if p == "perfil.js":
        return send_file(perfil.ARCHIVO, max_age=0)
    if p == "manifest.json":
        return jsonify(name=f"{PERFIL['app']} - {PERFIL['corto']}", short_name=PERFIL["app"], start_url="/", display="standalone", background_color="#12294a", theme_color="#12294a", lang="es-AR",
                       icons=[{"src": "/static/icono.png", "sizes": "512x512", "type": "image/png"}])
    return send_from_directory(BASE / "static", p, max_age=86400 if p.startswith("vendor/") else 0)


@app.get("/api/estado")
def estado():
    hay = bd().execute("SELECT 1 FROM usuarios LIMIT 1").fetchone()
    u = usuario_actual()
    r = {"instalado": bool(hay), "local": es_local(), "demo": DEMO, "usuario": None, "version": actualizar.VERSION,
         "cprs": lector.CPRS, "tipos": [[n, s] for n, s, _ in lector.TIPOS], "contravenciones": lector.CONTRAVENCIONES, "otras": lector.OTRAS}
    if u:
        r["abre"] = u["rol"] != "cpr" and puede_abrir()
        r["usuario"] = {k: u[k] for k in ("id", "usuario", "nombre", "rol", "cpr")}
        q, p = "SELECT COUNT(*), MAX(modificado), COALESCE(SUM(estado='revisar'),0) FROM hechos", []
        if u["rol"] == "cpr":
            q, p = q + " WHERE cpr=?", [u["cpr"]]
        t = bd().execute(q, p).fetchone()
        r["marca"] = f"{t[0]}|{t[1]}|" + str(bd().execute("SELECT COUNT(*) FROM planillas").fetchone()[0]) + "|" + "|".join(map(str, bd().execute("SELECT COUNT(*),MAX(recibido) FROM recursos").fetchone())) + "|" + str(bd().execute("SELECT COUNT(*) FROM agenda").fetchone()[0]) + "|" + str(bd().execute("SELECT TOTAL(LENGTH(datos)) FROM ordenes").fetchone()[0])
        if u["rol"] != "cpr":
            r["pendientes"] = t[2] + bd().execute("SELECT COUNT(*) FROM correos WHERE pendiente=1").fetchone()[0]
            r["lectura"] = cfg(bd(), "ultima_lectura")
            r["leyendo"] = AVANCE.get("x")
            r["pausa"] = cfg(bd(), "pausa")
            m = cfg(bd(), "correo") or {}
            r["lector_viejo"] = m.get("metodo") == "google" and bool(m.get("ultima")) and m.get("version", 1) < casilla.VERSION
            r["lector_version"] = m.get("version", 1)
            r["tipos_no"] = cfg(bd(), "tipos_no", [])
            cn = cfg(bd(), "cas_no", [])
            r["cas_l"] = [{"t": x.get("tag", ""), "n": x.get("oficina") or ("Otra oficina" if x.get("tag") else "Principal"), "c": x.get("casilla", ""), "no": x.get("tag", "") in cn} for x in casillas(bd())]
            if es_local():
                r["actualizacion"] = {**actualizar.estado, "puede": actualizar.INSTALADA, "auto": cfg(bd(), "auto", True), "sola": cfg(bd(), "auto", True) and actualizar.toca(CASA / "actualizacion")}
            r["correo_listo"] = bool((cfg(bd(), "correo") or {}).get("clave"))
    return jsonify(r)


def clave_valida(k):
    return isinstance(k, str) and 8 <= len(k) <= 200


def entrar(u):
    session.clear()
    session.permanent = True
    session["uid"], session["v"] = u["id"], u["version"]


@app.post("/api/instalar")
def instalar():
    if not es_local():
        return falla("El primer usuario se crea desde la PC donde está instalada la app.", 403)
    j = cuerpo()
    us, no = str(j.get("usuario", "")).strip(), str(j.get("nombre", "")).strip()
    if not us or not clave_valida(j.get("clave")):
        return falla("Completar usuario y una contraseña de 8 caracteres o más.")
    c = bd()
    c.execute("BEGIN IMMEDIATE")
    if c.execute("SELECT 1 FROM usuarios LIMIT 1").fetchone():
        return falla("La app ya está instalada.", 403)
    c.execute("INSERT INTO usuarios(usuario,nombre,clave,rol) VALUES(?,?,?,'coordinacion')", (us, no or us, generate_password_hash(j["clave"])))
    auditar(c, us, "Instalación")
    c.commit()
    entrar(c.execute("SELECT * FROM usuarios WHERE usuario=?", (us,)).fetchone())
    return jsonify(ok=True)


_fallos = {}
_CLAVE_FALSA = generate_password_hash(secrets.token_hex(8))


@app.post("/api/login")
def login():
    j = cuerpo()
    us = str(j.get("usuario", "")).strip()[:100]
    llave, t = us.lower(), time.time()
    if len(_fallos) > 5000:
        _fallos.clear()
    recientes = [x for x in _fallos.get(llave, []) if t - x < 600]
    if len(recientes) >= 6:
        return falla("Demasiados intentos. Esperar 10 minutos.", 429)
    u = bd().execute("SELECT * FROM usuarios WHERE usuario=? AND activo=1", (us,)).fetchone()
    if not check_password_hash(u["clave"] if u else _CLAVE_FALSA, str(j.get("clave", ""))) or not u:
        _fallos[llave] = recientes + [t]
        return falla("Usuario o contraseña incorrectos.", 401)
    _fallos.pop(llave, None)
    entrar(u)
    auditar(bd(), u["usuario"], "Ingreso")
    bd().commit()
    return jsonify(ok=True)


@app.post("/api/salir")
def salir():
    session.clear()
    return jsonify(ok=True)


@app.post("/api/clave")
@requiere()
def cambiar_clave():
    j = cuerpo()
    if not check_password_hash(g.u["clave"], str(j.get("actual", ""))):
        return falla("La contraseña actual no es correcta.")
    if not clave_valida(j.get("nueva")):
        return falla("La contraseña nueva debe tener 8 caracteres o más.")
    bd().execute("UPDATE usuarios SET clave=?,version=version+1 WHERE id=?", (generate_password_hash(j["nueva"]), g.u["id"]))
    auditar(bd(), g.u["usuario"], "Cambio de contraseña")
    bd().commit()
    session["v"] = g.u["version"] + 1
    return jsonify(ok=True)


# ---- hechos
def alcance():
    return (" AND h.cpr=?", [g.u["cpr"]]) if g.u["rol"] == "cpr" else ("", [])


@app.get("/api/hechos")
@requiere()
def hechos():
    filtro, p = alcance()
    filas = bd().execute(
        "SELECT h.id,h.cpr,h.nro,h.anio,h.tipo,h.extracto,h.fecha,h.hora,h.lugar,h.localidad,h.partido,h.cuartel,h.zona,"
        "h.lat,h.lon,h.estado,h.avisos,h.sustraidos,h.secuestrados,h.ipp,h.esclarecido,h.personal,h.confeccion,h.firma,h.sintesis,h.calificacion,h.fiscalia,h.juzgado,h.modalidad,h.fecha_conocimiento,COALESCE((SELECT MIN(c.fecha) FROM correos c WHERE c.hecho_id=h.id),(SELECT MIN(f.fecha) FROM definitivos f WHERE f.hecho_id=h.id)) recibido,"
        "(SELECT f.fecha||'|'||COALESCE(f.nro,'')||'|'||COALESCE(f.anio,'') FROM definitivos f WHERE f.hecho_id=h.id ORDER BY f.fecha DESC LIMIT 1) superior,"
        "(SELECT COUNT(*) FROM personas p WHERE p.hecho_id=h.id AND p.rol='Imputado') imputados,"
        "(SELECT GROUP_CONCAT(p.nombre||' '||COALESCE(p.dni,''),' ') FROM personas p WHERE p.hecho_id=h.id) gente "
        f"FROM hechos h WHERE 1=1{filtro} ORDER BY h.fecha IS NULL DESC, h.fecha DESC, h.hora DESC, h.id DESC", p).fetchall()
    r = [dict(f) for f in filas]
    for f in r:
        f["avisos"] = json.loads(f["avisos"])
    return jsonify(r)


@app.get("/api/personas")
@requiere()
def personas():
    filtro, p = alcance()
    r = [dict(x) for x in bd().execute(f"SELECT p.* FROM personas p JOIN hechos h ON h.id=p.hecho_id WHERE 1=1{filtro} ORDER BY p.id", p)]
    auditar(bd(), g.u["usuario"], "Consulta del registro de personas")
    bd().commit()
    return jsonify(r)


@app.get("/api/chip")
@requiere()
def chip():
    """Si esta PC tiene chip de telefonía propio. Solo lo mira la misma PC: a otro equipo no le sirve el chip de esta."""
    if os.name != "nt" or not es_local():
        return jsonify(hay=False)
    try:
        r = subprocess.run(["netsh", "mbn", "show", "interfaces"], capture_output=True, timeout=5, creationflags=0x08000000)
        return jsonify(hay=con_chip(r.stdout.decode("cp850", "replace")))
    except (OSError, subprocess.SubprocessError):
        return jsonify(hay=False)


def con_chip(salida):
    """Windows contesta en su idioma: lo que no cambia es el número de equipo (IMEI), de 15 cifras."""
    return bool(re.search(r"(?<!\d)\d{15}(?!\d)", salida or ""))


@app.get("/api/agenda")
@requiere(*GESTION)
def ver_agenda():
    return jsonify([json.loads(x[0]) for x in bd().execute("SELECT datos FROM agenda ORDER BY fecha")])


def _buscar_en_todas(todas, q, pag):
    try:
        pag = json.loads(pag) if pag else None
    except ValueError:
        pag = None
    r, sig, vistos, mal = [], {}, set(), None
    for x in todas:
        t = x.get("tag") or "x"
        if pag and not pag.get(t):
            continue
        try:
            j = casilla.hablar(x, "buscar", q=q, pag=pag[t] if pag else None)
        except correo.ErrorCorreo as e:
            mal = e
            continue
        r += [{**m, "casilla": x.get("oficina") or x["casilla"]} for m in j["mails"]]
        if j.get("pag"):
            sig[t] = j["pag"]
    if mal and not r:
        raise mal
    l = []
    for m in sorted(r, key=lambda m: -m["fecha"]):
        k = (m["asunto"], m["de"], round(m["fecha"] / 60000))
        if k not in vistos:
            vistos.add(k)
            l.append(m)
    return {"mails": l, "pag": json.dumps(sig) if sig else None}


def _al_lector(tipo, **d):
    conf = cfg(bd(), "correo") or {}
    if conf.get("metodo") != "google" or conf.get("version", 1) < 4:
        return falla("Para buscar en los mails hay que actualizar el lector de Google, en Ajustes.")
    try:
        todas = casillas(bd(), True)
        if tipo == "buscar":
            cas_no = cfg(bd(), "cas_no", [])
            todas = [x for x in todas if x.get("tag", "") not in cas_no] or todas
        if tipo == "buscar" and len(todas) > 1:
            return jsonify(_buscar_en_todas(todas, **d))
        conf = casilla_de(bd(), d.get("id", "")) if d.get("id") else todas[0]
        if not conf:
            return falla("Esa casilla ya no está conectada.")
        return jsonify(casilla.hablar(conf, tipo, **d))
    except (correo.ErrorCorreo, secreto.NoSePuede) as e:
        return falla(str(e))


@app.get("/api/asuntos")
@requiere(*GESTION)
def asuntos():  # asunto y fecha de los mails de cada CPR, para contar rectificaciones
    rem = {canon(k): v for k, v in cfg(bd(), "remitentes", REMITENTES).items()}
    r = {}
    for x in bd().execute("SELECT de,asunto,fecha FROM correos"):
        cpr = rem.get(canon(x["de"] or "")) or cpr_por_direccion(x["de"] or "")
        if cpr:
            r[(cpr, x["asunto"] or "", (x["fecha"] or "")[:16])] = 1
    for x in bd().execute("SELECT cpr,asunto,recibido FROM recursos WHERE de<>''"):
        if x["cpr"] and x["cpr"] != casilla.PROPIA:
            r[(x["cpr"], x["asunto"] or "", (x["recibido"] or "")[:16])] = 1
    return [{"c": c, "a": a, "f": f} for c, a, f in r]


@app.post("/api/mails")
@requiere(*GESTION)
def buscar_mails():
    j = cuerpo()
    auditar(bd(), g.u["usuario"], "Búsqueda en la casilla")
    bd().commit()
    return _al_lector("buscar", q=str(j.get("q", ""))[:300], pag=j.get("pag"))


@app.post("/api/adjunto")
@requiere(*GESTION)
def bajar_adjunto():
    j = cuerpo()
    return _al_lector("adjunto", id=str(j.get("id", ""))[:30], n=int(j.get("n") or 0))


@app.post("/api/texto")
@requiere(*GESTION)
def texto_adjunto():
    """Texto de un Word, hojas de un Excel o el PDF tal cual, para leer órdenes, C.O.P., D.M.P.T. y vademécum."""
    j = cuerpo()
    if j.get("b64"):  # un vademécum elegido en este equipo
        x = {"nombre": str(j.get("nombre", ""))[:200], "b64": str(j["b64"])}
    else:
        r = _al_lector("adjunto", id=str(j.get("id", ""))[:30], n=int(j.get("n") or 0))
        if isinstance(r, tuple):
            return r
        x = r.get_json()
    if not x.get("b64"):
        return jsonify(nombre=x.get("nombre", ""), error=x.get("error") or "No se pudo bajar")
    d = base64.b64decode(x["b64"])
    if d[:4] == b"%PDF":
        return jsonify(nombre=x["nombre"], b64=x["b64"])
    try:
        if excel.es_excel(d):
            return jsonify(nombre=x["nombre"], hojas=excel.leer(d))
        return jsonify(nombre=x["nombre"], texto=lector.texto_de_archivo(d)[0], tablas=lector.texto_con_tablas(d), filas=lector.filas_de_tablas(d))
    except lector.NoLegible as e:
        return jsonify(nombre=x["nombre"], error=str(e))


@app.get("/api/documentos")
@requiere(*GESTION)
def ver_documentos():
    return jsonify([json.loads(x[0]) for x in bd().execute("SELECT datos FROM documentos")])


@app.put("/api/documentos")
@requiere(*GESTION)
def poner_documento():
    j = cuerpo()
    k, d = str(j.get("clave", ""))[:120], j.get("datos")
    if not re.fullmatch(r"(?:OS|COP|DM|VAD|LEY|META|HD|AF)\|.+", k) or not isinstance(d, dict):
        abort(400)
    bd().execute("INSERT INTO documentos VALUES(?,?) ON CONFLICT(clave) DO UPDATE SET datos=excluded.datos", (k, json.dumps(d, ensure_ascii=False)))
    bd().commit()
    return jsonify(ok=True)


# páginas públicas que la app muestra: leyes en sitios oficiales y noticias. Ninguna otra dirección
SITIOS = {"www.bing.com", "news.google.com", "normas.gba.gob.ar", "servicios.infoleg.gob.ar", "www.argentina.gob.ar", "www.boletinoficial.gob.ar"}

# medios de los once partidos: se lee su canal de noticias
MEDIOS = {"abchoy.com.ar", "ahoralm.com.ar", "alvearya.com.ar", "cdnoticias.com", "diarioeltiempo.com.ar", "diariolamanana.com.ar", "eldiarioderauch.com.ar", "eldiariodetandil.com", "eleco.com.ar", "elfenixdigital.com", "enlineanoticias.com.ar", "fm10bolivar.com.ar", "infoeme.com", "lanuevaverdadderauch.ar", "lu22.com.ar", "noticiaslasflores.com.ar", "ohlaprida.com.ar", "olavarriahoy.com.ar", "verte.tv"}


def permitida(p):
    h = p.hostname or ""
    return p.scheme == "https" and not p.port and (h in SITIOS or h.removeprefix("www.") in MEDIOS)


class _Desvio(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, nueva):
        u = urllib.parse.urlsplit(nueva)
        if not permitida(u):
            raise urllib.error.URLError("desvío")
        return super().redirect_request(req, fp, code, msg, headers, nueva)


@app.post("/api/web")
@requiere()
def pagina():
    u = str(cuerpo().get("u", ""))[:600]
    p = urllib.parse.urlsplit(u)
    if not permitida(p):
        abort(400)
    if casilla.PRUEBA:
        u = casilla.PRUEBA.rsplit("/", 1)[0] + "/web?u=" + urllib.parse.quote(u, safe="")
    try:
        with urllib.request.build_opener(_Desvio).open(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0 SIPRE-Gestion", "Accept-Language": "es-AR,es"}), timeout=25) as r:
            return jsonify(b64=base64.b64encode(r.read(4_000_000)).decode(), tipo=r.headers.get("Content-Type", ""))
    except (OSError, ValueError):
        return falla("No se pudo abrir la página. Revisar la conexión a internet.")


def publica(u):
    """Una dirección de internet, nunca un equipo de la red propia."""
    p = urllib.parse.urlsplit(u)
    if p.scheme != "https" or not p.hostname or p.port or p.username:
        return False
    return all(ipaddress.ip_address(x[4][0].split("%")[0]).is_global for x in socket.getaddrinfo(p.hostname, 443))


class _Publicas(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, nueva):
        if not publica(nueva):
            raise urllib.error.URLError("desvío")
        return super().redirect_request(req, fp, code, msg, headers, nueva)


META_FOTO = re.compile(r"<meta\b[^>]*(?:property|name)=[\"']?(?:og:image(?::secure_url|:url)?|twitter:image(?::src)?)[\"'\s][^>]*>", re.I)


@app.post("/api/foto")
@requiere()
def foto_nota():
    """La foto de una noticia: la dirección puede ser la imagen o la nota, que dice cuál es la suya."""
    u = str(cuerpo().get("u", ""))[:1200]
    try:
        for _ in range(2):
            if not casilla.PRUEBA and not publica(u):
                break
            v = casilla.PRUEBA.rsplit("/", 1)[0] + "/web?u=" + urllib.parse.quote(u, safe="") if casilla.PRUEBA else u
            with urllib.request.build_opener(_Publicas).open(urllib.request.Request(v, headers={"User-Agent": "Mozilla/5.0 SIPRE-Gestion", "Accept-Language": "es-AR,es"}), timeout=20) as r:
                tipo = r.headers.get("Content-Type", "")
                b = r.read(6_000_000)
            if tipo.startswith("image/") and "svg" not in tipo:
                return jsonify(b64=base64.b64encode(b).decode(), tipo=tipo)
            m = META_FOTO.search(b[:600_000].decode("utf-8", "replace"))
            c = m and re.search(r"content=([\"'])(.*?)\1", m[0], re.I | re.S)
            if not c:
                break
            u = urllib.parse.urljoin(u, html.unescape(c[2].strip())).replace("http://", "https://", 1)
            u = urllib.parse.quote(u, safe=":/?&=%#+,;@!$'()*~[]")
    except (OSError, ValueError):
        pass
    return jsonify(b64="", tipo="")


@app.get("/api/registro")
@requiere(*GESTION)
def ver_registro():
    conf, u = cfg(bd(), "correo") or {}, cfg(bd(), "ultima_lectura") or {}
    return jsonify(l=registro.leer(), eq={
        "Versión": actualizar.VERSION, "Equipo": f"{platform.system()} {platform.release()}", "Lugar libre en el disco": f"{shutil.disk_usage(DATOS).free // 2 ** 30} GB",
        "Última lectura": (u.get("cuando", "")[:16] + ("" if u.get("ok") else ", con error")) if u else "ninguna",
        "Casillas": bool(conf.get("activo")) + len(cfg(bd(), "casillas", [])), "Partes": bd().execute("SELECT COUNT(*) FROM hechos").fetchone()[0]})


@app.delete("/api/registro")
@requiere(*GESTION)
def borrar_registro():
    registro.borrar()
    return jsonify(ok=True)


@app.post("/api/conexion")
@requiere(*GESTION)
def probar_conexion():
    def una(n, f):
        t = time.time()
        try:
            f()
            return {"n": n, "ok": True, "ms": int((time.time() - t) * 1000)}
        except correo.ErrorCorreo as e:
            return {"n": n, "ok": False, "m": str(e)}
        except (OSError, ValueError, secreto.NoSePuede):
            return {"n": n, "ok": False, "m": "Sin conexión a internet."}
    r = [una("Internet y actualizaciones", lambda: urllib.request.urlopen(urllib.request.Request("https://api.github.com", headers={"User-Agent": "SIPRE"}), timeout=15).close())]
    conf = cfg(bd(), "correo") or {}
    for c in ([conf] if conf.get("metodo") == "google" else []) + cfg(bd(), "casillas", []):
        r.append(una("Lector de " + (c.get("oficina") or c.get("casilla") or "la casilla"), lambda c=c: casilla.hablar({**c, "clave": secreto.descifrar(c["clave"])}, "quien")))
    return jsonify(r)


def este_equipo(c):
    e = cfg(c, "equipo")
    if not e:
        e = {"id": os.urandom(8).hex(), "n": "PC " + socket.gethostname()[:40]}
        cfg_poner(c, "equipo", e)
        c.commit()
    casilla.EQUIPO = e["id"]
    return e


def equipos_conectados(c):
    """Avisa que este equipo está y trae la lista de todos. La lleva el lector de cada casilla, porque los equipos no se ven entre sí."""
    e, todas = este_equipo(c), casillas(c, True)
    c.commit()
    todas = [x for x in todas if x.get("metodo", "google") == "google" and x.get("url")]
    yo = {"id": e["id"], "n": e["n"], "t": "pc", "v": actualizar.VERSION, "a": time.time() - USO.get("t", 0) < 180, "c": [x.get("casilla", "") for x in todas if x.get("tag", "") not in cfg(c, "cas_no", [])]}
    r, viejos, fallas = [], [], []
    for x in todas:
        try:
            q = casilla.pedir(x["url"], x["clave"], "quien", eq=yo)
            if q.get("eq"):
                r.append({"c": x.get("casilla", ""), **q["eq"]})
            else:
                viejos.append(x.get("casilla", ""))
        except (correo.ErrorCorreo, OSError, ValueError):
            fallas.append(x.get("casilla", ""))
    return {"yo": e["id"], "n": e["n"], "r": r, "viejos": viejos, "fallas": fallas}


def anunciar_equipo():
    while True:
        time.sleep(300)
        try:
            c = abrir()
            try:
                if (cfg(c, "correo") or {}).get("activo"):
                    equipos_conectados(c)
            finally:
                c.close()
        except Exception as x:
            logging.warning("Lista de equipos: %s", x)


@app.get("/api/equipos")
@requiere(*GESTION)
def ver_equipos():
    try:
        return jsonify(equipos_conectados(bd()))
    except secreto.NoSePuede as e:
        return falla(str(e))


@app.put("/api/equipos")
@requiere(*GESTION)
def nombrar_equipo():
    n = " ".join(str(cuerpo().get("n", "")).split())[:60]
    if len(n) < 2:
        return falla("Escribir un nombre.")
    cfg_poner(bd(), "equipo", {**este_equipo(bd()), "n": n})
    bd().commit()
    return jsonify(ok=True)


@app.get("/api/ordenes")
@requiere(*GESTION)
def ver_ordenes():
    return jsonify([json.loads(x[0]) for x in bd().execute("SELECT datos FROM ordenes ORDER BY fecha DESC")])


@app.get("/api/fichas")
@requiere()
def fichas():
    r = {x["clave"]: json.loads(x["datos"]) for x in bd().execute("SELECT * FROM fichas")}
    if g.u["rol"] == "cpr":  # cada CPR ve solo los contactos de personas de sus propios partes
        propios = {x[0] for x in bd().execute("SELECT p.dni FROM personas p JOIN hechos h ON h.id=p.hecho_id WHERE h.cpr=?", (g.u["cpr"],))}
        r = {k: v for k, v in r.items() if k in propios}
    return jsonify(r)


@app.put("/api/fichas")
@requiere(*GESTION)
def poner_ficha():
    j = cuerpo()
    clave, d = str(j.get("clave", ""))[:200], j.get("datos")
    if not clave or not isinstance(d, dict):
        abort(400)
    v, e = validar({k: d.get(k) for k in ("lat", "lon")})
    if e:
        return falla(e)
    limpio = {**v, **{k: str(d.get(k) or "").strip()[:1000] for k in ("telefono", "campo", "nota")}}
    bd().execute("INSERT INTO fichas VALUES(?,?,?,?) ON CONFLICT(clave) DO UPDATE SET datos=excluded.datos,quien=excluded.quien,modificado=excluded.modificado",
                 (clave, json.dumps(limpio, ensure_ascii=False), g.u["usuario"], ahora()))
    auditar(bd(), g.u["usuario"], "Edición de contacto", clave)
    bd().commit()
    return jsonify(ok=True)


def buscar(hid):
    filtro, p = alcance()
    h = bd().execute(f"SELECT * FROM hechos h WHERE h.id=?{filtro}", [hid] + p).fetchone()
    if not h:
        abort(404)
    return h


def etiqueta(h):
    return f"CPR {h['cpr'] or '?'} PU {h['nro'] or 's/n'}/{h['anio'] or ''}"


@app.get("/api/hechos/<int:hid>")
@requiere()
def hecho(hid):
    h = dict(buscar(hid))
    h["avisos"] = json.loads(h["avisos"])
    h["personas"] = [dict(p) for p in bd().execute("SELECT * FROM personas WHERE hecho_id=? ORDER BY id", (hid,))]
    env = {x["nombre"]: x["fecha"] for x in bd().execute("SELECT nombre,fecha FROM definitivos WHERE hecho_id=? ORDER BY fecha", (hid,))}
    h["superior"] = next((f"{x[0]}|{x[1] or ''}|{x[2] or ''}" for x in bd().execute("SELECT fecha,nro,anio FROM definitivos WHERE hecho_id=? ORDER BY fecha DESC LIMIT 1", (hid,))), None)
    h["archivos"] = [dict(a) for a in bd().execute("SELECT hash,nombre,recibido FROM archivos WHERE hecho_id=? AND ruta<>'' ORDER BY recibido DESC", (hid,))]
    for a in h["archivos"]:  # la fecha del mail, para saber de cuál salió
        x = bd().execute("SELECT fecha FROM correos WHERE hecho_id=? AND archivo=? ORDER BY fecha DESC", (hid, a["nombre"])).fetchone()
        a["mail"] = x["fecha"] if x else ""
        if not x and a["nombre"] in env:
            a["mail"], a["env"] = env[a["nombre"]], True
    auditar(bd(), g.u["usuario"], "Consulta", etiqueta(h))
    bd().commit()
    return jsonify(h)


def validar(j):
    v = {}
    for k in CAMPOS:
        if k not in j:
            continue
        x = j[k]
        x = x.strip() if isinstance(x, str) else x
        if k in ("lat", "lon"):
            if x in (None, ""):
                x = None
            else:
                try:
                    x = float(str(x).replace(",", "."))
                except ValueError:
                    return None, "Las coordenadas no son válidas."
                if not (-56 < x < -21 if k == "lat" else -74 < x < -53):
                    return None, "Las coordenadas están fuera de Argentina. Van con signo menos, por ejemplo -37.47 y -58.83."
        elif k in ("nro", "anio"):
            try:
                x = int(x) if x not in (None, "") else None
            except (ValueError, TypeError):
                return None, "El número y el año del parte van solo con números."
        else:
            x = str(x or "")[:20000]
            if k == "fecha" and x:
                try:
                    date.fromisoformat(x)
                except ValueError:
                    return None, "La fecha no es válida."
            if k == "hora" and x and not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", x):
                return None, "La hora no es válida."
            if k == "cpr" and x not in lector.CPRS:
                return None, "Elegir el CPR."
            if k == "tipo" and x not in [t[0] for t in lector.TIPOS]:
                return None, "Elegir el tipo de hecho."
            x = x or None if k in ("fecha", "hora", "cpr") else x
        v[k] = x
    if ("lat" in v or "lon" in v) and (v.get("lat") is None) != (v.get("lon") is None):
        return None, "Faltan la latitud o la longitud."
    return v, None


@app.post("/api/hechos")
@requiere(*GESTION)
def crear():
    j = cuerpo()
    v, e = validar(j)
    if e:
        return falla(e)
    if not v.get("cpr") or not v.get("fecha") or not v.get("tipo"):
        return falla("Completar al menos CPR, fecha y tipo de hecho.")
    c = bd()
    if v.get("nro"):
        v["anio"] = v.get("anio") or int(v["fecha"][:4])
        if c.execute("SELECT 1 FROM hechos WHERE cpr=? AND nro=? AND anio=? AND fecha=?", (v["cpr"], v["nro"], v["anio"], v["fecha"])).fetchone():
            return falla("Ese parte ya está cargado para ese CPR y esa fecha.")
    v.update(origen="manual", editado=1, estado="ok", creado=ahora(), modificado=ahora())
    cur = c.execute(f"INSERT INTO hechos({','.join(v)}) VALUES({','.join('?' * len(v))})", list(v.values()))
    poner_personas(c, cur.lastrowid, [p for p in j.get("personas") or [] if isinstance(p, dict)])
    auditar(c, g.u["usuario"], "Alta manual", etiqueta({"cpr": v["cpr"], "nro": v.get("nro"), "anio": v.get("anio")}))
    c.commit()
    return jsonify(id=cur.lastrowid)


@app.put("/api/hechos/<int:hid>")
@requiere(*GESTION)
def editar(hid):
    h, j, c = buscar(hid), cuerpo(), bd()
    v, e = validar(j)
    if e:
        return falla(e)
    cambios = [k for k, x in v.items() if (x or None) != (h[k] or None)]
    if cambios or "personas" in j:
        v["editado"] = 1
    if j.get("confirmar"):
        v.update(estado="ok", avisos="[]")
    elif v.get("lat") is not None:
        a = [x for x in json.loads(h["avisos"]) if "oordenadas" not in x]
        v.update(avisos=json.dumps(a, ensure_ascii=False), estado="revisar" if a else "ok")
    if v:
        v["modificado"] = ahora()
        c.execute(f"UPDATE hechos SET {','.join(k + '=?' for k in v)} WHERE id=?", [*v.values(), hid])
    if isinstance(j.get("personas"), list):
        poner_personas(c, hid, [p for p in j["personas"] if isinstance(p, dict)])
    auditar(c, g.u["usuario"], "Edición" if cambios or "personas" in j else "Confirmación",
            etiqueta(h) + (": " + ", ".join(cambios) if cambios else ""))
    c.commit()
    return jsonify(ok=True)


@app.post("/api/revisados")
@requiere(*GESTION)
def revisados():  # varios partes dados por vistos de una vez
    ids, c = [i for i in cuerpo().get("ids") or [] if isinstance(i, int)][:20000], bd()
    c.executemany("UPDATE hechos SET estado='ok',avisos='[]',modificado=? WHERE id=?", [(ahora(), i) for i in ids])
    auditar(c, g.u["usuario"], "Confirmación", f"{len(ids)} partes dados por vistos")
    c.commit()
    return jsonify(ok=True)


@app.get("/api/visitas")
@requiere(*GESTION)
def visitas():
    bd().execute("CREATE TABLE IF NOT EXISTS visitas(id TEXT PRIMARY KEY, datos TEXT)")
    return jsonify([json.loads(x["datos"]) for x in bd().execute("SELECT datos FROM visitas ORDER BY id DESC")])


@app.post("/api/visitas")
@requiere(*GESTION)
def poner_visita():
    j, c = cuerpo(), bd()
    i, d = str(j.get("id") or "")[:40], j.get("datos")
    if not i or d is not None and not isinstance(d, dict):
        abort(400)
    c.execute("CREATE TABLE IF NOT EXISTS visitas(id TEXT PRIMARY KEY, datos TEXT)")
    c.execute("DELETE FROM visitas WHERE id=?", (i,))
    if d:
        c.execute("INSERT INTO visitas VALUES(?,?)", (i, json.dumps(d, ensure_ascii=False)))
    c.commit()
    return jsonify(ok=True)


@app.delete("/api/hechos/<int:hid>")
@requiere("coordinacion")
def borrar(hid):
    h, c = buscar(hid), bd()
    c.execute("DELETE FROM personas WHERE hecho_id=?", (hid,))
    c.execute("UPDATE definitivos SET hecho_id=NULL WHERE hecho_id=?", (hid,))
    c.execute("DELETE FROM hechos WHERE id=?", (hid,))
    auditar(c, g.u["usuario"], "Borrado", etiqueta(h))
    c.commit()
    return jsonify(ok=True)


@app.get("/api/hechos/<int:hid>/archivo/<h>")
@requiere()
def original(hid, h):
    buscar(hid)
    a = bd().execute("SELECT * FROM archivos WHERE hash=? AND hecho_id=?", (h, hid)).fetchone()
    if not a:
        abort(404)
    ruta = a["ruta"]
    if ruta.startswith("mail:"):  # vino en la copia de un celular: el original se baja recién ahora
        mid, _, i = ruta[5:].partition("#")
        try:
            x = bajar_original(mid, a["nombre"], i)
        except (KeyError, correo.ErrorCorreo, secreto.NoSePuede) as e:
            return falla(str(e) if not isinstance(e, KeyError) else "Primero hay que conectar la casilla.")
        if not x:
            return falla("El original ya no está en la casilla.", 404)
        ruta = guardar_archivo(base64.b64decode(x["b64"] + "=="), a["nombre"])[1]
        bd().execute("UPDATE archivos SET ruta=? WHERE hash=?", (ruta, h))
        bd().commit()
    return send_file(DATOS / "originales" / ruta, as_attachment=True, download_name=a["nombre"], mimetype="application/octet-stream")


@app.post("/api/subir")
@requiere(*GESTION)
def subir():
    r = []
    with candado:
        c = bd()
        for f in request.files.getlist("archivos")[:100]:
            nombre = Path(f.filename or "parte").name[:200]
            try:
                res, det, hid = importar(c, f.read(), nombre, "subido", manual=True)
            except lector.NoLegible as e:
                res, det, hid = "sin_leer", str(e), None
            except Exception as e:
                logging.exception("Error leyendo %s", nombre)
                res, det, hid = "sin_leer", f"Error al leer el archivo: {e}", None
            r.append({"archivo": nombre, "resultado": res, "detalle": det, "id": hid})
        auditar(c, g.u["usuario"], "Carga de archivos", f"{len(r)} archivo(s)")
        c.commit()
    return jsonify(r)


@app.post("/api/exportar")
@requiere()
def exportar():
    ids = [i for i in cuerpo().get("ids", []) if isinstance(i, int)]
    filtro, p = alcance()
    pedidos = set(ids)
    columnas = ["cpr", "nro", "anio", "fecha", "hora", "tipo", "extracto", "calificacion", "modalidad", "lugar", "localidad",
                "partido", "cuartel", "zona", "esclarecido", "lat", "lon", "ipp", "juzgado", "fiscalia", "sustraidos", "secuestrados", "sintesis"]
    b = io.StringIO()
    w = csv.writer(b, delimiter=";")
    w.writerow(columnas + ["imputados"])
    n = 0

    def seguro(x):
        if x is None:
            return ""
        if isinstance(x, float):
            return str(x).replace(".", ",")
        x = str(x)
        return "'" + x if x[:1] in "=+-@\t\r" else x
    for h in bd().execute(f"SELECT * FROM hechos h WHERE 1=1{filtro} ORDER BY fecha,hora", p).fetchall():
        if h["id"] in pedidos:
            imp = bd().execute("SELECT nombre,dni FROM personas WHERE hecho_id=? AND rol='Imputado'", (h["id"],)).fetchall()
            w.writerow([seguro(h[k]) for k in columnas] + [seguro("; ".join(f"{i['nombre']} DNI {i['dni']}" for i in imp))])
            n += 1
    auditar(bd(), g.u["usuario"], "Exportación", f"{n} hechos")
    bd().commit()
    return Response("\ufeff" + b.getvalue(), mimetype="text/csv",
                    headers={"Content-Disposition": f"attachment; filename=hechos-{date.today()}.csv"})


@app.get("/api/planillas")
@requiere()
def ver_planillas():
    q, p = "SELECT datos,recibido,nombre FROM planillas", []
    if g.u["rol"] == "cpr":
        q, p = q + " WHERE cpr=?", [g.u["cpr"]]
    return jsonify([{**json.loads(x["datos"]), "recibido": x["recibido"], "nombre": x["nombre"]} for x in bd().execute(q + " ORDER BY recibido", p)])


@app.get("/api/recursos")
@requiere()
def ver_recursos():
    # los radiogramas por exceso de velocidad se miran por un año, para ver si se repiten
    q, p = ("SELECT * FROM recursos WHERE (recibido>=? OR clase<>'libro' AND recibido>=? AND (upper(asunto||' '||nombre||' '||datos) LIKE '%EXCE%VELOC%' OR upper(datos) LIKE '%VELOC%EXCE%'))",
            [(date.today() - timedelta(days=130)).isoformat(), (date.today() - timedelta(days=400)).isoformat()])
    if g.u["rol"] == "cpr":
        q, p = q + " AND cpr=?", p + [g.u["cpr"]]
    r = {"libros": [], "radios": []}
    for x in bd().execute(q + " ORDER BY recibido", p):
        b = {k: x[k] for k in ("cpr", "recibido", "nombre", "asunto", "de")}
        if x["clase"] == "libro":
            r["libros"].append({**b, "hojas": json.loads(x["datos"])})
        else:
            r["radios"].append({**b, "texto": x["datos"]})
    return jsonify(r)


# ---- mails
@app.get("/api/correos")
@requiere(*GESTION)
def correos():
    return jsonify([dict(x) for x in bd().execute(
        "SELECT id,mid,de,asunto,fecha,archivo,ruta IS NOT NULL tiene,resultado,detalle,pendiente,hecho_id FROM correos "
        "ORDER BY pendiente DESC, fecha DESC, id DESC LIMIT 200")])


def bajar_original(ident, nombre, i=""):
    """Un adjunto tal como vino, pedido a la casilla en el momento. None si el mail o el archivo ya no están."""
    conf = casilla_de(bd(), ident)
    if not conf or conf.get("metodo") != "google":
        raise KeyError(ident)
    ms = casilla.hablar(conf, "bajar", ids=[ident], pdf=True, **({"xls": True} if conf.get("version", 1) >= 2 else {}))["mails"]
    l = [x for x in (ms[0]["adj"] if ms else []) if x.get("b64")]
    return next((x for x in l if x["nombre"] == nombre), l[int(i)] if i.isdigit() and int(i) < len(l) else None)


def buscar_original(nombre, rec):
    """Los enviados por la propia casilla no quedan en la lista de mails: se buscan por el minuto en que salieron y el nombre exacto."""
    try:
        t = int(datetime.strptime(rec, "%Y-%m-%d %H:%M").replace(tzinfo=casilla.ARGENTINA).timestamp())
    except ValueError:
        return None
    for conf in casillas(bd(), True):
        if conf.get("metodo") != "google" or conf.get("version", 1) < 4:
            continue
        for m in casilla.hablar(conf, "buscar", q=f"has:attachment after:{t - 60} before:{t + 120}", pag=None)["mails"]:
            if nombre in m["adj"]:
                r = casilla.hablar(conf, "adjunto", id=m["id"], n=m["adj"].index(nombre))
                if r.get("b64"):
                    return r
    return None


@app.post("/api/original")
@requiere(*GESTION)
def original_lista():
    """Un archivo de las listas, por nombre y por cuándo llegó: el guardado en esta PC o, si no, el de la casilla."""
    j, c = cuerpo(), bd()
    nombre, rec = str(j.get("nombre", ""))[:300], str(j.get("rec", ""))[:16]
    l = c.execute("SELECT mid,fecha,ruta FROM correos WHERE archivo=? ORDER BY substr(fecha,1,16)=? DESC, substr(fecha,1,10)=? DESC, fecha DESC LIMIT 5", (nombre, rec, rec[:10])).fetchall()
    x = l[0] if l else {"ruta": None, "mid": None}
    if x["ruta"] and (DATOS / "originales" / x["ruta"]).is_file():
        return jsonify(nombre=nombre, b64=base64.b64encode((DATOS / "originales" / x["ruta"]).read_bytes()).decode())
    try:
        for (i,) in c.execute("SELECT id FROM origen WHERE mid=?", (x["mid"],)).fetchall():  # el mismo mail puede estar en más de una casilla
            try:
                r = bajar_original(i, nombre)
            except KeyError:
                continue
            if r:
                return jsonify(nombre=r["nombre"], b64=r["b64"])
        r = buscar_original(nombre, rec)
        if r:
            return jsonify(nombre=r["nombre"], b64=r["b64"])
    except (correo.ErrorCorreo, secreto.NoSePuede) as e:
        return falla(str(e))
    return falla("El original no está en la casilla: se borró o se cargó a mano.", 404)


ABREN = (".doc", ".docx", ".rtf", ".pdf", ".xls", ".xlsx", ".csv", ".jpg", ".jpeg", ".png", ".webp", ".txt")  # nada que se ejecute ni traiga macros con otro nombre


def puede_abrir():
    return bool(es_local() and not DEMO and (os.name == "nt" or os.environ.get("PARTES_PRUEBA_ABRIR")))


@app.post("/api/abrir")
@requiere(*GESTION)
def abrir_archivo():
    """Abre un archivo con el programa predeterminado de Windows. Solo si la app se está usando en esta misma PC."""
    j = cuerpo()
    nombre = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "_", str(j.get("nombre", ""))).strip(" .")
    base, ext = os.path.splitext(nombre)
    if not puede_abrir() or not base or ext.lower() not in ABREN:
        return jsonify(abierto=False)
    try:
        datos = base64.b64decode(str(j.get("b64", "")))
        raiz = DATOS / "abiertos"
        for v in raiz.glob("*") if raiz.is_dir() else ():  # las copias de más de un día se borran
            if time.time() - v.stat().st_mtime > 86400:
                shutil.rmtree(v, ignore_errors=True)
        donde = raiz / secrets.token_hex(6)
        donde.mkdir(parents=True)
        f = donde / (base[:120] + ext)
        f.write_bytes(datos)
        if os.name == "nt":
            try:  # marcado como bajado de internet: Word y Excel lo abren en vista protegida
                with open(f"{f}:Zone.Identifier", "w") as z:
                    z.write("[ZoneTransfer]\nZoneId=3\n")
            except OSError:
                pass
            os.startfile(f)
        return jsonify(abierto=True)
    except (OSError, ValueError) as e:
        logging.warning("No se pudo abrir un archivo: %s", type(e).__name__)
        return jsonify(abierto=False)


@app.get("/api/origenes")
@requiere(*GESTION)
def origenes():
    """De qué mail salió cada archivo y en qué casillas está ese mail."""
    c, donde, l, n, f, h = bd(), {}, [], {}, {}, {}
    for i, m in c.execute("SELECT id,mid FROM origen WHERE mid<>''"):
        donde.setdefault(m, []).append(i)
    cas = [{"t": x.get("tag", ""), "c": x.get("casilla") or x.get("usuario", ""), "o": x.get("oficina", "")} for x in casillas(c)]
    for x in c.execute("SELECT mid,de,asunto,fecha,archivo,hecho_id FROM correos ORDER BY fecha,id"):
        k = x["mid"]
        if k not in n:
            n[k] = len(l)
            l.append({"d": x["de"], "a": x["asunto"], "f": x["fecha"], "g": donde.get(k, [])})
        f[f"{x['archivo']}|{(x['fecha'] or '')[:16]}"] = n[k]
        if x["hecho_id"] and n[k] not in h.setdefault(x["hecho_id"], []):
            h[x["hecho_id"]].insert(0, n[k])
    return jsonify(cas=cas, l=l, f=f, h=h)


@app.get("/api/lectura")
@requiere(*GESTION)
def resumen_lectura():
    """Cuántos mails se revisaron, cuántos dejaron algo cargado y cuántos quedaron afuera."""
    c = bd()
    uno = lambda q: c.execute(q).fetchone()[0]
    n = {(k or ""): v for k, v in c.execute("SELECT CASE WHEN instr(id,':')>0 THEN substr(id,1,instr(id,':')-1) ELSE '' END, count(*) FROM mails_leidos GROUP BY 1")}
    x = cfg(c, "correo") or {}
    return jsonify(desde=x.get("desde", ""), total=uno("SELECT count(*) FROM mails_leidos"), cargados=uno("SELECT count(DISTINCT mid) FROM correos"),
                   por=dict(c.execute("SELECT CASE WHEN por LIKE 'tipo:%' THEN 'tipo' ELSE por END,count(*) FROM mails_afuera GROUP BY 1").fetchall()), pend=0, leyendo=AVANCE.get("x"),
                   res=dict(c.execute("SELECT resultado,count(*) FROM correos GROUP BY resultado").fetchall()), google=x.get("metodo") == "google",
                   casillas=[{"t": y.get("tag", ""), "c": y.get("oficina") or y.get("casilla") or y.get("usuario", ""), "n": n.get(y.get("tag", ""), 0)} for y in casillas(c)])


@app.post("/api/lectura/antes")
@requiere(*GESTION)
def lectura_antes():
    """Cuántos mails con adjuntos hay antes del período que se lee. De a cien, sin bajar ninguno."""
    j, c = cuerpo(), bd()
    try:
        conf = next((x for x in casillas(c, True) if x.get("tag", "") == str(j.get("t", ""))), None)
        if not conf or conf.get("metodo") != "google":
            return falla("Esa casilla no está conectada con el lector de Google.")
        hasta = int(datetime.combine(date.fromisoformat(conf["desde"]), datetime.min.time(), casilla.ARGENTINA).timestamp())
        r = casilla.hablar(conf, "listar", desde=946684800, hasta=hasta, pag=j.get("pag"), **({"xls": True} if conf.get("version", 1) >= 2 else {}))
        return jsonify(n=len(r["ids"]), pag=r.get("pag"))
    except (correo.ErrorCorreo, secreto.NoSePuede) as e:
        return falla(str(e))


@app.get("/api/correos/<int:i>/archivo")
@requiere(*GESTION)
def correo_archivo(i):
    x = bd().execute("SELECT archivo,ruta FROM correos WHERE id=?", (i,)).fetchone()
    if not x or not x["ruta"]:
        abort(404)
    return send_file(DATOS / "originales" / x["ruta"], as_attachment=True, download_name=x["archivo"], mimetype="application/octet-stream")


@app.post("/api/correos/<int:i>/resolver")
@requiere(*GESTION)
def correo_resolver(i):
    bd().execute("UPDATE correos SET pendiente=0 WHERE id=?", (i,))
    auditar(bd(), g.u["usuario"], "Mail resuelto", str(i))
    bd().commit()
    return jsonify(ok=True)


@app.post("/api/correo/leer")
@requiere(*GESTION)
def correo_leer():
    r = leer_correo(g.u["usuario"])
    return (jsonify(r), 400) if r.get("error") else jsonify(r)


@app.post("/api/correo/pausa")
@requiere(*GESTION)
def correo_pausa():
    """Frena o retoma la lectura de todas las casillas. Lo ya leído queda, y sigue desde ahí."""
    si, x = bool(cuerpo().get("si")), AVANCE.get("x")
    if si:
        casilla.PAUSA.set()
    cfg_poner(bd(), "pausa", {"x": x[:2] if x and x[1] else (cfg(bd(), "pausa") or {}).get("x")} if si else None)
    auditar(bd(), g.u["usuario"], "Lectura en pausa" if si else "Lectura retomada")
    bd().commit()
    if not si:
        casilla.PAUSA.clear()

        def sigue():
            for _ in range(60):  # puede estar terminando el pedido que quedó a medias
                if not str(leer_correo().get("error", "")).startswith("Ya se está leyendo"):
                    return
        threading.Thread(target=sigue, daemon=True).start()
    return jsonify(ok=True)


@app.get("/api/config")
@requiere("coordinacion")
def ver_config():
    x = cfg(bd(), "correo") or {}
    return jsonify(correo={"usuario": x.get("usuario", ""), "carpeta": x.get("carpeta", "INBOX"), "minutos": x.get("minutos", 5),
                           "desde": x.get("desde", f"{date.today().year}-01-01"), "activo": bool(x.get("activo")),
                           "tiene_clave": bool(x.get("clave")) and x.get("metodo") != "google", "metodo": x.get("metodo") or ("clave" if x.get("clave") else ""),
                           "url": x.get("url", ""), "casilla": x.get("casilla", ""), "meses": x.get("meses") or meses_hasta(x.get("desde")), "ultima": x.get("ultima")},
                   casillas=[{k: y.get(k) for k in ("tag", "casilla", "oficina", "ultima")} for y in cfg(bd(), "casillas", [])],
                   remitentes=cfg(bd(), "remitentes", REMITENTES), cifrado=secreto.CIFRA, red=bool(cfg(bd(), "red")), direcciones=[f"http://{d}:{PUERTO}" for d in direcciones()],
                   auditoria=[dict(a) for a in bd().execute("SELECT * FROM auditoria ORDER BY id DESC LIMIT 100")],
                   usuarios=[dict(u) for u in bd().execute("SELECT id,usuario,nombre,rol,cpr,activo FROM usuarios ORDER BY nombre")])


@app.get("/api/avisos")
@requiere("coordinacion", "turno")
def ver_avisos():
    return jsonify(conf=avisos_pu.leer_conf(cfg, bd()), motivos=list(avisos_pu.MOTIVOS.items()), pend=avisos_pu.pendientes(bd()), cada=avisos_pu.CADA)


@app.put("/api/avisos")
@requiere("coordinacion", "turno")
def poner_avisos():
    j, c = cuerpo(), bd()
    cfg_poner(c, "avisos_pu", {"delitos": bool(j.get("delitos")), "graves": bool(j.get("graves")), "no": [k for k in j.get("no", []) if k in avisos_pu.MOTIVOS]})
    c.commit()
    if not j.get("graves"):  # al apagarlos se callan los que estaban sonando
        avisos_pu.visto(c, [p["id"] for p in avisos_pu.pendientes(c, True)])
    return jsonify(ok=True)


@app.post("/api/avisos/visto")
@requiere("coordinacion", "turno")
def avisos_visto():
    i = cuerpo().get("id")
    avisos_pu.visto(bd(), None if i is None else [int(i)])
    return jsonify(ok=True)


@app.post("/api/avisos/probar")
@requiere("coordinacion", "turno")
def avisos_probar():
    g_ = bool(cuerpo().get("grave"))
    if g_:
        avisos_pu.sonar(DATOS / "aviso.wav")
    avisos_pu.notificar("PRUEBA: parte grave" if g_ else "PRUEBA: nuevo delito", "Así se ve y se escucha el aviso.")
    return jsonify(ok=True, icono=bool(avisos_pu._equipo))


@app.put("/api/config/correo")
@requiere("coordinacion")
def poner_correo():
    j, c = cuerpo(), bd()
    viejo = cfg(c, "correo") or {}
    try:
        n = {"usuario": str(j.get("usuario", "")).strip(), "carpeta": str(j.get("carpeta") or "INBOX").strip(),
             "minutos": min(120, max(1, int(j.get("minutos") or 5))), "desde": date.fromisoformat(j.get("desde", "")).isoformat(),
             "activo": bool(j.get("activo"))}
    except (ValueError, TypeError):
        return falla("Revisar la fecha y los minutos.")
    nueva = str(j.get("clave") or "")
    if not nueva and n["usuario"] != viejo.get("usuario"):
        return falla("Poner la contraseña de aplicación de esta casilla.")
    try:
        clara = nueva or secreto.descifrar(viejo["clave"])
        correo.conectar(n["usuario"], clara, n["carpeta"]).logout()
        n["clave"] = secreto.cifrar(clara)
    except (correo.ErrorCorreo, secreto.NoSePuede) as e:
        return falla(str(e))
    if all(viejo.get(k) == n[k] for k in ("usuario", "carpeta", "desde")):
        n.update({k: viejo[k] for k in ("uidvalidity", "ultimo_uid") if k in viejo})
    if not LECTURA.acquire(timeout=5):
        return falla("Se está leyendo la casilla. Probar de nuevo en unos minutos.")
    try:
        cfg_poner(c, "correo", n)
        auditar(c, g.u["usuario"], "Configuración de mail", n["usuario"])
        c.commit()
    finally:
        LECTURA.release()
    return jsonify(ok=True)


@app.put("/api/config/remitentes")
@requiere("coordinacion")
def poner_remitentes():
    r = {}
    for k, v in cuerpo().items():
        k = str(k).strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", k) or v not in lector.CPRS:
            return falla(f"Revisar la dirección «{k}».")
        r[k] = v
    cfg_poner(bd(), "remitentes", r)
    auditar(bd(), g.u["usuario"], "Remitentes", f"{len(r)} direcciones")
    bd().commit()
    return jsonify(ok=True)


@app.put("/api/config/red")
@requiere("coordinacion")
def poner_red():
    v = bool(cuerpo().get("red"))
    cfg_poner(bd(), "red", v)
    auditar(bd(), g.u["usuario"], "Acceso desde otras PC", "sí" if v else "no")
    bd().commit()
    return jsonify(ok=True)


# ---- lector instalado en la cuenta de Google, y celulares
@app.post("/api/lector/codigo")
@requiere("coordinacion")
def codigo_lector():
    """Código para pegar en Apps Script. Con cambiar=1 se genera otra clave: los equipos vinculados dejan de entrar."""
    c = bd()
    x = cfg(c, "lector_clave")
    try:
        if not x or cuerpo().get("cambiar"):
            x = secreto.cifrar(casilla.clave_nueva())
            cfg_poner(c, "lector_clave", x)
            auditar(c, g.u["usuario"], "Lector de Gmail", "clave nueva")
            c.commit()
        return jsonify(casilla.codigo(secreto.descifrar(x)))
    except secreto.NoSePuede as e:
        return falla(str(e))


@app.put("/api/config/lector")
@requiere("coordinacion")
def poner_lector():
    j, c = cuerpo(), bd()
    viejo = cfg(c, "correo") or {}
    try:
        n = {"metodo": "google", "minutos": min(120, max(1, int(j.get("minutos") or 5))), "activo": bool(j.get("activo"))}
        if j.get("meses"):
            n["meses"] = int(j["meses"])
            n["desde"] = hace_meses(n["meses"]) if n["meses"] != viejo.get("meses") else viejo["desde"]
        else:
            n["desde"] = date.fromisoformat(j.get("desde", "")).isoformat()
    except (ValueError, TypeError):
        return falla("Revisar la fecha y los minutos.")
    if not cfg(c, "lector_clave"):
        return falla("Primero copiar el código del lector y pegarlo en Google.")
    try:
        n["url"] = casilla.direccion(j.get("url"))
        n["clave"] = cfg(c, "lector_clave")
        q = casilla.pedir(n["url"], secreto.descifrar(n["clave"]), "quien")
        n["casilla"], n["version"] = q["casilla"], q.get("version", 1)
        casilla.pedir(n["url"], secreto.descifrar(n["clave"]), "listar", desde=int(datetime.now().timestamp()) - 86400)
    except (correo.ErrorCorreo, secreto.NoSePuede) as e:
        return falla(str(e))
    PARAR.set()
    try:
        with LECTURA:
            if viejo.get("casilla") == n["casilla"] and viejo.get("desde") == n["desde"]:
                n["ultima"], n["repaso"] = viejo.get("ultima"), viejo.get("repaso", 0)
            elif viejo.get("casilla") != n["casilla"]:
                c.execute("DELETE FROM mails_leidos")
                c.execute("DELETE FROM mails_afuera")
            cfg_poner(c, "correo", n)
            auditar(c, g.u["usuario"], "Configuración de mail", n["casilla"])
            c.commit()
    finally:
        PARAR.clear()
    if n["activo"]:
        threading.Thread(target=leer_correo, daemon=True).start()
    return jsonify(ok=True, casilla=n["casilla"])


@app.post("/api/casillas")
@requiere("coordinacion")
def sumar_casilla():
    """Otra oficina de la misma dependencia: el mismo código del lector, instalado en su cuenta."""
    j, c = cuerpo(), bd()
    p = cfg(c, "correo") or {}
    if p.get("metodo") != "google":
        return falla("Primero hay que conectar la casilla principal.")
    try:
        url = casilla.direccion(j.get("url"))
        clave = secreto.descifrar(p["clave"])
        q = casilla.pedir(url, clave, "quien")
        casilla.pedir(url, clave, "listar", desde=int(datetime.now().timestamp()) - 86400)
    except (correo.ErrorCorreo, secreto.NoSePuede) as e:
        return falla(str(e))
    if any(x["casilla"].lower() == q["casilla"].lower() for x in casillas(c)):
        return falla(f"{q['casilla']} ya está conectada.")
    if not j.get("confirmar"):
        return jsonify(casilla=q["casilla"])
    l = cfg(c, "casillas", [])
    if len(l) >= 14:
        return falla("Son demasiadas casillas para un solo equipo.")
    l.append({"url": url, "casilla": q["casilla"], "oficina": str(j.get("oficina") or "").strip()[:40], "tag": casilla.marca(q["casilla"]), "version": q.get("version", 1)})
    cfg_poner(c, "casillas", l)
    auditar(c, g.u["usuario"], "Casilla agregada", q["casilla"])
    c.commit()
    threading.Thread(target=leer_correo, daemon=True).start()
    return jsonify(ok=True, casilla=q["casilla"])


@app.delete("/api/casillas/<tag>")
@requiere("coordinacion")
def quitar_casilla(tag):
    c, cortada = bd(), LECTURA.locked()
    PARAR.set()
    try:
        with LECTURA:
            l = cfg(c, "casillas", [])
            x = next((x for x in l if x["tag"] == tag), None)
            if not x:
                abort(404)
            cfg_poner(c, "casillas", [y for y in l if y["tag"] != tag])
            auditar(c, g.u["usuario"], "Casilla quitada", x["casilla"])
            c.commit()
    finally:
        PARAR.clear()
    if cortada:
        threading.Thread(target=leer_correo, daemon=True).start()
    return jsonify(ok=True)


def hace_meses(n):
    if n not in (1, 3, 6, 12):
        raise ValueError
    h = date.today()
    a, q = h.year + (h.month - 1 - n) // 12, (h.month - 1 - n) % 12 + 1
    return date(a, q, min(h.day, calendar.monthrange(a, q)[1])).isoformat()


def meses_hasta(desde):
    return next((n for n in (1, 3, 6) if desde and desde >= hace_meses(n)), 12)


@app.put("/api/config/meses")
@requiere("coordinacion")
def poner_meses():
    """Cuánto para atrás se lee la casilla. Si se alarga, se vuelve a listar y se baja solo lo que falta."""
    c = bd()
    try:
        n = int(cuerpo().get("meses"))
        desde = hace_meses(n)
    except (ValueError, TypeError):
        abort(400)
    if not (cfg(c, "correo") or {}).get("clave"):
        return falla("Primero hay que conectar la casilla.")
    cortada = LECTURA.locked()  # si había una lectura en curso, después arranca de nuevo
    PARAR.set()
    try:
        with LECTURA:
            conf = cfg(c, "correo")
            mas = desde < conf.get("desde", "")
            conf.update(meses=n, desde=desde)
            if mas:
                conf.pop("ultima", None)
                conf.pop("ultimo_uid", None)
                cfg_poner(c, "casillas", [{k: v for k, v in x.items() if k != "ultima"} for x in cfg(c, "casillas", [])])
            cfg_poner(c, "correo", conf)
            auditar(c, g.u["usuario"], "Configuración de mail", f"lee desde {desde}")
            c.commit()
    finally:
        PARAR.clear()
    if mas or cortada:
        threading.Thread(target=leer_correo, daemon=True).start()
    return jsonify(desde=desde, lee=mas)


@app.put("/api/config/tipos")
@requiere(*GESTION)
def poner_tipos():
    """Qué tipos de mail no lee este equipo. Los que se vuelven a marcar se listan de nuevo y se bajan."""
    no = [k for k in casilla.TIPOS_M if k in (cuerpo().get("no") or [])]
    if len(no) == len(casilla.TIPOS_M):
        return falla("Marcar al menos un tipo.")
    c = bd()
    tags, antes = [x.get("tag", "") for x in casillas(c)], cfg(c, "cas_no", [])
    cas = antes if cuerpo().get("cas") is None else [t for t in tags if t in cuerpo()["cas"]]
    if tags and len(cas) == len(tags):
        return falla("Marcar al menos una casilla.")
    if set(no) == set(cfg(c, "tipos_no", [])) and set(cas) == set(antes):
        return jsonify(ok=True)
    cortada = LECTURA.locked()
    PARAR.set()
    try:
        with LECTURA:
            vuelven = ["tipo:" + k for k in casilla.TIPOS_M if k not in no]
            q = ",".join("?" * len(vuelven))
            n = c.execute(f"SELECT count(*) FROM mails_afuera WHERE por IN ({q})", vuelven).fetchone()[0]
            if n:
                c.execute(f"DELETE FROM mails_leidos WHERE id IN (SELECT id FROM mails_afuera WHERE por IN ({q}))", vuelven)
                c.execute(f"DELETE FROM mails_afuera WHERE por IN ({q})", vuelven)
                conf = cfg(c, "correo")
                conf.pop("ultima", None)
                cfg_poner(c, "correo", conf)
                cfg_poner(c, "casillas", [{k: v for k, v in x.items() if k != "ultima"} for x in cfg(c, "casillas", [])])
            cfg_poner(c, "tipos_no", no)
            cfg_poner(c, "cas_no", cas)
            auditar(c, g.u["usuario"], "Configuración de mail", "no lee: " + (", ".join(no) or "nada"))
            c.commit()
    finally:
        PARAR.clear()
    if n or cortada or set(antes) - set(cas):
        threading.Thread(target=leer_correo, daemon=True).start()
    return jsonify(ok=True, vuelven=n)


@app.post("/api/celular")
@requiere("coordinacion")
def codigo_celular():
    nombre = str(cuerpo().get("nombre", "")).strip()[:60]
    x = cfg(bd(), "correo") or {}
    if x.get("metodo") != "google":
        return falla("Primero hay que conectar la casilla con el lector de Google.")
    if not nombre:
        return falla("Poner de quién es el celular.")
    try:
        d = {"u": x["url"], "k": secreto.descifrar(x["clave"]), "n": nombre, "c": x["casilla"]}
        otras = cfg(bd(), "casillas", [])
        if otras:
            d["mas"] = [{"u": y["url"], "c": y["casilla"], "o": y.get("oficina", "")} for y in otras]
    except secreto.NoSePuede as e:
        return falla(str(e))
    auditar(bd(), g.u["usuario"], "Código para vincular un celular", nombre)
    bd().commit()
    return jsonify(codigo="PU2." + base64.urlsafe_b64encode(json.dumps(d, ensure_ascii=False, separators=(",", ":")).encode()).decode().rstrip("="))


@app.post("/api/copia")
@requiere("coordinacion")
def cargar_copia():
    """Datos que preparó un celular: la pantalla ya los descifró con el código de la persona."""
    if not es_local():
        return falla("La copia se abre desde la PC donde está instalada la app.", 403)
    request.max_content_length = 200_000_000
    f, c = request.files.get("datos"), bd()
    if not f:
        abort(400)
    PARAR.set()
    try:
        j = copia.abrir(f.read())
        if not LECTURA.acquire(timeout=60):
            return falla("Se está leyendo la casilla. Probar de nuevo en unos minutos.")
        try:
            with candado:
                nueva = copia.conectar(sys.modules[__name__], c, j)
                n = copia.cargar(sys.modules[__name__], c, j)
                auditar(c, g.u["usuario"], "Copia de un celular", f"{n['partes']} partes, {n['planillas']} planillas y radiogramas, {n['mano']} datos cargados a mano")
                c.commit()
        finally:
            LECTURA.release()
    except (correo.ErrorCorreo, secreto.NoSePuede) as e:
        c.rollback()
        return falla(str(e))
    finally:
        PARAR.clear()
    threading.Thread(target=leer_correo, daemon=True).start()
    return jsonify(**n, conectada=nueva)


@app.post("/api/cerrar")
@requiere(*GESTION)
def salir_app():
    """Cierra la app del todo: deja de leer la casilla hasta que se abra de nuevo."""
    if not es_local():
        return falla("La app se cierra desde la PC donde está instalada.", 403)
    auditar(bd(), g.u["usuario"], "Salida de la app")
    bd().commit()

    def cerrar():
        time.sleep(.7)
        PARAR.set()
        candado.acquire(timeout=5)  # que no quede un parte a medio guardar
        registro.cierre_normal()
        os._exit(0)
    threading.Thread(target=cerrar, daemon=True).start()
    return jsonify(ok=True)


# ---- versión
@app.put("/api/config/auto")
@requiere("coordinacion")
def poner_auto():
    cfg_poner(bd(), "auto", bool(cuerpo().get("auto")))
    bd().commit()
    return jsonify(ok=True)


@app.get("/api/version")
def ver_version():
    return jsonify({k: actualizar.estado[k] for k in ("version", "bajando", "error")})


@app.post("/api/actualizar")
@requiere(*GESTION)
def actualizar_app():
    if not es_local():
        return falla("La actualización se hace desde la PC donde está instalada la app.", 403)
    if cuerpo().get("buscar"):
        try:
            return jsonify(nueva=actualizar.buscar())
        except (OSError, ValueError, KeyError):
            return falla("No se pudo consultar GitHub. Revisar internet y probar de nuevo.")
    try:
        actualizar.instalar(CASA / "actualizacion", lambda: (registro.cierre_normal(), os._exit(0)))
    except RuntimeError as e:
        return falla(str(e))
    auditar(bd(), g.u["usuario"], "Actualización", str(actualizar.estado["nueva"]))
    bd().commit()
    return jsonify(ok=True)


@app.post("/api/usuarios")
@requiere("coordinacion")
def poner_usuario():
    j, c = cuerpo(), bd()
    rol, us = j.get("rol"), str(j.get("usuario", "")).strip()[:100]
    cpr = j.get("cpr") if rol == "cpr" else None
    if not us or rol not in ROLES or (rol == "cpr" and cpr not in lector.CPRS):
        return falla("Completar usuario, permiso y CPR.")
    no, activo = str(j.get("nombre", "")).strip()[:100] or us, 1 if j.get("activo", True) else 0
    clave = j.get("clave")
    if clave and not clave_valida(clave):
        return falla("La contraseña debe tener 8 caracteres o más.")
    try:
        if j.get("id"):
            if j["id"] == g.u["id"] and (rol != "coordinacion" or not activo):
                return falla("No se puede quitar el permiso a uno mismo.")
            c.execute("UPDATE usuarios SET usuario=?,nombre=?,rol=?,cpr=?,activo=? WHERE id=?", (us, no, rol, cpr, activo, j["id"]))
            if clave:
                c.execute("UPDATE usuarios SET clave=?,version=version+1 WHERE id=?", (generate_password_hash(clave), j["id"]))
                if j["id"] == g.u["id"]:
                    session["v"] = g.u["version"] + 1
        else:
            if not clave:
                return falla("Poner una contraseña inicial.")
            c.execute("INSERT INTO usuarios(usuario,nombre,clave,rol,cpr) VALUES(?,?,?,?,?)", (us, no, generate_password_hash(clave), rol, cpr))
    except sqlite3.IntegrityError:
        return falla("Ese usuario ya existe.")
    auditar(c, g.u["usuario"], "Usuario", us)
    c.commit()
    return jsonify(ok=True)


def direcciones():
    r = set()
    try:
        r |= {i[4][0] for i in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)}
    except OSError:
        pass
    return sorted(x for x in r if not x.startswith("127."))


def se_puede_actualizar():
    """Nadie está usando la app y la persona no apagó la actualización automática."""
    c = abrir()
    try:
        return time.time() - USO["t"] > OCIO and cfg(c, "auto", True)
    finally:
        c.close()


def preparar():
    logging.basicConfig(filename=DATOS / "servidor.log", level=logging.INFO, encoding="utf-8",
                        format="%(asctime)s %(levelname)s %(message)s")
    registro.iniciar(DATOS)
    c = abrir()
    if not c.execute("SELECT 1 FROM sqlite_master WHERE name='avisos_pu'").fetchone():  # la primera vez con esta versión: lo que ya estaba no suena
        avisos_pu.sembrar(c)
        c.commit()
    c.close()
    if DEMO:
        import demo
        demo.cargar(sys.modules[__name__])
    else:
        try:
            c = abrir()
            este_equipo(c)
            c.close()
        except Exception:
            logging.exception("Identificador del equipo")
        threading.Thread(target=anunciar_equipo, daemon=True).start()
        threading.Thread(target=tarea_periodica, daemon=True).start()
        threading.Thread(target=avisos_pu.vigilar, args=(abrir, DATOS), daemon=True).start()


def servir():
    from waitress import serve
    c = abrir()
    red = cfg(c, "red")
    c.close()
    serve(app, host="0.0.0.0" if red and not DEMO else "127.0.0.1", port=PUERTO, threads=8)


if __name__ == "__main__":
    preparar()
    print(f"{PERFIL['app']} en http://localhost:{PUERTO}" + ("  (DEMO: usuario demo, contraseña demo1234)" if DEMO else ""))
    servir()
