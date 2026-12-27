"""Lee planillas de Excel (.xlsx y .xls) y radiogramas de los CPR.

Entrega las hojas visibles como texto, fila por fila. La interpretación la hace la pantalla (recursos.js), igual en PC y celular.
Los datos de familia, salud y domicilio particular del personal se descartan acá, antes de guardar nada.
Es el mismo lector que android/www/excel.js: un cambio en uno va también en el otro."""
import io
import re
import struct
import zipfile
from datetime import datetime, timedelta
from xml.etree import ElementTree as ET

import olefile

from lector import NoLegible, norm

MAX_FILAS, MAX_COLS, MAX_LARGO, MAX_BYTES = 4000, 90, 400, 30_000_000
# planillas que no hacen falta o que son sobre todo datos privados: ni se bajan ni se guardan
OMITIR = re.compile(r"VEHICULAR|CARPETA|\bSP ?13\b|NUMERICO|ESTIMULO")
PRIVADA = re.compile(r"\bD\.? ?N\.? ?I\b|DIAGNOS|HIJO|CONYU|FAMILIAR|VINCULO|SANGUIN|DOMICILIO|ESTADO CIVIL|CUIL|NACIMIENTO|TITULAR DEL")
# de la base compendiada del personal solo se guardan las columnas de servicio: ascenso, ingreso, puesto y destinos
SERVICIO = re.compile(r"^ORD|^DESTINOS?$|^DESTINOS ANT|^JERARQ|^LEG\.? ?(?:PERSONAL)?$|^APELLIDO$|^NOMBRES?$|^AGRUP|^FUNCION|^FEC\w*\.? (?:DE )?ING|^F\.? ?U\.? ?A\.?$|^F\w*\.? ?POS\w*\.? ?PUESTO|^CANT\w*\.? ANOS")
SALUD = re.compile(r"\bCIE\b|CIE-?10|DIAGN|ART\.? ?127|\b[A-Z]\d{2,3}(?:\.\d)?\b(?=.*(?:JUNTA|CITAD))")
FECHAS = {*range(14, 23), *range(27, 37), *range(45, 48), *range(50, 59)}


def _es_fecha(f):
    f = re.sub(r'"[^"]*"|\[[^\]]*\]|\\.|_.|\*.', "", f or "").lower()
    return "general" not in f and bool(re.search(r"[dmyhs]", f))


def _num(x, fecha):
    if fecha and 0 <= x < 80000:
        d = datetime(1899, 12, 30) + timedelta(seconds=round(x * 86400))
        return d.strftime("%H:%M") if x < 1 else d.strftime("%Y-%m-%d")
    t = f"{x:.6f}".rstrip("0").rstrip(".")
    return "0" if t in ("-0", "") else t


def _hoja(nombre, celdas):
    """celdas: {(fila, columna): texto}. Saca filas vacías y columnas privadas."""
    filas = {}
    for (f, c), v in celdas.items():
        v = re.sub(r"[\s\u200b\x00-\x1f]+", " ", v).strip()[:MAX_LARGO]
        if v and c < MAX_COLS and not re.fullmatch(r"[.…\s]+", v):
            filas.setdefault(f, {})[c] = v
    orden = sorted(filas)[:MAX_FILAS]
    fuera = {c for f in orden[:14] if len(filas[f]) > 2 for c, v in filas[f].items() if PRIVADA.search(norm(v)) and len(v) < 60}
    base = next((filas[f] for f in orden[:14] if any("SANGUIN" in norm(v) for v in filas[f].values()) and any(re.match("LEG", norm(v)) for v in filas[f].values())), None)
    if base:
        fuera = set(range(MAX_COLS)) - {c for c, v in base.items() if SERVICIO.search(norm(v).strip())}
    r = []
    for f in orden:
        x = {c: v for c, v in filas[f].items() if c not in fuera and not SALUD.search(norm(v))}
        if x:
            r.append([x.get(c, "") for c in range(max(x) + 1)])
    return {"h": nombre, "f": r}


