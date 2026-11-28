import json,os,sys,datetime,csv,collections
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import classify_format as c
now=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
MAN=c.MAN; rows=[]
import re
SO=json.load(open(os.path.join(c.R,'socials-from-sites.json')))
SC=json.load(open(os.path.join(c.R,'socials-confirmed.json')))
def okurl(u): return u if u and not re.search(r'profile\.php$|/sharer|/groups/',u) else None
for x in c.S:
    r=c.classify(x); m=MAN.get(x['id'])
    web=r['web']; icy=r['icy']
    ev=[]
    if r['rb']: ev.append('https://www.radio-browser.info/ (tags de la estación)')
    if web and (web.get('title') or web.get('description')) and 'web' in r['used']: ev.append(web['url'])
    if 'radioarg' in r['used']: ev.append(c.RA[x['id']]['url'])
    if icy and 'icy' in r['used']: ev.append('encabezados icy-* del stream: '+x['streams'][0]['url'])
    method='tags' if (r['used'] and set(r['used'])-{'name'}) else ('name-heuristic' if r['used'] else 'name-heuristic')
    if 'web' in r['used'] or 'radioarg' in r['used']: method='website'
    p,label,conf,reasons=r['p'],r['label'],r['conf'],r['reasons']
    if not r['used'] and x['type']=='am': reasons='sin metadatos útiles; AM no es decisivo'
    if not reasons: reasons='sin metadatos útiles'
    if m:
        p,label,conf,reasons=m['p'],m['label'],m['conf'],m['reason']; ev=m['urls']+[e for e in ev if e.startswith('http') and e not in m['urls']]; method=m.get('method','web-search')
    clear=(label in('solo-musica','mayormente-musica','mayormente-hablada')) and conf=='alta'
    so=SO.get(x['id'],{}); sc=SC.get(x['id'],{})
    links={'instagram':okurl(sc.get('instagram') or so.get('instagram')),'facebook':okurl(sc.get('facebook') or so.get('facebook'))}
    links['source']='buscador (resultado de búsqueda pública)' if (sc.get('instagram') or sc.get('facebook')) else ('enlace publicado en la web/ficha de la emisora' if (links['instagram'] or links['facebook']) else None)
    rows.append(dict(socialLinks=links,id=x['id'],name=x['name'],musicProbability=p,formatLabel=label,confidence=conf,reasons=reasons[:300],evidence=ev,method=method,checkedAt=now,available=bool(x['available']),needsConfirmation=bool(x['available'] and not clear)))
out=os.path.join(c.R,'..','public','data','station-format.json')
json.dump(rows,open(out,'w'),ensure_ascii=False,indent=1)
with open(os.path.join(c.R,'station-format.csv'),'w',newline='',encoding='utf-8') as f:
    w=csv.writer(f); w.writerow(['id','name','musicProbability','formatLabel','confidence','needsConfirmation','available','method','instagram','facebook','reasons','evidence','checkedAt'])
    for r in rows: w.writerow([r['id'],r['name'],r['musicProbability'],r['formatLabel'],r['confidence'],r['needsConfirmation'],r['available'],r['method'],r['socialLinks']['instagram'] or '',r['socialLinks']['facebook'] or '',r['reasons'],' | '.join(r['evidence']),r['checkedAt']])
if __name__=='__main__':
    print(len(rows),collections.Counter(r['formatLabel'] for r in rows))
    print(collections.Counter(r['method'] for r in rows))
    a=[r for r in rows if r['available']]
    print('avail',len(a),'needsConf',sum(r['needsConfirmation'] for r in a))
    print('clear music avail',sum(1 for r in a if r['formatLabel'] in('solo-musica','mayormente-musica') and r['confidence']=='alta'),'solo alta',sum(1 for r in a if r['formatLabel']=='solo-musica' and r['confidence']=='alta'),'talk alta',sum(1 for r in a if r['formatLabel']=='mayormente-hablada' and r['confidence']=='alta'))
