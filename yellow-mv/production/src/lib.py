import os,json,numpy as np,cv2,functools
cv2.setNumThreads(1)
P=os.path.abspath(os.path.dirname(__file__)+'/../..'); C=P+'/production/cache/'
W,H,FPS=1440,1080,30
PH=json.load(open(P+'/analysis/media_inventory/inventory.json'))['photos']
F=np.float32
yy,xx=np.mgrid[0:H,0:W].astype(F)

# ---------- helpers
def ss(a,b,x): x=np.clip((x-a)/(b-a),0,1); return x*x*(3-2*x)
def eo(x,p=3): return 1-(1-np.clip(x,0,1))**p
def eio(x): x=np.clip(x,0,1); return x*x*x*(x*(6*x-15)+10)
def mix(a,b,m):
    if isinstance(m,np.ndarray) and m.ndim==2: m=m[...,None]
    return a*(1-m)+b*m
def lum(x): return x[...,0]*.0722+x[...,1]*.7152+x[...,2]*.2126
@functools.lru_cache(None)
def clip(n): return np.load(C+n+'.npy',mmap_mode='r')
@functools.lru_cache(None)
def alpha(n): return np.load(C+n+'_a.npy',mmap_mode='r')
def fr(n,i): a=clip(n); return a[int(np.clip(i,0,len(a)-1))]
def al(n,i): a=alpha(n); return a[int(np.clip(i,0,len(a)-1))]
@functools.lru_cache(40)
def photo(i,maxd=2048):
    im=cv2.imread(f"{P}/{PH[i]['file']}"); s=maxd/max(im.shape[:2])
    return cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA) if s<1 else im
@functools.lru_cache(20)
def cut(i): return cv2.imread(f'{P}/production/masks/cutouts/p{i}.png',-1)
def M(cx,cy,s,rot=0,tx=W/2,ty=H/2):
    """source point (cx,cy) lands on screen (tx,ty) at scale s"""
    r=np.deg2rad(rot); a,b=s*np.cos(r),s*np.sin(r)
    return np.array([[a,-b,tx-a*cx+b*cy],[b,a,ty-b*cx-a*cy]],F)
def warp(im,m,border=0,size=(W,H)):
    s=np.hypot(m[0,0],m[1,0])
    if s<.45:        # prefilter when minifying
        k=max(.02,s*1.6); im=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA); m=m.copy(); m[:,:2]/=k
    b=cv2.BORDER_REFLECT_101 if border=='r' else cv2.BORDER_REPLICATE if border=='e' else cv2.BORDER_CONSTANT
    return np.clip(cv2.warpAffine(im,m,size,flags=cv2.INTER_CUBIC if s>1.05 else cv2.INTER_LINEAR,borderMode=b).astype(F)/255,0,1)
