import json,re,requests,time
from concurrent.futures import ThreadPoolExecutor
from bs4 import BeautifulSoup
UA="RadioArgentinaResearch/0.1 (personal project; reads public station pages only)"
S=json.load(open('../public/data/stations.json'))['stations']
T=[x for x in S if x['website'] and 'radioarg.net/' in x['website']]
def job(x):
    u=x['website']
    try:
        r=requests.get(u,headers={'User-Agent':UA},timeout=12)
        s=BeautifulSoup(r.text,'lxml')
        for t in s(['script','style']): t.decompose()
        lines=[l.strip() for l in s.get_text('\n').split('\n') if l.strip()]
        d={'url':u,'status':r.status_code}
        if 'Formato:' in lines:
            d['formato']=lines[lines.index('Formato:')+1]
        if 'Información' in lines:
            d['info']=lines[lines.index('Información')+1][:300]
        if 'Programación' in lines:
            i=lines.index('Programación'); progs=[]
            j=i+1
            while j<len(lines)-1:
                m=re.match(r'^(\d{1,2}:\d{2}) - (\d{1,2}:\d{2})$',lines[j])
                if m: progs.append([m.group(1),m.group(2),lines[j+1]]); j+=2
                else: j+=1
                if len(progs)>80: break
            d['programs']=progs
        return x['id'],d
    except Exception as e: return x['id'],{'url':u,'error':type(e).__name__}
with ThreadPoolExecutor(6) as ex: out=dict(ex.map(job,T))
json.dump(out,open('radioarg-pages.json','w'),ensure_ascii=False)
import collections
print(len(out),collections.Counter(v.get('formato') for v in out.values()).most_common(),sum(1 for v in out.values() if v.get('programs')))
