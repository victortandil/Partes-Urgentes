"""Lee partes urgentes (.docx, .doc, .rtf) y extrae sus datos.

Tolera variaciones entre CPR: busca cada dato por varias etiquetas posibles,
y todo lo que no puede leer con seguridad lo deja anotado en "avisos".
"""
import io
import re
import struct
import unicodedata
import zipfile
from datetime import date
from xml.etree import ElementTree as ET

from perfil import PERFIL

CPRS = PERFIL["cprs"]
_CPR_RE_T = {
    "Azul": r"AZUL", "Tandil": r"TANDIL", "Juárez": r"(?:BENITO\s+|B\.?\s*)?JUAREZ",
    "Rauch": r"RAUCH", "Las Flores": r"(?:LAS\s+)?FLORES",
    "Olavarría": r"OLAVARRIA", "Bolívar": r"(?:SAN\s+CARLOS\s+DE\s+)?BOLIVAR", "Laprida": r"LAPRIDA", "Lamadrid": r"(?:(?:GENERAL|GRAL)\.?\s*)?LA\s?MADRID",
    "Tapalqué": r"TAPALQUE", "Alvear": r"(?:(?:GENERAL|GRAL)\.?\s*)?ALVEAR",
}
_CPR_RE = {k: v for k, v in _CPR_RE_T.items() if k in CPRS}
MAX_XML = 30_000_000


class NoLegible(Exception):
    pass


def norm(s):
    """Mayúsculas y sin acentos, conservando el largo (para reutilizar posiciones)."""
    out = []
    for ch in s:
        b = unicodedata.normalize("NFD", ch)[0].upper()
        out.append(b if len(b) == 1 else ch)
    return "".join(out)


# ------------------------------------------------------------ texto de archivos
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
_MC_FALLBACK = "{http://schemas.openxmlformats.org/markup-compatibility/2006}Fallback"


def _unir_celdas(celdas):
    celdas = [c.strip() for c in celdas if c.strip()]
    if not celdas:
        return ""
    r = celdas[0]
    for c in celdas[1:]:
        r += (" " if re.search(r":\W*$", r) or ":" in r else ": ") + c
    return r


def _docx_bloques(el, salida, unir=_unir_celdas):
    for h in el:
        if h.tag == _MC_FALLBACK:
            continue
        if h.tag == W + "p":
            partes, cajas = [], []
            _docx_parrafo(h, partes, cajas)
            salida.append("".join(partes))
            salida.extend(cajas)
        elif h.tag == W + "tbl":
            for fila in h.iter(W + "tr"):
                celdas = []
                for tc in fila.findall(W + "tc"):
                    sub = []
                    _docx_bloques(tc, sub)
                    celdas.append("\n".join(x for x in sub if x.strip()))
                salida.append(unir(celdas))
        else:
            _docx_bloques(h, salida, unir)


def _docx_parrafo(el, partes, cajas):
    for h in el:
        if h.tag in (_MC_FALLBACK, W + "del", W + "instrText"):
            continue
        if h.tag == W + "t":
            partes.append(h.text or "")
        elif h.tag == W + "tab":
            partes.append(" ")
        elif h.tag in (W + "br", W + "cr"):
            partes.append("\n")
        elif h.tag == W + "txbxContent":
            _docx_bloques(h, cajas)
        else:
            _docx_parrafo(h, partes, cajas)


def texto_con_tablas(datos):
    """El texto de un .docx con las celdas de cada fila separadas por tabulaciones; vacío si no es un .docx."""
    if datos[:4] != b"PK\x03\x04":
        return ""
    return _leer_docx(datos, lambda c: "\t".join(" ".join(x.split()) for x in c))[0]


def _leer_docx(datos, unir=_unir_celdas):
    try:
        z = zipfile.ZipFile(io.BytesIO(datos))
        nombres = z.namelist()

        def xml(n):
            if z.getinfo(n).file_size > MAX_XML:
                raise NoLegible("El archivo es demasiado grande.")
            crudo = z.read(n)
            if b"<!DOCTYPE" in crudo[:2000]:
                raise NoLegible("El archivo Word no es válido.")
            return ET.fromstring(crudo)

        cuerpo, cab = [], []
        _docx_bloques(xml("word/document.xml"), cuerpo, unir)
        for n in nombres:
            if re.fullmatch(r"word/header\d*\.xml", n):
                _docx_bloques(xml(n), cab)
        return "\n".join(cuerpo), "\n".join(cab)
    except NoLegible:
        raise
    except Exception as e:
        raise NoLegible(f"No se pudo abrir el Word (.docx): {e}")


def filas_de_tablas(datos):
    """Las tablas de un Word como filas de celdas, con las vacías en su lugar: así no se corre la columna de cada número."""
    una = lambda x: " ".join(re.sub(r"[\x00-\x1f]", " ", x).split())
    try:
        if datos[:4] == b"PK\x03\x04":
            filas = [x.split("\t") for x in texto_con_tablas(datos).split("\n") if "\t" in x]
        elif datos[:8] == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
            filas, previa = [], False
            for x in re.split(r"\x07\x07", _crudo_doc(datos)):
                c = x.split("\x07")
                if len(c) > 1:
                    a = c[0].strip("\n")
                    filas.append([a if previa and len(a) < 120 else a.rpartition("\n")[2]] + c[1:])
                previa = len(c) > 1
        else:
            return []
    except NoLegible:
        return []
    return [f for f in ([una(c)[:200] for c in f][:14] for f in filas) if any(f)][:300]


def _crudo_doc(datos):
    import olefile
    try:
        ole = olefile.OleFileIO(io.BytesIO(datos))
        wd = ole.openstream("WordDocument").read()
        flags = struct.unpack_from("<H", wd, 0x0A)[0]
        if flags & 0x0100:
            raise NoLegible("El Word está protegido con contraseña.")
        tabla = ole.openstream("1Table" if flags & 0x0200 else "0Table").read()
        ccp = struct.unpack_from("<i", wd, 0x4C)[0]
        fc, lcb = struct.unpack_from("<II", wd, 0x01A2)
        clx, i = tabla[fc:fc + lcb], 0
        while i < len(clx) and clx[i] == 1:
            i += 3 + struct.unpack_from("<H", clx, i + 1)[0]
        if i >= len(clx) or clx[i] != 2:
            raise NoLegible("Formato de Word antiguo no reconocido.")
        largo = struct.unpack_from("<I", clx, i + 1)[0]
        p = clx[i + 5:i + 5 + largo]
        n = (len(p) - 4) // 12
        cps = struct.unpack_from(f"<{n + 1}I", p, 0)
        trozos = []
        for k in range(n):
            pos = struct.unpack_from("<I", p, 4 * (n + 1) + 8 * k + 2)[0]
            car = cps[k + 1] - cps[k]
            if pos & 0x40000000:
                ini = (pos & 0x3FFFFFFF) // 2
                trozos.append(wd[ini:ini + car].decode("cp1252", "replace"))
            else:
                trozos.append(wd[pos:pos + 2 * car].decode("utf-16-le", "replace"))
        t = "".join(trozos)[:ccp]
    except NoLegible:
        raise
    except Exception as e:
        raise NoLegible(f"No se pudo abrir el Word antiguo (.doc): {e}")
    t = re.sub(r"\x13[^\x14\x15]*\x14?", "", t).replace("\x15", "")
    return t.replace("\r", "\n").replace("\x0b", "\n").replace("\x0c", "\n")


def _leer_doc(datos):
    t = _crudo_doc(datos)
    filas = []
    for fila in re.split(r"\x07\x07", t):
        if "\x07" in fila:
            antes, sep, ultimo = fila.split("\x07")[0].rpartition("\n")
            filas.append(antes + sep + _unir_celdas([ultimo] + fila.split("\x07")[1:]))
        else:
            filas.append(fila)
    t = "\n".join(filas)
    return re.sub(r"[\x00-\x08\x0e-\x1f]", "", t), ""


def texto_de_archivo(datos):
    """Devuelve (cuerpo, encabezado). Mira el contenido real, no la extensión."""
    if datos[:4] == b"PK\x03\x04":
        cuerpo, cab = _leer_docx(datos)
    elif datos[:8] == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
        cuerpo, cab = _leer_doc(datos)
    elif datos[:5] == b"{\\rtf":
        from striprtf.striprtf import rtf_to_text
        cuerpo, cab = rtf_to_text(datos.decode("cp1252", "replace"), errors="ignore"), ""
    elif datos[:4] == b"%PDF":
        raise NoLegible("Es un PDF: hay que cargarlo a mano.")
    else:
        raise NoLegible("El archivo no es un documento de Word.")
    limpiar = lambda s: re.sub(r"[ \t\u00a0\u200b]+", " ", s.replace("\u2028", "\n"))
    return limpiar(cuerpo).strip(), limpiar(cab).strip()


