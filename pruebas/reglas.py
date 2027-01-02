"""Pasa las reglas del lector de partes de la PC al celular. Con --ver solo comprueba que estén al día."""
import json, sys
from pathlib import Path
R = Path(__file__).resolve().parent.parent; sys.path.insert(0, str(R / "pc"))
import lector as l
T = "// Generado desde pc/lector.py con pruebas/reglas.py: no editar a mano.\nwindow.REGLAS = " + json.dumps(dict(general=l._GENERAL, persona=l._PERSONA, rol=l._ROL, secciones=l._SECCIONES, tipos=l._TIPOS, cpr=l._CPR_RE_T, graves=l._GRAVES, policia=l._POLICIA, robo_l=l._ROBO_L, papeles=l._PAPELES_T, penal=l._PENAL_T), ensure_ascii=False, indent=1) + ";\n"
F = R / "android/www/reglas.js"
if "--ver" in sys.argv: sys.exit(F.read_text("utf-8") != T and "Las reglas del celular no están al día: correr pruebas/reglas.py")
F.write_text(T, "utf-8")
