"""the last shot: one evening, then every photograph around it, until together they draw the two of you"""
from draw import *
G=36; CI,CJ=17,18              # 36 x 36 prints; the shot starts inside print (17,18)
OUT=set(list(range(38,46))+list(range(484,493))+list(range(646,665))+list(range(1249,1265))+list(range(1316,1320))+list(range(1540,1554))+list(range(2029,2032))+list(range(858,881))+[188,2005,1781,1661,1662,1663,1664,1665,1666,1667,1668,683,684,1304,1784])
R=lambda a,b:list(range(a,b+1))
GOOD=[1943,1360,788,1290,906,1324,1243,1660,1669,1630,299,1938,1329,725,1531,495,943,1954,270,1303,1624,1334,1113,1355,1822,1237,1598,371,1578,137,1616,1888,780,99,104,107,354,430,432,439,450,453,755,770,1125,1130,1399,1457,1458,1469,1619,1642,1773,1853,1861,1865,1879,1889,7,129,152,372,397,426,457,499,515,543,565,585,610,627,720,738,786,797,813,818,819,917,957,1337,1421,1429,1460,1466,1519,1558,1562,1636,1746,1762,1764,1768,1777,1794,1916,1933,57,975,1099,1119,1301,729,51,1957,1964,1196,1203,281,1206,1443]
BURST=R(1354,1376)+[1235,1236,1238,1239,1242,1243,1245]+[297,300,303,304,305,308,311,312]+R(1937,1942)+R(1623,1631)+R(1597,1599)+R(1570,1585)+R(545,560)+R(1815,1821)+R(1500,1513)+R(1528,1532)+R(113,152)+R(882,899)+R(1851,1887)
LIVE={(16,17):('tank',(600,330),200,1.),(18,17):('rinkA',(690,340),10,.5),(16,19):('red',(360,520),54,.5),(18,19):('wind2',(650,352),14,.4),(17,16):('dance',(618,392),110,1.),(17,20):('sunhold',(588,420),44,.4),(15,18):('meetL',(400,860),20,.8),(19,18):('neon',(700,360),12,.3),(15,16):('scarf',(560,330),20,.5),(19,20):('reef',(640,360),10,.4)}
def crop43(im,fy=.42):
    h,w=im.shape[:2]
    if w/h>=4/3: n=int(h*4/3); x=(w-n)//2; return im[:,x:x+n]
    n=int(w*3/4); y=int(np.clip(h*fy-n/2,0,h-n)); return im[y:y+n]
