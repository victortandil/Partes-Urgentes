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
  "nacimiento": "(?:FECHA|LUGAR\\s+Y\\s+FECHA)\\s+(?:DE\\s+)?NAC(?:IMIENTO|\\.)?",
  "dni": "D\\.?\\s?N\\.?\\s?I\\.?(?:\\s*/\\s*C\\.?U\\.?I\\.?[TL]\\.?)?(?:\\s*(?:NRO|N)\\s*[.°º]*)?|DOCUMENTO[^:\\n]{0,25}",
  "edad": "EDAD",
  "domicilio": "DOMICILI(?:O|ADO)(?:\\s+REAL)?",
  "localidad": "LOCALIDAD(?:\\s+Y\\s+PARTIDO)?|PARTIDO",
  "ocupacion": "OCUPACION|PROFESION|OFICIO",
  "apodo": "APODO|ALIAS",
  "telefono": "TELEFONO|TEL|CELULAR"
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
   "\\bCAZA|CAZADOR|GALGUER|FURTIV|PESCA\\b|FAUNA|\\b11\\.?477\\b|\\b3\\.?237\\s*/\\s*(?:19)?95|ART[^\\n]{0,30}\\b2(?:6[4-9]|7[0-4])\\b[^\\n]{0,60}10\\.?081",
   true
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
   "VIOLENCIA|12\\.?569|26\\.?485",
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
   "Faltas agrarias",
   "FA",
   "8\\.?785|10\\.?699|FALTAS?\\s+AGRARIA|AGROQUIMIC|FITOSANIT",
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
   "24\\.?449|TRANSITO|ART\\w*\\.?\\s*(?:40|48|77)\\s*INC",
   true
  ],
  [
   "Contravención municipal",
   "CM",
   "ORDENANZA|CODIGO\\s+(?:DE\\s+FALTAS\\s+|CONTRAVENCIONAL\\s+)?MUNICIPAL|FALTAS?\\s+MUNICIPAL|INF\\w*\\.?\\s+MUNICIPAL",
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
 }
};
