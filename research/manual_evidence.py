"""Manual (WebSearch) evidence, 2026-11-28. Each entry: ids -> verdict. Only what the cited pages say."""
import json
M={}
def add(ids,label,p,conf,reason,urls):
    for i in ids: M[i]=dict(label=label,p=p,conf=conf,reason=reason,urls=urls)
T='mayormente-hablada'; MM='mayormente-musica'; SM='solo-musica'
add(['ar-1089d9cc27'],T,0.04,'alta','Grilla oficial: solo programas hablados (Tenembaum, Sietecase, Noticias con Vos…)',['https://www.la1420.com.ar/programacion','https://amconvos.com.ar/programacion'])
add(['ar-ab9dbbe25e'],MM,0.92,'alta','Emisora musical (clásicos pop/rock/AC 80s-90s, 24 h); Streema: Adult Contemporary',['https://bluefm.com.ar/programacionblue/','https://es.streema.com/radios/Blue_100.7','https://radionations.com/ar/blue-100-7-fm/'])
add(['ar-fc9d676c1e'],T,0.25,'media','Grilla oficial mayormente programas hablados/temáticos; algunos musicales (Buena Onda, En Sol Mayor); géneros Talk/News/Variety',['https://radiodelpueblo.com.ar/','https://tuningaradio.com/es/stations/argentina/buenos-aires/radio-del-pueblo-am-830-buenos-aires-argentina/'])
add(['ar-39085c149c'],SM,0.96,'alta','Formato "Sólo música" (baladas y pop) 24 h según directorio; playlist continua',['https://radioarg.net/kiss-fm-rosario','https://radioarg.com/kiss-rosario/','https://emisoraenvivo.com/ar/radio-kiss-rosario'])
mitre=['https://radiomitre.cienradios.com/programacion-mitre/','https://myradioenvivo.ar/radio-mitre/programacion']
add(['ar-a8f42569c7','ar-0ecddadca5','ar-d273638bfe','ar-7aed62c283','ar-8e26535a3f'],T,0.06,'alta','Radio Mitre AM 790: grilla de noticias/periodismo/deportes (Feinmann, Bonelli, Leuco); algunos ciclos musicales nocturnos',mitre)
add(['ar-3b21ef27e6','ar-59c866b83d','ar-b69e2b8b66','ar-e34493e174','ar-2daa2be6f0','ar-85332b87e5','ar-255b46753d'],T,0.2,'media','Repetidora/afiliada de la marca Radio Mitre (grilla nacional hablada); la programación local no fue verificada',mitre)
r10=['https://www.radio10.com.ar/contenidos/programacion.html']
add(['ar-b77f29c6e4','ar-e34a65de9b'],T,0.06,'alta','Radio 10 AM 710: grilla oficial 100% hablada (Sylvestre, Duggan, Pazos…)',r10)
add(['ar-8efea3b848','ar-70ff1896fb','ar-05ab8de119','ar-bc8986a2a4','ar-9ff8ce4c8a','ar-1f32ddca18','ar-ca6cb88436','ar-fb8ad0eac8','ar-d086a87e74','ar-0224be6044'],T,0.2,'media','Marca Radio 10 (grilla hablada); no se verificó que este stream/filial sea la emisora central',r10)
lr=['https://www.lared.am/grilla']
add(['ar-18449fc96b','ar-36e877e902'],T,0.08,'alta','La Red AM 910: grilla de deportes, fútbol, rural y noticias',lr)
add(['ar-8697a62c01','ar-d781d33f3e','ar-f4b087bc3e','ar-104eea6653','ar-e68adb843e','ar-67f976b92d','ar-39dec88799','ar-3ef0ca1013','ar-99024cd069','ar-77c3b36b63','ar-dee71ac086','ar-8cd55ff9cd'],T,0.2,'media','Marca "La Red" (grilla nacional hablada); la filial local no fue verificada',lr)
c3=['https://www.cadena3.com/pagina/programas']
add(['ar-fd589d7bbd','ar-830a0c2bf7','ar-193a0b424b'],T,0.06,'alta','Cadena 3: grilla de informativos y magazines hablados 24 h',c3)
l100=['https://la100.cienradios.com/programacion-la-100/','https://myradioenvivo.ar/la-100/programacion']
add(['ar-3e859db47f','ar-72581bf6f4','ar-f5bf6a36ed','ar-e372533487','ar-20a5e13eb4','ar-d206003408','ar-03da70c965','ar-dcae88396d','ar-615c044a8c','ar-c518e66b96'],'mixta',0.55,'media','La 100: FM musical (lentos, retro, románticos) con magazines conducidos (El Club del Moro, Sarasa…)',l100)
add(['ar-428cb5daaa','ar-805f1f9cbf','ar-e690245ff7','ar-8f1028d18b','ar-b5d0b27608'],MM,0.9,'media','Canal temático de La 100 (género musical); no se verificó que carezca de locución',['https://myradioenvivo.ar/la-100/programacion'])
l40=['https://los40.com.ar/los40_argentina/programacion/','https://es.wikipedia.org/wiki/Los_40_(Argentina)','https://radioarg.net/los-40-principales']
add(['ar-f4fb9639cc','ar-b61cf072f6'],MM,0.93,'alta','LOS40 Argentina: formato "solo música" (éxitos); programas musicales conducidos',l40)
dis=['https://ar.radiodisney.com/','https://ar.radiocut.fm/radiostation/disney/listen/']
add(['ar-30575c7de2','ar-b0344821e8','ar-ff64a55d7e','ar-3738a90558'],MM,0.92,'alta','Radio Disney Argentina: grilla de bloques musicales (pop latino/internacional) 24 h',dis)
rn=['https://www.radionacional.com.ar/programacion-nacional-rock-fm93-7/']
add(['ar-47fe70e3d4','ar-627bb05dd2'],MM,0.75,'media','Nacional Rock: programas musicales conducidos de rock (hay locución/entrevistas)',rn)
rc=['https://www.radionacional.com.ar/programacion-sabado-28-de-noviembre-2/']
add(['ar-8cc62b06e5','ar-8b9cd003e4'],MM,0.8,'media','Nacional Clásica: programas musicales (jazz/clásica/ópera), con conducción',rc)
add(['ar-8a4a9e0382','ar-29d16433aa'],MM,0.75,'media','Nacional Folklórica: programas de folklore/tango/música popular, con conducción',['https://www.radionacional.com.ar/programacion-nacional-folklorica-fm98-7/'])
add(['ar-4c8ba34b76','ar-3a9535990e'],T,0.05,'alta','Continental AM 590: grilla de periodismo, fútbol y campo',['https://www.continental.com.ar/programacion'])
add(['ar-b0a9ee4143','ar-9744d9e4bb'],T,0.1,'alta','Nacional AM 870 (LRA1): grilla de noticias, periodismo y deportes (algunos radioteatros)',['https://www.radionacional.com.ar/programacion-am-870/'])
rp=['https://fmrockandpop.com/la-radio/programacion','https://myradioenvivo.ar/fm-rock-pop-95-9/programacion']
add(['ar-c73a9a5a79','ar-963f3eb332','ar-99f832faf8','ar-f19739b203','ar-65f7aa41c3'],'mixta',0.55,'media','Rock & Pop 95.9: programas conducidos (La Mañana…, Tardes Bestiales) y ciclos musicales (Rockola Club)',rp)
add(['ar-4cd989ef43','ar-368707d784','ar-8a32d8e29e','ar-a53f0c47da','ar-d8b0f7e582','ar-e218f992d0','ar-7ac3baf6c5','ar-5a43e52c5d'],SM,0.96,'alta','Canal temático de Cienradios (música 24 h por género); stream de AutoDJ',['https://ar.cienradios.com/'])
add(['ar-648905c8bd','ar-dedfe7e66e'],T,0.12,'alta','Radio Belgrano: grilla de campo, deportes y programas (algún espacio de tango)',['https://myradioenvivo.ar/belgrano-radio'])
add(['ar-b58bdd85c3'],T,0.12,'alta','Splendid AM 990: grilla de fútbol, economía, periodismo (franja de "Música y Noticias" de madrugada)',['https://splendidam990.com/la-radio/programacion'])
add(['ar-a2f3d263d5','ar-999b2b68d2','ar-fde35e236f','ar-3e819605a4'],MM,0.85,'media','Planet Music FM: formato musical Adult Contemporary/Top 40 (con locutores)',['https://www.planetmusic.fm/'])