def crisp(x,a=.5,r=1.6): return np.clip(x+a*(x-cv2.GaussianBlur(x,(0,0),r)),0,1)
@functools.lru_cache(None)
def fnoise(seed,base=6,octs=6,rough=.55):
    r=np.random.default_rng(seed); o=np.zeros((H,W),F); amp=1; tot=0
    for k in range(octs):
        n=base*2**k; g=r.random((n*3//4+2,n+2)).astype(F); o+=amp*cv2.resize(g,(W,H),interpolation=cv2.INTER_CUBIC); tot+=amp; amp*=rough
    o/=tot; lo,hi=np.percentile(o,[1,99]); return np.clip((o-lo)/(hi-lo),0,1).astype(F)

# ---------- primary correction + creative grade
def correct(x,ev=0,wb=(1,1,1),gamma=1.,sat=1.):
    """wb given as (r,g,b) gains, applied in ~linear light"""
    l=np.clip(x,0,1)**2.2*2**ev*np.array(wb[::-1],F); l=l/(1+np.maximum(l-.72,0)*.9)
    x=np.clip(l,0,1)**(1/2.2/gamma)
    if sat!=1: y=lum(x)[...,None]; x=y+(x-y)*sat
    return np.clip(x,0,1)
def scurve(y,k):  # contrast pivoting on .42
    return np.clip(y+k*(y-.42)*(1-np.abs(2*y-1))*1.6,0,1)
def grunge(x,amt=1.,k=.55,yel=1.25,cold=1.,skin=.74):
    """bleach-bypass silver world where yellow is the colour that survives; skin keeps believable chroma."""
    x=x.astype(F); b,g,r=x[...,0],x[...,1],x[...,2]; y=lum(x)
    mx=np.maximum(np.maximum(r,g),b); mn=np.minimum(np.minimum(r,g),b); c=mx-mn
    yv=np.clip((np.minimum(r,g)-b)*4,0,1)*np.clip(1-np.maximum(r-g,0)/(c+.02)*1.75,0,1)*np.clip(1-np.maximum(g-r,0)/(c+.02)*5.5,0,1)
    sk=np.clip((r-g)*7,0,1)*np.clip((g-b)*8+.95,0,1)*np.clip((.62-c)*4,0,1)*(r>=g)
    keep=.26+(skin-.26)*sk+(yel-.26)*yv; keep=np.clip(keep,0,yel)
    y2=scurve(y,k)
    out=y2[...,None]+(x-y[...,None])*keep[...,None]*(.75+.5*y2[...,None])
    sh=np.clip(1-y2*2.2,0,1)*(1-.6*sk)*(1-.8*yv); md=np.clip(1-np.abs(y2-.5)*2,0,1)*(1-sk)*(1-yv); hi=np.clip(y2*2.2-1.25,0,1)*(1-yv)
    t=np.stack([.040*sh+.030*md-.030*hi,.016*sh+.010*md-.004*hi,-.016*sh-.024*md+.010*hi],-1)*cold
    out=out+t; out=.035+out*.93
    return np.clip(mix(x,out,amt),0,1)
def negative(x): y=1-lum(x); y=scurve(np.clip(y*1.05,0,1),.7); return np.stack([y*1.0,y*.99,y*.95],-1)

# ---------- paper, tearing, printing
@functools.lru_cache(None)
def paper(seed=3):
    n=fnoise(seed,5,6,.55); q=np.random.default_rng(seed+50); w=lambda s:(lambda z:z/z.std())(cv2.GaussianBlur(q.normal(size=(H,W)).astype(F),(0,0),s)); f=.5+w(1.1)*.16+w(3.)*.12; e=w(7.)+w(18.)*1.4; g=(e-np.roll(e,(2,2),(0,1)))
    y=.80+.07*(n-.5)+.05*(f-.5)+np.clip(g*.045,-.05,.05)
    sp=(fnoise(seed+9,240,2,.8)>.93)*fnoise(seed+4,8,4)*.35; y=y-sp
    return np.clip(np.stack([y*.925,y*.975,y],-1),0,1)
def torn(poly,seed,rough=26,edge=9,mask=None):
    """returns (picture mask, white paper-core mask) for a hand-torn piece"""
    m=mask if mask is not None else cv2.fillPoly(np.zeros((H,W),np.uint8),[np.int32(poly)],255)
    d=cv2.distanceTransform(m,cv2.DIST_L2,5)-cv2.distanceTransform(255-m,cv2.DIST_L2,5)
    a=fnoise(seed,9,6,.6); b=fnoise(seed+1,16,6,.62)
    p=np.clip(d-(a-.5)*rough*2,-1,1)*.5+.5
    q=np.clip(d-(a-.5)*rough*2+edge*(.25+1.5*b),-1,1)*.5+.5
    return p.astype(F),q.astype(F)
def put_torn(bg,img,poly,seed,rough=26,edge=11,sh=.55,mask=None):
    p,q=torn(poly,seed,rough,edge,mask); s=cv2.GaussianBlur(np.roll(q,(9,7),(0,1)),(0,0),11)*sh
    bg=bg*(1-s[...,None]); bg=mix(bg,paper(8)*1.12,q); return np.clip(mix(bg,img,p),0,1)
def put_cut(bg,c4,m,rim=8,grade=lambda x:x,sh=.5,seed=5):
    """scissor cut-out with a paper rim and contact shadow"""
    im=warp(c4[...,:3],m,'e'); a=warp(c4[...,3],m); a=ss(.25,.75,a)
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*rim+1,2*rim+1)); r=cv2.GaussianBlur(cv2.dilate(a,k),(0,0),1.1); r=ss(.35,.65,r)
    s=cv2.GaussianBlur(np.roll(r,(10,8),(0,1)),(0,0),12)*sh
    bg=bg*(1-s[...,None]); bg=mix(bg,paper(8)*1.13,r); return np.clip(mix(bg,grade(im),a),0,1)
def halftone(y,p=7.,ang=22,k=5):
    r=np.deg2rad(ang); u=(xx*np.cos(r)+yy*np.sin(r))*np.pi/p; v=(-xx*np.sin(r)+yy*np.cos(r))*np.pi/p
    return np.clip((y-.5)*k*.55+.5+(np.cos(u)*np.cos(v))*.45,0,1)

