import json,re
from pathlib import Path
from PIL import Image
J=json.load(open(Path(__file__).parent/'out'/'c-data.json'))
def L(c):
    f=lambda v:(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4); r,g,b=[f(x/255) for x in c[:3]]; return .2126*r+.7152*g+.0722*b
bad=[];n=0;mn=99
for j in J:
    im=Image.open(j['f']).convert('RGB')
    for t in j['T']:
        c=[float(x) for x in re.findall(r'[\d.]+',t['c'])][:3]
        if not t['c'].startswith('rgb'): continue
        box=im.crop((int(t['x']),int(t['y'])+2,int(t['x']+t['w'])+1,int(t['y']+t['h'])-1))
        px=sorted(L(p) for p in box.getdata()); 
        if not px: continue
        lt=L(c); k=min((max(lt,q)+.05)/(min(lt,q)+.05) for q in (px[int(len(px)*.95)],px[int(len(px)*.05)]))
        need=3 if t['s']>=24 or (t['s']>=18.6 and t['b']>=700) else 4.5; n+=1; mn=min(mn,k)
        if k<need: bad.append((round(k,2),j['id'],j['h'],j['y'],t['t'],t['c']))
bad.sort(); print(n,'Texte, Minimum',round(mn,2),'unter Soll:',len(bad)); [print(b) for b in bad[:25]]
from collections import Counter
print(Counter((b[1],b[2],b[3]) for b in bad if b[0]<1.05).most_common(12)); print(Counter((b[1],b[2]) for b in bad if b[0]>=1.05).most_common(20)); print([b for b in bad if b[0]>=1.05][:25])