def _xlsx(datos):
    z = zipfile.ZipFile(io.BytesIO(datos))
    nombres = set(z.namelist())

    def xml(n):
        if z.getinfo(n).file_size > MAX_BYTES:
            raise NoLegible("La planilla es demasiado grande.")
        return ET.fromstring(z.read(n))

    def de(e, *tags):
        return [x for x in e.iter() if x.tag.rsplit("}", 1)[-1] in tags]

    def hijos(e, tag):
        return [x for x in e if x.tag.rsplit("}", 1)[-1] == tag]

    def texto(e):
        r = []
        for x in e:
            t = x.tag.rsplit("}", 1)[-1]
            if t == "t":
                r.append(x.text or "")
            elif t == "r":
                r.append(texto(x))
        return "".join(r)
    if "xl/workbook.xml" not in nombres:
        raise NoLegible("El archivo no es una planilla de Excel.")
    comp = [texto(x) for x in hijos(xml("xl/sharedStrings.xml"), "si")] if "xl/sharedStrings.xml" in nombres else []
    fechas = []
    if "xl/styles.xml" in nombres:
        e = xml("xl/styles.xml")
        propios = {x.get("numFmtId"): _es_fecha(x.get("formatCode")) for x in de(e, "numFmt")}
        for g in hijos(e, "cellXfs"):
            for x in hijos(g, "xf"):
                n = x.get("numFmtId") or "0"
                fechas.append(propios.get(n, int(n) in FECHAS))
    rel = {x.get("Id"): x.get("Target") for x in xml("xl/_rels/workbook.xml.rels")}
    r = []
    for s in de(xml("xl/workbook.xml"), "sheet"):
        if (s.get("state") or "visible") != "visible":
            continue
        ruta = rel.get(next((v for k, v in s.attrib.items() if k.endswith("}id")), ""), "")
        ruta = ruta.lstrip("/") if ruta.startswith("/") else "xl/" + ruta
        if ruta not in nombres or "worksheets" not in ruta:
            continue
        celdas = {}
        for c in de(xml(ruta), "c"):
            m = re.fullmatch(r"([A-Z]+)(\d+)", c.get("r") or "")
            if not m:
                continue
            col = 0
            for l in m[1]:
                col = col * 26 + ord(l) - 64
            t, v = c.get("t") or "n", hijos(c, "v")
            v = (v[0].text or "") if v else ""
            if t == "inlineStr":
                v = "".join(texto(x) for x in hijos(c, "is"))
            elif t == "s":
                v = comp[int(v)] if v and int(v) < len(comp) else ""
            elif t in ("e", "b"):
                v = ""
            elif t == "n" and v:
                i = int(c.get("s") or 0)
                v = _num(float(v), i < len(fechas) and fechas[i])
            if v:
                celdas[int(m[2]), col - 1] = v
        r.append(_hoja(s.get("name") or "", celdas))
    return r


