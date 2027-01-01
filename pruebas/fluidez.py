"""Que la pantalla no se trabe mientras se leen planillas: se abren en un hilo aparte, y lo ya leído no se vuelve a interpretar. Todo inventado."""
import base64, json, os, sys, time
from datetime import timedelta
from pathlib import Path
os.environ["PARTES_PERFIL"] = "coordinacion"
from playwright.sync_api import sync_playwright
import partes_inventados as P, servir_movil
MAL = []
def ok(n, c, d=""): print("OK " if c else "MAL", n, "" if c else d, flush=True); c or MAL.append(n)
C = ["AZUL", "TANDIL", "BOLIVAR", "RAUCH"]; b64 = lambda b: base64.b64encode(b).decode()
pers = lambda n: [["0RD", "TIPO", "DESTINO", "PARTIDO", "JERARQUIA", "LEG.", "APELLIDO Y NOMBRES", "FUNCION", "SIT REVISTA", "REG. SCIO.", "HORARIO", "TELEFONO"], *[[k, "CDO", "CDO PREV RURAL " + C[k % 4], C[k % 4], "OFICIAL", 900000 + k, f"INVENTADO NÚMERO{k}", "CHOFER", "ACTIVO", "48 HS", "DISC", f"02281-{150000 + k}"] for k in range(1, n)]]
rara = P.xlsx({"Hoja & <1>": [["CPR Azul", 'comillas " y \' y & <ñandú>', "  con   espacios "], [1, 2.5, "Ñ°"]], "PERSONAL": pers(40)}); grande = P.xlsx({"PERSONAL": pers(700), "OTRA": [[f"fila {k}", *[f"dato {k} {j}" for j in range(12)]] for k in range(1500)]})
word = P.parte("Azul", 7, P.HOY - timedelta(days=3), 7); S = servir_movil.abrir(8226)
with sync_playwright() as p:
    n = p.chromium.launch(); c = n.new_context(viewport=dict(width=390, height=844)); c.add_init_script("window.__prueba=true"); g = c.new_page(); E = []; g.on("pageerror", lambda e: E.append(str(e)[:300])); g.goto("http://127.0.0.1:8226/"); g.wait_for_selector("text=Escanear el código")
    r = g.evaluate("""async([a,w])=>{const A=deB64(a),W=deB64(w),j=JSON.stringify,x=await Aparte.excel(A),t=await Aparte.texto(W),anda=Aparte.anda(),p=await Aparte.parte(t[0],t[1],'PU 7.docx','PU 7','Azul'),f=await Aparte.filas(W);
      const x2=await Excel.leer(A),t2=await Lector.texto(W),p2=Lector.parte(t2[0],t2[1],'PU 7.docx','PU 7','Azul');Aparte.apagar();const y=await Aparte.excel(A),ty=await Aparte.texto(W),sin=Aparte.anda();Aparte.prender();
      let m='';try{await Aparte.excel(A.slice(0,A.length-300))}catch(e){m=e.message} let m2='';try{await Aparte.texto(new Uint8Array([0x50,0x4b,3,4,1,2,3]))}catch(e){m2=(e instanceof Lector.NoLegible)+e.message} const no=await Aparte.excel(W);
      return {anda,sin,igual:j(x.h)===j(x2)&&j(t)===j(t2)&&j(p)===j(p2)&&j(f)===j(await Lector.filas(W)),igual2:j(y)===j(x)&&j(ty)===j(t),h:x.h,v:x.varios,es:p.es_parte,cpr:p.datos.cpr,m2,no,otra:Aparte.anda()}}""", [b64(rara), b64(word)])
    ok("el hilo aparte abre", r["anda"] and r["otra"], r); ok("lee igual que en el principal", r["igual"] and r["es"] and r["cpr"] == "Azul", r); ok("si no se puede abrir el hilo, lo hace el principal", not r["sin"] and r["igual2"], r["sin"]); ok("un archivo dañado da su mensaje", r["m2"].startswith("trueEl archivo"), r["m2"]); ok("un Word no es una planilla", r["no"] is None, r["no"])
    ok("textos con signos", r["h"][0]["h"] == "Hoja & <1>" and r["h"][0]["f"][0][:3] == ["CPR Azul", 'comillas " y \' y & <ñandú>', "con espacios"] and set(r["v"]) == {"Azul", "Tandil", "Bolívar", "Rauch"}, r["h"][0])
    r = g.evaluate(r"""()=>{const T=['<a xmlns:w="u:w" xmlns="u:d"><w:p k="1&amp;2">hola &lt;b&gt; <i>uno</i> dos&#241;&#xF1;</w:p><!-- no --><?pi x?><c/><![CDATA[a<b]]></a>','<r><t xml:space="preserve"> a </t><t>b\r\nc</t></r>','<q z=\'"\'><x a=">"/>fin</q>'];
      const v=(n,r=[])=>{for(const h of n.children){r.push([h.localName,h.namespaceURI||'',h.textContent,[...h.attributes].map(a=>a.name+'='+a.value).join()]);v(h,r)}return r};const mal=[];
      for(const t of T){const a=Lector.arbol(t,'x'),d=new DOMParser().parseFromString(t,'application/xml').documentElement;if(JSON.stringify([a.localName,a.textContent,v(a)])!==JSON.stringify([d.localName,d.textContent,v(d)]))mal.push([a.textContent,d.textContent,v(a),v(d)])}
      for(const t of ['<a><b></a>','<a>','','<a></a><b/>','hola<a/>','<a><b</a>'])try{Lector.arbol(t,'roto');mal.push('no avisa: '+t)}catch(e){if(e.message!=='roto')mal.push(t+e.message)}return mal}"""); ok("el XML se entiende como en el navegador", not r, r)
    # una planilla grande no frena la pantalla
    r = g.evaluate("""async b=>{const B=deB64(b);let mx=0,u=performance.now(),va=true;const t=()=>{const h=performance.now();mx=Math.max(mx,h-u);u=h;if(va)setTimeout(t,0)};t();const a=performance.now(),x=await Aparte.excel(B),d=performance.now()-a;va=false;return {mx:Math.round(mx),d:Math.round(d),f:x.h.length}}""", b64(grande)); ok("mientras abre una planilla grande la pantalla responde", r["f"] == 2 and r["mx"] < max(150, r["d"] * .5), r); print("   ", r)
    r = g.evaluate("""async b=>{const h=(await Aparte.excel(deB64(b))).h,hoy=iso(new Date()),L=[...Array(25)].map((_,i)=>({cpr:null,recibido:iso(mas(new Date(),-i-1))+' 08:00',nombre:'RP '+i+'.xlsx',asunto:'',hojas:i?JSON.parse(JSON.stringify(h)):h})),D={libros:L,radios:[]};S.est.cprs=CPRS_P;
      const q=()=>{const a=performance.now(),r=estadoSeguro({...D},[],hoy);return [performance.now()-a,JSON.stringify({...r,hist:0})]},a=q(),c=q();let mx=0,u=performance.now(),va=true;const t=()=>{const z=performance.now();mx=Math.max(mx,z-u);u=z;if(va)setTimeout(t,0)};
      for(const l of L)l.hojas=JSON.parse(JSON.stringify(l.hojas));t();const r=await sinTrabar(estadoPasos(D,[],hoy));va=false;return {a:Math.round(a[0]),b:Math.round(c[0]),igual:a[1]===c[1]&&JSON.stringify({...r,hist:0})===a[1],mx:Math.round(mx),n:r.personal.length}}""", b64(grande)); print("   ", r)
    ok("la segunda vez no vuelve a interpretar lo mismo", r["igual"] and r["n"] and r["b"] < r["a"] * .6, r); ok("la primera se hace de a pedazos", r["mx"] < max(200, r["a"] * .5), r); ok("sin errores", not E, E)
print("MAL:" if MAL else "TODO BIEN", MAL); sys.stdout.flush(); os._exit(bool(MAL))