# ------------------------------------------------------------ etiquetas
_GENERAL = {
    "nro_pu": r"P\.?\s?U\.?\s*(?:NRO|N|NUMERO)?\s*[.°º]*|PARTE\s+URGENTE\s*(?:NRO|N|NUMERO)?\s*[.°º]*",
    "extracto": r"EXTRACTO|CARATULA|ASUNTO|MOTIVO",
    "ocurrido": r"HECHO\s+OCURRIDO[^:\n]{0,40}|(?:DIA|FECHA)(?:\s+Y\s+HORA|/HORA)?\s+(?:DEL|EN\s+QUE\s+OCURRIO\s+EL)\s+HECHO"
                r"|FECHA\s+(?:Y\s+HORA\s+)?DE(?:L)?\s+(?:OCURRENCIA|OCURRIDO|SUCESO)|(?:DIA|FECHA)\s+Y\s+HORA|FECHA",
    "hora": r"HORA(?:\s+DEL\s+HECHO)?",
    "conocimiento": r"(?:TOMA\s+DE\s+|FECHA\s+(?:Y\s+HORA\s+)?DE\s+(?:TOMA\s+DE\s+)?)CONOCIMIENTO[^:\n]{0,60}",
    "coordinacion": r"COORDINACION[^:\n]{0,40}",
    "dependencia": r"DEPENDENCIA(?:\s+(?:INTERVINIENTE|POLICIAL))?",
    "localidad": r"LOCALIDAD(?:\s+(?:DONDE|DEL\s+HECHO)[^:\n]{0,30})?|PARAJE",
    "partido": r"PARTIDO(?:\s+(?:DONDE|DEL\s+HECHO)[^:\n]{0,30})?|LOCALIDAD\s+Y\s+PARTIDO",
    "nro_asignado": r"(?:NRO|N|NUMERO)\s*[.°º]*\s*ASIGNADO[^:\n]{0,50}",
    "lugar": r"LUGAR(?:\s+(?:DONDE|DEL|DE)[^:\n]{0,40})?|ESTABLECIMIENTO(?:\s+RURAL)?",
    "jurisdiccion": r"(?:COMISARIA\s+DE\s+)?JURISDICCION|COMISARIA",
    "cuartel": r"CUARTEL(?:\s+RURAL)?(?:\s*(?:NRO|N)\s*[.°º]*)?",
    "coordenadas": r"(?:COORDENADAS?|GEOLOCALIZACION|GEORREFERENCIA|GEOREFERENCIA|UBICACION|G\.?P\.?S)(?:\s+(?:GPS|GEOGRAFICAS?|DEL\s+LUGAR|DEL\s+HECHO))*",
    "tranquera": r"N\s*[.°º]*\s*(?:DE\s+)?TRANQUERA",
    "ministerio": r"MINISTERIO[^:\n]{0,40}",
    "juzgado": r"(?:MAGISTRADO\s+)?INTERVINIENTE|JUZGADO[^:\n]{0,40}|JUEZ[^:\n]{0,30}",
    "fiscalia": r"(?:FISCAL|FISCALIA|U\.?F\.?I\.?(?:\s?J\.?)?)(?=\W)[^:\n]{0,40}",
    "calificacion": r"CALIFICACION[^:\n]{0,40}|DELITO|INFRACCION|CAUSA",
    "acta": r"(?:NRO|N)\s*[.°º]*\s*(?:DE\s+)?ACTA",
    "ipp": r"I?\.?P\.?P\.?(?:\s*(?:NRO|N)\s*[.°º]*)?",
    "modalidad": r"MODALIDAD(?:ES)?(?:\s+DELICTIVA)?|MODUS\s+OPERANDI",
    "zona": r"ZONA(?:\s*\([^)\n]{0,40}\))?",
}
_PERSONA = {
    "nombre": r"(?:NOMBRES?\s+Y\s+APELLIDOS?|APELLIDOS?\s+Y\s+NOMBRES?|NOMBRES?|APELLIDOS?)(?:\s*/\s*RAZON\s+SOCIAL)?",
    "nacionalidad": r"NACIONALIDAD",
    "nacimiento": r"(?:FECHA|LUGAR\s+Y\s+FECHA)\s+(?:DE\s+)?NAC(?:IMIENTO|\.)?|F(?:EC)?\.?\s*NAC(?:IMIENTO|\.)?",
    "dni": r"D\.?\s?N\.?\s?I\.?(?:\s*/\s*C\.?U\.?I\.?[TL]\.?)?(?:\s*(?:NRO|N)\s*[.°º]*)?|DOCUMENTO[^:\n]{0,25}",
    "edad": r"EDAD",
    "domicilio": r"DOMICILI(?:O|ADO)(?:\s+REAL)?|DO?CLIO|DDO",
    "localidad": r"LOCALIDAD(?:\s+Y\s+PARTIDO)?|PARTIDO|DE",
    "ocupacion": r"OCUPACION|PROF(?:ESION)?|OFICIO",
    "apodo": r"APODO|ALIAS",
    "telefono": r"TELEFONO|TEL|CELULAR",
    "_otro": r"SEXO|ESTADO(?:\s+CIVIL)?|TIPO\s+DE\s+(?:IMPUTADO|VICTIMA|DENUNCIANTE|TESTIGO)|SITUACION|(?:N\s*[.°º]*\s*(?:DE\s+)?)?LEGAJO|PROV(?:INCIA)?|PAIS|INSTRUCCION",  # no se guardan: cortan el dato anterior
}
_ROL = [("Imputado", r"IMPUTAD|CAUSANTE|INFRACTOR|CONTRAVENTOR|IDENTIFICAD|SINDICAD|SOSPECHOS|APREHENDID|DETENID"),
        ("Víctima", r"VICTIMA|DAMNIFICAD"), ("Denunciante", r"DENUNCIANTE"),
        ("Testigo", r"TESTIGO")]
_ROLES = "|".join(r for _, r in _ROL)
_SECCIONES = [
    ("persona", rf"(?:DATOS\s+(?:PERSONALES\s+)?(?:DE\s*(?:L\s+|LOS\s+|LA\s+|LAS\s+)?)?\s*)?(?:{_ROLES})[A-Z0-9/() .\-]{{0,50}}(?::[ .]*\([A-Z ]{{0,20}}\))?"),
    ("sustraidos", r"(?:ELEMENTOS?|EFECTOS?|BIENES|OBJETOS?)\s+(?:SUSTRAID|ROBAD|HURTAD|FALTANTE|DENUNCIAD)[^:\n]{0,30}|SUSTRAIDO"),
    ("secuestrados", r"(?:ELEMENTOS?|EFECTOS?|BIENES|OBJETOS?)\s+(?:SECUESTRAD|INCAUTAD|RECUPERAD|RECOGID|HALLAD)[^:\n]{0,30}|SECUESTRO"),
    ("sintesis", r"(?:BREVE\s+)?(?:SINTESIS|RESENA|RELATO|CIRCUNSTANCIAS|DESCRIPCION|NARRACION|NOVEDAD)[^:\n]{0,30}|HECHO"),
    ("sintesis", r"SINTESIS"),
    ("ampliacion", r"AMPLIO(?:\s+MIO)?(?:\s+[IVX\d]+)?|AMPLIACION\s+(?:\d+|[IVX]+)"),
    ("controlados", r"ANIMALES\s+CONTROLADOS"),
    ("personal", r"PERSONAL\s+(?:INTERVINIENTE|POLICIAL|ACTUANTE|A\s+CARGO)[^:\n]{0,20}"),
    ("confeccion", r"(?:PERSONAL\s+)?CONFECCION\w*(?:\s+(?:POR|DEL\s+PARTE))?|RESP\w*\.?\s+(?:DE\s+)?CARGA|OFL?\.?\s+DE\s+SERVICIO"),
    ("firma", r"FDO|FIRMADO|FIRMA"),
]
_SEP = r"[ .\-]*:"


def _limpiar(v):
    v = re.sub(r"\s+", " ", re.sub(r"…+|\.{3,}", " ", v or "")).strip()
    v = re.sub(r"^[\s:.,;\-–—*•]+", "", v)
    v = re.sub(r"[\s:;,\-–—*•]+$", "", v)
    v = re.sub(r"[\s.\-–—]*\.$", "", v)
    if v.startswith("(") and v.endswith(")"):
        v = v[1:-1].strip()
    v = re.sub(r"^\(([^()]*)\)[\s.\-–]*$", r"\1", v).strip()
    if re.fullmatch(r"(?:NO\s+(?:SE\s+)?(?:REGISTRAN?|POSEE|HAY|HUBO|CONSTAN?|APORTAN?)|NEGATIVO|SIN\s+NOVEDAD|NINGUN[OA]?S?|N/?C|S/?D|[-.\s/]*)[\s.\-–]*", norm(v)):
        return ""
    return v


def _campos(texto, etiquetas):
    n = norm(texto)
    hallados = []
    for campo, rx in etiquetas.items():
        for m in re.finditer(rf"(?<![A-Z0-9])(?:{rx}){_SEP}", n):
            hallados.append((m.start(), -m.end(), campo))
    hallados.sort()
    elegidos, fin = [], -1
    for ini, menos_fin, campo in hallados:
        if ini >= fin:
            elegidos.append((ini, -menos_fin, campo))
            fin = -menos_fin
    r = []
    for i, (ini, f, campo) in enumerate(elegidos):
        hasta = elegidos[i + 1][0] if i + 1 < len(elegidos) else len(texto)
        r.append((campo, texto[f:hasta]))
    return r


def _secciones(texto):
    n = norm(texto)
    cortes = []
    for tipo, rx in _SECCIONES:
        obligatorio = r"\b[ .:\-]*" if tipo == "firma" or rx == "SINTESIS" else r"[ .\-]*(?::|\n|$)" if tipo in ("confeccion", "personal", "persona") else _SEP
        for m in re.finditer(rf"(?m)^[\W_\d]*(?P<t>{rx}){obligatorio}", n):
            cortes.append((m.start(), m.end(), tipo, m.group("t")))
    cortes.sort(key=lambda c: (c[0], -c[1]))
    r, pos, actual, titulo = [], 0, "general", ""
    for ini, fin, tipo, t in cortes:
        if ini < pos:
            continue
        r.append((actual, titulo, texto[pos:ini]))
        actual, titulo, pos = tipo, t, fin
    r.append((actual, titulo, texto[pos:]))
    return r


# ------------------------------------------------------------ interpretación
_MESES = {m: i + 1 for i, m in enumerate(
    "ENERO FEBRERO MARZO ABRIL MAYO JUNIO JULIO AGOSTO SEPTIEMBRE OCTUBRE NOVIEMBRE DICIEMBRE".split())}