def _xls(datos):
    try:
        ole = olefile.OleFileIO(io.BytesIO(datos))
        if not ole.exists("Workbook"):
            raise NoLegible("El formato de Excel es demasiado antiguo.")
        b = ole.openstream("Workbook").read()
    except OSError as e:
        raise NoLegible("La planilla está dañada.") from e
    if len(b) > MAX_BYTES:
        raise NoLegible("La planilla es demasiado grande.")

    def registros(p):
        while p + 4 <= len(b):
            t, n = struct.unpack_from("<HH", b, p)
            yield t, b[p + 4:p + 4 + n]
            p += 4 + n
            if t == 0x0A:
                return

    def cad(d, p, n, ancho):
        return d[p:p + 2 * n].decode("utf-16-le", "ignore") if ancho else d[p:p + n].decode("latin-1")
    hojas, formatos, xf, sst, en_sst = [], {}, [], [], False
    for t, d in registros(0):
        if t == 0x2F:
            raise NoLegible("La planilla está protegida con contraseña.")
        if t == 0x85 and d[5] == 0:
            hojas.append((struct.unpack_from("<I", d)[0], d[4] & 3, cad(d, 8, d[6], d[7] & 1)))
        elif t == 0x41E:
            i, n, g = struct.unpack_from("<HHB", d)
            formatos[i] = _es_fecha(cad(d, 5, n, g & 1))
        elif t == 0xE0:
            i = struct.unpack_from("<H", d, 2)[0]
            xf.append(formatos.get(i, i in FECHAS))
        if t == 0xFC or t == 0x3C and en_sst:
            sst.append(d)
            en_sst = True
        elif en_sst:
            en_sst = False
    comp = _sst(sst) if sst else []
    r = []
    for pos, oculta, nombre in hojas:
        if oculta:
            continue
        celdas, espera = {}, None

        def num(f, c, x, v):
            celdas[f, c] = _num(v, x < len(xf) and xf[x])
        for t, d in registros(pos):
            if t == 0xFD:
                f, c, x, i = struct.unpack_from("<HHHI", d)
                celdas[f, c] = comp[i] if i < len(comp) else ""
            elif t == 0x203:
                f, c, x, v = struct.unpack_from("<HHHd", d)
                num(f, c, x, v)
            elif t == 0x27E:
                f, c, x, v = struct.unpack_from("<HHHI", d)
                num(f, c, x, _rk(v))
            elif t == 0xBD:
                f, c = struct.unpack_from("<HH", d)
                for k in range((len(d) - 6) // 6):
                    x, v = struct.unpack_from("<HI", d, 4 + 6 * k)
                    num(f, c + k, x, _rk(v))
            elif t == 0x204:
                f, c, x, n, g = struct.unpack_from("<HHHHB", d)
                celdas[f, c] = cad(d, 9, n, g & 1)
            elif t == 6:
                f, c, x = struct.unpack_from("<HHH", d)
                if d[12:14] == b"\xff\xff":
                    espera = (f, c) if d[6] == 0 else None
                else:
                    num(f, c, x, struct.unpack_from("<d", d, 6)[0])
            elif t == 0x207 and espera:
                n, g = struct.unpack_from("<HB", d)
                celdas[espera] = cad(d, 3, n, g & 1)
                espera = None
        r.append(_hoja(nombre, celdas))
    return r


def _rk(v):
    x = float((v - (1 << 32) if v & 0x80000000 else v) >> 2) if v & 2 else struct.unpack("<d", struct.pack("<Q", (v & 0xFFFFFFFC) << 32))[0]
    return x / 100 if v & 1 else x


def _sst(ps):
    """Tabla de textos. Un texto puede seguir en el registro siguiente, que repite el byte de ancho."""
    n, k, p, r = struct.unpack_from("<I", ps[0], 4)[0], 0, 8, []

    def leer(m):
        nonlocal k, p
        o = b""
        while m > 0:
            if p >= len(ps[k]):
                if k + 1 >= len(ps):
                    raise IndexError
                k, p = k + 1, 0
            x = ps[k][p:p + m]
            o, p, m = o + x, p + len(x), m - len(x)
        return o
    try:
        while len(r) < n:
            c, g = struct.unpack("<HB", leer(3))
            runs = struct.unpack("<H", leer(2))[0] if g & 8 else 0
            ext = struct.unpack("<I", leer(4))[0] if g & 4 else 0
            t, ancho = "", g & 1
            while c:
                if p >= len(ps[k]):
                    k, p = k + 1, 0
                    ancho = ps[k][0] & 1
                    p = 1
                m = min(c, (len(ps[k]) - p) // (2 if ancho else 1))
                if not m:
                    raise IndexError
                x = ps[k][p:p + (2 * m if ancho else m)]
                t += x.decode("utf-16-le", "ignore") if ancho else x.decode("latin-1")
                p, c = p + len(x), c - m
            leer(4 * runs + ext)
            r.append(t)
    except (IndexError, struct.error):
        pass
    return r


def es_excel(datos):
    if datos[:2] == b"PK":
        try:
            return "xl/workbook.xml" in zipfile.ZipFile(io.BytesIO(datos)).namelist()
        except zipfile.BadZipFile:
            return False
    if datos[:4] == b"\xd0\xcf\x11\xe0":
        try:
            o = olefile.OleFileIO(io.BytesIO(datos))
            return o.exists("Workbook") or o.exists("Book")
        except OSError:
            return False
    return False


def leer(datos):
    try:
        r = _xlsx(datos) if datos[:2] == b"PK" else _xls(datos)
    except NoLegible:
        raise
    except Exception as e:
        raise NoLegible("La planilla está dañada o no se pudo abrir.") from e
    return [h for h in r if h["f"] and not re.search(r"SANCION|BAQUEANO|DOMICILIO", norm(h["h"]))]


def radiograma(texto):
    """Texto del radiograma, o None si el documento es otra cosa. Los diagnósticos no se guardan."""
    c = norm(texto[:900])
    if not re.search(r"RADIOGRAMA|\bRAD\b", c[:260]) or "PARTE URGENTE" in c[:260] or not re.search(r"PROCE\w*CIA|DESTIN\w+ ?:", c):
        return None
    t = re.sub(r"[ \t]+", " ", texto)[:6000]
    t = re.sub(r"(?i)(?:art[íi]?c?u?l?o?\.? ?127[ .,\-–]*)?(?:diagn[oó]stico|cie ?-? ?10|\bcie\b)[ :.\-–]*(?:cie ?-?(?: ?10)?[ :.\-–]*)?[a-z] ?\d{2,3}(?:\.\d)?(?: ?/ ?[a-z] ?\d{2,3})*", "[diagnóstico: ver original]", t)
    return re.sub(r"\n\s*\n+", "\n", t).strip()
