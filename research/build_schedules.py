"""Extracts published programming grids (grilla) from a few station sites. Only data present on the page."""
import json,re,requests,datetime
from bs4 import BeautifulSoup
UA="RadioArgentinaResearch/0.1 (personal project; reads public programming page)"
now=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
DAYS=['mon','tue','wed','thu','fri','sat','sun']
ES={'lunes':'mon','martes':'tue','miercoles':'wed','miércoles':'wed','jueves':'thu','viernes':'fri','sabado':'sat','sábado':'sat','domingo':'sun'}
def lines(url):
    r=requests.get(url,headers={'User-Agent':UA},timeout=20); r.raise_for_status()
    s=BeautifulSoup(r.text,'lxml')
    for t in s(['script','style','nav','footer']): t.decompose()
    return [re.sub(r'\s+',' ',l).strip() for l in s.get_text('\n').split('\n') if l.strip()]
def hhmm(t):
    h,m=t.split(':')[:2]; return f"{int(h):02d}:{m}"
def blocks_from_entries(entries):
    """entries: list of (start,name,hosts) in page order; split into day blocks where time decreases."""
    blocks=[];cur=[];prev=-1
    for e in entries:
        v=int(e[0][:2])*60+int(e[0][3:])
        if v<=prev and cur: blocks.append(cur);cur=[]
        cur.append(e);prev=v
    if cur: blocks.append(cur)
    return blocks
def to_programs(blockmap):
    """blockmap: day->list of (start,name,hosts) sorted; end=next start (last -> 00:00). Group identical days."""
    sig={}
    for d,b in blockmap.items():
        progs=[]
        for i,(s,n,h) in enumerate(b):
            e=b[i+1][0] if i+1<len(b) else '00:00'
            progs.append((n,s,e,tuple(h) if h else None))
        sig.setdefault(tuple(progs),[]).append(d)
    out=[]
    for progs,days in sig.items():
        days=sorted(days,key=DAYS.index)
        for n,s,e,h in progs:
            p={'name':n,'days':days,'start':s,'end':e}
            if h: p['hosts']=h
            out.append(p)
    return out
def radio10(url):
    L=lines(url); i=next(k for k,l in enumerate(L) if re.fullmatch(r'\d\d:\d\d',l))
    ent=[];k=i
    while k<len(L):
        if re.fullmatch(r'\d\d:\d\d',L[k]):
            j=k+1;seg=[]
            while j<len(L) and not re.fullmatch(r'\d\d:\d\d',L[j]) and len(seg)<4: seg.append(L[j]);j+=1
            if len(seg)>=2: ent.append((L[k],seg[1],[x.strip() for x in re.split(r' y |, ',seg[0])]))
            k=j
        else: k+=1
        if k<len(L) and L[k] in('Videos','Repetidoras','Contacto'): break
    bl=blocks_from_entries(ent)
    assert len(bl)>=7,len(bl)
    order=['sat','sun','mon','tue','wed','thu','fri']
    return to_programs({d:bl[n] for n,d in enumerate(order)})
def lared(url):
    L=lines(url); i=L.index('Grilla semanal')
    ent=[];k=i
    while k<len(L):
        if re.fullmatch(r'\d\d:\d\d',L[k]):
            j=k+1;seg=[]
            while j<len(L) and not re.fullmatch(r'\d\d:\d\d',L[j]) and len(seg)<3: seg.append(L[j]);j+=1
            host=None
            if len(seg)>=2 and seg[1].lower().startswith('con '): host=[seg[1][4:].strip()]
            ent.append((L[k],seg[0].title() if seg[0].isupper() else seg[0],host)); k=j
        else: k+=1
    # stop at footer junk: keep first 7 blocks
    bl=blocks_from_entries(ent)[:7]
    assert len(bl)==7,len(bl)
    order=['sat','sun','mon','tue','wed','thu','fri']
    return to_programs({d:bl[n] for n,d in enumerate(order)})
def continental(url):
    L=lines(url); out=[];day=None
    i=L.index('Programación')
    cur=None
    for k in range(i,len(L)):
        l=L[k]
        if l.lower() in ES and l.lower()==l.lower(): 
            day=ES[l.lower()];continue
        l2=l.strip()
        if day is None and l2 in ES: day=ES[l2]
        m=re.fullmatch(r'De (\d\d:\d\d):\d\d a (\d\d:\d\d):\d\d',l)
        if m and day:
            name=L[k-1]; desc=L[k+1] if k+1<len(L) else ''
            p={'name':name,'days':[day],'start':m.group(1),'end':m.group(2)}
            mm=re.match(r'(?i)^con (.+?)(?: y gran equipo)?\.?$',desc)
            if mm: p['hosts']=[x.strip() for x in re.split(r', | y ',mm.group(1)) if x.strip()]
            out.append(p)
    # merge identical programs across days
    g={}
    for p in out: g.setdefault((p['name'],p['start'],p['end'],tuple(p.get('hosts',[]))),[]).append(p['days'][0])
    res=[]
    for (n,s,e,h),days in g.items():
        p={'name':n,'days':sorted(set(days),key=DAYS.index),'start':s,'end':e}
        if h: p['hosts']=list(h)
        res.append(p)
    return res
def la1420(url):
    L=lines(url); i=L.index('Programación'); res=[]
    k=i+1
    while k<len(L)-2:
        m=re.match(r'^(.+?) de (\d\d:\d\d) a (\d\d:\d\d) hs$',L[k+2]) if k+2<len(L) else None
        if m and L[k+1].lower().startswith('con '):
            ds=[]; txt=m.group(1).lower()
            if ' a ' in txt:
                a,b=[x.strip() for x in txt.split(' a ')]; ds=DAYS[DAYS.index(ES[a]):DAYS.index(ES[b])+1]
            else: ds=[ES[x.strip()] for x in re.split(r',| y ',txt) if x.strip()]
            res.append({'name':L[k],'days':ds,'start':m.group(2),'end':m.group(3),'hosts':[x.strip() for x in re.split(r' y |, ',L[k+1][4:])]})
            k+=3
        else: k+=1
    return res
SITES=[
 (['ar-1089d9cc27'],'https://www.la1420.com.ar/programacion',la1420),
 (['ar-b77f29c6e4','ar-e34a65de9b'],'https://www.radio10.com.ar/contenidos/programacion.html',radio10),
 (['ar-18449fc96b','ar-36e877e902'],'https://www.lared.am/grilla',lared),
 (['ar-4c8ba34b76','ar-3a9535990e'],'https://www.continental.com.ar/programacion',continental),
]
out={}
for ids,url,fn in SITES:
    try:
        progs=fn(url)
    except Exception as e:
        print('FAIL',url,repr(e)); continue
    print(url,len(progs))
    for i in ids: out[i]={'sourceUrl':url,'checkedAt':now,'timezone':'America/Argentina/Buenos_Aires','note':'Grilla publicada por la emisora; indica qué debería estar en el aire, no confirma el contenido actual (mostrar como "según grilla").','programs':progs}
json.dump(out,open('../public/data/schedules.json','w'),ensure_ascii=False,indent=1)