_MESES["SETIEMBRE"] = 9


def leer_fecha(s):
    n = re.sub(r"\b2\.0(\d\d)\b", r" 20\1", norm(s or "")).replace("/ 20", " /20").replace("- 20", " -20")
    m = re.search(r"(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{4}|\d{2})(?!\d)", n)
    if m:
        d, me, a = map(int, m.groups())
    else:
        m = re.search(r"(\d{1,2})\s+(?:DIAS\s+)?(?:DEL?\s+)?(?:MES\s+DE\s+)?(" + "|".join(_MESES) + r")\s+(?:DEL?\s+)?(?:ANO\s+)?(\d{4}|\d{2})", n)
        if not m:
            return None, 0
        d, me, a = int(m[1]), _MESES[m[2]], int(m[3])
    if a < 100:
        a += 2000 if a <= date.today().year % 100 + 1 else 1900
    try:
        return date(a, me, d).isoformat(), m.end()
    except ValueError:
        return None, 0


def leer_hora(s):
    n = norm(s or "")
    m = re.search(r"(?<![\d/])([01]?\d|2[0-3])\s*[:.]\s*([0-5]\d)(?![\d/])", n) or \
        re.search(r"(?<![\d/])([01]\d|2[0-3])([0-5]\d)\s*(?:HS|HORAS)", n)
    if m:
        h = int(m[1])
        if h < 12 and re.match(r"\s*(?:HS\.?\s*)?P\.?\s?M\b", n[m.end():]):
            h += 12
        return f"{h:02d}:{m[2]}"
    m = re.search(r"(?<![\d/])([01]?\d|2[0-3])\s*(?:HS|HORAS)", n)
    return f"{int(m[1]):02d}:00" if m else None


def leer_coordenadas(s):
    """Decimales (punto o coma), grados/minutos/segundos o enlaces. Hemisferio sur/oeste."""
    n = norm(s or "").replace("−", "-").replace("–", "-").replace("´", "'").replace("’", "'").replace("′", "'")
    n = n.replace("″", '"').replace("”", '"').replace("“", '"').replace("''", '"').replace("º", "°")
    pares = []
    gms = re.findall(r"(\d{2})\s*°\s*(\d{1,2}(?:[.,]\d+)?)\s*'?\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*\"?)?", n)
    if len(gms) >= 2:
        val = [int(g) + float(m.replace(",", ".")) / 60 + float((sg or "0").replace(",", ".")) / 3600 for g, m, sg in gms]
        pares.append((val[0], val[1]))
    dec = re.findall(r"(?<![\d.,])-?\s?(\d{2})\s*[.,]\s?(\d{3,})", n)
    if len(dec) >= 2:
        val = [float(f"{a}.{b}") for a, b in dec]
        pares += list(zip(val, val[1:]))
    if not pares:
        junto = re.findall(r"(?<![\d.,])-?\s?(\d{2})\s*[.,]?\s?(\d{4,})", n)
        if len(junto) >= 2:
            pares = [(float(f"{junto[0][0]}.{junto[0][1]}"), float(f"{junto[1][0]}.{junto[1][1]}"))]
    for a, b in pares:
        if 56 <= a <= 64 and 33 <= b <= 42:
            a, b = b, a
        if 33 <= a <= 42 and 56 <= b <= 64:
            return round(-a, 6), round(-b, 6)
    return None


def en_zona(lat, lon):
    return -38.6 <= lat <= -35.4 and -61.9 <= lon <= -57.9  # hasta el límite oeste de Bolívar y Lamadrid


def detectar_cpr(*textos):
    for t in textos:
        n = norm(t or "")
        for c, rx in _CPR_RE.items():
            if re.search(rf"(?:C\.?\s?P\.?\s?R\.?|(?:COMANDO|PATRULLA)S?\s+(?:DE\s+)?(?:PREVENCION\s+)?RURAL)[\s.\-]*(?:DE\s+)?{rx}\b", n):
                return c
    return None


# (nombre, sigla del mapa, cómo se reconoce, clase). Clase: False es delito, True es infracción, None es otra intervención
_D, _C, _O = False, True, None
# Robo calificado: lo dice la carátula, el extracto o la modalidad (arts. 165 a 167 del Código Penal). No cuenta una captura, un hallazgo o un pedido de secuestro por un robo ajeno
_LIB = r"PRIV\w*\.?\s+(?:ILEG\w*\.?\s+)?(?:(?:DE|LA|A|SU)\s+){0,3}LIBERTAD"
# el relato dice que faltaba o estaba vencido un papel del vehículo o del conductor
_PAPEL = r"(?:\bV\.?\s?T\.?\s?V\b\.?|(?:VERIFICACION|REVISION)\s+TECNICA|LICENCIA\s+(?:NACIONAL\s+|HABILITANTE\s+)?(?:DE\s+|PARA\s+)CONDUCIR|CEDULA\s+(?:VERDE|AZUL|DE\s+IDENTIFICACION)|SEGURO\s+(?:OBLIGATORIO|AUTOMOTOR|VIGENTE|DEL\s+VEHICULO))"
_PAPELES_T = r"(?:\bSIN\b|\bCAREC\w*|\bFALTA\b|\bFALTANTE|\bNO\s+(?:POSE\w*|TEN\w*|TIEN\w*|EXHIB\w*|PRESENT\w*|CONTA\w*|CUENT\w*|PORTA\w*|ACREDIT\w*))[^.;\n]{0,70}" + _PAPEL + "|" + _PAPEL + r"[^.;\n]{0,50}\bVENCID|\bVENCID\w*[^.;\n]{0,40}" + _PAPEL
_PENAL_T = r"\bC\.?\s?P\b(?!\.?\s?R)|CODIGO\s+PENAL|\bFALSIFIC|\bADULTER|\bDELITO"
_ROBO_C = (r"^(?![\s\S]*(?:CAPTURA|COMPARENDO|PEDIDO|HALLAZGO|REQUISITORIA)[^\n]{0,90}\bROBO)[\s\S]*?(?:\bROBO\b(?:(?!\bHURTO|\bDANO|AMENAZA|ENCUBRIM|ABIGEAT)[^\n]){0,90}?(?:\bCALIFICADO|(?<=ROBO )CAL(?:IF)?\.|\bAGRAVADO|\bAGRAV\.|"
           r"(?:CON|USO\s+(?:DE|INDEBIDO\s+DE)|MEDIANTE|EMPLEO\s+DE|USANDO|PORTANDO)\s+(?:EL\s+|UN\s+|UNA\s+|USO\s+DE\s+){0,3}ARMAS?\b|MANO\s+ARMADA|EN\s+BANDA\b|DESPOBLADO|\bLESION|\bESCALAMIENTO|\bEFRACCION|\bHOMICIDIO|\bMUERTE|\b16[567]\b(?!\s*(?:TER|QUATER|QUINQUIES))|" + _LIB + r")|"
           r"(?:" + _LIB + r"|\bLESIONES)[^\n]{0,60}\bROBO\b|\bASALTO\s+(?:A|EN|CON)\b)")

