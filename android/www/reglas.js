// Generado desde pc/lector.py con pruebas/reglas.py: no editar a mano.
window.REGLAS = {
 "general": {
  "nro_pu": "P\\.?\\s?U\\.?\\s*(?:NRO|N|NUMERO)?\\s*[.°º]*|PARTE\\s+URGENTE\\s*(?:NRO|N|NUMERO)?\\s*[.°º]*",
  "extracto": "EXTRACTO|CARATULA|ASUNTO|MOTIVO",
  "ocurrido": "HECHO\\s+OCURRIDO[^:\\n]{0,40}|(?:DIA|FECHA)(?:\\s+Y\\s+HORA|/HORA)?\\s+(?:DEL|EN\\s+QUE\\s+OCURRIO\\s+EL)\\s+HECHO|FECHA\\s+(?:Y\\s+HORA\\s+)?DE(?:L)?\\s+(?:OCURRENCIA|OCURRIDO|SUCESO)|(?:DIA|FECHA)\\s+Y\\s+HORA|FECHA",
  "hora": "HORA(?:\\s+DEL\\s+HECHO)?",
  "conocimiento": "(?:TOMA\\s+DE\\s+|FECHA\\s+(?:Y\\s+HORA\\s+)?DE\\s+(?:TOMA\\s+DE\\s+)?)CONOCIMIENTO[^:\\n]{0,60}",
  "coordinacion": "COORDINACION[^:\\n]{0,40}",
  "dependencia": "DEPENDENCIA(?:\\s+(?:INTERVINIENTE|POLICIAL))?",
  "localidad": "LOCALIDAD(?:\\s+(?:DONDE|DEL\\s+HECHO)[^:\\n]{0,30})?|PARAJE",
  "partido": "PARTIDO(?:\\s+(?:DONDE|DEL\\s+HECHO)[^:\\n]{0,30})?|LOCALIDAD\\s+Y\\s+PARTIDO",
  "nro_asignado": "(?:NRO|N|NUMERO)\\s*[.°º]*\\s*ASIGNADO[^:\\n]{0,50}",
  "lugar": "LUGAR(?:\\s+(?:DONDE|DEL|DE)[^:\\n]{0,40})?|ESTABLECIMIENTO(?:\\s+RURAL)?",
  "jurisdiccion": "(?:COMISARIA\\s+DE\\s+)?JURISDICCION|COMISARIA",
  "cuartel": "CUARTEL(?:\\s+RURAL)?(?:\\s*(?:NRO|N)\\s*[.°º]*)?",
  "coordenadas": "(?:COORDENADAS?|GEOLOCALIZACION|GEORREFERENCIA|GEOREFERENCIA|UBICACION|G\\.?P\\.?S)(?:\\s+(?:GPS|GEOGRAFICAS?|DEL\\s+LUGAR|DEL\\s+HECHO))*",
  "tranquera": "N\\s*[.°º]*\\s*(?:DE\\s+)?TRANQUERA",
  "ministerio": "MINISTERIO[^:\\n]{0,40}",
  "juzgado": "(?:MAGISTRADO\\s+)?INTERVINIENTE|JUZGADO[^:\\n]{0,40}|JUEZ[^:\\n]{0,30}",
  "fiscalia": "(?:FISCAL|FISCALIA|U\\.?F\\.?I\\.?(?:\\s?J\\.?)?)(?=\\W)[^:\\n]{0,40}",
  "calificacion": "CALIFICACION[^:\\n]{0,40}|DELITO|INFRACCION|CAUSA",
  "acta": "(?:NRO|N)\\s*[.°º]*\\s*(?:DE\\s+)?ACTA",
  "ipp": "I?\\.?P\\.?P\\.?(?:\\s*(?:NRO|N)\\s*[.°º]*)?",
  "modalidad": "MODALIDAD(?:ES)?(?:\\s+DELICTIVA)?|MODUS\\s+OPERANDI",
  "zona": "ZONA(?:\\s*\\([^)\\n]{0,40}\\))?"
 },
 "persona": {
  "nombre": "(?:NOMBRES?\\s+Y\\s+APELLIDOS?|APELLIDOS?\\s+Y\\s+NOMBRES?|NOMBRES?|APELLIDOS?)(?:\\s*/\\s*RAZON\\s+SOCIAL)?",
  "nacionalidad": "NACIONALIDAD",
  "nacimiento": "(?:FECHA|LUGAR\\s+Y\\s+FECHA)\\s+(?:DE\\s+)?NAC(?:IMIENTO|\\.)?|F(?:EC)?\\.?\\s*NAC(?:IMIENTO|\\.)?",
  "dni": "D\\.?\\s?N\\.?\\s?I\\.?(?:\\s*/\\s*C\\.?U\\.?I\\.?[TL]\\.?)?(?:\\s*(?:NRO|N)\\s*[.°º]*)?|DOCUMENTO[^:\\n]{0,25}",
  "edad": "EDAD",
  "domicilio": "DOMICILI(?:O|ADO)(?:\\s+REAL)?|DO?CLIO|DDO",
  "localidad": "LOCALIDAD(?:\\s+Y\\s+PARTIDO)?|PARTIDO|DE",
  "ocupacion": "OCUPACION|PROF(?:ESION)?|OFICIO",
  "apodo": "APODO|ALIAS",
  "telefono": "TELEFONO|TEL|CELULAR",
  "_otro": "SEXO|ESTADO(?:\\s+CIVIL)?|TIPO\\s+DE\\s+(?:IMPUTADO|VICTIMA|DENUNCIANTE|TESTIGO)|SITUACION|(?:N\\s*[.°º]*\\s*(?:DE\\s+)?)?LEGAJO|PROV(?:INCIA)?|PAIS|INSTRUCCION"
 },
 "rol": [
  [
   "Imputado",
   "IMPUTAD|CAUSANTE|INFRACTOR|CONTRAVENTOR|IDENTIFICAD|SINDICAD|SOSPECHOS|APREHENDID|DETENID"
  ],
  [
   "Víctima",
   "VICTIMA|DAMNIFICAD"
  ],
  [
   "Denunciante",
   "DENUNCIANTE"
  ],
  [
   "Testigo",
   "TESTIGO"
  ]
 ],
 "secciones": [
  [
   "persona",
   "(?:DATOS\\s+(?:PERSONALES\\s+)?(?:DE\\s*(?:L\\s+|LOS\\s+|LA\\s+|LAS\\s+)?)?\\s*)?(?:IMPUTAD|CAUSANTE|INFRACTOR|CONTRAVENTOR|IDENTIFICAD|SINDICAD|SOSPECHOS|APREHENDID|DETENID|VICTIMA|DAMNIFICAD|DENUNCIANTE|TESTIGO)[A-Z0-9/() .\\-]{0,50}(?::[ .]*\\([A-Z ]{0,20}\\))?"
  ],
  [
   "sustraidos",
   "(?:ELEMENTOS?|EFECTOS?|BIENES|OBJETOS?)\\s+(?:SUSTRAID|ROBAD|HURTAD|FALTANTE|DENUNCIAD)[^:\\n]{0,30}|SUSTRAIDO"
  ],
  [
   "secuestrados",
   "(?:ELEMENTOS?|EFECTOS?|BIENES|OBJETOS?)\\s+(?:SECUESTRAD|INCAUTAD|RECUPERAD|RECOGID|HALLAD)[^:\\n]{0,30}|SECUESTRO"
  ],
  [
   "sintesis",
   "(?:BREVE\\s+)?(?:SINTESIS|RESENA|RELATO|CIRCUNSTANCIAS|DESCRIPCION|NARRACION|NOVEDAD)[^:\\n]{0,30}|HECHO"
  ],
  [
   "sintesis",
   "SINTESIS"
  ],
  [
   "ampliacion",
   "AMPLIO(?:\\s+MIO)?(?:\\s+[IVX\\d]+)?|AMPLIACION\\s+(?:\\d+|[IVX]+)"
  ],
  [
   "controlados",
   "ANIMALES\\s+CONTROLADOS"
  ],
  [
   "personal",
   "PERSONAL\\s+(?:INTERVINIENTE|POLICIAL|ACTUANTE|A\\s+CARGO)[^:\\n]{0,20}"
  ],
  [
   "confeccion",
   "(?:PERSONAL\\s+)?CONFECCION\\w*(?:\\s+(?:POR|DEL\\s+PARTE))?|RESP\\w*\\.?\\s+(?:DE\\s+)?CARGA|OFL?\\.?\\s+DE\\s+SERVICIO"
  ],
  [
   "firma",
   "FDO|FIRMADO|FIRMA"
  ]
 ],
 "tipos": [
  [
   "Homicidio",
   "HO",
   "HOMICIDIO|FEMICIDIO",
   false
  ],
  [
   "Estupefacientes",
   "ES",
   "23\\.?737|ESTUPEFAC|CANNABIS|MARIHUANA|COCAINA|NARCO",
   false
  ],
  [
   "Abigeato",
   "AB",
   "ABIGEATO|CUATRER|167\\s*(?:TER|QUATER)|FAENA",
   false
  ],
  [
   "Caza o pesca ilegal",
   "CA",
   "\\bCAZA|CAZADOR|GALGUER|FURTIV|PESCA\\b|FAUNA|\\b22\\.?421\\b|\\b11\\.?477\\b|\\b3\\.?237\\s*/\\s*(?:19)?95|ART[^\\n]{0,30}\\b2(?:6[4-9]|7[0-4])\\b[^\\n]{0,60}10\\.?081",
   true
  ],
  [
   "Robo calificado",
   "RC",
   "^(?![\\s\\S]*(?:CAPTURA|COMPARENDO|PEDIDO|HALLAZGO|REQUISITORIA)[^\\n]{0,90}\\bROBO)[\\s\\S]*?(?:\\bROBO\\b(?:(?!\\bHURTO|\\bDANO|AMENAZA|ENCUBRIM|ABIGEAT)[^\\n]){0,90}?(?:\\bCALIFICADO|(?<=ROBO )CAL(?:IF)?\\.|\\bAGRAVADO|\\bAGRAV\\.|(?:CON|USO\\s+(?:DE|INDEBIDO\\s+DE)|MEDIANTE|EMPLEO\\s+DE|USANDO|PORTANDO)\\s+(?:EL\\s+|UN\\s+|UNA\\s+|USO\\s+DE\\s+){0,3}ARMAS?\\b|MANO\\s+ARMADA|EN\\s+BANDA\\b|DESPOBLADO|\\bLESION|\\bESCALAMIENTO|\\bEFRACCION|\\bHOMICIDIO|\\bMUERTE|\\b16[567]\\b(?!\\s*(?:TER|QUATER|QUINQUIES))|PRIV\\w*\\.?\\s+(?:ILEG\\w*\\.?\\s+)?(?:(?:DE|LA|A|SU)\\s+){0,3}LIBERTAD)|(?:PRIV\\w*\\.?\\s+(?:ILEG\\w*\\.?\\s+)?(?:(?:DE|LA|A|SU)\\s+){0,3}LIBERTAD|\\bLESIONES)[^\\n]{0,60}\\bROBO\\b|\\bASALTO\\s+(?:A|EN|CON)\\b)",
   false
  ],
  [
   "Abuso sexual",
   "AS",
   "ABUSO\\s+SEXUAL",
   false
  ],
  [
   "Violencia de género o familiar",
   "VG",
   "(?<!ROBO CON )(?<!ROBO CON LA )VIOLENCIA|12\\.?569|26\\.?485",
   false
  ],
  [
   "Armas",
   "AR",
   "189\\s*BIS|ARMAS?\\s+DE\\s+FUEGO|(?:TENENCIA|PORTACION)[^.]{0,25}ARMA",
   false
  ],
  [
   "Robo",
   "RO",
   "\\bROBO",
   false
  ],
  [
   "Hurto",
   "HU",
   "\\bHURTO",
   false
  ],
  [
   "Estafa",
   "EF",
   "ESTAFA|DEFRAUD",
   false
  ],
  [
   "Usurpación",
   "US",
   "USURPACION|TURBACION",
   false
  ],
  [
   "Incendio",
   "IN",
   "INCENDIO|ESTRAGO|QUEMA",
   false
  ],
  [
   "Lesiones",
   "LE",
   "LESION",
   false
  ],
  [
   "Amenazas",
   "AM",
   "AMENAZA",
   false
  ],
  [
   "Ingreso a campo (delito)",
   "IR",
   "\\b150\\s*BIS|VANDALISMO\\s+RURAL|INTRUSION\\s+RURAL",
   false
  ],
  [
   "Daño",
   "DA",
   "\\bDANOS?\\b|\\b184\\s*BIS",
   false
  ],
  [
   "Encubrimiento",
   "EN",
   "ENCUBRIMIENTO",
   false
  ],
  [
   "Desobediencia o resistencia",
   "DE",
   "DESOBEDIENCIA|RESISTENCIA|ATENTADO|COMPARENDO",
   false
  ],
  [
   "Maltrato animal",
   "MT",
   "MALTRATO|MALOS\\s+TRATOS|14\\.?346",
   false
  ],
  [
   "Suicidio o intento",
   "ST",
   "SUICID",
   null
  ],
  [
   "Averiguación de ilícito",
   "AI",
   "AV\\w*\\.?\\s+(?:DE\\s+)?ILI?CI?TO",
   false
  ],
  [
   "Averiguación de paradero",
   "AP",
   "PARADERO|EXTRAVIO\\s+DE\\s+PERSONA",
   null
  ],
  [
   "Averiguación de causales de muerte",
   "MU",
   "CAUSAL(?:ES)?\\s+DE\\s+MUERTE|OBITO|HALLAZGO\\s+DE\\s+CADAVER",
   null
  ],
  [
   "Hallazgo",
   "HA",
   "HALLAZGO",
   null
  ],
  [
   "Animales sueltos",
   "SU",
   "ANIMALES?\\s+(?:SUELTO|EN\\s+(?:LA\\s+)?(?:PERMANENCIA|VIA))",
   true
  ],
  [
   "Ingreso a campo sin permiso",
   "IC",
   "ARTI?C?U?L?O?\\.?\\s*(?:N\\s*[.°º]*\\s*)?61\\b",
   true
  ],
  [
   "Contravención Ley 8031",
   "CO",
   "8\\.?031",
   true
  ],
  [
   "Guías y marcas",
   "GU",
   "10\\.?891|GUIAS?\\s+(?:UNICA|DE\\s+(?:TRASLADO|CAMPANA|HACIENDA|TRANSITO))|(?:SIN|CARE\\w+|FALTA\\w*|NO\\s+POSEE\\w*)\\s[^.\\n]{0,30}\\bGUIAS?\\b|INF\\w*\\.?[^.\\n]{0,20}(?:MARCAS?\\s+Y\\s+SENAL|\\bGUIAS?\\b)",
   true
  ],
  [
   "Cereales y granos",
   "CE",
   "CEREAL|CARTA\\s+DE\\s+PORTE|\\bGRANOS?\\b",
   true
  ],
  [
   "Infracción de agroquímicos",
   "AQ",
   "10\\.?699|\\b499\\s*/\\s*(?:19)?91\\b|\\bRES\\w*\\W[^\\n\\d]{0,20}\\b46\\s*/\\s*(?:20)?16\\b|\\b27\\.?279\\b|AGROQUIMIC|FITOSANIT|PLAGUICID|PULVERIZADOR",
   true
  ],
  [
   "Chatarrería y metales",
   "MC",
   "\\b13\\.?564\\b|\\b1\\.?018\\s*/\\s*(?:20)?07\\b|METALES\\s+(?:NO\\s+)?FERROS|CHATARR|(?:COMPRA\\s*-?\\s*(?:Y\\s+)?VENTA|COMPRAVENTA)\\s+DE\\s+METAL",
   true
  ],
  [
   "Faltas agrarias",
   "FA",
   "8\\.?785|FALTAS?\\s+AGRARIA",
   true
  ],
  [
   "Código Rural",
   "CR",
   "10\\.?081|CODIGO\\s+RURAL",
   true
  ],
  [
   "Infracción SENASA",
   "SE",
   "SENASA|723\\s*/\\s*(?:20)?25|806\\s*[/\\-]\\s*(?:20)?25|503\\s*/\\s*(?:20)?22|134\\s*/\\s*(?:20)?[12]\\d|LAVADO|TRANSITO\\s+DE\\s+(?:HACIENDA|ANIMALES)",
   true
  ],
  [
   "Siniestro vial",
   "SV",
   "ACCIDENTE|SINIESTRO|COLISION|VUELCO|DESPISTE",
   null
  ],
  [
   "Infracción de tránsito",
   "TR",
   "24\\.?449|13\\.?927|\\b532\\s*/\\s*(?:20)?09\\b|\\bV\\.?\\s?T\\.?\\s?V\\b|(?:VERIFICACION|REVISION)\\s+TECNICA|TRANSITO|ART\\w*\\.?\\s*(?:40|48|77)\\s*INC",
   true
  ],
  [
   "Contravención municipal",
   "CM",
   "ORDENANZA|CODIGO\\s+(?:DE\\s+FALTAS\\s+|CONTRAVENCIONAL\\s+)?MUNICIPAL|FALTAS?\\s+MUNICIPAL|INF\\w*\\.?\\s+MUNICIPAL",
   true
  ],
  [
   "Infracción de alimentos",
   "AL",
   "CODIGO\\s+ALIMENT|\\bC\\s?\\.\\s?A\\s?\\.?\\s?A\\b|\\bCAA\\b(?!\\s*\\d)|\\b18\\.?284\\b|\\b2\\.?126\\s*/\\s*(?:19)?71|LEY[^\\n]{0,12}\\b11\\.?123\\b|MANIPULA\\w*\\s+(?:DE\\s+)?ALIMENT|BROMATOLOG",
   true
  ],
  [
   "Otros",
   "OT",
   "(?!)",
   null
  ]
 ],
 "cpr": {
  "Azul": "AZUL",
  "Tandil": "TANDIL",
  "Juárez": "(?:BENITO\\s+|B\\.?\\s*)?JUAREZ",
  "Rauch": "RAUCH",
  "Las Flores": "(?:LAS\\s+)?FLORES",
  "Olavarría": "OLAVARRIA",
  "Bolívar": "(?:SAN\\s+CARLOS\\s+DE\\s+)?BOLIVAR",
  "Laprida": "LAPRIDA",
  "Lamadrid": "(?:(?:GENERAL|GRAL)\\.?\\s*)?LA\\s?MADRID",
  "Tapalqué": "TAPALQUE",
  "Alvear": "(?:(?:GENERAL|GRAL)\\.?\\s*)?ALVEAR"
 },
 "graves": [
  [
   "robo",
   "Robo calificado",
   "ROBO[^.\\n]{0,50}(?:CALIFICAD|AGRAVAD|ARMA|POBLADO|BANDA|ESCALAMIENTO|EFRACCION)|\\bASALTO\\b|ART\\w*\\W{0,4}16[67](?!\\s*(?:TER|QUATER|BIS))\\b[^\\n]{0,30}(?:C\\.?\\s?P|CODIGO\\s+PENAL)",
   "(?:A\\s+PUNTA\\s+DE|ESGRIM\\w+|APUNT(?:A|AN|O|ARON|ANDO)\\w*|(?:AMENAZ|INTIMID|ABORD|REDUC|REDUJ)\\w+[^.;\\n]{0,50}\\bCON)\\s+[^.;\\n]{0,30}(?:ARMA|PISTOLA|REVOLVER|ESCOPETA|CARABINA|CUCHILL)"
  ],
  [
   "libertad",
   "Privación de la libertad",
   "PRIVACION\\s+(?:ILEGITIMA\\s+|ILEGAL\\s+)?DE\\s+(?:LA\\s+|SU\\s+)?LIBERTAD|SECUESTRO\\s+(?:EXTORSIVO|DE\\s+PERSONA)",
   "PRIVACION\\s+ILEG\\w+\\s+DE\\s+(?:LA\\s+|SU\\s+)?LIBERTAD|SECUESTRO\\s+EXTORSIVO|\\bMANIAT\\w+|\\bREHEN(?:ES)?\\b|(?:ATA(?:N|DO|DA|DOS|RON)|ENCERR\\w+)[^.;\\n]{0,30}DE\\s+(?:PIES|MANOS)"
  ],
  [
   "movil",
   "Móvil policial en un accidente",
   "(?:ACCIDENTE|SINIESTRO|COLISION|CHOQUE|VUELCO|DESPISTE)[^\\n]{0,60}(?:\\bMOVIL|PATRULLERO|VEHICULO\\s+(?:POLICIAL|OFICIAL))|(?:\\bMOVIL|PATRULLERO)[^\\n]{0,60}(?:ACCIDENT|SINIESTR|COLISION|CHOQUE|VUELCO|DESPISTE)",
   "(?:MOVIL(?:ES)?(?:\\s+(?:POLICIAL(?:ES)?|OFICIAL|IDENTIFICABLE|NO\\s+IDENTIFICABLE|DE\\s+ESTE|DE\\s+ESTA|DE\\s+LA\\s+DEPENDENCIA|(?:R\\.?\\s?O\\.?|N\\W|ORDEN|NRO)?[^\\w\\n]{0,4}\\d{2}\\.?\\d{3}))|PATRULLERO|VEHICULO\\s+(?:POLICIAL|OFICIAL)|\\bR\\.?\\s?O\\.?\\W{0,6}\\d{2}\\.?\\d{3})(?:(?!OBSERV|CONSTAT|ENTREVIST|CONCURR|CONSTITU|ARRIB|ACUD|HALLA|INTERCEPT|VISUALI|AVIST|ADVIERT|ADVIRT|DIVIS|TRASLAD|DIRIG|INFORMA|MANIFIEST|CAMION|(?<!SU )(?:AUTOMOVIL|\\bAUTO\\b|MOTO|VEHICULO|RODADO)|MASCULIN|FEMENIN|VICTIMA|IMPUTAD|DENUNCIANTE|CONDUCTOR|CIUDADAN)[^.;\\n]){0,110}(?:COLISION(?:A|AN|O|ARON|ANDO|AR)\\b|CHOC(?:A|O|AN|ARON|ANDO|AR)\\b|IMPACT(?:A|O|AN|ARON|ANDO|AR)\\b|VUELCA|VOLC(?:O|ANDO|AR)\\b|DESPIST(?:A|O|ANDO|AR)\\b|EMBIST\\w+|EMBEST\\w+|PROTAGONI\\w+|(?:SUFR|TUV|PARTICIP)\\w+\\s+(?:DE\\s+|EN\\s+)?(?:UN|EL)?\\s*(?:ACCIDENTE|SINIESTRO|VUELCO|DESPISTE|COLISION)|PERD(?:IO|IENDO|ER)\\s+EL\\s+(?:CONTROL|DOMINIO)|PIERDE\\s+EL\\s+(?:CONTROL|DOMINIO))|(?:COLISION|CHOC|IMPACT|EMBIST|EMBEST)\\w*[^.;\\n]{0,45}\\b(?:CON|CONTRA|AL?|DEL?|POR)\\s+(?:EL\\s+|UN\\s+|DICHO\\s+|LA\\s+PARTE\\s+\\w+\\s+DEL\\s+)?(?:MOVIL(?:ES)?(?:\\s+(?:POLICIAL(?:ES)?|OFICIAL|IDENTIFICABLE|NO\\s+IDENTIFICABLE|DE\\s+ESTE|DE\\s+ESTA|DE\\s+LA\\s+DEPENDENCIA|(?:R\\.?\\s?O\\.?|N\\W|ORDEN|NRO)?[^\\w\\n]{0,4}\\d{2}\\.?\\d{3}))|PATRULLERO|VEHICULO\\s+(?:POLICIAL|OFICIAL)|\\bR\\.?\\s?O\\.?\\W{0,6}\\d{2}\\.?\\d{3})|DANOS\\s+[^.;\\n]{0,30}(?:EN\\s+EL|AL)\\s+(?:MOVIL(?:ES)?(?:\\s+(?:POLICIAL(?:ES)?|OFICIAL|IDENTIFICABLE|NO\\s+IDENTIFICABLE|DE\\s+ESTE|DE\\s+ESTA|DE\\s+LA\\s+DEPENDENCIA|(?:R\\.?\\s?O\\.?|N\\W|ORDEN|NRO)?[^\\w\\n]{0,4}\\d{2}\\.?\\d{3}))|PATRULLERO|VEHICULO\\s+(?:POLICIAL|OFICIAL)|\\bR\\.?\\s?O\\.?\\W{0,6}\\d{2}\\.?\\d{3})"
  ],
  [
   "herido",
   "Personal policial herido",
   "(?:LESION|HERID|CONTUS|POLITRAUM|FRACTUR|TRAUMATISM|QUEMADUR|EXCORIACI|ESCORIACI|IMPACTO\\s+DE\\s+(?:BALA|ARMA))\\w*[^\\n]{0,30}(?:POLICIAL|EFECTIVO|NUMERARI)|(?:POLICIA(?:L|S)?|EFECTIVO|NUMERARI[OA])\\s+(?:HERID|LESIONAD|FALLECID|BALEAD)",
   "(?:PERSONAL\\s+POLICIAL|PERSONAL\\s+DE\\s+EST[EA]\\s+(?:ELEMENTO|DEPENDENCIA|C\\.?P\\.?R)|EFECTIVOS?\\s+POLICIAL(?:ES)?|\\bNUMERARI[OA]S?\\b|\\b(?:EL|LA|LOS|UN|UNA|AL)\\s+(?:EFECTIVOS?|POLICIAS?|OFICIAL(?:ES)?|SARGENTO|TENIENTE|SUBTENIENTE|CAPITAN|SUBCOMISARI[OA]|COMISARI[OA])\\b)(?:(?!OBSERV|CONSTAT|ENTREVIST|CONCURR|CONSTITU|ARRIB|ACUD|HALLA|INTERCEPT|VISUALI|AVIST|ADVIERT|ADVIRT|DIVIS|TRASLAD|DIRIG|INFORMA|MANIFIEST|CAMION|(?<!SU )(?:AUTOMOVIL|\\bAUTO\\b|MOTO|VEHICULO|RODADO)|MASCULIN|FEMENIN|VICTIMA|IMPUTAD|DENUNCIANTE|CONDUCTOR|CIUDADAN)[^.;\\n]){0,80}(?:RESULT|SUFR|PRESENT|RECIB|PADEC)\\w*\\s+(?:(?!NO\\b|SIN\\b)[^.;\\n]){0,40}(?:LESION|HERID|CONTUS|POLITRAUM|FRACTUR|TRAUMATISM|QUEMADUR|EXCORIACI|ESCORIACI|IMPACTO\\s+DE\\s+(?:BALA|ARMA))|(?:LESION|HERID|CONTUS|POLITRAUM|FRACTUR|TRAUMATISM|QUEMADUR|EXCORIACI|ESCORIACI|IMPACTO\\s+DE\\s+(?:BALA|ARMA))(?:AN|ARON|O|A|ANDO|IENDO|E|AD[OA]S?|OS?|AS?)?\\s+(?:DE\\s+)?(?:AL?|DEL)\\s+(?:PERSONAL\\s+POLICIAL|EFECTIVOS?\\s+POLICIAL|NUMERARI|OFICIAL|SARGENTO|POLICIA\\b)|(?:EFECTIVO|POLICIA|NUMERARI[OA]|OFICIAL)\\s+(?:HERID[OA]|LESIONAD[OA])"
  ],
  [
   "denunciado",
   "Personal policial denunciado",
   "ABUSO\\s+DE\\s+AUTORIDAD|APREMIOS|VEJACION|SEVERIDADES|INCUMPLIMIENTO\\s+(?:DE\\s+)?(?:LOS\\s+)?DEBERES|MAL\\s+DESEMPENO|\\bA\\.?G\\.?A\\.?I\\b|ASUNTOS\\s+INTERNOS",
   "\\bA\\.?G\\.?A\\.?I\\.?\\b|ASUNTOS\\s+INTERNOS|APREMIOS\\s+ILEGALES|ABUSO\\s+DE\\s+AUTORIDAD|DENUNCI\\w+\\s+(?:PENAL\\w*\\s+)?(?:CONTRA|EN\\s+CONTRA\\s+DEL?|A\\s+UN[OA]?)\\s+(?:EL\\s+|LA\\s+|UN\\s+|UNA\\s+|AL\\s+)?(?:PERSONAL\\s+POLICIAL|EFECTIVOS?\\b|NUMERARI|POLICIAS?\\b|OFICIAL|SARGENTO)|(?:IMPUTAD[OA]|DENUNCIAD[OA]|SINDICAD[OA]|ACUSAD[OA]|DEMORAD[OA]|APREHENDID[OA])\\s+(?:(?!POR\\b)[^.;\\n]){0,45}(?:EFECTIVO\\s+POLICIAL|(?:EMPLEAD[OA]|FUNCIONARI[OA])\\s+POLICIAL|NUMERARI[OA]|POLICIA\\s+EN\\s+ACTIVIDAD)"
  ],
  [
   "accidente",
   "Personal policial en un accidente",
   "(?:ACCIDENTE|SINIESTRO|COLISION|CHOQUE|VUELCO|DESPISTE)[^\\n]{0,60}(?:PERSONAL\\s+POLICIAL|EFECTIVO|NUMERARI|IN\\s+ITINERE)",
   "(?:PERSONAL\\s+POLICIAL|PERSONAL\\s+DE\\s+EST[EA]\\s+(?:ELEMENTO|DEPENDENCIA|C\\.?P\\.?R)|EFECTIVOS?\\s+POLICIAL(?:ES)?|\\bNUMERARI[OA]S?\\b|\\b(?:EL|LA|LOS|UN|UNA|AL)\\s+(?:EFECTIVOS?|POLICIAS?|OFICIAL(?:ES)?|SARGENTO|TENIENTE|SUBTENIENTE|CAPITAN|SUBCOMISARI[OA]|COMISARI[OA])\\b)(?:(?!OBSERV|CONSTAT|ENTREVIST|CONCURR|CONSTITU|ARRIB|ACUD|HALLA|INTERCEPT|VISUALI|AVIST|ADVIERT|ADVIRT|DIVIS|TRASLAD|DIRIG|INFORMA|MANIFIEST|CAMION|(?<!SU )(?:AUTOMOVIL|\\bAUTO\\b|MOTO|VEHICULO|RODADO)|MASCULIN|FEMENIN|VICTIMA|IMPUTAD|DENUNCIANTE|CONDUCTOR|CIUDADAN)[^.;\\n]){0,110}(?:COLISION(?:A|AN|O|ARON|ANDO|AR)\\b|CHOC(?:A|O|AN|ARON|ANDO|AR)\\b|IMPACT(?:A|O|AN|ARON|ANDO|AR)\\b|VUELCA|VOLC(?:O|ANDO|AR)\\b|DESPIST(?:A|O|ANDO|AR)\\b|EMBIST\\w+|EMBEST\\w+|PROTAGONI\\w+|(?:SUFR|TUV|PARTICIP)\\w+\\s+(?:DE\\s+|EN\\s+)?(?:UN|EL)?\\s*(?:ACCIDENTE|SINIESTRO|VUELCO|DESPISTE|COLISION)|PERD(?:IO|IENDO|ER)\\s+EL\\s+(?:CONTROL|DOMINIO)|PIERDE\\s+EL\\s+(?:CONTROL|DOMINIO))|IN\\s+ITINERE|(?:ACCIDENTE|SINIESTRO|VUELCO|COLISION)[^.;\\n]{0,40}(?:PROTAGONIZAD[OA]\\s+POR|SUFRID[OA]\\s+POR)\\s+(?:EL\\s+|LA\\s+|UN\\s+|UNA\\s+)?(?:PERSONAL\\s+POLICIAL|EFECTIVO|NUMERARI|OFICIAL|SARGENTO)"
  ]
 ],
 "policia": "\\bPOLICIA|\\bPOLICIAL|NUMERARI",
 "robo_l": "(?:PROPIN|PROVOC|CAUS|OCASION)\\w*\\s+[^.;\\n]{0,40}?(?:LESION|HERIDAS?\\b|GOLPES?\\b|TRAUMAT)|(?<!NO )(?<!SIN )\\bGOLPE(?:A|AN|ARON|ANDO|ADO|ADA|ADOS)\\w*\\s+(?:(?:BRUTAL|SALVAJE|FISICA)MENTE\\s+)?(?:A|AL|EN\\s+(?:LA\\s+CABEZA|EL\\s+ROSTRO|LA\\s+CARA))\\b",
 "papeles": "(?:\\bSIN\\b|\\bCAREC\\w*|\\bFALTA\\b|\\bFALTANTE|\\bNO\\s+(?:POSE\\w*|TEN\\w*|TIEN\\w*|EXHIB\\w*|PRESENT\\w*|CONTA\\w*|CUENT\\w*|PORTA\\w*|ACREDIT\\w*))[^.;\\n]{0,70}(?:\\bV\\.?\\s?T\\.?\\s?V\\b\\.?|(?:VERIFICACION|REVISION)\\s+TECNICA|LICENCIA\\s+(?:NACIONAL\\s+|HABILITANTE\\s+)?(?:DE\\s+|PARA\\s+)CONDUCIR|CEDULA\\s+(?:VERDE|AZUL|DE\\s+IDENTIFICACION)|SEGURO\\s+(?:OBLIGATORIO|AUTOMOTOR|VIGENTE|DEL\\s+VEHICULO))|(?:\\bV\\.?\\s?T\\.?\\s?V\\b\\.?|(?:VERIFICACION|REVISION)\\s+TECNICA|LICENCIA\\s+(?:NACIONAL\\s+|HABILITANTE\\s+)?(?:DE\\s+|PARA\\s+)CONDUCIR|CEDULA\\s+(?:VERDE|AZUL|DE\\s+IDENTIFICACION)|SEGURO\\s+(?:OBLIGATORIO|AUTOMOTOR|VIGENTE|DEL\\s+VEHICULO))[^.;\\n]{0,50}\\bVENCID|\\bVENCID\\w*[^.;\\n]{0,40}(?:\\bV\\.?\\s?T\\.?\\s?V\\b\\.?|(?:VERIFICACION|REVISION)\\s+TECNICA|LICENCIA\\s+(?:NACIONAL\\s+|HABILITANTE\\s+)?(?:DE\\s+|PARA\\s+)CONDUCIR|CEDULA\\s+(?:VERDE|AZUL|DE\\s+IDENTIFICACION)|SEGURO\\s+(?:OBLIGATORIO|AUTOMOTOR|VIGENTE|DEL\\s+VEHICULO))",
 "penal": "\\bC\\.?\\s?P\\b(?!\\.?\\s?R)|CODIGO\\s+PENAL|\\bFALSIFIC|\\bADULTER|\\bDELITO"
};
