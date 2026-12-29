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
def eventos():
    """Invitaciones: una próxima, una que se reprogramó, un acto con la imagen adjunta, un recordatorio y un mail que no es evento."""
    M = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(); L = lambda d: f"{d.day} de {M[d.month - 1]}"; D = lambda n: HOY + timedelta(days=n); F = '"Foro Inventado" <foro@ejemplo.test>'
    def e(i, de, asunto, f, texto, adj=()): return {**mail(700 + i, de, asunto, f, []), "texto": texto, "adj": [dict(nombre=n, b64="") for n in adj]}
    return [e(1, F, "INVITACION REUNION MENSUAL FORO DE SEGURIDAD MUNICIPAL", D(-2), f"Buenas tardes, por la presente el FORO DE SEGURIDAD MUNICIPAL lo\ninvita a su próxima reunión, a realizarse el día *miércoles {L(D(5))}\n de {D(5).year} a las 18 hs en la Cámara Inventada de Tandil.*\n\n*ORDEN DEL DÍA:*\n\n1. Tema para el {L(D(20))}."),
            e(2, F, "Invitación reunión mensual FORO DE SEGURIDAD", D(-42), f"El FORO DE SEGURIDAD MUNICIPAL lo invita a su próxima reunión, a realizarse el día {L(D(-40))} de {D(-40).year} a las 18 hs en la Cámara Inventada."),
            e(3, F, "REPROGRAMACIÓN: REUNIÓN MENSUAL FORO DE SEGURIDAD", D(-40), f"Les informamos que la reunión mensual prevista para el día de hoy,\nmiércoles {L(D(-40))}, se suspende por la alerta.\n\nLa misma ha sido reprogramada para el próximo viernes {L(D(-38))} a las\n19:30 hs, manteniéndose el mismo lugar de encuentro (Cámara Inventada)."),
            e(4, '"Jefatura Inventada" <jefatura@ejemplo.test>', 'Invitación acto "Día de la Prueba"', D(-3), f"Se adjunta invitación con motivo del acto por el *\"Día de la Prueba\"*, que se llevará a cabo el próximo {L(D(9))}.", ["invitacion.jpg"]),
            e(5, F, "RECORDATORIO: Orden del Día - Reunión", D(-1), f"Recordamos que la reunión mensual está pautada para el día *{D(5):%-d/%m/%Y}*. Se reciben temas hasta el {D(3):%d/%m/%Y}."),
            e(6, '"Tienda" <no-reply@ejemplo.test>', "Te invitamos a comprar", D(-1), "Invitación especial del 3 de mayo"), e(7, '"Otro" <otro@ejemplo.test>', "Personal reservado", D(-1), "Nota interna sin nada para la agenda")]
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
def xlsx(hojas):
    """hojas: {nombre: filas}. Una fecha se escribe como número con formato, igual que Excel. Nombre con ! adelante: hoja oculta."""
    tx, X = [], 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
    def celda(f, c, v):
        r = f'r="{(chr(64 + c // 26) if c // 26 else "") + chr(65 + c % 26)}{f}"'
        if v in (None, ""): return ""
        if hasattr(v, "year"): return f'<c {r} s="1"><v>{(v.replace(tzinfo=None, hour=0, minute=0, second=0, microsecond=0) - datetime(1899, 12, 30)).days}</v></c>'
        if isinstance(v, (int, float)): return f"<c {r}><v>{v}</v></c>"
        tx.append(v); return f'<c {r} t="s"><v>{len(tx) - 1}</v></c>'
    b = io.BytesIO(); hs = [f'<worksheet {X}><sheetData>' + "".join(f'<row r="{i}">' + "".join(celda(i, j, v) for j, v in enumerate(f)) + "</row>" for i, f in enumerate(l, 1)) + "</sheetData></worksheet>" for l in hojas.values()]
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
        z.writestr("xl/workbook.xml", f'<workbook {X} xmlns:r="{R}"><sheets>' + "".join(f'<sheet name="{escape(n.lstrip("!"))}" sheetId="{i}" r:id="rId{i}"{" state=" + chr(34) + "hidden" + chr(34) if n[0] == "!" else ""}/>' for i, n in enumerate(hojas, 1)) + "</sheets></workbook>")
        z.writestr("xl/_rels/workbook.xml.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + "".join(f'<Relationship Id="rId{i}" Type="{R}/worksheet" Target="worksheets/sheet{i}.xml"/>' for i in range(1, len(hs) + 1)) + "</Relationships>")
        z.writestr("xl/styles.xml", f'<styleSheet {X}><numFmts count="1"><numFmt numFmtId="170" formatCode="dd/mm/yyyy;@"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="170"/></cellXfs></styleSheet>')
        z.writestr("xl/sharedStrings.xml", f"<sst {X}>" + "".join(f"<si><t>{escape(t)}</t></si>" for t in tx) + "</sst>")
        for i, h in enumerate(hs, 1): z.writestr(f"xl/worksheets/sheet{i}.xml", h)
    return b.getvalue()
def radiograma(cpr, n, f, lineas):
    return docx([f"RADIOGRAMA N° {n}/{f:%y}", f"PROCEDENCIA: COMANDO DE PREVENCION RURAL {cpr.upper()}", "DESTINATARIO: COORDINACION OLAVARRIA", f"FECHA: {f:%d/%m/%Y}", "HORARIO: 10:00 HS.- TRASMITIÓ: OFICIAL INVENTADA", " TEXTO: " + lineas[0], *lineas[1:]])
def cumplimientos():
    """Logística y personal de Juárez, dos entregas de situación de revista de Azul y tres radiogramas."""
    h, C, d = HOY.replace(hour=8, minute=0), '"CPR %s" <cpr.%s@ejemplo.test>', lambda n: HOY + timedelta(days=n); J, A = C % ("Juárez", "benitojuarez"), C % ("Azul", "azul"); D = "C.P.R. BENITO JUAREZ"
    log = xlsx({"1229": [["ANEXO 1229"], ["ORDEN", "DEPENDENCIA", "O.I", "R.O", "TIPO", "MARCA", "MODELO", "DOMINIO", "SIT", "OBSERVACIONES"], [1, D, 92001, 50001, "CAMIONETA", "TOYOTA", "HILUX", "ZZ001ZZ", "SERVICIO"], [2, D, 92002, 50002, "CAMIONETA", "TOYOTA", "HILUX", "ZZ002ZZ", "RADIADO"]],
        "CHALECOS": [["CHALECOS ANTIBALAS"], ["DEPENDENCIA", "Nº", "MARCA", "AÑO FAB.", "NIVEL", "VTO", "SITUACION", "PROVISTO A :"], [D, 70141, "FICTICIA SA", 2022, "RB2", 2027, "OPERATIVO", "GUARDIA"], [D, 70200, "FICTICIA SA", 2022, "RB2", 2027, "OPERATIVO", "GUARDIA"]],
        "ARMAS DE PUÑO": [["D.L.5 ARMAS DE PUÑO"], ["DEPENDENCIA", "JERARQUIA", "LEG. Nº", "APELLIDO Y NOMBRE", "MARCA", "Nº SERIE", "CON CARGO EN:"], [D, "SARGENTO", 920001, "IMAGINARIA CINCO", "BERSA", "99-A00001", "MINISTERIO"]], "933": [["OPERATIVOS   -   OPERATIVOS"], ["DEPENDENCIA", "MUNICIONES", "", "", "COMUNICACIÓN"], ["", "9 MM.", "12/70 ESTRUENDO", "12/70 POSTA DE GOMA", "BASE"], [D, "", 250, 420, 2]], "!Hoja2": [["OCULTO"]]})
    anexo = xlsx({"2022": [["CHALECOS ANTIBALAS CUENTA CORRIENTE"], ["ORD.", "DEPENDENCIA", "TIPO", "DESTINO", "PARTIDO", "MARCA", "N° SERIE", "NIVEL (RB)", "FECHA DE FABRICACIÓN", "JERARQUIA", "LEGAJO", "APELLIDO Y NOMBRE"], *[[i, "SUPERINTENDENCIA", "COMANDO", "BENITO JUAREZ", "BENITO JUAREZ", "FICTICIA SA", s, "RB2", 2022, "SARGENTO", 920001, "IMAGINARIA CINCO"] for i, s in ((1, 70145), (2, 70200))]]})
    dao = xlsx({"Hoja1": [["REGISTRO D.A.O"], ["N°", "DEPENDENCIA", "JERARQUIA", "APELLIDO Y NOMBRE", "LEGAJO", "LICENCIA DE CONDUCIR", "CATEGORIAS", "FECHA VTO.", "DAO"], [1, D, "SARGENTO", "IMAGINARIA CINCO", 920001, "SI", "B.1", d(20), "SI"], [2, D, "OFICIAL", "SUPUESTO SEIS", 920002, "SI", "B.1", "31/02/2029", "SI"]]})
    rp = xlsx({"Hoja1": [["0RD", "TIPO", "DESTINO", "PARTIDO", "JERARQUIA", "LEG.", "APELLIDO Y NOMBRES", "FUNCION", "DOMICILIO", "LOCALIDAD", "PARTIDO", "SIT REVISTA", "REG. SCIO.", "HORARIO", "TELEFONO"], [1, "CDO", "CDO PREV RURAL AZUL", "AZUL", "OFICIAL", 900001, "FICTICIO UNO", "CHOFER", "CALLE SECRETA 123", "TANDIL", "TANDIL", "ACTIVO", "48 HS", "DISCONTINUO", "0249-154000001"], [2, "CDO", "CDO PREV RURAL AZUL", "AZUL", "SARGENTO", 900002, "INVENTADA DOS", "CHOFER", "CALLE SECRETA 456", "AZUL", "AZUL", "ACTIVO", "48 HS", "DISCONTINUO", ""]]})
    esc = lambda *f: xlsx({"Hoja 1": [["DEPENDENCIA", "APELLIDO Y NOMBRE", "ESCALAFON", "LEGAJO", "SITUACION (TNO-RAT-JPK)", "TRABAJA (SI/NO)", "FECHA INICIO Y FINALIZACIÓN", "DIAGNÓSTICO CIE-10"], *f]}); x = lambda n, l, s, a, b: ["CDO. PREV. RURAL AZUL", n, "GRAL.", l, s, "NO", f"{d(a):%d/%m/%Y} - {d(b):%d/%m/%Y}", "F999"]
    return [mail(960, J, "LOGISTICA MENSUAL", h - timedelta(days=3), [("Cumplimiento Logística.xlsx", log), ("ANEXO CHALECOS.xlsx", anexo), ("CUMPLIMIENTO D.A.O.xlsx", dao), ("BASE COMPENDIADA.xlsx", xlsx({"Hoja1": [["ORD", "DESTINO", "JERARQUIA", "LEG. PERSONAL", "LEG. CONTADURIA", "APELLIDO", "NOMBRES", "FECHA DE NACIMIENTO", "DNI", "GRUPO Y FACTOR SANGUINEO", "ESTADO CIVIL", "APELLIDO Y NOMBRE CONYUGUE", "DNI CONYUGUE", "HIJOS (CANTIDAD)", "APELLIDO Y NOMBRE HIJOS", "DNI HIJOS", "DOMICILIO", "ENTRE CALLES", "LOCALIDAD", "PARTIDO", "TELEFONO FIJO", "TELEFONO CELULAR", "I.D.", "FEC. ING.", "F.U.A.", "F. POS. PUESTO DESTINO ACTUAL", "DESTINOS ANTERIORES (ESPECIALIDAD)"],
            [1, "BENITO JUAREZ", "SARGENTO", 920001, 55, "IMAGINARIA", "CINCO", "01/02/1990", 39555444, "0 +", "CASADA", "SECRETO CONYUGE", 39555445, 1, "SECRETO HIJO", 77888999, "CALLE SECRETA 55", "UNA Y OTRA", "JUAREZ", "BENITO JUAREZ", "NO POSEE", "2292 400055", "NO", "01/03/2010", "01/01/2023", "05/06/2024", "COMISARIA INVENTADA"]]})),
            ("ANEXO VEHICULAR.xlsx", xlsx({"Hoja 1": [["DEPTAL", "DESTINO", "PARTIDO", "APELLIDO Y NOMBRE", "", "LEGAJO", "JERARQUIA", "D.N.I.", "DOMICILIO", "LOCALIDAD", "DOMINIO", "TITULAR", "MARCA", "MODELO", "AÑO", "CALIDAD"], ["", "", "", "", "PERSONAL", "CONTADURIA"], ["68", "BENITO JUAREZ", "B JUAREZ", "IMAGINARIA CINCO", 920001, 55, "SARGENTO", 39555444, "CALLE SECRETA 55", "JUAREZ", "ZZ900ZZ", "SI", "FICTO", "UNO", 2015, "PROPIETARIO"], ["", "", "", "", "", "", "", "", "", "", "ZY901ZZ", "SI", "FICTO", "DOS", 2018, "PROPIETARIO"]]}))]),
            mail(961, A, "CUMPLIMIENTO QUINCENAL PERSONAL", h - timedelta(days=4), [("ANEXO RP2100.xlsx", rp)]), mail(962, A, "CUMPLIMIENTO DIARIO PERSONAL", h - timedelta(days=4), [("PLANILLA ESC.xlsx", esc(x("INVENTADA DOS", 900002, "RAT", -30, 9), x("RELEVO TRES", 900009, "J.P.K", -20, -4)))]),
            mail(963, A, "CUMPLIMIENTO DIARIO PERSONAL", h - timedelta(days=1), [("PLANILLA ESC 2.xlsx", esc(x("INVENTADA DOS", 900002, "RAT", -30, 9)))]),
            mail(964, A, "RADIOGRAMA INFORMANDO JPK", h, [("RADIOGRAMA.docx", radiograma("Azul", 41, HOY, ["informo a Usted, respecto del:", "OFICIAL (E.G) Legajo 900.001", "NOMBRE Y APELLIDO: UNO FICTICIO", f"A partir del día {d(2):%d/%m/%Y} comienza a usufructuar la primera fracción de su licencia anual, finalizando la misma el día {d(18):%d/%m/%Y}."]))]),
            mail(965, J, "RAD 42", h, [("RAD 42.docx", radiograma("Benito Juarez", 42, HOY, ["Informo a Ud. que SALE Móvil R.O 9201 de jurisdicción a cargo de Leg. 920.001 IMAGINARIA, hacia Tandil. Diagnostico F999."]))]),
            mail(966, A, "RADIOGRAMA VIEJO", h - timedelta(days=150), [("RAD VIEJO.docx", radiograma("Azul", 9, HOY - timedelta(days=150), ["Se suspende operativo."]))])]
def propios():
    """Lo que manda la sub coordinación: teléfonos, equipos y un radiograma. El parte reenviado no se tiene que cargar otra vez."""
    Y = '"Sub Coordinación" <casilla@ejemplo.test>'; D = "S.C.Z.S.R.TANDIL"; h = HOY.replace(hour=8, minute=0) - timedelta(days=2)
    tel = xlsx({"Hoja 1": [["DPTAL", "DESTINO", "PARTIDO", "APELLIDO Y NOMBRE", "LEGAJO", "JERARQUIA", "D.N.I.", "TELEFONOS", ""], ["", "", "", "", "", "", "", "FIJO", "CELULAR"], ["68", "SUBCOORDINACION", "TANDIL", "PROPIO SIETE", 930001, "OFICIAL", 39999111, "NO POSEE", "0249-154000077"]]})
    eq = xlsx({"E. COMUNICACIÓN": [["ELEMENTOS DE COMUNICACIONES"], ["DEPENDENCIA", "TIPO DE EQUIPO", "COLOCADO EN", "MARCA", "MODELO", "NUMERO DE SERIE", "SITUACION"], [D, "HANDY", "DEPENDENCIA", "FICTICIA", "F1", "PROPIO77", "OPERATIVO"]]})
    rad = docx(["RADIOGRAMA 77/26", "PROCEDENCIA: SUBCOORD. ZONAL DE SEGURIDAD RURAL TANDIL", "DESTINATARIO: JEFES C.P.R. TANDIL, C.P.R. AZUL.", f"FECHA: {HOY:%d/%m/%Y}", "HORARIO: 11:15 TRASMITIÓ: PROPIO SIETE", "TEXTO: Se solicita a usted la elevación de los partes."])
    return [{**mail(980, Y, "CUMPLIMIENTO MENSUAL", h, [("ANEXO TELEFONOS.xlsx", tel), ("CPTO 101.xlsx", eq)]), "env": True}, {**mail(981, Y, "RAD 77-26", h, [("RAD 77.docx", rad), ("reenvio.docx", parte("Azul", 9999, h, 99))]), "env": True}]
def ordenes():
    """Una orden a tres CPR que contestan dos, una nota de la coordinación sin contestar y otra contestada."""
    Y, K = '"Sczsrtandil" <casilla@ejemplo.test>', '"CZSRO" <coordinacion@ejemplo.test>'; P = '"C.P.R TANDIL" <a@ejemplo.test>, "C.P.R. AZUL" <b@ejemplo.test>, cprrauch <c@ejemplo.test>'; D = lambda n: HOY - timedelta(days=n)
    def e(i, de, asunto, f, hilo, texto="", env=False, para=""): return {**mail(i, de, asunto, f, []), "hilo": f"{hilo:016x}", "texto": texto, "para": para, **({"env": True} if env else {})}
    return [e(990, Y, "RAD 88-26 ENVIO DE PARTES", D(4), 501, env=True, para=P), e(991, '"C.P.R Tandil" <a2@ejemplo.test>', "Re: RAD 88-26", D(3.9), 501, "Recibido conforme"), e(992, '"CPR RAUCH" <c@ejemplo.test>', "RE: RAD 88-26", D(3.8), 501, "Recibido"),
            e(993, K, "NOTA UNO ACUSE RECIBO", D(5), 502), e(994, K, "NOTA DOS ACUSE RECIBO", D(6), 503, para=P), e(995, Y, "Re: NOTA DOS", D(5.9), 503, "Recibido", env=True, para=P)]
def pdf(lineas):
    """Un PDF como los de personal: una hoja con texto comprimido."""
    import zlib
    c = zlib.compress(("2 J\n" + "".join(f"BT 62.36 {780 - 14 * i:.2f} Td ({x}) Tj ET\n" for i, x in enumerate(lineas))).encode("cp1252")); o = b"%PDF-1.3\n3 0 obj\n<</Type /Page /Contents 4 0 R>>\nendobj\n4 0 obj\n<</Filter /FlateDecode /Length " + str(len(c)).encode() + b">>\nstream\n" + c + b"\nendstream\nendobj\ntrailer\n<<>>\n%%EOF"
    return o
def papeles():
    """Una orden de servicio con cronograma, un C.O.P., dos D.M.P.T. y un vademécum."""
    K, D = '"CZSRO OPERACIONES" <coordinacion@ejemplo.test>', lambda n: HOY + timedelta(days=n); M = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(); L = lambda d: f"{d.day:02d} de {M[d.month - 1]} de {d.year}"
    os_ = docx(["ORDEN DE SERVICIO NRO. 500/26 AMP 2", "MOTIVO:", "“OPERATIVO INVENTADO DE PREVENCION”. -", "TIEMPO DE EJECUCION:", "HORARIO:", f"Fecha de inicio: {L(D(-3))}.", f"Fecha de finalización: {L(D(10))}", "AMBITO JURISDICCIONAL:", "TOTALIDAD DE C.P.R.", "SITUACIÓN: texto.", "PERSONAL Y MEDIOS AFECTADOS:", "Un móvil inventado", "PERSONAL Y MEDIOS SOLICITADOS: No se solicita."])
    dias = ["LUNES", "MARTES", "MIERCOLES", "JUEVES", "VIERNES", "SABADOS", "DOMINGOS"]; cr = [["ANEXO I"], ["FECHA", "DEPENDENCIA", "HORA", "LUGAR", "MOVILES A AFECTAR"]]
    for d in dias: cr += [[d, "C.P.R. AZUL", "09:00 a 11:00", "CAMINO INVENTADO Y RUTA FICTICIA", "01 MOVIL"], ["", "C.P.R. TANDIL (DTO FALSO)", "18:00 A 20:00", "PUENTE IMAGINARIO", ""], ["", "C.P.R. OTRA PARTE", "18:00", "LEJOS", ""]]
    dm = lambda n, f, de, a: pdf([f"DIRECCION DE PERSONAL D.M.P.T. N\xba {n}", f"{f:%d/%m/%Y}", "Superioridad dispuso el siguiente movimiento de personal:", "1 SARGENTO \\(E.G.\\) Legajo 920001", "IMAGINARIA CINCO", f"A: {a}", f"DE: {de}", f"CUMPLIMIENTO TERMINO 48 HORAS D.M.P.T. N\xba {n}."])
    va = docx(["DATOS DEL PARTIDO", "SUPERFICIE TOTAL: 1.000 Hectáreas.", "DEPENDENCIAS POLICIALES:", "COMISARIA INVENTADA:", "Calle Falsa 1 - Tel. 02281-400123", "NOMINA DE PERSONAL", "SARGENTO 999.888 NOMINA SECRETA CHOFER", "AUTORIDADES MUNICIPALES:", "INTENDENTE MUNICIPAL:", "Sr. PERSONA FICTICIA", "MEDIOS PERIODISTICOS:", "RADIO “FM FICTICIA” - GERENTE NADIE - TEL: 02281-400456 - CALLE ALEM N° 60.", "CONSIGNATARIOS EN ESTA JURISDICCION:", "HACIENDA INVENTADA - TITULAR NADIE CUIT 20-12345678-9 - CALLE FALSA N° 2"])
    return [mail(1100, K, "ORDEN SCIO MES 500/26 AMPL 2", D(-4), [("ORDEN DE SERVICIO N° 500-26 AMP 2.docx", os_), ("CRONOGRAMA.xlsx", xlsx({"CRON": cr}))]), mail(1101, K, "C. O. P. N° 00-900/26 “OPERATIVO FICTICIO”", D(-6), [("00-900.docx", docx(["VOLANTE C. O. P. N° 00-900/26", f"Comparendo el {L(D(2))} a las 08:00 horas.", "• 07 efectivos – Tandil"]))]),
            mail(1102, K, "DMPT 2026", D(-8), [("DMPT_7001 (1).pdf", dm(7001, D(-400), "CDO.PREV.RURAL RAUCH", "CDO.PREV.RURAL AZUL")), ("DMPT_7002.pdf", dm(7002, D(-30), "CDO.PREV.RURAL AZUL", "CDO.PREV.RURAL BENITO JUAREZ"))]), mail(1103, '"OPERACIONES" <operacionescprazul@ejemplo.test>', "VADEMECUM CPR AZUL", D(-5), [("caratula.docx", docx(["x"])), ("VADEMECUM.docx", va)])]
FOTO = "<News:Image>http://www.bing.com/th?id=ONUT.inventada&amp;pid=News</News:Image>"
PUNTO = "b64:iVBORw0KGgoAAAANSUhEUgAAAHgAAABQCAIAAABd+SbeAAAAqElEQVR4nO3QAQkAIADAMHOaxDhGtYXCHTzA2Zhr60Lj+cEngQbdCjToVqBBtwINuhVo0K1Ag24FGnQr0KBbgQbdCjToVqBBtwINuhVo0K1Ag24FGnQr0KBbgQbdCjToVqBBtwINuhVo0K1Ag24FGnQr0KBbgQbdCjToVqBBtwINuhVo0K1Ag24FGnQr0KBbgQbdCjToVqBBtwINuhVo0K1Ag24FGnSrAxNaNis7GhPwAAAAAElFTkSuQmCC"
WEB = {"ZBOPDhkV": "<html><head><meta charset='utf-8'></head><body>" + "<p>relleno " + "x" * 900 + "</p><p>ARTÍCULO 60.- Otro artículo inventado para la prueba automática del texto.</p><p><b>ARTÍCULO 61.-</b> Texto inventado del sesenta y uno, que no es el de la ley:</p><p>a) primer inciso de prueba.</p><p>b) segundo inciso de prueba.</p><p>Capítulo III</p><p>ARTÍCULO 62.- No tiene que aparecer.</p></body></html>",
       "bing": lambda q: "<?xml version='1.0' encoding='utf-8'?><rss version='2.0' xmlns:News='https://www.bing.com'><channel>" + "".join(f"<item><title>{t}</title><link>http://www.bing.com/news/apiclick.aspx?x=1&amp;url=https%3a%2f%2fdiario.ejemplo.test%2f{i}&amp;c=2</link><description>{d}</description><pubDate>{(HOY - timedelta(days=n)).strftime('%a, %d %b %Y %H:%M:%S +0000')}</pubDate><News:Source>Diario Inventado</News:Source>{FOTO if i == 0 else ''}</item>" for i, (t, d, n) in enumerate([("Robo inventado en Tandil", "La policía detuvo a un sospechoso ficticio.", 1), ("Receta de budín en Tandil", "Con harina y huevos.", 1), ("Choque viejo en Tandil", "Hubo un herido.", 12), ("Allanamiento en otra ciudad", "Secuestraron armas.", 2), ("Robaron 77 lechones de un campo en Tandil", "", 1)])) + "</channel></rss>"}
def casilla(total=40):
    C = ["Azul", "Tandil", "Benito Juárez", "Rauch", "Las Flores"]; r = []
    for i in range(1, total + 1):
        c, f = C[i % 5], HOY - timedelta(days=i * 8 % 330 + 1); u = c.lower().replace(" ", "").replace("á", "a")
        r.append(mail(i, f'"CPR {c}" <cpr.{u}@ejemplo.test>', f"P.U. {i} abigeato", f + timedelta(hours=9), [(f"PU {i}.docx", parte(c, i, f, i))]))
    h = HOY - timedelta(days=2)
    r += [mail(900, '"CPR Azul" <cpr.azul@ejemplo.test>', "Planilla de choferes", h, [("planilla.docx", docx(["Planilla"]))]), mail(901, "Otra oficina <otra@ejemplo.test>", "Nota", h, [("nota.docx", docx(["Nota"]))]),
          mail(902, '"CPR Rauch" <cpr.rauch@ejemplo.test>', "P.U. 77", h, [("PU 77.pdf", b"%PDF-1.4")]), mail(903, "casilla@ejemplo.test", "P.U. reenviado", h, [("PU 1.docx", b"x")])]
    return r + planillas() + cumplimientos()
if __name__ == "__main__": json.dump(casilla(), sys.stdout)
