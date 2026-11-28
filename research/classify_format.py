"""Deterministic habitual-format estimator (music vs talk). Not the ContentStatus classifier."""
import json,re,unicodedata,os,sys,datetime
R=os.path.dirname(os.path.abspath(__file__))
def norm(t):
    t=unicodedata.normalize('NFKD',t or '').encode('ascii','ignore').decode().lower()
    return re.sub(r'\s+',' ',t)
def load(p,d):
    try: return json.load(open(os.path.join(R,p)))
    except Exception: return d
S=json.load(open(os.path.join(R,'../public/data/stations.json')))['stations']
RB={x['stationuuid']:x for x in load('rb_ar.json',[])}
RA=load('radioarg-pages.json',{}); WEB=load('website-evidence.json',{}); ICY=load('icy-headers.json',{}); MAN=load('manual-evidence.json',{})
MUSIC=[(r'\b(hits?|exitos?|retro|oldies|dance|cumbia|rock|pop|lounge|classic|clasic[ao]s?|electronic[ao]?|house|techno|trance|reggaeton|reggae|cuarteto|tropical|jazz|tango|blues|salsa|trap|hip ?hop|rap|metal|punk|indie|bachata|latin[ao]?|urban[ao]|baladas?|romantic[ao]s?|chill|ambient|folk(lore)?|folclor\w*|top ?40|mix|autodj|non ?stop|cienradios|80s|90s|70s|60s|2000s|2010s|ochentas|noventas|setentas|grandes exitos|enamorados|bailanta|cuartetazo|hard rock|grunge|alternativ[ao]|soul|funk|disco|reggaetonero|musica|music|musical|canciones|temas|beat|bits)\b',1.0)]
TALK=[(r'\b(noticias?|noticiero|news|talk|hablada|deportes?|sports|information|informacion|informativ[ao]s?|politica|periodismo|periodistic[ao]|actualidad|entrevistas?|futbol|programas?|programacion en vivo|debate|opinion|magazine|panorama|cadena 3|radio nacional|continental|mitre|la red|rivadavia|radio 10|el destino|gobierno|municipal|sociedad|educacion|ciencia|tecnologia|historia|turismo|comunicacion|locutores?|conduccion|despertador|mananas?)\b',1.0)]
RELIG=r'\b(cristian[ao]s?|evangel\w*|biblia|bible|catolic[ao]s?|religio\w*|iglesia|gospel|pastor|dios|adoracion|alabanza|catolica)\b'
WEAKTALK=r'\b(universidad|universitaria|comunitaria|community|provincia|local radio|general|nacional|lt\d+|lu\d+|ls\d+|lv\d+|lr\d+|lra\d+|ln\d+|lw\d+)\b'
MIXED=r'(musica y noticias|noticias y musica|news talk music|musica e informacion|variedades|variety|musica y deportes|informacion y musica|musica y entretenimiento)'
def score(text):
    text=text.replace('rock nacional','rock').replace('radio nacional rock','rock')
    m=sum(len(re.findall(p,text)) for p,_ in MUSIC); t=sum(len(re.findall(p,text)) for p,_ in TALK)
    return m,t
