"""Qué tipo de mail es cada uno, igual en la PC y en el celular. Asuntos inventados."""
import os, sys, time
from pathlib import Path
os.environ["PARTES_PERFIL"] = "coordinacion"; sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pc"))
import casilla, servir_movil
from playwright.sync_api import sync_playwright
mal = []; servir_movil.abrir(8395)
def ok(t, v, x=''):
    print('OK ' if v else 'MAL', t, '' if v else x); v or mal.append(t)
L = [("P.U. 12/26 abigeato", "par"), ("Parte Urgente", "par"), ("INFRACCIÓN ley 24.449", "par"), ("PU 5 planilla", "par"), ("CONTROL DIARIO AVL", "avl"), ("planilla choferes", "avl"), ("Exceso de velocidad", "avl"), ("SALIDA DE MOVIL", "avl"), ("Personal quincenal", "per"), ("CARPETA MÉDICA", "per"), ("Móviles mensual", "per"), ("CUMPLIMIENTO LOGÍSTICA", "per"),
     ("RADIOGRAMA 15/26", "rad"), ("Circular", "rad"), ("Cobertura de evento", "rad"), ("Orden de Servicio 7/26", "ord"), ("O.S. 8/26", "ord"), ("ÓRDENES DE SERVICIO", "ord"), ("C.O.P. 00-900/26", "cop"), ("COP 00-900-26 radiograma", "cop"), ("Remito lo solicitado", "otr"), ("", "otr"), ("copia de la nota", "otr")]
r = [casilla.tipo_mail(a) for a, _ in L]; ok('PC', r == [t for _, t in L], [(a, x, t) for (a, t), x in zip(L, r) if x != t])
with sync_playwright() as p:
    g = p.chromium.launch().new_page(viewport={'width': 390, 'height': 844}); er = []; g.on('pageerror', lambda e: er.append(str(e))); g.goto('http://127.0.0.1:8395/'); time.sleep(1.5)
    x = g.evaluate("l=>l.map(tipoMail)", [a for a, _ in L]); ok('celular, igual que la PC', x == r, [(a, y, z) for (a, _), y, z in zip(L, x, r) if y != z]); ok('la misma lista de tipos', g.evaluate("TIPOS_M.map(x=>x[0])") == list(casilla.TIPOS_M)); ok('sin errores de JavaScript', not er, er)
print('TODO BIEN' if not mal else f'FALLARON {len(mal)}: {mal}'); sys.exit(1 if mal else 0)