_TIPOS = [
    ("Homicidio", "HO", r"HOMICIDIO|FEMICIDIO", _D),
    ("Estupefacientes", "ES", r"23\.?737|ESTUPEFAC|CANNABIS|MARIHUANA|COCAINA|NARCO", _D),
    ("Abigeato", "AB", r"ABIGEATO|CUATRER|167\s*(?:TER|QUATER)|FAENA", _D),
    ("Caza o pesca ilegal", "CA", r"\bCAZA|CAZADOR|GALGUER|FURTIV|PESCA\b|FAUNA|\b22\.?421\b|\b11\.?477\b|\b3\.?237\s*/\s*(?:19)?95|ART[^\n]{0,30}\b2(?:6[4-9]|7[0-4])\b[^\n]{0,60}10\.?081", _C),
    ("Robo calificado", "RC", _ROBO_C, _D),
    ("Abuso sexual", "AS", r"ABUSO\s+SEXUAL", _D),
    ("Violencia de género o familiar", "VG", r"(?<!ROBO CON )(?<!ROBO CON LA )VIOLENCIA|12\.?569|26\.?485", _D),
    ("Armas", "AR", r"189\s*BIS|ARMAS?\s+DE\s+FUEGO|(?:TENENCIA|PORTACION)[^.]{0,25}ARMA", _D),
    ("Robo", "RO", r"\bROBO", _D),
    ("Hurto", "HU", r"\bHURTO", _D),
    ("Estafa", "EF", r"ESTAFA|DEFRAUD", _D),
    ("Usurpación", "US", r"USURPACION|TURBACION", _D),
    ("Incendio", "IN", r"INCENDIO|ESTRAGO|QUEMA", _D),
    ("Lesiones", "LE", r"LESION", _D),
    ("Amenazas", "AM", r"AMENAZA", _D),
    ("Ingreso a campo (delito)", "IR", r"\b150\s*BIS|VANDALISMO\s+RURAL|INTRUSION\s+RURAL", _D),
    ("Daño", "DA", r"\bDANOS?\b|\b184\s*BIS", _D),
    ("Encubrimiento", "EN", r"ENCUBRIMIENTO", _D),
    ("Desobediencia o resistencia", "DE", r"DESOBEDIENCIA|RESISTENCIA|ATENTADO|COMPARENDO", _D),
    ("Maltrato animal", "MT", r"MALTRATO|MALOS\s+TRATOS|14\.?346", _D),
    ("Suicidio o intento", "ST", r"SUICID", _O),
    ("Averiguación de ilícito", "AI", r"AV\w*\.?\s+(?:DE\s+)?ILI?CI?TO", _D),
    ("Averiguación de paradero", "AP", r"PARADERO|EXTRAVIO\s+DE\s+PERSONA", _O),
    ("Averiguación de causales de muerte", "MU", r"CAUSAL(?:ES)?\s+DE\s+MUERTE|OBITO|HALLAZGO\s+DE\s+CADAVER", _O),
    ("Hallazgo", "HA", r"HALLAZGO", _O),
    ("Animales sueltos", "SU", r"ANIMALES?\s+(?:SUELTO|EN\s+(?:LA\s+)?(?:PERMANENCIA|VIA))", _C),
    ("Ingreso a campo sin permiso", "IC", r"ARTI?C?U?L?O?\.?\s*(?:N\s*[.°º]*\s*)?61\b", _C),
    ("Contravención Ley 8031", "CO", r"8\.?031", _C),
    ("Guías y marcas", "GU", r"10\.?891|GUIAS?\s+(?:UNICA|DE\s+(?:TRASLADO|CAMPANA|HACIENDA|TRANSITO))|(?:SIN|CARE\w+|FALTA\w*|NO\s+POSEE\w*)\s[^.\n]{0,30}\bGUIAS?\b|INF\w*\.?[^.\n]{0,20}(?:MARCAS?\s+Y\s+SENAL|\bGUIAS?\b)", _C),
    ("Cereales y granos", "CE", r"CEREAL|CARTA\s+DE\s+PORTE|\bGRANOS?\b", _C),
    ("Infracción de agroquímicos", "AQ", r"10\.?699|\b499\s*/\s*(?:19)?91\b|\bRES\w*\W[^\n\d]{0,20}\b46\s*/\s*(?:20)?16\b|\b27\.?279\b|AGROQUIMIC|FITOSANIT|PLAGUICID|PULVERIZADOR", _C),
    ("Chatarrería y metales", "MC", r"\b13\.?564\b|\b1\.?018\s*/\s*(?:20)?07\b|METALES\s+(?:NO\s+)?FERROS|CHATARR|(?:COMPRA\s*-?\s*(?:Y\s+)?VENTA|COMPRAVENTA)\s+DE\s+METAL", _C),
    ("Faltas agrarias", "FA", r"8\.?785|FALTAS?\s+AGRARIA", _C),
    ("Código Rural", "CR", r"10\.?081|CODIGO\s+RURAL", _C),
    ("Infracción SENASA", "SE", r"SENASA|723\s*/\s*(?:20)?25|806\s*[/\-]\s*(?:20)?25|503\s*/\s*(?:20)?22|134\s*/\s*(?:20)?[12]\d|LAVADO|TRANSITO\s+DE\s+(?:HACIENDA|ANIMALES)", _C),
    ("Siniestro vial", "SV", r"ACCIDENTE|SINIESTRO|COLISION|VUELCO|DESPISTE", _O),
    ("Infracción de tránsito", "TR", r"24\.?449|13\.?927|\b532\s*/\s*(?:20)?09\b|\bV\.?\s?T\.?\s?V\b|(?:VERIFICACION|REVISION)\s+TECNICA|TRANSITO|ART\w*\.?\s*(?:40|48|77)\s*INC", _C),
    ("Contravención municipal", "CM", r"ORDENANZA|CODIGO\s+(?:DE\s+FALTAS\s+|CONTRAVENCIONAL\s+)?MUNICIPAL|FALTAS?\s+MUNICIPAL|INF\w*\.?\s+MUNICIPAL", _C),
    ("Infracción de alimentos", "AL", r"CODIGO\s+ALIMENT|\bC\s?\.\s?A\s?\.?\s?A\b|\bCAA\b(?!\s*\d)|\b18\.?284\b|\b2\.?126\s*/\s*(?:19)?71|LEY[^\n]{0,12}\b11\.?123\b|MANIPULA\w*\s+(?:DE\s+)?ALIMENT|BROMATOLOG", _C),
    ("Otros", "OT", r"(?!)", _O),
]
TIPOS = [t[:3] for t in _TIPOS]
CONTRAVENCIONES = [t[0] for t in _TIPOS if t[3]]
OTRAS = [t[0] for t in _TIPOS if t[3] is None]

# Partes graves: avisan con sonido fuerte. (clave, nombre, en la calificación, el extracto o la modalidad, en el relato)
# _NOVE corta cuando el que choca es otro: "personal en móvil 29802 observa que un camión volcó" no es un accidente del móvil
_NOVE = r"(?:(?!OBSERV|CONSTAT|ENTREVIST|CONCURR|CONSTITU|ARRIB|ACUD|HALLA|INTERCEPT|VISUALI|AVIST|ADVIERT|ADVIRT|DIVIS|TRASLAD|DIRIG|INFORMA|MANIFIEST|CAMION|(?<!SU )(?:AUTOMOVIL|\bAUTO\b|MOTO|VEHICULO|RODADO)|MASCULIN|FEMENIN|VICTIMA|IMPUTAD|DENUNCIANTE|CONDUCTOR|CIUDADAN)[^.;\n])"
_MOV = r"(?:MOVIL(?:ES)?(?:\s+(?:POLICIAL(?:ES)?|OFICIAL|IDENTIFICABLE|NO\s+IDENTIFICABLE|DE\s+ESTE|DE\s+ESTA|DE\s+LA\s+DEPENDENCIA|(?:R\.?\s?O\.?|N\W|ORDEN|NRO)?[^\w\n]{0,4}\d{2}\.?\d{3}))|PATRULLERO|VEHICULO\s+(?:POLICIAL|OFICIAL)|\bR\.?\s?O\.?\W{0,6}\d{2}\.?\d{3})"
_POL = r"(?:PERSONAL\s+POLICIAL|PERSONAL\s+DE\s+EST[EA]\s+(?:ELEMENTO|DEPENDENCIA|C\.?P\.?R)|EFECTIVOS?\s+POLICIAL(?:ES)?|\bNUMERARI[OA]S?\b|\b(?:EL|LA|LOS|UN|UNA|AL)\s+(?:EFECTIVOS?|POLICIAS?|OFICIAL(?:ES)?|SARGENTO|TENIENTE|SUBTENIENTE|CAPITAN|SUBCOMISARI[OA]|COMISARI[OA])\b)"
_CHOC = r"(?:COLISION(?:A|AN|O|ARON|ANDO|AR)\b|CHOC(?:A|O|AN|ARON|ANDO|AR)\b|IMPACT(?:A|O|AN|ARON|ANDO|AR)\b|VUELCA|VOLC(?:O|ANDO|AR)\b|DESPIST(?:A|O|ANDO|AR)\b|EMBIST\w+|EMBEST\w+|PROTAGONI\w+|(?:SUFR|TUV|PARTICIP)\w+\s+(?:DE\s+|EN\s+)?(?:UN|EL)?\s*(?:ACCIDENTE|SINIESTRO|VUELCO|DESPISTE|COLISION)|PERD(?:IO|IENDO|ER)\s+EL\s+(?:CONTROL|DOMINIO)|PIERDE\s+EL\s+(?:CONTROL|DOMINIO))"
_HER = r"(?:LESION|HERID|CONTUS|POLITRAUM|FRACTUR|TRAUMATISM|QUEMADUR|EXCORIACI|ESCORIACI|IMPACTO\s+DE\s+(?:BALA|ARMA))"
_GRAVES = [
    ("robo", "Robo calificado", r"ROBO[^.\n]{0,50}(?:CALIFICAD|AGRAVAD|ARMA|POBLADO|BANDA|ESCALAMIENTO|EFRACCION)|\bASALTO\b|ART\w*\W{0,4}16[67](?!\s*(?:TER|QUATER|BIS))\b[^\n]{0,30}(?:C\.?\s?P|CODIGO\s+PENAL)", r"(?:A\s+PUNTA\s+DE|ESGRIM\w+|APUNT(?:A|AN|O|ARON|ANDO)\w*|(?:AMENAZ|INTIMID|ABORD|REDUC|REDUJ)\w+[^.;\n]{0,50}\bCON)\s+[^.;\n]{0,30}(?:ARMA|PISTOLA|REVOLVER|ESCOPETA|CARABINA|CUCHILL)"),
    ("libertad", "Privación de la libertad", r"PRIVACION\s+(?:ILEGITIMA\s+|ILEGAL\s+)?DE\s+(?:LA\s+|SU\s+)?LIBERTAD|SECUESTRO\s+(?:EXTORSIVO|DE\s+PERSONA)", r"PRIVACION\s+ILEG\w+\s+DE\s+(?:LA\s+|SU\s+)?LIBERTAD|SECUESTRO\s+EXTORSIVO|\bMANIAT\w+|\bREHEN(?:ES)?\b|(?:ATA(?:N|DO|DA|DOS|RON)|ENCERR\w+)[^.;\n]{0,30}DE\s+(?:PIES|MANOS)"),
    ("movil", "Móvil policial en un accidente", r"(?:ACCIDENTE|SINIESTRO|COLISION|CHOQUE|VUELCO|DESPISTE)[^\n]{0,60}(?:\bMOVIL|PATRULLERO|VEHICULO\s+(?:POLICIAL|OFICIAL))|(?:\bMOVIL|PATRULLERO)[^\n]{0,60}(?:ACCIDENT|SINIESTR|COLISION|CHOQUE|VUELCO|DESPISTE)", _MOV + _NOVE + r"{0,110}" + _CHOC + r"|(?:COLISION|CHOC|IMPACT|EMBIST|EMBEST)\w*[^.;\n]{0,45}\b(?:CON|CONTRA|AL?|DEL?|POR)\s+(?:EL\s+|UN\s+|DICHO\s+|LA\s+PARTE\s+\w+\s+DEL\s+)?" + _MOV + r"|DANOS\s+[^.;\n]{0,30}(?:EN\s+EL|AL)\s+" + _MOV),
    ("herido", "Personal policial herido", _HER + r"\w*[^\n]{0,30}(?:POLICIAL|EFECTIVO|NUMERARI)|(?:POLICIA(?:L|S)?|EFECTIVO|NUMERARI[OA])\s+(?:HERID|LESIONAD|FALLECID|BALEAD)", _POL + _NOVE + r"{0,80}(?:RESULT|SUFR|PRESENT|RECIB|PADEC)\w*\s+(?:(?!NO\b|SIN\b)[^.;\n]){0,40}" + _HER + r"|" + _HER + r"(?:AN|ARON|O|A|ANDO|IENDO|E|AD[OA]S?|OS?|AS?)?\s+(?:DE\s+)?(?:AL?|DEL)\s+(?:PERSONAL\s+POLICIAL|EFECTIVOS?\s+POLICIAL|NUMERARI|OFICIAL|SARGENTO|POLICIA\b)|(?:EFECTIVO|POLICIA|NUMERARI[OA]|OFICIAL)\s+(?:HERID[OA]|LESIONAD[OA])"),
    ("denunciado", "Personal policial denunciado", r"ABUSO\s+DE\s+AUTORIDAD|APREMIOS|VEJACION|SEVERIDADES|INCUMPLIMIENTO\s+(?:DE\s+)?(?:LOS\s+)?DEBERES|MAL\s+DESEMPENO|\bA\.?G\.?A\.?I\b|ASUNTOS\s+INTERNOS", r"\bA\.?G\.?A\.?I\.?\b|ASUNTOS\s+INTERNOS|APREMIOS\s+ILEGALES|ABUSO\s+DE\s+AUTORIDAD|DENUNCI\w+\s+(?:PENAL\w*\s+)?(?:CONTRA|EN\s+CONTRA\s+DEL?|A\s+UN[OA]?)\s+(?:EL\s+|LA\s+|UN\s+|UNA\s+|AL\s+)?(?:PERSONAL\s+POLICIAL|EFECTIVOS?\b|NUMERARI|POLICIAS?\b|OFICIAL|SARGENTO)|(?:IMPUTAD[OA]|DENUNCIAD[OA]|SINDICAD[OA]|ACUSAD[OA]|DEMORAD[OA]|APREHENDID[OA])\s+(?:(?!POR\b)[^.;\n]){0,45}(?:EFECTIVO\s+POLICIAL|(?:EMPLEAD[OA]|FUNCIONARI[OA])\s+POLICIAL|NUMERARI[OA]|POLICIA\s+EN\s+ACTIVIDAD)"),
    ("accidente", "Personal policial en un accidente", r"(?:ACCIDENTE|SINIESTRO|COLISION|CHOQUE|VUELCO|DESPISTE)[^\n]{0,60}(?:PERSONAL\s+POLICIAL|EFECTIVO|NUMERARI|IN\s+ITINERE)", _POL + _NOVE + r"{0,110}" + _CHOC + r"|IN\s+ITINERE|(?:ACCIDENTE|SINIESTRO|VUELCO|COLISION)[^.;\n]{0,40}(?:PROTAGONIZAD[OA]\s+POR|SUFRID[OA]\s+POR)\s+(?:EL\s+|LA\s+|UN\s+|UNA\s+)?(?:PERSONAL\s+POLICIAL|EFECTIVO|NUMERARI|OFICIAL|SARGENTO)"),
]
# en el relato de un robo, aunque la carátula diga solo "robo": lastimaron a alguien
_ROBO_L = r"(?:PROPIN|PROVOC|CAUS|OCASION)\w*\s+[^.;\n]{0,40}?(?:LESION|HERIDAS?\b|GOLPES?\b|TRAUMAT)|(?<!NO )(?<!SIN )\bGOLPE(?:A|AN|ARON|ANDO|ADO|ADA|ADOS)\w*\s+(?:(?:BRUTAL|SALVAJE|FISICA)MENTE\s+)?(?:A|AL|EN\s+(?:LA\s+CABEZA|EL\s+ROSTRO|LA\s+CARA))\b"
_POLICIA = r"\bPOLICIA|\bPOLICIAL|NUMERARI"


