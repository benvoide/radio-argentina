import json,re,sys,time,urllib.parse,urllib.robotparser,requests
from concurrent.futures import ThreadPoolExecutor
from bs4 import BeautifulSoup
UA="RadioArgentinaResearch/0.1 (personal project; reads public homepage metadata only)"
s=json.load(open('../public/data/stations.json'))['stations']
rp={}
def robots(host,scheme):
    if host in rp: return rp[host]
    r=urllib.robotparser.RobotFileParser()
    try:
        resp=requests.get(f"{scheme}://{host}/robots.txt",headers={'User-Agent':UA},timeout=6)
        if resp.status_code==200 and 'html' not in resp.headers.get('content-type','') : r.parse(resp.text.splitlines())
        elif resp.status_code>=400: r.parse([])
        else: r.parse([])
    except Exception: r.parse([])
    rp[host]=r; return r
def job(x):
    u=x['website']
    if not u or 'facebook.com' in u or 'instagram.com' in u or 'twitter.com' in u or 'x.com/' in u: return x['id'],None
    p=urllib.parse.urlparse(u)
    try:
        if not robots(p.netloc,p.scheme).can_fetch(UA,u): return x['id'],{'url':u,'skipped':'robots'}
        r=requests.get(u,headers={'User-Agent':UA,'Accept-Language':'es'},timeout=8,stream=True)
        raw=r.raw.read(250000,decode_content=True)
        r.close()
        soup=BeautifulSoup(raw,'lxml')
        def m(n):
            t=soup.find('meta',attrs={'name':n}) or soup.find('meta',attrs={'property':n})
            return (t.get('content') or '').strip()[:400] if t else ''
        return x['id'],{'url':u,'status':r.status_code,'title':(soup.title.string or '').strip()[:200] if soup.title and soup.title.string else '','description':m('description') or m('og:description'),'keywords':m('keywords')}
    except Exception as e:
        return x['id'],{'url':u,'error':type(e).__name__}
with ThreadPoolExecutor(16) as ex:
    out=dict(ex.map(job,s))
json.dump(out,open('website-evidence.json','w'),ensure_ascii=False)
print(sum(1 for v in out.values() if v and v.get('title') or v and v.get('description')),len(out))
