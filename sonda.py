import urllib.request, urllib.parse, re, html, time
Q=urllib.parse.quote
def g(u,ua,h={}):
    try:
        with urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":ua,"Accept-Language":"es-AR,es",**h}),timeout=25) as r: return r.status,r.headers.get("Content-Type"),r.geturl(),r.read(3000000).decode("utf8","replace")
    except Exception as e: return 0,str(e),"",""
UA={"pc":"Mozilla/5.0 SIPRE-Gestion","and":"Mozilla/5.0 (Linux; Android) SIPRE-Gestion","corto":"SIPRE-Gestion/1.0","win":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36"}
bing=lambda q,x="&qft=interval%3d%228%22&format=rss&setlang=es-ar&cc=ar":"https://www.bing.com/news/search?q="+Q(q)+x
for n,ua in UA.items():
    for et,x in (("actual","&qft=interval%3d%228%22&format=rss&setlang=es-ar&cc=ar"),("sin qft","&format=rss&setlang=es-ar&cc=ar"),("mkt","&format=rss&mkt=es-AR"),("solo","&format=rss")):
        s,c,u,t=g(bing("policiales Tandil",x),ua); print(n,et,s,c,len(t),"items",t.count("<item>"),"fotos",t.count("<News:Image>"),flush=True)
s,c,u,t=g(bing("policiales Tandil","&format=rss"),UA["corto"]); print(t[:900])
m=re.search(r"<News:Image>([^<]+)",t)
if m:
    f=html.unescape(m[1]).replace("http:","https:")
    for z in ("","&w=320&h=200&c=14"): 
        try:
            r=urllib.request.urlopen(urllib.request.Request(f+z,headers={"User-Agent":UA["corto"]}),timeout=20); b=r.read(); print("foto",z,r.status,r.headers.get("Content-Type"),len(b),r.geturl())
        except Exception as e: print("foto",z,e)
L={"Juárez":['"Benito Juárez" Barker policía','site:elfenixdigital.com'],"Tapalqué":['Tapalqué policía','Tapalqué'],"Laprida":['Laprida "provincia de Buenos Aires" policía','"Laprida" bonaerense'],"Lamadrid":['"General La Madrid" policía','"La Madrid" bonaerense'],"Alvear":['"General Alvear" policía bonaerense','"General Alvear" Buenos Aires'],"Bolívar":['"San Carlos de Bolívar"','Bolívar ruta 226 policía'],"Rauch":['Rauch policía'],"Azul":['Azul Cacharí policía','site:diarioeltiempo.com.ar']}
for c,qs in L.items():
    for q in qs:
        for w in ("30d",):
            s,ct,u,t=g("https://news.google.com/rss/search?q="+Q(q+" when:"+w)+"&hl=es-419&gl=AR&ceid=AR:es-419",UA["corto"]); it=re.findall(r"<item>.*?</item>",t,re.S); print("\n##",c,"G",q,s,len(it))
            for i in it[:16]: print("  ",html.unescape(re.search(r"<title>(.*?)</title>",i,re.S)[1])[:110],"|",(re.search(r'<source url="([^"]+)',i) or [0,""])[1],"|",re.search(r"<pubDate>(.*?)</pubDate>",i)[1][5:16])
        s,ct,u,t=g(bing(q,"&format=rss"),UA["corto"]); it=re.findall(r"<item>.*?</item>",t,re.S); print("## B",q,s,len(it))
        for i in it[:12]: print("  ",html.unescape(re.search(r"<title>(.*?)</title>",i,re.S)[1])[:110],"|",(re.search(r"<News:Source>(.*?)</News",i) or [0,""])[1],"|",re.search(r"<pubDate>(.*?)</pubDate>",i)[1][5:16])
