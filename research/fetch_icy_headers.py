import json,requests
from concurrent.futures import ThreadPoolExecutor
UA="RadioArgentinaResearch/0.1"
s=json.load(open('../public/data/stations.json'))['stations']
def job(x):
    if not x['available']: return x['id'],None
    for st in x['streams']:
        if not st.get('ok') or st.get('hls'): continue
        try:
            r=requests.get(st['url'],headers={'User-Agent':UA,'Icy-MetaData':'0'},timeout=8,stream=True)
            h={k.lower():v for k,v in r.headers.items() if k.lower().startswith('icy-')}
            r.close()  # headers only, no audio read
            if h: return x['id'],{k:v[:200] for k,v in h.items() if k in('icy-name','icy-genre','icy-description')}
        except Exception: pass
    return x['id'],None
with ThreadPoolExecutor(20) as ex: out=dict(ex.map(job,s))
json.dump(out,open('icy-headers.json','w'),ensure_ascii=False)
print(sum(1 for v in out.values() if v and (v.get('icy-genre') or v.get('icy-description'))),len(out))