# ---------- film finishing
@functools.lru_cache(None)
def grain_tiles():
    r=np.random.default_rng(1); o=[]
    for k in range(6):
        n=r.normal(size=(H+160,W+160,3)).astype(F); m=n.mean(-1,keepdims=True); n=.35*n+m*1.1
        n=cv2.GaussianBlur(n,(0,0),.85)*1.6+cv2.GaussianBlur(r.normal(size=n.shape).astype(F),(0,0),2.1)*1.2; o.append(n/n.std())
    return o
def finish(x,f,g=.034,dirt=1.,weave=1.,hal=.5,vig=.34,flick=.02,scr=1.,soft=.35):
    r=np.random.default_rng(9000+f); r2=np.random.default_rng(500+f//3)
    if weave: x=cv2.warpAffine(x,np.array([[1,0,weave*(np.sin(f*.61)*.8+r.normal()*.5)],[0,1,weave*(np.sin(f*.37+1)*1.1+r.normal()*.55)]],F),(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    y=lum(x); s=cv2.resize(np.clip(y-.68,0,1)*3,(W//4,H//4),interpolation=cv2.INTER_AREA)
    h1=cv2.resize(cv2.GaussianBlur(s,(0,0),5),(W,H)); h2=cv2.resize(cv2.GaussianBlur(s,(0,0),22),(W,H))
    x=1-(1-np.clip(x,0,1))*(1-hal*(h1[...,None]*np.array([.03,.10,.24],F)+h2[...,None]*np.array([.05,.10,.14],F)))
    if soft: x=mix(x,cv2.GaussianBlur(x,(0,0),1.3),soft)
    d=np.sqrt(((xx-W/2)/(W*.62))**2+((yy-H/2)/(H*.62))**2); x=x*(1-vig*ss(.55,1.35,d))[...,None]
    if dirt>0:      # emulsion dirt: blotches + dust, changes every 3 frames
        e=fnoise(200+(f//3)%7,14,6,.7); e=e[::int(r2.choice([1,-1])),::int(r2.choice([1,-1]))]; edge=ss(.62,1.2,d)
        x=x*(1-.22*dirt*(ss(.64,1.,e)*(.14+1.0*edge)))[...,None]+(.10*dirt*ss(.72,1,1-e)*edge)[...,None]
        o=np.zeros((H,W),F); q=np.random.default_rng(f*7+3)
        for _ in range(int(q.poisson(5*dirt))): cv2.ellipse(o,(int(q.integers(W)),int(q.integers(H))),(int(q.integers(1,5)),int(q.integers(1,3))),float(q.integers(180)),0,360,float(q.choice([1,-1])*q.uniform(.3,.8)),-1,cv2.LINE_AA)
        if q.random()<.22*dirt:
            c=(int(q.integers(W)),int(q.integers(H))); cv2.ellipse(o,c,(int(q.integers(14,46)),int(q.integers(8,26))),float(q.integers(180)),0,float(q.integers(70,200)),.6,1,cv2.LINE_AA)
        for k in range(2):
            if np.random.default_rng(77+k+f//19).random()<.42*scr*dirt:
                sx=np.random.default_rng(31+k+f//19).uniform(80,W-80)+3*np.sin(f*.9+k); o+=np.exp(-((xx-sx-(yy-H/2)*.004)/.8)**2)*.22*(.4+.6*fnoise(300+k,3,4))
        x=np.clip(x+o[...,None]*np.array([.85,.95,1],F),0,1)
    t=grain_tiles()[f%6]; ox,oy=r.integers(160,size=2); y=lum(x)
    x=x+t[oy:oy+H,ox:ox+W]*(g*(.45+1.5*np.sqrt(np.clip(y,0,1))*(1-y*.72)))[...,None]
    x=x*(1+flick*(np.sin(f*1.7)*.5+r.normal()*.6))
    return np.clip(x,0,1)
def leak(x,f,a,seed=0,col=(.10,.62,1.0)):
    """amber light leak from the gate edge (BGR)"""
    n=fnoise(400+seed,3,4,.5); g=np.clip(1-(xx+np.sin(f*.3+seed)*90)/(W*.55),0,1)**1.6*(.4+.9*n)
    if seed%2: g=g[:,::-1]
    return 1-(1-x)*(1-a*g[...,None]*np.array(col,F))
