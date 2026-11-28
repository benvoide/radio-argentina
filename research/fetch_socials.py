"""Extract public Instagram/Facebook links from station homepages (links the station itself publishes). No social site is fetched."""
import json,re,urllib.parse,urllib.robotparser,requests
from concurrent.futures import ThreadPoolExecutor
from bs4 import BeautifulSoup
UA="RadioArgentinaResearch/0.1 (personal project; reads public homepage links only)"
S=json.load(open('../public/data/stations.json'))['stations']
rp={}
def robots(host,scheme):
    if host in rp: return rp[host]
    r=urllib.robotparser.RobotFileParser()
    try:
        resp=requests.get(f"{scheme}://{host}/robots.txt",headers={'User-Agent':UA},timeout=6)
        r.parse(resp.text.splitlines() if resp.status_code==200 and 'html' not in resp.headers.get('content-type','') else [])
    except Exception: r.parse([])
    rp[host]=r; return r
BAD=re.compile(r'(sharer|share\.php|/share|intent|login|plugins|dialog|tr\?|/p/|/reel|/explore|facebook\.com/?$|instagram\.com/?$|/tr$|developers|policies|help)',re.I)
def norm(u):
    u=u.split('?')[0].split('#')[0].rstrip('/')
    return u
def job(x):
    u=x['website']; res={'instagram':None,'facebook':None}
    if not u: return x['id'],res
    p=urllib.parse.urlparse(u)
    if 'facebook.com' in p.netloc: return x['id'],{'instagram':None,'facebook':norm(u)}
    if 'instagram.com' in p.netloc: return x['id'],{'instagram':norm(u),'facebook':None}
    try:
        if not robots(p.netloc,p.scheme).can_fetch(UA,u): return x['id'],res
        r=requests.get(u,headers={'User-Agent':UA},timeout=8,stream=True)
        raw=r.raw.read(400000,decode_content=True); r.close()
        s=BeautifulSoup(raw,'lxml')
        for a in s.find_all('a',href=True):
            h=a['href']
            m=re.match(r'https?://(www\.|m\.|es-la\.|es-es\.)?(instagram|facebook)\.com/[^\s"\']+',h)
            if not m or BAD.search(h): continue
            k=m.group(2)
            if not res[k]: res[k]=norm(h)
    except Exception: pass
    return x['id'],res
with ThreadPoolExecutor(16) as ex: out=dict(ex.map(job,S))
json.dump(out,open('socials-from-sites.json','w'),ensure_ascii=False)
print(sum(1 for v in out.values() if v['instagram']),sum(1 for v in out.values() if v['facebook']),sum(1 for v in out.values() if v['instagram'] or v['facebook']))
