"""2026 — YELLOW, the second cut without the marker: same order, same colours, same song, nothing drawn, nothing cut out of paper.
usage: render_v7.py stills OUT f1 f2..   |   render_v7.py full OUT [f0 f1]"""
import render_v2 as V, wall as WL
from render_v2 import *
V.ink=WL.ink=lambda x,*a,**k:x            # no marker
V.echo=lambda x,*a,**k:x                  # no outlines round bodies
V.gate=lambda x,f,w=16:x                  # no ragged borders
_warp=V.warp
def warp(im,m,border=0,size=(W,H)):
    """slide a picture just enough to fill the frame, so an edge is never stretched to cover a gap"""
    if border=='e' and size==(W,H):
        h,w=im.shape[:2]; c=(np.linalg.inv(np.vstack([m,[0,0,1]]))@np.array([[0,W,0,W],[0,0,H,H],[1,1,1,1.]]))[:2]; s=np.hypot(m[0,0],m[1,0]); m=m.copy()
        for a,(lo,hi) in enumerate(((c[0].min(),c[0].max()-w+1),(c[1].min(),c[1].max()-h+1))):
            if lo<0 and hi<lo+1.5: m[a,2]+=lo*s
            elif hi>0 and lo>hi-1.5: m[a,2]+=hi*s
    return _warp(im,m,border,size)
V.warp=warp
CLEAN=dict(scr=0.,dirt=.14)               # no scratches over faces, hardly any dust

