import urllib.request, urllib.parse, re, html, time
Q=urllib.parse.quote
def g(u,ua,h={}):
    try:
        with urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":ua,"Accept-Language":"es-AR,es",**h}),timeout=25) as r: return r.status,r.headers.get("Content-Type"),r.geturl(),r.read(3000000).decode("utf8","replace")
    except Exception as e: return 0,str(e),"",""
UA={"pc":"Mozilla/5.0 SIPRE-Gestion","and":"Mozilla/5.0 (Linux; Android) SIPRE-Gestion","corto":"SIPRE-Gestion/1.0","win":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36"}
bing=lambda q,x="&qft=interval%3d%228%22&format=rss&setlang=es-ar&cc=ar":"https://www.bing.com/news/search?q="+Q(q)+x

M={"Tandil":["eldiariodetandil.com","abchoy.com.ar","eleco.com.ar","lu22radiotandil.com.ar"],"Azul":["diarioeltiempo.com.ar","azulnoticias.com.ar","pregon.com.ar"],"Juárez":["elfenixdigital.com","tsnnecochea.com.ar"],"Rauch":["eldiarioderauch.com.ar","lanuevaverdadderauch.ar"],"Las Flores":["noticiaslasflores.com.ar"],"Olavarría":["infoeme.com","elpopular.com.ar","verte.tv","olavarriahoy.com.ar"],"Bolívar":["fm10bolivar.com.ar","diariolamanana.com.ar"],"Laprida":["ohlaprida.com.ar"],"Lamadrid":["ahoralm.com.ar"],"Tapalqué":["tapalqueahora.com.ar","infoeme.com"],"Alvear":["alvearya.com.ar"]}
bg=lambda q:bing(q,"&qft=interval%3d%228%22&format=rss&setlang=es-ar&cc=ar")
def tit(t): return html.unescape(re.search(r"<title>(.*?)</title>",t,re.S)[1])
A="Mozilla/5.0 SIPRE-Gestion"
for c,ms in M.items():
    for m in ms:
        s,ct,u,t=g("https://news.google.com/rss/search?q="+Q("site:"+m+" when:7d")+"&hl=es-419&gl=AR&ceid=AR:es-419",A); it=re.findall(r"<item>.*?</item>",t,re.S); print("## G",c,m,s,len(it)); 
        for i in it[:5]: print("   ",tit(i)[:100])
        s,ct,u,t=g(bg("site:"+m),A); ib=re.findall(r"<item>.*?</item>",t,re.S); print("## B",c,m,s,len(ib),"fotos",t.count("<News:Image>"))
        for i in ib[:4]: print("   ",tit(i)[:100])
        for i in it[:2]:
            q=re.sub(r" - [^-]*$","",tit(i)); s,ct,u,t=g(bg(q),A); z=re.findall(r"<item>.*?</item>",t,re.S); print("    por título:",q[:60],"->",len(z),[(tit(x)[:60],"<News:Image>" in x) for x in z[:2]])
s,c,u,t=g(bg("policiales Tandil"),A); m=re.findall(r"<News:Image>([^<]+)",t); f=html.unescape(m[0]).replace("http:","https:"); print(t[t.index("<item>"):][:900])
for z in ("","&w=320&h=200&c=14","&w=160&h=110&c=7"):
    try:
        r=urllib.request.urlopen(urllib.request.Request(f+z,headers={"User-Agent":A}),timeout=20); b=r.read(); print("foto",z,r.status,r.headers.get("Content-Type"),len(b),r.geturl())
    except Exception as e: print("foto",z,e)