def graves(d, personas=()):
    """Por qué un parte es grave: lista de claves de _GRAVES, vacía si no lo es."""
    cab, rel = norm("\n".join(d.get(k) or "" for k in ("calificacion", "extracto", "modalidad"))), norm(d.get("sintesis") or "")
    r = [k for k, _, a, b in _GRAVES if re.search(a, cab) or re.search(b, rel)]
    if d.get("tipo") == "Robo calificado" and "robo" not in r:
        r.insert(0, "robo")
    if "robo" in r and not ((d.get("tipo") or "").startswith("Robo") or re.search(r"ROBO|ASALTO", cab)):
        r.remove("robo")
    pol = [p for p in personas if re.search(_POLICIA, norm(p.get("ocupacion") or "")) and not re.search(r"RETIRAD|JUBILAD|\bEX\b", norm(p.get("ocupacion") or ""))]
    if pol and d.get("tipo") == "Siniestro vial" and "accidente" not in r:
        r.append("accidente")
    if any(p.get("rol") == "Imputado" for p in pol) and "denunciado" not in r:
        r.append("denunciado")
    return r



def clasificar(*textos):
    todo = norm(" ".join(t or "" for t in textos))
    regla = {t[0]: t[2] for t in _TIPOS}
    if re.search(regla["Animales sueltos"], todo):
        return "Animales sueltos"
    if "8031" in todo.replace(".", "") and not re.search(regla["Ingreso a campo (delito)"], todo) and re.search(regla["Ingreso a campo sin permiso"], todo) and not re.search(regla["Maltrato animal"], todo):
        return "Ingreso a campo sin permiso"
    for t in textos:
        n = norm(t or "")
        for nombre, _, rx, _ in _TIPOS:
            if nombre != "Ingreso a campo sin permiso" and re.search(rx, n):
                return nombre
    return "Otros"


_ROMANOS = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX"]


def cuartel_romano(s):
    """'II (02)', '01' o 'cuartel 5' quedan en números romanos, para poder contarlos juntos."""
    n = norm(s)
    m = re.search(r"\b([IVX]+)\b", n) or re.search(r"\b(\d{1,2})\b", n)
    if not m:
        return ""
    return _ROMANOS[int(m[1])] if m[1].isdigit() and int(m[1]) < len(_ROMANOS) else m[1]


def _titulo(s):
    s = _limpiar(s)
    if not s:
        return ""
    s = s.lower() if s.isupper() else s
    return " ".join(w if w in ("de", "del", "la", "las", "los", "y") and i else w[:1].upper() + w[1:]
                    for i, w in enumerate(s.split()))


def _persona_libre(rol, texto):
    """Persona escrita de corrido: 'PEREZ JUAN, argentino, 45 años, DNI 12.345.678...'"""
    t = _limpiar(texto)
    if len(t) < 5:
        return None
    n = norm(t)
    p = {"rol": rol}
    m = re.search(r"D\.?\s?N\.?\s?I\.?\D{0,8}(\d{1,2}\.?\d{3}\.?\d{3})", n)
    if m:
        p["dni"] = m[1].replace(".", "")
    m = re.search(r"\(?(\d{1,2})\)?\s*ANOS|\((\d{1,2})\)", n)
    if m:
        p["edad"] = m[1] or m[2]
    m = re.search(r"(?:DOMICILI\w*|\bDD[OA]\b\.?|\bDOMIC\.)\s*(?:REAL\s*)?(?:EN\b|:)?\s*([^,;\n]+)", n)
    if m:
        p["domicilio"] = _limpiar(t[m.start(1):m.end(1)])
    m = re.match(r"[^,;(\d\n]+", t)
    nombre = re.split(r"(?i)\bD\.?N\.?I", m[0])[0] if m else ""
    p["nombre"] = _limpiar(nombre)
    return p if 4 < len(p["nombre"]) < 80 else None


_NO_NOMBRE = re.compile(r"\b(?:DATOS|NOMBRES?|APELLIDOS?|NACIONALIDAD|EDAD|DOMICILIO|LOCALIDAD|PARTIDO|OCUPACION|DOCUMENTO|IMPUTAD\w*|VICTIMAS?|DENUNCIANTES?|INFRACTOR\w*|TESTIGOS?|CAUSANTES?|IGNORAD\w*|DESCONOC\w*|NO|SIN|SE|HECHO|ARGENTIN\w*|PERSONAS?|OTROS?|CPR|LEY|ART\w*)\b")
_ANTES_NOMBRE = re.compile(r"^.*\b(?:CIUDADAN[OA]S?|SR|SRA|SENOR|SENORA|MASCULINO|FEMENINO|QUIEN|CONDUCTOR\w*|CHOFER|IDENTIFICAD\w*|LLAMARSE|POR|CON|QUE|SER|AL?|EL|LLAMAD[OA]|JOVEN|MENOR|MAYOR|INFRACTOR\w*|IMPUTAD[OA]|DENUNCIANTE|PRODUCTOR|PROPIETARI[OA]|TITULAR|ENCARGAD[OA]|APREHENDID[OA])\b[\s.,:]*", re.S)


def es_nombre(s):
    """Dos a seis palabras, solo letras, y ninguna que sea un título del formulario."""
    w = re.findall(r"[A-Z']+", norm(s))
    return 2 <= len(w) <= 6 and sum(len(x) > 2 for x in w) >= 2 and not re.search(r"[^A-Z' .,\-]", norm(s).strip()) and not _NO_NOMBRE.search(norm(s))


