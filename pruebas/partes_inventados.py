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
def casilla(total=40):
    C = ["Azul", "Tandil", "Benito Juárez", "Rauch", "Las Flores"]; r = []
    for i in range(1, total + 1):
        c, f = C[i % 5], HOY - timedelta(days=i * 8 % 330 + 1); u = c.lower().replace(" ", "").replace("á", "a")
        r.append(mail(i, f'"CPR {c}" <cpr.{u}@ejemplo.test>', f"P.U. {i} abigeato", f + timedelta(hours=9), [(f"PU {i}.docx", parte(c, i, f, i))]))
    h = HOY - timedelta(days=2)
    r += [mail(900, '"CPR Azul" <cpr.azul@ejemplo.test>', "Planilla de choferes", h, [("planilla.docx", docx(["Planilla"]))]), mail(901, "Otra oficina <otra@ejemplo.test>", "Nota", h, [("nota.docx", docx(["Nota"]))]),
          mail(902, '"CPR Rauch" <cpr.rauch@ejemplo.test>', "P.U. 77", h, [("PU 77.pdf", b"%PDF-1.4")]), mail(903, "casilla@ejemplo.test", "P.U. reenviado", h, [("PU 1.docx", b"x")])]
    return r
if __name__ == "__main__": json.dump(casilla(), sys.stdout)
