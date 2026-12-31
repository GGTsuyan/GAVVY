"""2026 - YELLOW, the flipbook. Photos only: faces are nailed to fixed spots while the places change.
her on the right spot -> him on the left spot -> the two flip faster and faster -> together in one photo -> close -> places swapped -> all colours -> slows down into a kiss
usage: full.py sheet OUT.jpg | full.py chunks DIR | full.py join DIR NAME"""
import sys,os,json,glob,subprocess,numpy as np,cv2,fast as X
from concurrent.futures import ProcessPoolExecutor
from fast import F,P,PH,lum
from flip_grade import grade
X.W,X.H=W,H=(1440,1080) if os.environ.get('SIZE','full')=='full' else (480,360)
T0,N=214.1312,1183; FB={int(k):v for k,v in json.load(open(P+'/analysis/faces.json')).items()}; HITS=[tuple(h) for h in json.load(open(P+'/analysis/music_analysis/hits_flip.json'))]
RX,LX,EY=.632,.368,.41

# ---------- the photos, in runs from the same place (a run plays as stop-motion)
HER=[[129,133],[217,218,220,221],[273,276,277,279],[137,139,147],[422,424,425,427],[443,445,447,448],[566,568,572,576],[149,152],[607,608,609],[732,738,741],[781,783,786],[791,793,797],[917,921,922],[1054,1053,1064],[1344,1346,1348],[210,212,214],[363,365,369],[625,628,630,633],[1070,1074,1081],[1570,1573,1579,1583],[25,26],[584,583,569],[1701,1702,1706],[508,509,514,516],[1675,1678,1691]]
ALT_HER=[[1636,1637,1639],[1428,1430],[1915,1916],[778,779],[1454],[1645,1647],[1653,1654],[72,74],[1188],[1200],[1578],[1584],[864],[867],[965],[1659],[1927],[1932],[15],[610],[43]]
HIM=[[245,247,244,241],[453,454,451],[1131,1135,1149,1150],[753,755,109],[1641,1644,1643]]
ALT_HIM=[[1854,1857,1858],[1458,1399],[1860,1861],[1872,1873],[1125],[432],[106],[1148],[772],[1888],[1881],[1853],[1859],[1877],[1862],[1875]]
CLOSE=[780,1763,1946,258,1782,457,1609,701,944,1708,1333,1272,1948,31,526,1769,961,912,1764,1313,937,1350]
def runs(L,n):
    o=[]; g=[]
    for i in sorted(L):
        if g and (i-g[-1]>14 or len(g)==n): o.append(g); g=[]
        g.append(i)
    return o+[g]
HE=runs([1217,1235,1364,1276,1624,1245,1322,435,1820,1604,1937,1370,1625,1324,1365,1631,1241,1358,1944,1605,1301,1222,1359,1362,1367,1372,1236,1627,1363,1938,1275,1328,1325,1361,1374,1936,1815,1321,1373,1630,63,65,1212,1234,1239,1223,1277,1323,1360,1366,1368,1371,1376,1377,1379,1380,1528,1529,1623,1626,1628,1816,1817,1819,1934,1935,1939,1660,1667,943,950,952,1355,1357,1302,951,1237,1242,1606,941,2007,1663],3)
SHE=runs([2024,725,1291,669,1822,495,670,1290,723,674,1826,497,1292,671,498,420,726,1823,494,1289,668,724,1821,666,665,672,673,675,1284,1286,1293,1824,1825,518,521,525,2026,667,677,1334,1288,519,522,17],3)
RAIN=[1282,1283,1175,1468,1310,1312,1315,1309,1297,1298,233,500,505,507,611,1295,1337,1338,1336,1340,795,787,745,1648,1830,1831,1834,1836,1455,1460,1461,1466,1467,1158,1170,1062,1065,1080,1520,20,21,1296,1583,1455]
HOLD={33:(155,'R',8),124:(135,'R',9),216:(1642,'L',9),398:(1238,'2',13),489:(1378,'2',8),604:(1326,'2',8),671:(1598,'C',9),763:(2028,'2',10),854:(789,'2',9),945:(1669,'2',9)}
BLACK=[(392,398),(758,763)]
END=[(1054,788,6),(1060,1818,6),(1066,942,7),(1073,1243,8),(1081,496,9),(1090,2027,11),(1101,64,13),(1114,1940,13),(1127,1941,14),(1141,1942,16),(1157,1943,26)]
DIM={505:.91,1158:.90}     # a touch darker, so light and dark never swing more than three times a second
SWAP={1769:1599,21:1313,20:1311,576:583,867:1932}     # better looking picture, same slot
BEND={390:6,391:9,670:7,944:7}
SECT=[(0,171,'her',3.3),(171,239,'him',3.4),(239,392,'alt',0),(398,671,'he',3.05),(671,758,'close',3.7),(763,945,'she',3.1),(945,1054,'rain',2.35)]

