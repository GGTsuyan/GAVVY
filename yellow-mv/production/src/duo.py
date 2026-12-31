"""2026 - YELLOW, together. The flipbook with only pictures that have both people in them.
side by side -> small in big places -> places swapped -> close -> everything at once -> slows down into a kiss
usage: duo.py sheet OUT.jpg | duo.py chunks DIR | duo.py join DIR NAME      (SIZE=small for the first sheet)"""
import sys,os,json,glob,numpy as np,cv2,flip_prep_hits as Q,full as F
from concurrent.futures import ProcessPoolExecutor
P=F.P; F.T0=T0=205.026+8*4*60/79.076; F.N=N=728; F.FB.update({int(k):v for k,v in json.load(open(P+'/analysis/pairs.json')).items()})
f=P+'/analysis/music_analysis/hits_duo.json'
if not os.path.exists(f): json.dump(Q.hits(T0),open(f,'w'))
F.HITS=HITS=[tuple(h) for h in json.load(open(f))]; F.SWAP={}; F.WIDE_FACE={i:.03 for i in range(300,316)}
WIDE=[[301,302,315],[305,306,307],[308,309,310,311],[974,976],[1099,1112,1126],[1113,1114,1115],[2023,2025],[1213,1214,1215,1216],[1219,1224,1225,1226],[434,436],[1283,1285],[1330],[1352,1353],[1354,1375],[1532,1530],[727,728],[23,24],[50,53],[1629]]
CLOSE=[[941],[943],[949],[950,951,952],[1299,1301],[1302],[1660,1661,1662],[1663,1667],[519,520],[521,522,523,525],[518],[667,668],[670,677],[2005,2007,2008],[1950]]
FAR={302,305,306,308,309,311,49,51,52,17}           # too small in the picture to come this close
near=lambda f,s=1.4: min((h for h in HITS if h[1]>s),key=lambda h:abs(h[0]-f))[0]
A,B,C,D,E_=near(216),near(308),near(399),near(490),near(599)
HOLD={near(34):(1378,'2',8),near(149):(1326,'2',9),A:(301,'W',12),B:(2028,'2',10),C:(1303-1,'X',8),near(445):(669,'X',8),D:(974,'W',10),near(545):(789,'2',8)}
BLACK=[(A-5,A),(D-5,D)]; F.BEND={B-2:6,B-1:9}; F.HOLD=HOLD
END=[(E_+a,i,n) for a,i,n in ((0,788,6),(6,1818,6),(12,942,7),(19,1243,8),(27,496,9),(36,2027,11),(47,64,13),(60,1940,13),(73,1941,14),(87,1942,16),(103,1943,N-E_-103))]
SECT=[(0,A-5,'he',3.2),(A,B,'wide',3.6),(B,C,'she',3.3),(C,D-5,'close',3.6),(D,E_,'mix',2.4)]
gone={v[0] for v in HOLD.values()}|{i for _,i,_ in END}
pool=lambda R,x=(): [r for r in ([i for i in r if i not in gone and i not in x] for r in R) if r]
def pools():
    c={i for r in CLOSE for i in r}|{i for r in WIDE for i in r}|FAR; return dict(he=pool(F.HE,c),she=pool(F.SHE,c),wide=pool(WIDE),close=pool(CLOSE))
FIRST=[1355,1357,1358]
KIND=dict(he='2',she='2',wide='W',close='X')
def feat(a): i,k=a; x=F.pic(i,k)[0].astype(np.float32)/255; y=F.lum(x); return i,float(y.mean()),cv2.cvtColor(cv2.resize(x,(48,36),interpolation=3),cv2.COLOR_BGR2LAB).reshape(-1,3).mean(0).tolist()
def features():
    f=os.path.join(F.X.TMP,'duo_feat.json')
    if not os.path.exists(f):
        assert F.W==480,'measure with SIZE=small first'
        with ProcessPoolExecutor(4) as e: json.dump({i:(y,l) for i,y,l in e.map(feat,[(i,KIND[k]) for k,R in pools().items() for r in R for i in r],chunksize=4)},open(f,'w'))
    return {int(k):v for k,v in json.load(open(f)).items()}
def timeline(ft):
    p=pools(); kind={i:KIND[k] for k,R in p.items() for r in R for i in r}; T=[]
    for a,b,name,t in SECT:
        R=p[name] if name!='mix' else p['he']+p['she']+p['wide']+p['close']; have=sum(map(len,R)); q=t; c=F.cuts(a,b,q)
        while sum(1 for x in c if x[1])>have: q*=1.03; c=F.cuts(a,b,q)
        n=sum(1 for x in c if x[1]); L=F.flow(R,ft,n,a) if name!='he' else FIRST+F.flow([r for r in R if r[0]!=FIRST[0]],ft,n-len(FIRST),len(FIRST)*3); print(name,n,'of',have,'tempo',round(q,2)); it=iter(L)
        for f,k in c: T.append((f,*HOLD[f][:2],'hold') if k is None else (f,i:=next(it),kind[i],''))
        for k in p: p[k]=[r for r in ([i for i in r if i not in L] for r in p[k]) if r]
    T=[(f,{53:1353}.get(i,i),k,o) for f,i,k,o in T]          # same slot, both fully in the picture
    T+=[(a,None,'','') for a,b in BLACK]+[(f,i,'2','slow') for f,i,n in END]; T.sort(key=lambda t:t[0]); return [(f,(T[k+1][0] if k+1<len(T) else N)-f,i,k2,o) for k,(f,i,k2,o) in enumerate(T)]
if __name__=='__main__':
    if sys.argv[1]=='join': F.join(os.path.abspath(sys.argv[2]),sys.argv[3]); sys.exit()
    T=timeline(features()); assert T[0][0]==0 and sum(t[1] for t in T)==N and min(t[1] for t in T)>0; ids=[t[2] for t in T if t[2]]; print('pictures',len(ids),'repeats',sorted({i for i in ids if ids.count(i)>1}),'shortest',min(t[1] for t in T),'seconds',round(N/30,1),'per s',round(sum(t[0]<E_ for t in T)/E_*30,1),'marks',A,B,C,D,E_)
    with ProcessPoolExecutor(4) as e:
        if sys.argv[1]=='sheet':
            c=list(e.map(F.cell,T,chunksize=3)); c+=[c[0]*0]*(-len(c)%13); [cv2.imwrite(sys.argv[2].replace('.jpg',f'{k//117}.jpg'),np.vstack([np.hstack(c[j:j+13]) for j in range(k,min(k+117,len(c)),13)]),[1,86]) for k in range(0,len(c),117)]
        else:
            d=os.path.abspath(sys.argv[2]); os.makedirs(d,exist_ok=True); list(e.map(F.chunk,[(f'{d}/c{k//8:03d}.mkv',T[k:k+8]) for k in range(0,len(T),8)]))