add(['ar-692a5cfd01'],T,0.07,'alta','Rivadavia AM 630: grilla de periodismo/magazines hablados 24 h',['https://rivadavia.com.ar/la-radio/programacion'])
add(['ar-fd42638405'],MM,0.93,'alta','Metro Power Hits 95.1: "100% musical" (Hot AC/CHR), locuciones breves',['https://www.alphamedia.com.ar/medios/mph-fm-951','https://www.alphamedia.com.ar/noticias/llega-metro-power-hits-95-1-una-nueva-radio-del-grupo-alpha-media'])
add(['ar-e0c027d5f6'],MM,0.95,'alta','Aspen 102.3: "Pura música las 24 hs", poca locución (Wikipedia/La Nación/Clarín)',['https://www.fmaspen.com/','https://es.wikipedia.org/wiki/Aspen_102.3'])
add(['ar-8d5cd11505','ar-d6649fc77e'],MM,0.85,'media','Marca Aspen (formato "pura música"); la filial local no fue verificada',['https://www.fmaspen.com/'])
add(['ar-2997cbf67a'],T,0.12,'alta','Vorterix: grilla de programas hablados/humor/entretenimiento',['https://myradioenvivo.ar/vorterix/programacion','https://www.vorterix.com/'])
add(['ar-85f49d871a'],T,0.25,'media','Marca Vorterix (grilla hablada); la repetidora local no fue verificada',['https://www.vorterix.com/'])
add(['ar-4f92119a09','ar-1631543b48'],MM,0.7,'media','Metropolitana FM 95.3 (Mendoza): hits anglos con programas conducidos (Mañana Metropolitana, Metrosoft)',['https://www.raddios.com/12992-radio-online-metropolitana-fm-953-mendoza-argentina','https://www.metropolitanamedios.com/'])
add(['ar-b9e4b7ee4c','ar-76ecfaf490'],'mixta',0.6,'media','Pop Radio 101.5: música pop con programas de magazine/entretenimiento conducidos',['https://myradioenvivo.ar/pop-radio-101-5/programacion','https://www.popradio1015.com.ar/'])

def adds(ids,label,p_,conf,reason,urls):
    add(ids,label,p_,conf,reason,urls)
    for i in ids: M[i]['method']='social'
adds(['ar-8a9865a7c4'],T,0.25,'media','Instagram @elobservador1079 (capturado vía buscador): publicaciones sobre entrevistas y programas hablados ("hablamos con Guillermo Andino", "En #YComoSeguimos?"); no hay una segunda fuente independiente',['https://www.instagram.com/elobservador1079/','https://www.instagram.com/elobservador1079/p/DAJpy2LSS8l/','https://www.instagram.com/elobservador1079/reel/DLQQNADoP4L/'])
adds(['ar-0abf41be8e'],MM,0.8,'media','Instagram @radioshoppingok (vía buscador): "programas de radio y música", ciclos y DJs',['https://www.instagram.com/radioshoppingok/'])
adds(['ar-83096d08b5'],MM,0.75,'media','Instagram @radiocityfm (vía buscador): "Estación de FM... Formato Top 40... 24 horas de producción propia" (si es la misma emisora de Jujuy)',['https://www.instagram.com/radiocityfm/'])
json.dump(M,open('manual-evidence.json','w'),ensure_ascii=False,indent=1)
print(len(M))
