"""Step printing: the whole video shot at about five pictures a second with a long, smeared exposure, each picture then printed several times.
Steps fall on quarter beats of the song. Nothing is smeared across a cut.   usage: step.py stills OUT f..  |  step.py full OUT [f0 f1]"""
import render_v8 as R
from render_v2 import *
V=R.V; N=1191; BT=60/79.076*30; GRID=sorted({0,N}|{int(round(199+BT*k/4)) for k in range(-40,200) if 0<199+BT*k/4<N})
# ---- cuts inside scenes, and how each scene is exposed
def inner(name,a,b):
    n=b-a
    if name=='s_city': return [a+4*k for k in range(1,5)]
    if name=='s_circ': return [a+k for k in (23,34,46,57)]
    if name=='s_sea': return [a+next(u for u in range(n) if u*4//n==k) for k in (1,2,3)]
    if name=='s_flurry': return [a+int(x) for x in np.cumsum([t[4] for t in V.FL])[:-1] if x<n]
    return []
GATE=dict(edge=cv2.BORDER_CONSTANT,z=1.,ax=30,ay=17)      # photos with a rough black border: the whole print moves, border and all
STILL={'s_new','s_city','s_circ','s_sea','s_flurry'}; BURST={'s_kiss','s_hall','s_arch','s_torii'}; LONG={'<lambda>':12,'s_tank':12,'s_sun':12,'s_dance':12}
def plan():
    """list of (first frame, last frame+1, scene start, scene end, fn, segment start)"""
    o=[]
    for (a,fn),(b,_) in zip(V.T,V.T[1:]):
        nm=fn.__name__; cuts=[a]+inner(nm,a,b)+[b]; blk=[f for f in V.BLK_AT if a<=f<b]
        for p,q in zip(cuts,cuts[1:]):
            g=[p]+[x for x in GRID if p+2<x<q-2]+[q]
            if nm=='<lambda>': g=sorted({x for x in g if not 189<x<195}|{192})
            for x,y in zip(g,g[1:]):
                for f in blk:
                    if x<=f<y and f==y-1: y=f
                o.append((x,y,a,b,fn,p))
    return o
PLAN=plan()
def raw(f,a,b,fn): return np.clip(fn(f-a,b-a,f)[0],0,1).astype(F)
def light(x): return x*x
_dis=None
def flow(a,b):
    global _dis
    if _dis is None: _dis=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST)
    g=[cv2.resize((np.sqrt(lum(x))*255).astype(np.uint8),(W//3,H//3),interpolation=cv2.INTER_AREA) for x in (a,b)]; f=_dis.calc(*g,None); return cv2.resize(cv2.GaussianBlur(f,(0,0),2.),(W,H))*3
def between(a,b,f,t): return mix(cv2.remap(a,xx-t*f[...,0],yy-t*f[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE),cv2.remap(b,xx+(1-t)*f[...,0],yy+(1-t)*f[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE),t)
def sway(t,s,z=1.075,ax=47,ay=27):
    """the hand holding the camera; never shows an edge"""
    q=np.random.default_rng(s); p,r=q.uniform(0,6.28,2); return np.array([[z,0,W/2*(1-z)+ax*np.sin(2*np.pi*t/15+p)],[0,z,H/2*(1-z)+ay*np.sin(2*np.pi*t/11+r)]],F)
SUB=18
def smear(layer,t0,L,seed,core=9.,edge=cv2.BORDER_REPLICATE,**k):
    """one long exposure of a still: a trail behind, and the picture itself printed sharp at the end, like a flash"""
    o=0; w=0
    for j in range(SUB):
        t=t0-L*(1-(j+1)/SUB); c=np.exp(-(t0-t)/(L*.55))*(1 if j<SUB-1 else core); o=o+c*cv2.warpAffine(layer,sway(t,seed,**k),(W,H),flags=cv2.INTER_LINEAR,borderMode=edge); w+=c
    return o/w
def expose(x0,x1,a,b,fn,seg):
    nm=fn.__name__
    if nm=='s_blk' or (nm=='<lambda>' and x0>=192): return raw(x0,a,b,fn),fn(x0-a,b-a,x0)[1]
    kw=fn(x0-a,b-a,x0)[1]
    if nm=='s_new':                    # the paper lies still, the two of you move over it
        i,at,s,to,g,col,sd_=R.NEW[a]; rgb,al_=V.paste(6,x0//3*3,i,at,s,to,g=g); bg=ground(col,sd_); C0=sticker(bg*0,rgb,al_,12,f=x0); C5=sticker(bg*0+.5,rgb,al_,12,f=x0); T_=np.clip((C5-C0)*2,0,1)
        z=1.05+.05*eo((x0-a)/8); return np.clip(np.sqrt(smear(light(np.clip(bg*T_+C0,0,1))*(1-T_[...,:1]),x0,9,a,core=15.,z=z+.02)+smear(T_,x0,9,a,core=15.,z=z+.02)*light(bg)),0,1),kw
    if nm in STILL: return np.sqrt(smear(light(raw(min(x0+1,x1-1),a,b,fn)),x0,9,seg,**({} if nm=='s_circ' else GATE))),kw
    if nm in BURST:                    # the photos around the moment, exposed on top of each other
        L=[f for f in range(x0-5,x1) if f>=seg]; o=0; w=0
        for f in L: c=.10 if f<x0 else .30 if f<x1-1 else 3.2; o=o+c*light(raw(f,a,b,fn)); w+=c
        return np.sqrt(smear(o/w,x0,7,seg,core=14.,**(dict(z=1.05,ax=26,ay=16) if nm=='s_kiss' else {**GATE,'ax':22,'ay':13}))),kw
    n=LONG.get(nm,9); end=(192 if nm=='<lambda>' else b)-1; fs=sorted({min(x0+k,end) for k in range(n)}); I=[light(raw(f,a,b,fn)) for f in fs]
    if len(I)==1: return np.sqrt(I[0]),kw
    o=I[0]*.5; w=.5
    for p,q in zip(I,I[1:]):
        fl=flow(p,q)
        for t in (.25,.5,.75): o=o+between(p,q,fl,t); w+=1
        o=o+q; w+=1
    c=max(I,key=lambda x:cv2.Laplacian(cv2.resize(lum(x),(W//3,H//3),interpolation=cv2.INTER_AREA),cv2.CV_32F).var())      # the sharpest instant carries the faces
    return np.sqrt(np.clip(mix(o/w,c,.70 if nm=='s_rinkA' else .42),0,1)),kw
@functools.lru_cache(2)
def picture(k):
    x0,x1,a,b,fn,seg=PLAN[k]; x,kw=expose(x0,x1,a,b,fn,seg); return (finish(np.clip(x,0,1).astype(F),x0,**{**kw,'weave':0})*255+.5).astype(np.uint8)
def frame(f):
    if f in V.BLK_AT: return (finish(np.zeros((H,W,3),F)+.02,f,**V.K(dirt=.8))*255+.5).astype(np.uint8)
    return picture(next(k for k,p in enumerate(PLAN) if p[0]<=f<p[1]))
V.frame=frame
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    o=sys.argv[2]; os.makedirs(o,exist_ok=True)
    with ProcessPoolExecutor(int(os.environ.get('JOBS',4))) as e:
        if sys.argv[1]=='stills': list(e.map(V.still,[(int(f),o) for f in sys.argv[3:]]))
        else: r=[int(v) for v in sys.argv[3:]] or [0,N]; list(e.map(V.chunk,[(f,o) for f in range(r[0]//24*24,r[1],24)]))