# ---- you walk to each other; nothing in the sky but the sky
def s_open(u,n,f):
    i=np.clip((f-22)//2,0,110); p=eio(f/192); m=M(372+20*p,842+40*p,2.0+.48*p,0,W/2,H/2)
    x=film(correct(warp(fr('meetL',i),m,'e'),ev=-.35,wb=(.92,1.,1.12),gamma=.94),k=.75,sat=1.35,cool=1.5)*eio((f-3)/34)
    return (x*0+.02 if f>=192 else x),K(vig=.36,g=.026)
# ---- the band comes in: you two, full frame (was: paper cut-outs)
IN=[(1330,(700,800),1.12,dict(ev=.45)),(1826,(790,1080),1.22,dict(ev=.1)),(1275,(880,1250),1.1,dict(ev=.3)),(2024,(585,1215),1.42,dict(ev=.05))]
def s_in(u,n,f):
    j=min(3,u*4//n); i,at,s,g=IN[j]; v=u-j*n//4
    return pho(i,at,s*(1+.05*(1-eo(v/5))+.002*v),0,g,dict(k=.5,sat=1.12)),K(vig=.18)
# ---- the kiss, as it was photographed (was: cut out on yellow)
def s_kiss(u,n,f):
    L=[1937,1939,1938,1942,1943]; j=min(len(L)-1,u//6); i=L[j]; m0=np.vstack([dict((a,np.array(b,F)) for a,b in BU['mirror'])[i],[0,0,1]]); z=1.06+.09*eo((u-24)/24)
    m=(np.vstack([M(735,1010,z,0,720,500),[0,0,1]])@m0)[:2].astype(F); return film(correct(warp(photo(i),m,'e'),ev=.22,wb=(1.,1,1.02)),k=.5,sat=1.14),K(vig=.2)
# ---- mirrors, each one filling the frame and sitting in the same place (was: discs on coloured paper)
RM=640
MIR=[(0,1624,(720,983,557),dict(ev=.35,wb=(.95,1,1.08))),(4,1625,(782,940,587),dict(ev=.35,wb=(.95,1,1.08))),(8,1626,(634,1153,618),dict(ev=.35,wb=(.95,1,1.08))),(12,1627,(645,1150,618),dict(ev=.35,wb=(.95,1,1.08))),
     (23,729,(720,900,655),{}),(34,51,(785,1060,700),dict(ev=.35)),(46,1443,(768,1131,512),dict(ev=.45)),(57,24,(588,1229,588),dict(ev=.05)),(63,23,(588,1229,588),dict(ev=.05)),(69,498,None,dict(ev=.1)),(80,1217,None,dict(ev=.15))]
def s_mir(u,n,f):
    t=[t for t in MIR if u>=t[0]][-1]; _,i,c,g=t; v=u-t[0]; z=1+.0016*v
    if c is None: return pho(i,{498:(760,1260),1217:(840,1180)}[i],{498:1.12,1217:1.12}[i]*z,0,g,dict(k=.5,sat=1.1)),K()
    return pho(i,c[:2],max(RM/c[2],720/min(c[0],photo(i).shape[1]-c[0]))*z,0,g,dict(k=.45,sat=1.15)),K()
# ---- the wall of photographs; on the last chord its sun lights up instead of being drawn round
GONE={1888,780,1342,1597,1598,1599}; PAIR=[1530,2026,1292,1330,789,1826]
_data=functools.lru_cache(None)(WL.data.__wrapped__)
@functools.lru_cache(None)
def data():
    a,b,c,lay,ids=_data(); lay=lay.copy(); pos={int(i):k for k,i in enumerate(ids)}; new=[i for i in PAIR if i in pos]; c=dict(c)
    for k,g in enumerate(sorted(GONE&set(pos))):
        i=new[k%len(new)]; lay[lay==pos[g]]=pos[i]; c[i]=cv2.resize(WL.crop43(photo(i),.52),(640,480),interpolation=cv2.INTER_AREA)
    return a,b,c,lay,ids
WL.data=data
def s_wall(u,n,f):
    x=V.wall(u,n,f); v=u-180
    if v>=0:
        _,red,a=WL.target(u); m=red*(1-a); e=(ss(0,5,v)*(.30+.70*np.exp(-max(0,v-5)/16.)))
        h=cv2.resize(cv2.GaussianBlur(cv2.resize(m,(W//8,H//8),interpolation=cv2.INTER_AREA),(0,0),20),(W,H))
        x=x*(1+.42*e*m)[...,None]; x=1-(1-np.clip(x,0,1))*(1-(h*(1-.55*a)*e)[...,None]*np.array([.02,.25,.36],F))
    return x*(1-ss(n-20,n-1,u)),K(vig=.16,g=.018,weave=.5,hal=.4,soft=.0)
# ---- the sun: the real light in that room, only its colour turned from red to yellow (was: a flat printed disc)
def s_sun(u,n,f):
    p=u/n; m=M(577,414,1.62+.12*eio(p),0,W/2,H*.52); a=crisp(warp(fr('sunhold',44+u),m,'e'),.35); red=ss(.22,.70,cv2.GaussianBlur(a[...,2],(0,0),1.3)); b=a[...,0]; r=a[...,2]
    sun=(np.clip(r,0,1)**.8)[...,None]*np.array([.06,.79,1.06],F); sky=np.stack([b*.50,b*.22,b*.09],-1); x=sky*(1-red[...,None])+sun*red[...,None]
    g=cv2.resize(cv2.GaussianBlur(cv2.resize(red,(W//8,H//8),interpolation=cv2.INTER_AREA),(0,0),14),(W,H)); return 1-(1-np.clip(x,0,1))*(1-g[...,None]*np.array([.01,.11,.16],F)),K(vig=.3)

V.FL=[[525,[1010,768],.76,dict(ev=.1),t[4]] if t[0]==1334 else t for t in V.FL]      # the red room is already in the first four
SWAP={'s_kiss':s_kiss,'s_circ':s_mir,'s_wall':s_wall,'s_sun':s_sun}
V.T=[(0,s_open) if t[0]==0 else (199,s_in) if t[0]==199 else t if t[1] is None or t[1].__name__ not in SWAP else (t[0],SWAP[t[1].__name__]) for t in V.T if t[0] not in (211,222,233,711)]
V.T=[(700,V.s_tank) if t[0]==700 else t for t in V.T]      # the aquarium starts on the beat (was: three cut-out bodies first)
V.BLK_AT={744:0}
K0=V.K
def frame(f):
    k=max(j for j,t in enumerate(V.T) if f>=t[0]); a,fn=V.T[k]; b=V.T[k+1][0]
    if f in V.BLK_AT: fn=V.s_blk
    x,kw=fn(f-a,b-a,f); return (finish(np.clip(x,0,1).astype(F),f,**{**kw,**CLEAN})*255+.5).astype(np.uint8)
V.frame=frame
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    o=sys.argv[2]; os.makedirs(o,exist_ok=True)
    with ProcessPoolExecutor(4) as e:
        if sys.argv[1]=='stills': list(e.map(V.still,[(int(f),o) for f in sys.argv[3:]]))
        else: r=[int(v) for v in sys.argv[3:]] or [0,1191]; list(e.map(V.chunk,[(f,o) for f in range(r[0]//24*24,r[1],24)]))