def classify(x):
    sig={}; reasons=[]; evid=[]; methods=set()
    rb=None
    for k,v in (x.get('externalIds') or {}).items():
        if k=='radio-browser': rb=RB.get(v)
    tags=norm(rb['tags']) if rb else ''
    web=WEB.get(x['id']) or {}
    desc=web.get('description','') if web else ''
    if '{' in desc or 'function' in desc: desc=''
    webtxt=norm(' '.join([web.get('title',''),desc,web.get('keywords','')])) if web else ''
    icy=ICY.get(x['id']) or {}
    icytxt=norm(' '.join([icy.get('icy-genre',''),icy.get('icy-description','')]))
    man=MAN.get(x['id'])
    # strip station name from web title to avoid circularity noise (name still counted separately)
    sources={
      'name':norm(x['name']),
      'genres':' '.join(x['genres']).replace('-',' '),
      'topics':' '.join(x['topics']).replace('-',' '),
      'tags':tags,'icy':icytxt,'web':webtxt}
    M=T=0.0; used=[]; contrib={}
    for k,t in sources.items():
        if not t: continue
        t=norm(t).replace('rock nacional','rock').replace('radio nacional rock','rock')
        mixed=bool(re.search(MIXED,t))
        m,tk=score(t)
        # generic words in names ("programa", "musica") are weaker
        w={'name':1.0,'genres':1.5,'topics':1.5,'tags':1.0,'icy':1.0,'web':0.7}[k]
        rel=len(re.findall(RELIG,t)); wk=len(re.findall(WEAKTALK,t))
        if k=='web': m=min(m,3); tk=min(tk,3)
        if k in('tags','icy'): m=min(m,4); tk=min(tk,4)
        mm=m*w; tt=(tk+rel*1.0+wk*0.3)*w
        if mixed: mm+=1.5; tt+=1.5
        if mm or tt:
            used.append(k); contrib[k]=(mm,tt)
            if mm: M+=mm
            if tt: T+=tt
            reasons.append(f"{k}: música={mm:.1f} habla={tt:.1f}")
    ra=RA.get(x['id']) or {}
    if ra.get('formato') and 'solo musica' in norm(ra['formato']):
        M+=3.0; used.append('radioarg'); contrib['radioarg']=(3.0,0); reasons.append('radioarg.net: Formato "Sólo música" (+3.0 música)')
    progs=ra.get('programs') or []
    if len({q[2] for q in progs})>=6:
        T+=1.5; used.append('radioarg'); contrib['radioarg']=(0,1.5); reasons.append(f'radioarg.net: grilla con {len({q[2] for q in progs})} programas (+1.5 habla)')
    # AM weak talk prior (not decisive)
    if x['type']=='am': T+=0.5; reasons.append('AM: señal débil hablada (no decisiva)')
    if re.search(r'\b(lt|lu|ls|lv|lr|lra|ln|lw)\d+\b',norm(x['name'])) or 'radio nacional' in norm(x['name']): T+=0.7
    GRP={'name':'name','genres':'tags','topics':'tags','tags':'tags','icy':'icy','web':'web','radioarg':'radioarg'}
    domM=M>=T
    nsrc=len({GRP[u] for u in used if contrib.get(u,(0,0))[0 if domM else 1]>=1.0})
    tot=M+T
    if tot<1.0:
        p=0.5;label='desconocido';conf='baja'
    else:
        p=(M+0.5)/(M+T+1.0)
        if p>=0.88 and T<=0.5: label='solo-musica'
        elif p>=0.68: label='mayormente-musica'
        elif p<=0.2: label='mayormente-hablada'
        elif p<=0.35: label='mayormente-hablada'
        else: label='mixta'
        dom=max(M,T); opp=min(M,T)
        if dom>=4 and opp<=0.5 and nsrc>=2: conf='alta'
        elif dom>=3.5 and opp<=1.0 and nsrc>=2: conf='alta' if opp/dom<0.15 else 'media'
        elif dom>=2: conf='media'
        else: conf='baja'
        if label=='mixta' and conf=='alta': conf='media'
        if label=='mayormente-hablada' and p>0.2 and conf=='alta': conf='media'
        if label=='mayormente-musica' and p<0.8 and conf=='alta': conf='media'
    if label=='solo-musica' and 'radioarg' not in used and (x['type']!='online' or nsrc<3) and not re.search(r'(retro|hits|dance|non ?stop|autodj|cienradios|24 ?h)',sources['name']+' '+tags):
        label='mayormente-musica'; reasons.append('FM/AM con género declarado: no se asegura 100% musical sin más evidencia')
    if conf=='alta' and re.search(r'(radio nacional|\blra ?\d+|\blt ?\d+ nacional|\blv ?\d+ nacional|\bnacional (perito|rock|clasica|folklorica))',sources['name']):
        conf='media'; reasons.append('red Radio Nacional: grilla local no verificada → confianza media')
    return dict(p=round(p,2),label=label,conf=conf,reasons='; '.join(reasons)[:300],used=sorted(set(used)),web=web,icy=icy,rb=bool(rb))
if __name__=='__main__':
    import collections
    out=[classify(x) for x in S]
    print(collections.Counter((o['label'],o['conf']) for o in out))
