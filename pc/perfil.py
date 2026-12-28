"""La dependencia que usa esta app: sus CPR, su nombre y sus archivos. Sale de static/perfil.js, igual que en el celular."""
import json
import os
import sys
from pathlib import Path

_BASE = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
ARCHIVO = _BASE / "static" / "perfil.js"
if os.environ.get("PARTES_PERFIL"):  # desarrollo y pruebas: otra dependencia sin tocar archivos
    ARCHIVO = Path(__file__).resolve().parent.parent / "perfiles" / (os.environ["PARTES_PERFIL"] + ".js")
_t = ARCHIVO.read_text("utf-8")
PERFIL = json.loads(_t[_t.index("{"):_t.rindex("}") + 1])
# cómo se reconoce cada CPR en una dirección o en el nombre del remitente
CLAVES = {"Azul": "AZUL", "Tandil": "TANDIL", "Juárez": "JUAREZ", "Rauch": "RAUCH", "Las Flores": "FLORES", "Olavarría": "OLAVARRIA", "Bolívar": "BOLIVAR",
          "Laprida": "LAPRIDA", "Lamadrid": "LAMADRID", "Tapalqué": "TAPALQUE", "Alvear": "ALVEAR"}
ORDEN = ["Azul", "Juárez", "Rauch", "Las Flores", "Tandil", "Olavarría", "Bolívar", "Laprida", "Lamadrid", "Tapalqué", "Alvear"]


def cpr_en(q):
    """CPR de esta dependencia nombrado en un texto en mayúsculas y sin acentos."""
    q = q.replace("LA MADRID", "LAMADRID")
    return next((c for c in ORDEN if c in PERFIL["cprs"] and CLAVES[c] in q), None)