# ---------- where a photo sits
def box(i,kind):
    v=FB[i]; q=max(v,key=lambda f:f['him']-f['her'] if kind=='L' else f['her']-f['him']) if len(v)>1 else v[0]; return q['box']
WIDE_FACE={}          # face height in wide shots, as a share of the picture
who_c=lambda i,k:k=='C' and i in (1946,1948,780,1782,1609,1333,944)
def light(x,B,fs,k):
    """expose for the faces first, the scene second: flash never bleaches them, backlight never buries them"""
    y=np.clip(lum(x),0,1); v=[]
    for f in fs[:2]:
        b=f['box']; c=B[:,:2]@(np.array([b[0]+b[2]/2,b[1]+b[3]*.55])*k)+B[:,2]; r=b[3]*k*np.hypot(B[0,0],B[1,0])*.30; p=y[int(max(0,c[1]-r)):int(max(1,c[1]+r)),int(max(0,c[0]-r)):int(max(1,c[0]+r))]
        if p.size>50: v.append(float(p.mean()))
    g=X.expo(x,.41,0)
    if v: g=g**.4*float(np.clip(.47/max(np.mean(v),.03),.5,2.3))**.6; g=min(g,.60/max(max(v),.03),max(.47/max(float(y.mean()),.03),.8),.93/max(float(np.percentile(y,85)),.03))
    if len(fs)==2 and fs[0]['box'][3]<130: g=min(g,1.3*X.expo(x,.41,0))          # tiny faces: lift them, keep the scene
    return float(np.clip(g,.45,2.3))
def place(im,i,kind,fh=None):
    h,w=im.shape[:2]; e=lambda b:np.array([(b[4]+b[6])/2,(b[5]+b[7])/2])
    if kind=='W':          # wide: as much of the place as fits, the pair near the middle
        a,b=[q['box'] for q in FB[i]][:2]; m=(e(a)+e(b))/2; s=max(1.01*W/w,1.01*H/h,min(1.75*H/1080,WIDE_FACE.get(i,.085)*H/((a[3]+b[3])/2))); r=0.; T=np.array([.5*W,.60*H])
    elif kind in '2X':
        RX,LX,EY,lo,hi=(globals()['RX'],globals()['LX'],globals()['EY'],.24,.43) if kind=='2' else (.70,.30,.44,.36,.66)
        a,b=sorted([q['box'] for q in FB[i]],key=lambda b:b[0])[:2]; d=e(b)-e(a); s=(RX-LX)*W/np.hypot(*d); r=np.clip(-np.arctan2(d[1],d[0]),-.16,.16); f=(a[3]+b[3])/2*s; s*=np.clip(f,lo*H,hi*H)/f; m=(e(a)+e(b))/2; T=np.array([.5*W,EY*H])
    else:
        who='L' if kind=='L' or who_c(i,kind) else 'R'; b=box(i,who); m=e(b); T=np.array([{'R':RX,'L':LX,'C':.5}[kind]*W,(EY if kind!='C' else .42)*H]); s=(fh or (.62 if kind=='C' else .37))*H/b[3]; r=np.clip(-np.arctan2(b[7]-b[5],b[6]-b[4]),-.14,.14)
    def A(s,r): c,q=s*np.cos(r),s*np.sin(r); return np.array([[c,-q,T[0]-c*m[0]+q*m[1]],[q,c,T[1]-q*m[0]-c*m[1]]])
    def gap(A): I=cv2.invertAffineTransform(A); q=(I[:,:2]@np.array([[0,W,W,0],[0,0,H,H]])).T+I[:,2]; return q,min(q[:,0].min(),q[:,1].min(),w-q[:,0].max(),h-q[:,1].max())
    k=1.
    while gap(A(s*k,r))[1]<0 and k<1.22: k*=1.015
    M=A(s*k,r); q,g=gap(M)
    while g<0 and (np.ptp(q[:,0])>w or np.ptp(q[:,1])>h): r*=.7; k*=1.02; M=A(s*k,r); q,g=gap(M)
    if g<0: d=np.array([max(0,-q[:,0].min())-max(0,q[:,0].max()-w),max(0,-q[:,1].min())-max(0,q[:,1].max()-h)]); M[:,2]-=M[:,:2]@d
    return M,s*k