def con_rotulo(texto):
    """El nombre pegado al título ('Datos de imputados: PEREZ JUAN - Nacionalidad: ...') o sin dos puntos ('1-Nombre del infractor PEREZ JUAN') queda como 'Nombre: PEREZ JUAN'."""
    n, r, pos = norm(texto), [], 0
    for m in re.finditer(r"^[\s\d.\-)*•]*(NOMBRES?(?:\s+Y\s+APELLIDOS?)?\s+(?:DEL?|DE\s+LA)\s+(?:%s)[A-Z]*\s*[:.]?)?[ \t:.\-]*([A-Z][A-Z' .,]{4,60}?)[\s.,;\-–—]*(?=(?:NACIONALIDAD|(?:C\.?U\.?I\.?[TL]\.?\s*/\s*)?D\.?\s?N\.?\s?I|C\.?U\.?I\.?[TL]|EDAD|FECHA\s+DE\s+NAC|F(?:EC)?\.?\s?NAC)[^:\n]{0,25}:)" % _ROLES, n, re.M):
        if es_nombre(m[2]):
            r += [texto[pos:m.start()], "\nNombre: ", texto[m.start(2):m.end(2)], "\n"]
            pos = m.end()
    return "".join(r) + texto[pos:]


def nombre_por_dni(texto, dni):
    """Si el formulario trae el DNI y no el nombre, el relato suele decirlo: 'ciudadano PEREZ JUAN DNI: 12.345.678'."""
    if not re.fullmatch(r"\d{7,8}", dni or ""):
        return ""
    n = norm(texto)
    for m in re.finditer(r"(?<!\d)" + dni[:-6] + r"\.?\s?" + dni[-6:-3] + r"\.?\s?" + dni[-3:] + r"(?!\d)", n):
        a = re.search(r"([A-Z][A-Z' ,]{4,90}?)[\s,.\-(]*(?:\(?\d{1,2}\)?\s*(?:ANOS)?)?[\s,.\-)]*(?:D\.?\s?N\.?\s?I\.?|DOCUMENTO)[\s:.]*(?:N(?:RO|UMERO)?[\s:.°º]*)?$", n[max(0, m.start() - 130):m.start()])
        if not a:
            continue
        ini = m.start() - len(n[max(0, m.start() - 130):m.start()]) + a.start(1)
        s = texto[ini:ini + len(a[1])]
        corte = _ANTES_NOMBRE.match(norm(s))
        s = _limpiar(s[corte.end():] if corte else s)
        may = re.search(r"(?:[A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ']+[ ,]+)+[A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ']+$", s)
        if may and not es_nombre(s) or may and len(may[0]) < len(s):
            s = may[0]
        if es_nombre(s):
            return s
    return ""


def leer_personas(titulo, texto):
    texto = con_rotulo(texto)
    rol = next((r for r, rx in _ROL if re.search(rx, titulo)), "Otro")
    personas, actual = [], None
    for campo, v in _campos(texto, _PERSONA):
        v = _limpiar(v.split("\n")[0])
        if campo[0] == "_":
            continue
        if campo == "nombre" and (actual is None or "nombre" in actual):
            actual = {"rol": rol}
            personas.append(actual)
        elif actual is None:
            actual = {"rol": rol}
            personas.append(actual)
        if campo == "dni":
            d = re.sub(r"\D", "", v)
            if len(d) == 11 and d[:2] in ("20", "23", "24", "27"):  # CUIT de una persona
                d = d[2:10].lstrip("0")
            v = d if 6 <= len(d) <= 9 else v
        elif campo == "edad":
            m = re.search(r"\d{1,3}", v)
            v = m[0] if m else ""
        elif campo == "nacimiento":
            v = leer_fecha(v)[0] or v
        if v and campo not in actual:
            actual[campo] = v
    personas = [p for p in personas if p.get("nombre") or p.get("dni")]
    if not personas:
        libre = None if _campos(texto, _PERSONA) and ":" in texto.strip()[:25] else _persona_libre(rol, texto)
        personas = [libre] if libre else []
    return personas


_TEL = re.compile(r"(?:TEL(?:EFONO|F)?S?|CEL(?:ULAR)?|ABONADO|CONTACTO)\b[\s.:°º]*(?:N(?:RO)?[.°º\s]*)?(?:\+?54\s?9?\s?)?(\(?0?\d{2,4}\)?[\s\-]*(?:15[\s\-]*)?\d[\d\s\-]{4,10}\d)|(?<![\d./\-])(\(?0?2\d{2,3}\)?[\s\-]{1,3}(?:15[\s\-]?)?\d{6,7})(?![\d/])")


def _tel(m):
    d = re.sub(r"\D", "", m[1] or m[2])
    return d.lstrip("0") if 8 <= len(d.lstrip("0")) <= 12 else ""


def buscar_telefonos(texto, personas):
    """Los partes suelen poner el teléfono en el relato, pegado al nombre o al DNI de la persona."""
    n = norm(texto)
    hallados = [(m.start(), _tel(m)) for m in _TEL.finditer(n)]
    hallados = [h for h in hallados if h[1]]
    if not hallados:
        return
    anclas = []
    for i, p in enumerate(personas):
        dni = p.get("dni") or ""
        if re.fullmatch(r"\d{7,8}", dni):
            rx = dni[:-6] + r"\.?\s?" + dni[-6:-3] + r"\.?\s?" + dni[-3:]
            anclas += [(m.start(), i) for m in re.finditer(rx, n)]
        palabras = [w for w in re.findall(r"[A-Z]{3,}", norm(p.get("nombre") or ""))][:2]
        if len(palabras) == 2:
            a, b = map(re.escape, palabras)
            anclas += [(m.start(), i) for m in re.finditer(rf"\b(?:{a}\W+(?:\w+\W+)?{b}|{b}\W+(?:\w+\W+)?{a})\b", n)]
    for pos, tel in hallados:
        cerca = [((pos - a) if a <= pos else (a - pos) * 2, i) for a, i in anclas if -60 <= pos - a <= 160]
        if cerca:
            p = personas[min(cerca)[1]]
            p.setdefault("telefono", tel)
    victimas = [p for p in personas if p["rol"] in ("Víctima", "Denunciante")]
    if len(victimas) == 1 and len({t for _, t in hallados}) == 1 and not any(p.get("telefono") for p in personas):
        victimas[0]["telefono"] = hallados[0][1]


_LISTA = re.compile(r"^[^A-Z0-9_]*(?:\d{1,4}|UNA?|UNO|DOS|TRES|CUATRO|CINCO|SEIS|VARI[OA]S)\b")
_RELATA = re.compile(r"\b(?:QUE|SE|FUE|FUERON|QUIEN|REFIERE|MANIFIESTA|DENUNCIA|CONSTATA|HS|HORAS)\b")


def es_lista(x):
    """Un renglón largo de elementos sigue siendo la lista y no el relato: empieza con una cantidad y no cuenta nada."""
    x = norm(x)
    return bool(_LISTA.match(x)) and not _RELATA.search(x)


def es_orden(n):
    """Una orden de servicio también trae IPP, fiscalía y relato: se la reconoce por los títulos que un parte nunca tiene."""
    return len({re.sub(r"\s+", " ", x) for x in re.findall(r"TIEMPO\s+DE\s+EJECUCION|AMBITO\s+JURISDICCIONAL|PERSONAL\s+Y\s+MEDIOS\s+(?:AFECTADOS|SOLICITADOS)|INSTRUCCIONES\s+DE\s+COORDINACION|DISPOSICION\s+OPERATIVA|JEFE\s+DEL\s+SERVICIO|SUPERVISOR(?:ES)?\s+DEL?\s+(?:SERVICIO|OPERATIVO)|AMBITO\s+DE\s+RESPONSABILIDAD|PRESENTE\s+ORDEN\s+DE\s+SERV", n)}) >= 3