FY={788:.50,1360:.58,1290:.52,1324:.47,1243:.5,1938:.44,1943:.42,1630:.46,299:.62,1954:.68,270:.62,1113:.68,1355:.58,1531:.52,495:.58,1624:.48,1598:.44,137:.5,1888:.56,975:.6,1099:.6,1119:.7,1505:.5}
def load(i):
    p=f"{P}/{PH[i]['file']}"; im=cv2.imread(p,cv2.IMREAD_COLOR if i in GSET else cv2.IMREAD_REDUCED_COLOR_4)
    if im is None: return None
    c=crop43(im,FY.get(i,.56 if 1354<=i<=1376 else .6 if 297<=i<=312 else .44)); o=[cv2.resize(c,(w,w*3//4),interpolation=cv2.INTER_AREA) for w in (40,160)]
    return i,o[0],o[1],cv2.resize(c,(640,480),interpolation=cv2.INTER_AREA) if i in GSET else None
GSET=set(GOOD[:60])
def target(u):
    q=44+20*float(ss(60,264,u)); i=int(q); b=q-i; s=2.0; m=M(577,414,s,0,W/2,H*.5); src=mix(warp(fr('sunhold',i),m,'e'),warp(fr('sunhold',i+1),m,'e'),b); a=mix(warp(al('sunhold',i),m,'e'),warp(al('sunhold',i+1),m,'e'),b); a=ss(.25,.75,cv2.GaussianBlur(a,(0,0),2.2)); red=ss(.30,.72,cv2.GaussianBlur(src[...,2],(0,0),1.6)); d=np.hypot(xx-W/2,yy-H/2)
    x=mix(np.array([.36,.17,.07],F)*(1.05-.45*np.clip(d/900,0,1))[...,None],np.array([.03,.80,1.0],F),red); return mix(x,np.array([.02,.02,.025],F),a),red,a
def build():      # keep.json is optional: photo indexes without near-duplicates
    from concurrent.futures import ProcessPoolExecutor
    keep=[i for i in (json.load(open(C+'keep.json')) if os.path.exists(C+'keep.json') else range(len(PH))) if i not in OUT]; ids=sorted(set(keep)|set(GOOD)|set(b for b in BURST if b<len(PH)))
    with ProcessPoolExecutor(4) as e: Q=[r for r in e.map(load,ids,chunksize=8) if r is not None]
    ids=[q[0] for q in Q]; pos={i:k for k,i in enumerate(ids)}; t40=np.stack([q[1] for q in Q]); t160=np.stack([q[2] for q in Q]); big={str(q[0]):q[3] for q in Q if q[3] is not None}
    rng=np.random.default_rng(26); m=t40.reshape(len(ids),-1,3).mean(1)/255.; warm=(m[:,2]+m[:,1])/2-m[:,0]; lay=-np.ones((G,G),int)
    _,red,_=target(0); sun=cv2.resize(red,(G,G),interpolation=cv2.INTER_AREA)>.5
    near=sorted([(max(abs(i-CI)*1.,abs(j-CJ)*1.)+rng.random()*.3,i,j) for i in range(G) for j in range(G)]); used=set(); g=[i for i in GOOD if i in pos]; b=[i for i in BURST if i in pos and i not in g]; rng.shuffle(b); g=g[:26]+list(rng.permutation(g[26:]))+b; k=0
    for _,i,j in near:       # good portraits closest to the start
        if (i,j)==(CI,CJ) or (i,j) in LIVE: lay[j,i]=pos[g[0]]; continue
        if k<len(g): lay[j,i]=pos[g[k]]; used.add(g[k]); k+=1
    rest=[p for p in range(len(ids)) if ids[p] not in used]; rest=sorted(rest,key=lambda p:-warm[p]); ce=[(i,j) for _,i,j in near if lay[j,i]<0]; ws=[c for c in ce if sun[c[1],c[0]]]; cs=[c for c in ce if not sun[c[1],c[0]]]
    while len(rest)<len(ce): rest+=rest[:len(ce)-len(rest)]
    A=list(rng.permutation(rest[:len(ws)])); Z=sorted(rest[len(ws):],key=lambda p:m[p].mean()+max(0,warm[p])*1.5)[:len(cs)]; Z=list(rng.permutation(Z))
    for c,p in zip(ws,A): lay[c[1],c[0]]=p
    for c,p in zip(cs,Z): lay[c[1],c[0]]=p
    assert lay.min()>=0; np.save(C+'wall40.npy',t40); np.save(C+'wall160.npy',t160); np.savez(C+'wallbig.npz',**big); np.savez(C+'wallmap.npz',lay=lay,ids=ids); print(len(ids),'photos; distinct on the wall',len(set(lay.ravel())),'sun cells',len(ws))
@functools.lru_cache(None)
def data(): z=np.load(C+'wallmap.npz'); b=np.load(C+'wallbig.npz'); return np.load(C+'wall40.npy'),np.load(C+'wall160.npy'),{int(k):b[k] for k in b.files},z['lay'],z['ids']
def livecell(key,u,c):
    n,at,i0,sp=LIVE[key]; a=fr(n,i0+u*sp); s=max(1440/a.shape[1],1080/a.shape[0])*1.04; k=c/1440; m=M(at[0],at[1],s*k,0,c/2,c*3/8); return np.clip(film(correct(warp(a,m,'e',(c,c*3//4)),ev=.2),k=.5,sat=1.1)*255,0,255).astype(np.uint8)
MARK={(16,18):'star',(18,18):'flower',(17,17):'heart',(17,19):'ring',(15,17):'star',(19,17):'heart',(16,16):'flower',(18,16):'star',(19,19):'ring',(15,19):'heart',(16,20):'star',(18,20):'flower',(14,18):'star',(20,18):'heart',(14,16):'ring',(20,20):'star',(20,16):'rays',(14,20):'heart',(13,17):'star',(21,19):'star',(12,19):'heart',(22,17):'flower'}
def wall(u,n,f):
    t40,t160,big,lay,ids=data(); e=eio((u-6)/176)*.62+.38*ss(0,1,(u-6)/176); ww=G**e; x0=CI*(G-ww)/(G-1); y0=CJ*(G-ww)/(G-1); cs=W/ww     # window in cells, cell width on screen
    c=next((q for q in (40,80,160,320,640,1440) if q>=cs*.98),1440); i0,i1=int(x0),min(G,int(np.ceil(x0+ww))); j0,j1=int(y0),min(G,int(np.ceil(y0+ww))); ch=c*3//4
    cv=np.zeros(((j1-j0)*ch,(i1-i0)*c,3),np.uint8); gp=max(1,int(c*.014)) if c>40 else 1
    for j in range(j0,j1):
        for i in range(i0,i1):
            if (i,j)==(CI,CJ):
                m=M(352,900,2.25,0,W/2,H*.60); im=film(correct(warp(fr('pairL',min(137,u//2)),m,'e'),ev=.05,wb=(1.,1.,1.04)),k=.6,sat=1.3); im=cv2.resize((np.clip(im,0,1)*255).astype(np.uint8),(c,ch),interpolation=cv2.INTER_AREA) if c<1440 else (im*255).astype(np.uint8)
            elif (i,j) in LIVE and c>=80: im=livecell((i,j),u,c)
            else:
                p=lay[j,i]; src=t40[p] if c<=40 else t160[p] if c<=160 else big.get(int(ids[p]),t160[p]); im=src if src.shape[1]==c else cv2.resize(src,(c,ch),interpolation=cv2.INTER_AREA if src.shape[1]>c else cv2.INTER_CUBIC)
            y,x=(j-j0)*ch,(i-i0)*c
            if c<1440 or ww>1.002: k=gp if ww>1.002 else 0; cv[y+k:y+ch-k,x+k:x+c-k]=im[k:ch-k,k:c-k]
            else: cv[y:y+ch,x:x+c]=im
    s=cs/c; m=np.array([[s,0,-(x0-i0)*cs],[0,s,-(y0-j0)*cs*.75]],F); x=np.clip(cv2.warpAffine(cv,m,(W,H),flags=cv2.INTER_AREA if s<.99 else cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE).astype(F)/255,0,1)
    if ww>1.5: x=mix(x,film(x,k=.35,sat=1.12),ss(1.5,4,ww))
    # the prints add up
    t=ss(9,33,ww)
    if t>0:
        T_,red,a=target(u); T_=T_ if ww>=G-.01 else cv2.warpAffine(T_,np.array([[G/ww,0,-x0*cs],[0,G/ww,-y0*cs*.75]],F),(W,H),flags=cv2.INTER_LINEAR); y=lum(x); yb=cv2.GaussianBlur(y,(0,0),max(8,cs*.8)); d=np.clip(y/(yb+.12),0,2.2)
        x=np.clip(mix(x,T_*(.34+.60*d)[...,None]+.05*(x-.5),.80*t),0,1)
    k=new()
    if cs>70:                # marker notes on the prints themselves
        for q,((i,j),kd) in enumerate(MARK.items()):
            X,Y=(i+.5-x0)*cs,(j+.5-y0)*cs*.75; r=cs*.30; pr=np.clip((u-34-3*q)/9,0,1)
            if pr<=0 or not(-cs<X<W+cs and -cs<Y<H+cs): continue
            o=cs*.26; sh=dict(heart=lambda:heart(X+o,Y-o*.62,cs*.11,10,sd_(f,q)),star=lambda:star(X-o,Y-o*.66,cs*.12,-8,q),rays=lambda:rays(X,Y,cs*.36,cs*.50,22,0,sd_(f,q)),ring=lambda:ring(X,Y,cs*.33,1.15,sd_(f,q),.06),flower=lambda:flower(X-cs*.33,Y-cs*.22,cs*.10,q*9,7,sd_(f,q)))[kd](); paint(k,sh,max(3,cs*.017),sd_(f,q),pr,cs*.004,seq=kd!='rays')
        k*=float(ss(70,130,cs))
    if u>=180:               # last chord: the sun is drawn round them, and the stars come back
        v=u-180; r0=462; paint(k,rays(W/2,H/2,r0+18,r0+150+60*eo(v/14),36,(f//3)%4*2.5,sd_(f,1),.3),17,sd_(f,2),min(1,(v+1)/9),3,.35,False); paint(k,ring(W/2,H/2,r0,1.15,sd_(f,3)),17,sd_(f,4),min(1,(v+1)/11),3)
        for q,(X,Y,r) in enumerate([(110,120,48),(1325,110,54),(1370,420,30),(70,470,32),(95,930,46),(1340,950,50),(290,60,26),(1130,60,28),(250,1010,26),(1180,1020,28),(60,720,22),(1385,700,24)]):
            if v>10+q*3: paint(k,star(X,Y,r*(1+.08*np.sin(f*.7+q)),(q*29)%50-25,q),9 if r>35 else 7,sd_(f,q+9),min(1,(v-10-q*3)/6),1.8)
        k=k*(1-target(u)[2])
    x=ink(x,k,f,sh=.2)
    return np.clip(x,0,1)
def sd_(f,k=0): return k*100+(f//3)%4
NW=G*G
if __name__=='__main__': build()