def pic(i,kind,z=(1.,)):
    """graded frames of one photo, one per zoom value"""
    im=X.photo(i,2800); M,s=place(im,i,kind); c=np.array([{'R':RX,'L':LX}.get(kind,.5)*W,EY*H]); k=min(1,s*1.4)
    if k<1: im=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA); M=M.copy(); M[:,:2]/=k
    o=[]; g=None
    for q in z:
        B=M.copy(); B[:,:2]*=q; B[:,2]=c+(M[:,2]-c)*q; x=cv2.warpAffine(im,B.astype(F),(W,H),flags=cv2.INTER_LANCZOS4 if s>1.05 else cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT_101).astype(F)/255
        if s>1.2: x=x+min(.55,.55*(2.6/s)**2)*(x-cv2.GaussianBlur(x,(0,0),1.1*s*H/1080))
        if g is None: g=light(x,B,FB[i] if kind in '2XW' else [dict(box=box(i,'L' if kind=='L' or who_c(i,kind) else 'R'))],k)
        o.append((np.clip(grade(x*g)*DIM.get(i,1),0,1)*255+.5).astype(np.uint8))
    return o
def feat(a): i,k=a; x=pic(i,k)[0].astype(F)/255; y=lum(x); lab=cv2.cvtColor(cv2.resize(x,(48,36),interpolation=3),cv2.COLOR_BGR2LAB).reshape(-1,3); return i,float(y.mean()),lab.mean(0).tolist()