def leer_parte(texto, encabezado="", nombre_archivo="", asunto="", cpr_remitente=None):
    """Devuelve dict con los datos, las personas y los avisos para revisar."""
    texto = re.sub(r"(?i)(?:principio|final) del formulario", "", texto)
    texto = re.sub(r"(?im)^(\W*(?:nombres? y apellidos?|apellidos? y nombres?)(?:\s*/\s*raz[oó]n social)?)[ \t]+(?=[^:\n]+$)", r"\1: ", texto)
    texto = re.sub(r"(?im)^(\W*ocupaci[oó]n)[ \t]+(?=[^:\n]+$)", r"\1: ", texto)
    texto = re.sub(r"(?im)^(\W*domicilio[^\n]*?)[ \t]*\n\W*altura\s*:\s*(\d{1,5})\W*$", r"\1 \2", texto)
    texto = re.sub(r"\n\s*\n+", "\n", texto).strip()
    d = {k: [] for k in _GENERAL}
    libres = {k: "" for k in ("sustraidos", "secuestrados", "sintesis", "personal", "confeccion", "firma")}
    personas, avisos, sueltos = [], [], []
    for tipo, titulo, cont in _secciones(texto):
        if tipo in ("general", "persona"):
            et = dict(_GENERAL)
            if tipo == "persona":
                personas += leer_personas(titulo, cont)
                for k in ("localidad", "partido", "lugar", "ocurrido", "hora"):
                    et.pop(k)
            for campo, v in _campos(cont, et):
                d[campo].append(v)
        elif tipo in ("ampliacion", "controlados"):
            sueltos.append(f"{titulo.capitalize()}: {cont.strip(' :.-' + chr(10))}")
        else:
            v = re.sub(r"[ \t]*\n\s*", "\n", cont).strip(" \n:.-")
            if tipo in ("sustraidos", "secuestrados"):
                # lo que sigue puede traer otras etiquetas generales
                for campo, x in _campos(cont, {k: _GENERAL[k] for k in ("calificacion", "modalidad", "coordenadas")}):
                    d[campo].append(x)
                largas = [x for x in v.split("\n") if len(x) > 220 and not es_lista(x)]
                if largas:  # Juárez pone la síntesis sin título, pegada a los elementos
                    libres["sintesis"] = (libres["sintesis"] + "\n" + "\n".join(largas)).strip()
                    v = "\n".join(x for x in v.split("\n") if x not in largas)
                v = "\n".join(x for x in map(_limpiar, v.split("\n")) if x and not re.match(r"(?i)geolocali|imputados?\s*\(", x))
            libres[tipo] = (libres[tipo] + "\n" + v).strip()

    def g(campo):
        return next((x for x in map(_limpiar, d[campo]) if x), "")

    for p in personas:
        if not p.get("nombre") and (x := nombre_por_dni(texto, p.get("dni"))):
            p["nombre"] = x
    buscar_telefonos(texto, personas)
    if not libres["sintesis"]:
        largos = [p for p in texto.split("\n") if len(p) > 250]
        if largos:
            libres["sintesis"] = max(largos, key=len).strip()
            avisos.append("La síntesis no tenía título: se tomó el párrafo más largo")

    libres["sintesis"] = "\n\n".join(x for x in [libres["sintesis"], *sueltos] if x)

    n = norm(texto)
    # número de parte
    nro = anio = None
    fuentes = [g("nro_pu"), g("nro_asignado")]
    m = re.search(r"(?:P\.?\s?U\.?|PARTE\s+URGENTE)[^\d\n]{0,12}(\d{1,7}\s*[/\-]\s*\d{2,4})", n)
    if m:
        fuentes.append(m[1])
    numeros, dos = [], [None, None]  # dos: el del encabezado y el asignado por la dependencia
    for i, f in enumerate(fuentes):
        m = re.search(r"(?<!\d)(\d{1,7})\s*(?:[/\-]\s*(\d{4}|\d{2}))?(?!\d)", f)
        if m:
            if i < 2:
                dos[i] = int(m[1])
            numeros.append((int(m[1]), int(m[2]) + (2000 if len(m[2]) == 2 else 0) if m[2] else None))
    super_ = bool(dos[1] and (dos[0] or 0) > 9999)  # el del encabezado lo pone la Superintendencia: el del CPR es el asignado
    if super_:
        numeros = [x for x in numeros if x[0] != dos[0]]
    if numeros:
        nro, anio = numeros[0]
        anio = anio or next((a for _, a in numeros if a), None)
        if len({x for x, _ in numeros}) > 1:
            avisos.append("El número de parte no coincide dentro del documento")
    else:
        avisos.append("Falta el número de parte")

    # fechas
    periodo = ""
    toco = re.sub(r"\b2\.0(\d\d)\b", r"20\1", " ".join(d["ocurrido"][:1]))
    fecha, fin = leer_fecha(toco)
    hora = leer_hora(norm(toco)[fin:]) if fecha else None
    hora = hora or leer_hora(" ".join(d["hora"][:1]) + (" hs" if d["hora"] else ""))
    if fecha and leer_fecha(toco[fin:])[0] not in (None, fecha):
        periodo = _limpiar(re.sub(r"\b2\.0(\d\d)\b", r"20\1", toco))
    tcon = re.sub(r"\b2\.0(\d\d)\b", r"20\1", " ".join(d["conocimiento"][:1]))
    cfecha, cfin = leer_fecha(tcon)
    chora = leer_hora(norm(tcon)[cfin:]) if cfecha else None
    if not fecha and cfecha:
        fecha, hora = cfecha, hora or chora
        avisos.append("Sin fecha del hecho: se usó la de toma de conocimiento")
    elif not fecha:
        avisos.append("Falta la fecha del hecho")
    if fecha and cfecha and (fecha, hora or "") > (cfecha, chora or "99"):
        avisos.append("La fecha del hecho es posterior a la toma de conocimiento")
    if fecha and fecha > date.today().isoformat():
        avisos.append("La fecha del hecho es futura")
    if fecha and anio and int(fecha[:4]) not in (anio, anio - 1):
        avisos.append("El año del hecho no coincide con el del parte")
    anio = anio or (int(fecha[:4]) if fecha else None)

    # ubicación
    leidas = [c for c in map(leer_coordenadas, d["coordenadas"]) if c]
    coord = leidas[0] if leidas else None
    if any(abs(a - coord[0]) + abs(b - coord[1]) > .05 for a, b in leidas[1:]):
        avisos.append("El parte trae dos ubicaciones distintas: se usó la primera")
    if not coord:
        coord = leer_coordenadas(" ".join(re.findall(r"(?i)(?:maps[^\s]*|coordenadas?[^\n]{0,80})", texto)))
    if not coord:
        avisos.append("Sin coordenadas: hay que ubicarlo en el mapa")
    elif not en_zona(*coord):
        avisos.append("Las coordenadas caen fuera de la zona: verificar")

    # dependencia
    cpr = detectar_cpr("\n".join(texto.split("\n")[:12]), g("dependencia"), encabezado, libres["firma"], texto)
    otro = None
    if not cpr:
        m = re.search(r"COMANDO\s+DE\s+PREVENCION\s+RURAL\s+([A-Z][A-Z ]+)", n)
        otro = m[1].strip().title() if m and not cpr_remitente else None
        cpr = cpr_remitente or detectar_cpr(asunto, nombre_archivo)
        avisos.append("El CPR no figura en el parte" + (": se dedujo del mail" if cpr else ""))
    elif cpr_remitente and cpr_remitente != cpr:
        avisos.append(f"El mail salió de CPR {cpr_remitente} pero el parte dice CPR {cpr}")

    calif = g("calificacion")
    if re.fullmatch(r"(?:DELITO |HECHO )?(?:PENAL|CONTRAVENCIONAL|CONTRAVENCION)", norm(calif)):  # dice de qué clase es, no qué se investiga: eso está en la carátula
        m = re.search(r"[“\"]([^”\"\n]{4,120})[”\"]", g("extracto"))
        calif = _limpiar(m[1]) if m else _limpiar(re.sub(r"(?i)^.*?\bCC?AR?\.?\s*(?=INF)", "", g("extracto"))) if re.search(r"(?i)\bINF\w*\W+ART", g("extracto")) else calif
    extracto = re.sub(r"(?i)^(?:C\.?P\.?R\.?[^:\n]{0,30}|C?CC?AR?)\s*:[.\s]*", "", g("extracto"))
    extracto = re.sub(r"(?i)^C\.?P\.?R\.?\s[^:\n“\"]{0,40}?\bCC?AR?\.?\s*(?=[“\"]|INF)", "", extracto)
    extracto = _limpiar(re.sub(r"(?i)\b(?:I?PP\W{0,3})?\d\d-\d\d-\d{5,6}-\d\d(?:/\d\d)?", "", extracto))
    tipo = clasificar(calif, extracto, g("modalidad"))
    if tipo == "Otros" and "SENASA" in norm(g("juzgado") + g("ministerio")):
        tipo = "Infracción SENASA"
    if tipo == "Otros" and re.search(_PAPELES_T, norm(libres["sintesis"])) and not re.search(_PENAL_T, norm(calif + "\n" + extracto)):  # citan una norma que no se reconoce, pero el relato dice que faltaban los papeles del vehículo
        tipo = "Infracción de tránsito"
    if tipo == "Robo" and not re.search(r"CAPTURA|COMPARENDO|PEDIDO|HALLAZGO|REQUISITORIA", norm(calif + "\n" + extracto)):  # la carátula dice solo robo, pero el relato cuenta un arma usada, una privación de la libertad o golpes
        rs = norm(libres["sintesis"] or "")
        if re.search(_ROBO_C, norm(" ".join(("ROBO", g("modalidad"))))) or any(re.search(x, rs) for x in (_GRAVES[0][3], _GRAVES[1][3], _ROBO_L)):
            tipo = "Robo calificado"
    if tipo == "Otros":
        avisos.append("No se pudo clasificar el tipo de hecho")
    m = re.search(r"\d{2}\s?-\s?\d{2}\s?-\s?\d{5,6}\s?-\s?\d{2}(?:\s?/\s?\d{2})?", texto)
    zn = norm(g("zona"))
    zona = "Suburbana" if re.search(r"(?:SUB|SEMI|PERI)\s*-?URB", zn) else "Rural" if "RURAL" in zn else "Urbana" if "URBAN" in zn else ""
    localidades = [x for x in map(_titulo, d["localidad"]) if x]
    partido = _titulo(g("partido"))
    cuartel = cuartel_romano(g("cuartel"))
    if not cuartel:
        mc = re.search(r"(?:CUARTEL|CTEL\.?)\s+(?:(?:NRO|N)\s*[.°º]*\s*)?([IVXL]+|\d{1,2})\b", n)
        cuartel = cuartel_romano(mc[1]) if mc else ""
    else:
        otros = {cuartel_romano(x) for x in re.findall(r"\b(?:CUARTEL|CTEL\.?)\s+(?:(?:NRO|N)\s*[.°º]*\s*)?([IVXL]+|\d{1,2})\b", norm(libres["sintesis"]))} - {""}
        if len(otros) == 1 and cuartel not in otros:
            avisos.append(f"El cuartel no coincide: {cuartel} en los datos y {otros.pop()} en el relato")
    lugar, localidad = g("lugar"), localidades[-1] if localidades else ""
    ciudades = {norm(x) for x in (partido, cpr or "", *CPRS)} | {"BENITO JUAREZ"}
    if norm(lugar) in ciudades and localidad and norm(localidad) not in ciudades:
        lugar, localidad = g("localidad") if len(d["localidad"]) < 2 else _limpiar(d["localidad"][-1]), _titulo(lugar)
    if norm(partido) == "BENITO JUAREZ":
        partido = "Benito Juárez"
    if norm(localidad) in ("BENITO JUAREZ", "BTO. JUAREZ"):
        localidad = "Benito Juárez"
    esclarecido = "Sí" if re.search(r"ESCLARECID", n) and not re.search(r"(?:NO|SIN|A)\s+(?:SER\s+)?ESCLARECID", n) else ""
    if not libres["sintesis"]:
        avisos.append("Falta la síntesis del hecho")

    # el mismo DNI tiene que figurar en los datos y en el relato
    ns, dnis = norm(libres["sintesis"]), {p.get("dni") for p in personas}
    for p in personas:
        apellido = re.search(r"[A-Z]{4,}", norm(p.get("nombre") or ""))
        if not apellido or not re.fullmatch(r"\d{7,8}", p.get("dni") or ""):
            continue
        otros = [m[1].replace(".", "") for m in re.finditer(rf"\b{apellido[0]}\b[^.;\n]{{0,60}}?D\.?\s?N\.?\s?I\.?\D{{0,8}}(\d{{1,2}}\.?\d{{3}}\.?\d{{3}})(?!\d)", ns)]
        if otros and p["dni"] not in otros and otros[0] not in dnis:
            avisos.append(f"El DNI de {p['nombre']} no coincide: {p['dni']} en los datos y {otros[0]} en el relato")

    una = lambda s: re.sub(r"\s+", " ", s).strip()
    r = {
        "cpr": cpr, "nro": nro, "anio": anio, "extracto": extracto, "tipo": tipo,
        "fecha": fecha, "hora": hora, "fecha_conocimiento": " ".join(x for x in (cfecha, chora) if x),
        "lugar": lugar, "localidad": localidad, "partido": partido,
        "cuartel": cuartel, "lat": coord[0] if coord else None, "lon": coord[1] if coord else None,
        "jurisdiccion": g("jurisdiccion"), "juzgado": g("juzgado") or g("ministerio"), "fiscalia": g("fiscalia"),
        "calificacion": calif, "ipp": re.sub(r"\s", "", m[0]) if m else "", "modalidad": g("modalidad"),
        "zona": zona, "periodo": periodo, "esclarecido": esclarecido, "sustraidos": libres["sustraidos"], "secuestrados": libres["secuestrados"],
        "sintesis": libres["sintesis"], "personal": una(libres["personal"]),
        "confeccion": una(libres["confeccion"]), "firma": una(libres["firma"]),
    }
    leidos = sum(bool(r[k]) for k in ("nro", "fecha", "calificacion", "sintesis", "lugar", "extracto", "ipp", "fiscalia"))
    parece = leidos >= 4 or (leidos >= 2 and bool(re.search(r"PARTE\s+URGENTE|P\.\s?U\.", n)))
    orden = es_orden(n)
    return {"datos": r, "personas": personas, "avisos": avisos, "es_parte": parece and not otro and not orden, "orden": orden, "nros": dos,
            "otro_cpr": otro if parece and not orden else None}



