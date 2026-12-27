"""Arma partes de mentira, con el formato de los reales, para las pruebas."""
import base64, io, json, sys, zipfile
from datetime import datetime, timedelta, timezone
from xml.sax.saxutils import escape
AR = timezone(timedelta(hours=-3)); HOY = datetime.now(AR)
def docx(lineas):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>')
        z.writestr("word/document.xml", '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + "".join(f"<w:p><w:r><w:t>{escape(x)}</w:t></w:r></w:p>" for x in lineas) + "</w:body></w:document>")
    return b.getvalue()
def parte(cpr, nro, f, n, extracto="ABIGEATO"):
    return docx(["Comando de Prevención Rural " + cpr, f"P.U. N°: {nro}/{f.year}", "Extracto: " + extracto, f"Fecha y hora del hecho: {f:%d/%m/%Y} 22:00 hs", f"Lugar del hecho: Establecimiento Ficticio {n}", f"Localidad: {cpr}", f"Partido: {cpr}", "Cuartel: 5", f"Coordenadas: -37.{300000 + n * 1111}, -59.{100000 + n * 777}",
                 f"VICTIMA: PRODUCTOR FICTICIO {n}, argentino, 50 años, DNI 90.000.{n:03d}, domiciliado en calle Inventada {n}, teléfono 0249-15400{n:04d}.", "ELEMENTOS SUSTRAÍDOS: 4 novillos.", "RESEÑA DEL HECHO: Texto inventado para la prueba automática."])
def mail(i, de, asunto, f, adj):
    return dict(id=f"{0x19a000000000 + i:016x}", de=de, asunto=asunto, fecha=int(f.timestamp() * 1000), adj=[dict(nombre=n, b64=base64.b64encode(b).decode()) for n, b in adj])
def planilla(cpr, f, filas, efectivos=8, km="", recorren=None, total=None, superficie=400000):
    """Control diario de móviles, como lo mandan los CPR. filas: (R.O., texto)."""
    s = f + timedelta(days=1); rec = recorren if recorren is not None else sum("LEG" in t for _, t in filas)
    return docx(["C.Z.S.R. OLAVARRIA", f"CONTROL DIARIO SISTEMA DE A.V.L. Fecha: de {f:%d/%m/%Y} a {s:%d/%m/%Y}", f"COMANDO DE PREVENCIÓN RURAL {cpr.upper()}", f"Cantidad de efectivos de servicio: {efectivos:02d}", f"Superficie a recorrer por C.P.R {cpr.upper()}: {superficie} Hectáreas",
                 f"Móviles en recorrida: {rec}", f"Cantidad de Kilómetros recorridos móvil: {km}"] + [f"R.O. N° {r[:2]}.{r[2:]}: {t}" for r, t in filas] + ["INFORME DIARIO 01-01-2025 (FRANJA HORARIA 06:00 A 06:00HS)", f"{cpr.upper()}: {rec} {total or len(filas)} {superficie} {km}".strip()])
def planillas():
    """Dos versiones de Azul (la segunda trae los km y otro chofer), una de Juárez sin asunto y una de Tandil vieja."""
    h, C = HOY.replace(hour=7, minute=0), '"CPR %s" <cpr.%s@ejemplo.test>'
    a1 = [("90001", "OFICIAL LEGAJO 900.001 FICTICIO UNO"), ("90002", "SARGENTO LEG. 900.002 INVENTADA DOS"), ("90003", "RADIADO"), ("90004", "MECÁNICA LIGERA")]; a2 = [("90001", "OFICIAL LEGAJO 900.001 FICTICIO UNO"), ("90002", "TTE. LEG. 900.009 RELEVO TRES"), *a1[2:]]
    t = [("91001", "MAYOR (E.G) LEG. 910.001 SUPUESTO, CUATRO."), ("91002", "RAC. COMBUSTIBLE."), ("91003", "RAC. COMBUSTIBLE.")]
    return [mail(950, C % ("Azul", "azul"), "CONTROL DIARIO SISTEMA AVL - 08HS", h - timedelta(days=1), [("CONTROL AVL 1.docx", planilla("Azul", HOY - timedelta(days=1), a1))]), mail(951, C % ("Azul", "azul"), "CONTROL DIARIO SISTEMA AVL - 06HS", h - timedelta(hours=1), [("CONTROL AVL 2.docx", planilla("Azul", HOY - timedelta(days=1), a2, km="641km"))]),
            mail(952, C % ("Juárez", "benitojuarez"), "", h, [("CHOFERES.docx", planilla("Benito Juarez", HOY, [("92001", "SGTO LEG 920.001 IMAGINARIA, CINCO.-"), ("92002", ". PUESTO DE VIGILANCIA.-")], recorren=2))]),
            mail(953, C % ("Tandil", "tandil"), "PLANILLA CONTROL DIARIO", h - timedelta(days=12), [("PLANILLA.docx", planilla("Tandil", HOY - timedelta(days=12), t))]), mail(954, C % ("Tandil", "tandil"), "PLANILLA CONTROL DIARIO", h - timedelta(days=200), [("PLANILLA VIEJA.docx", planilla("Tandil", HOY - timedelta(days=200), t))])]
def casilla(total=40):
    C = ["Azul", "Tandil", "Benito Juárez", "Rauch", "Las Flores"]; r = []
    for i in range(1, total + 1):
        c, f = C[i % 5], HOY - timedelta(days=i * 8 % 330 + 1); u = c.lower().replace(" ", "").replace("á", "a")
        r.append(mail(i, f'"CPR {c}" <cpr.{u}@ejemplo.test>', f"P.U. {i} abigeato", f + timedelta(hours=9), [(f"PU {i}.docx", parte(c, i, f, i))]))
    h = HOY - timedelta(days=2)
    r += [mail(900, '"CPR Azul" <cpr.azul@ejemplo.test>', "Planilla de choferes", h, [("planilla.docx", docx(["Planilla"]))]), mail(901, "Otra oficina <otra@ejemplo.test>", "Nota", h, [("nota.docx", docx(["Nota"]))]),
          mail(902, '"CPR Rauch" <cpr.rauch@ejemplo.test>', "P.U. 77", h, [("PU 77.pdf", b"%PDF-1.4")]), mail(903, "casilla@ejemplo.test", "P.U. reenviado", h, [("PU 1.docx", b"x")])]
    return r + planillas()
if __name__ == "__main__": json.dump(casilla(), sys.stdout)