# ---------- timeline
def cuts(a,b,tempo):
    skip={f for h,(_,_,n) in HOLD.items() for f in range(h+1,h+n)}; e=sorted({a,b}|{h for h,_ in HITS if a<h<b and h not in skip}|{h+v[2] for h,v in HOLD.items() if a<=h<b}|{h for h in HOLD if a<=h<b}); e=[f for k,f in enumerate(e) if k in (0,len(e)-1) or (f in HOLD) or (f-e[k-1]>=2 and b-f>=2 and not(k+1<len(e) and e[k+1] in HOLD and e[k+1]-f<2))]; o=[]
    for u,v in zip(e,e[1:]):
        if u in HOLD: o.append((u,None)); continue
        n=max(1,int(round((v-u)/(tempo(u) if callable(tempo) else tempo)))); n=min(n,max(1,(v-u)//2)); o+=[(round(u+(v-u)*j/n),1) for j in range(n)]
    return o
def flow(R,ft,n,f0,far=2):
    """order runs so brightness drifts in slow waves instead of strobing, and the place always changes"""
    R=[list(r) for r in R]; out=[]; f=f0
    while R and len(out)<n:
        L=.40+.13*np.sin(2*np.pi*f/70); m=lambda r:np.mean([ft[i][0] for i in r]); last=out[-7:]
        r=min(R,key=lambda r:abs(m(r)-L)*2+sum(.09 for i in last if abs(i-r[0])<34)-.0012*(np.hypot(*(np.array(ft[r[0]][1][1:])-np.array(ft[out[-1]][1][1:]))) if out else 0)); R.remove(r); out+=r; f+=len(r)*3.2
    return out[:n]
def timeline(ft):
    T=[]
    for a,b,name,tempo in SECT:
        t=(lambda f:4.6-2.4*(f-239)/153) if name=='alt' else tempo; C=cuts(a,b,t); n=sum(1 for c in C if c[1])
        have={'her':sum(map(len,HER)),'him':sum(map(len,HIM)),'he':sum(map(len,HE)),'she':sum(map(len,SHE)),'close':len(CLOSE),'rain':len(set(RAIN)-{1295,1583}),'alt':sum(map(len,ALT_HER))+sum(map(len,ALT_HIM))}[name]
        for j in range(60):
            if n<=have: break
            q=1+.03*(j+1); C=cuts(a,b,(lambda f:t(f)*q) if callable(t) else t*q); n=sum(1 for c in C if c[1])
        if name in ('her','him','he','she'): L=[(i,{'her':'R','him':'L'}.get(name,'2')) for i in flow({'her':HER,'him':HIM,'he':HE,'she':SHE}[name],ft,n,a)]
        elif name=='close': L=[(i,'C') for i in CLOSE]
        elif name=='rain': L=rainbow(ft,n)
        else:          # three and three, two and two, one and one
            p,q=[x for r in ALT_HER for x in r],[x for r in ALT_HIM for x in r]; L=[]; k=0
            for m in (3,2,2,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1): L+=[(x,'R') for x in p[:m]]+[(x,'L') for x in q[:m]]; p,q=p[m:],q[m:]
        if len(L)<n: print('short',name,len(L),n)
        it=iter(L); prev=None
        for f,c in C:
            if c is None: i,k,_=HOLD[f]; T.append((f,i,k,'hold'))
            else:
                e=next(it,None)
                if e: T.append((f,e[0],e[1],''))
    T+=[(a,None,'','') for a,b in BLACK]+[(f,i,'2','slow') for f,i,n in END]; T=[(f,SWAP.get(i,i),k,o) for f,i,k,o in T]; T.sort(); return [(f,(T[k+1][0] if k+1<len(T) else N)-f,i,k2,o) for k,(f,i,k2,o) in enumerate(T)]
def rainbow(ft,n):
    """red to orange, yellow, green, blue, violet, pink"""
    L=list(dict.fromkeys(i for i in RAIN if i not in (1295,1583))); hue=lambda i:(np.degrees(np.arctan2(ft[i][1][2],ft[i][1][1]))-10)%360; 
    return [(i,'L' if i in (1282,1283,1175,1468) else 'R') for i in sorted(L,key=hue)][:n]
def used(): return sorted({(i,'R') for r in HER+ALT_HER for i in r}|{(i,'L' if i in (1282,1283,1175,1468) else 'R') for i in RAIN if i in FB}|{(i,'L') for r in HIM+ALT_HIM for i in r}|{(i,'2') for r in HE+SHE for i in r})
def features():
    f=os.path.join(X.TMP,'flip_feat.json')
    if not os.path.exists(f):
        assert W==480,'measure with SIZE=small first'
        with ProcessPoolExecutor(4) as e: json.dump({i:(y,l) for i,y,l in e.map(feat,used(),chunksize=4)},open(f,'w'))
    return {int(k):v for k,v in json.load(open(f)).items()}

# ---------- output
def frames(a):
    f,n,i,k,o=a
    if i is None: return [np.zeros((H,W,3),np.uint8)]*n
    s=dict(HITS).get(f,0)
    z=[1.07-.07*(1-(1-min(1,j/7))**3) for j in range(n)] if o=='hold' else [1+.035*j/max(1,n-1) for j in range(n)] if o=='slow' and n>9 else [1.045]+[1.]*(n-1) if s>1.45 and n>2 else [1.]*n
    u=sorted(set(z)); R=dict(zip(u,pic(i,k,u))); return [R[q] for q in z]
def cell(a):
    f,n,i,k,o=a; x=frames((f,1,i,k,''))[0]; c=cv2.resize(x,(200,150),interpolation=3)
    for q,t in (((0,0,0),3),((0,255,255),1)): cv2.putText(c,f'{f} {i} n{n}',(4,13),0,.4,q,t)
    return c
def chunk(a):
    p,L=a
    if os.path.exists(p): return
    w=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','30','-i','-','-c:v','libx264rgb','-qp','0','-preset','ultrafast','-threads','1',p+'.part.mkv'],stdin=subprocess.PIPE)
    for t in L:
        for j,x in enumerate(frames(t)):
            f=t[0]+j
            if f in BEND: x=X.bend(x,f,BEND[f])
            if t[2] is not None: x=(np.clip(X.grain(x.astype(F)/255,.046,f)*(1 if f<N-9 else (N-f)/10),0,1)*255+.5).astype(np.uint8)
            w.stdin.write(x.tobytes())
    w.stdin.close(); assert w.wait()==0; os.rename(p+'.part.mkv',p)
def join(d,name):
    c=sorted(glob.glob(d+'/c???.mkv')); open(d+'/list.txt','w').write(''.join(f"file '{p}'\n" for p in c)); D=N/30; tag=['-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-color_range','tv']
    def go(out,v,ab,vf=''):
        subprocess.check_call(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',d+'/list.txt','-ss',str(T0),'-t',f'{D:.4f}','-i',P+'/assets/audio/Wisp - Yellow.mp3','-map','0:v','-map','1:a','-map_metadata','-1','-vf',vf+'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd,format=yuv420p,setsar=1','-af',f'afade=t=in:d=0.012,afade=t=out:st={D-1.7:.3f}:d=1.7:curve=qsin,volume=-3.2dB','-c:v','libx264','-profile:v','high','-preset','fast',*v,'-c:a','aac','-b:a',ab,'-ar','44100',*tag,'-movflags','+faststart',out])
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(2) as e: [j.result() for j in [e.submit(go,f'{P}/renders/final/{name}_final.mp4',['-tune','grain','-crf','18','-maxrate','34M','-bufsize','50M'],'320k'),e.submit(go,f'{P}/renders/previews/{name}_preview.mp4',['-crf','22','-maxrate','9M','-bufsize','14M'],'192k','scale=960:720:flags=lanczos,')]]
if __name__=='__main__':
    if sys.argv[1]=='join': join(os.path.abspath(sys.argv[2]),sys.argv[3]); sys.exit()
    T=timeline(features()); assert T[0][0]==0 and sum(t[1] for t in T)==N and min(t[1] for t in T)>0; ids=[t[2] for t in T if t[2]]; print('pictures',len(ids),'repeats',sorted({i for i in ids if ids.count(i)>1}))
    with ProcessPoolExecutor(4) as e:
        if sys.argv[1]=='sheet':
            C=list(e.map(cell,T,chunksize=3)); C+=[C[0]*0]*(-len(C)%13); [cv2.imwrite(sys.argv[2].replace('.jpg',f'{k//130}.jpg'),np.vstack([np.hstack(C[j:j+13]) for j in range(k,min(k+130,len(C)),13)]),[1,86]) for k in range(0,len(C),130)]
        else:
            d=os.path.abspath(sys.argv[2]); os.makedirs(d,exist_ok=True); list(e.map(chunk,[(f'{d}/c{k//8:03d}.mkv',T[k:k+8]) for k in range(0,len(T),8)]))