# ------------------------------------------------------------ planilla diaria de móviles y choferes (control A.V.L.)
_ESTADOS = [("radiado", r"RADIAD"), ("combustible", r"\bRAC\b|RACIONAM|COMBUSTIBLE"), ("mecanica", r"MECANIC|TALLER|REPARACI|ROTO\b|AVERIAD"),
            ("personal", r"FALTA\s+DE\s+(?:PERSONAL|CHOFER)|SIN\s+(?:PERSONAL|CHOFER)"), ("puesto", r"PUESTO|VIGILANCIA|CUSTODIA"),
            ("recorre", r"RECORRID"), ("gto", r"\bG\.?\s?T\.?\s?O\b"), ("sin_avl", r"NO\s+POSEE"), ("base", r"\bBASE\b")]
_MOVIL = re.compile(r"(?m)^[\W_]*(?:[RI]\.?\s?O\b\.?[ \t]*(?:N(?:RO)?\b)?[ \t.°ºª:]*(\d{2})[. ]?(\d{3})(?!\d)|DOM(?:INIO)?\b[ \t.:]*([A-Z]{2,3}[ ]?\d{3}[ ]?[A-Z]{0,2})\b)([^\n]*)$")
_LEGAJO = re.compile(r"LEG(?:AJO)?[ .,:]*(?:N(?:RO)?\b)?[ .,:°ºª]*(\d{3}\.?\d{3})(?!\d)")


def _choferes(t):
    """'OFICIAL (E.G) LEG. 900.001 FICTICIO UNO': grado antes del legajo, nombre después."""
    n, r = norm(t), []
    ms = list(_LEGAJO.finditer(n))
    pos = 0
    for i, m in enumerate(ms):
        grado = _limpiar(re.sub(r"\([^)]*\)", " ", t[pos:m.start()])).strip(" .,")
        fin = ms[i + 1].start() if i + 1 < len(ms) else len(t)
        resto = t[m.end():fin]
        corte = re.search(r"[/;]|\s-\s|\s+Y\s+", norm(resto)) if i + 1 < len(ms) else None
        nombre = resto[:corte.start()] if corte else resto
        pos = m.end() + (corte.end() if corte else len(resto))
        nombre = _titulo(re.sub(r"\s+", " ", re.sub(r"\([^)]*\)", " ", nombre)).strip(" .,-–")).strip(" .,")
        r.append({"grado": re.sub(r"\s+", " ", grado).upper()[:40], "legajo": m[1].replace(".", ""), "nombre": nombre[:80]})
    return r


def _entero(s):
    d = re.sub(r"\D", "", s or "")
    return int(d) if d and len(d) < 9 else None


def leer_planilla(texto, encabezado="", recibido=None):
    """Planilla diaria de un CPR, o None si el documento es otra cosa. recibido: fecha del mail (aaaa-mm-dd)."""
    texto = re.sub(r"[ \t]+", " ", re.sub(r"\n\s*\n+", "\n", texto)).strip()
    n = norm(texto)
    corte = re.search(r"INFORME\s+DIARIO", n)
    arriba = texto[:corte.start()] if corte else texto
    na = norm(arriba)
    moviles, avisos = {}, []
    for m in _MOVIL.finditer(na):
        ro = m[1] + m[2] if m[1] else m[3].replace(" ", "")
        detalle = _limpiar(arriba[m.start(4):m.end(4)])
        estado = next((e for e, rx in _ESTADOS if re.search(rx, norm(detalle))), "")
        gente = _choferes(detalle)
        lugar = re.search(r"\(([^)]{3,30})\)", detalle) if not gente else None
        x = moviles.setdefault(ro, {"ro": ro, "estado": "", "choferes": [], "lugar": "", "detalle": ""})
        if lugar and not re.search(r"RADIAD|TALLER|BASE", norm(lugar[1])):
            x["lugar"] = _titulo(lugar[1])
        if gente:
            x["choferes"], x["estado"], x["detalle"] = gente, "recorre", ""
        elif not x["choferes"]:
            x["estado"] = estado or x["estado"]
            x["detalle"] = "" if estado in ("recorre", "radiado") else detalle[:80]
    if not moviles or not re.search(r"EFECTIVOS|MOVILES|A\.?\s?V\.?\s?L", n):
        return None
    cpr = detectar_cpr(arriba, encabezado)
    if not cpr:
        return None

    def dato(rx):
        m = re.search(rx + r"[^\S\n]*[:.]*[^\S\n]*(\d[\d.]*)", na)
        return _entero(m[1]) if m else None
    efectivos = dato(r"CANTIDAD DE EFECTIVOS(?: DE SERVICIO)?")
    superficie = dato(r"SUPERFICIE A RECORRER[^:\n]*")
    recorren = dato(r"MOVILES EN RECORRIDA")
    km = dato(r"KILOMETROS RECORRIDOS[^:\n]*")
    total, fila = None, re.search(rf"(?m)^\W*{_CPR_RE[cpr]}\b:?[^\S\n]*(\d[^\n]*)$", n[corte.start():]) if corte else None
    if fila:
        v = [_entero(x) for x in re.findall(r"\d[\d.]*", fila[1])]
        i = next((k for k, x in enumerate(v) if x and x >= 100000), None)
        if i is not None:
            superficie = superficie or v[i]
            if i == 2:
                total = v[1]
                if recorren is None:
                    recorren = v[0]
                elif recorren != v[0]:
                    con = sum(x["estado"] == "recorre" for x in moviles.values())
                    avisos.append(f"Dice {recorren} móviles en recorrida arriba y {v[0]} en el cuadro")
                    recorren = v[0] if v[0] == con else recorren
            if km is None and i + 1 < len(v):
                km = v[i + 1]
    # fecha: en algunas queda la de una planilla anterior, así que se controla con la del mail
    fechas, resto = [], re.sub(r"[ª°º]", " ", arriba[:re.search(r"COMANDO|$", na).start()])
    while len(fechas) < 2:
        f, fin = leer_fecha(resto)
        if not f:
            break
        fechas.append(f)
        resto = resto[fin:]

    def cerca(f):
        if not recibido:
            return f == fechas[-1] or (date.fromisoformat(fechas[-1]) - date.fromisoformat(f)).days in (0, 1, 2)
        return -1 <= (date.fromisoformat(recibido[:10]) - date.fromisoformat(f)).days <= 3
    fecha = next((f for f in fechas if cerca(f)), None)
    if fecha and fecha != fechas[0]:
        avisos.append("La fecha de inicio es de otra planilla: se usó la de cierre")
    elif not fecha:
        fecha = recibido[:10] if recibido else None
        avisos.append("La fecha de la planilla no es la del mail: se usó la del mail" if fechas and fecha else "La planilla no tiene fecha: se usó la del mail" if fecha else "La planilla no tiene fecha")
    if not fecha:
        return None
    return {"cpr": cpr, "fecha": fecha, "efectivos": efectivos, "superficie": superficie, "recorren": recorren, "total": total or len(moviles),
            "km": km, "moviles": list(moviles.values()), "avisos": avisos}


if __name__ == "__main__":
    import json
    import sys
    for f in sys.argv[1:]:
        print(json.dumps(leer_parte(*texto_de_archivo(open(f, "rb").read())), ensure_ascii=False, indent=1))
