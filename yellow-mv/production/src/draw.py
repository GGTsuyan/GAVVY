"""The yellow paint marker: hand-drawn strokes that boil on threes, plus print and cut-out treatments."""
from lib import *
YEL=np.array([.05,.80,1.0],F); WHT=np.array([.93,.97,.98],F); BLK=np.array([.045,.045,.05],F); RED=np.array([.13,.13,.86],F); CRM=np.array([.80,.90,.93],F); BLU=np.array([.62,.30,.10],F)
def catmull(p,closed=False,step=6.):
    p=np.asarray(p,F)
    if closed: q=np.vstack([p[-1:],p,p[:2]])
    else: q=np.vstack([p[:1]*2-p[1:2],p,p[-1:]*2-p[-2:-1]])
    o=[]
    for i in range(1,len(q)-2):
        a,b,c,d=q[i-1:i+3]; n=max(2,int(np.linalg.norm(c-b)/step)); t=np.linspace(0,1,n,endpoint=False)[:,None]
        o.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t**2+(-a+3*b-3*c+d)*t**3))
    return np.vstack(o+[q[-2][None]]).astype(F)
def dense(p,step=6.):
    p=np.asarray(p,F); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; n=max(2,int(d[-1]/step)); t=np.linspace(0,d[-1],n); return np.stack([np.interp(t,d,p[:,0]),np.interp(t,d,p[:,1])],1).astype(F)
def wob(n,seed,amp,ln=14):
    r=np.random.default_rng(seed); k=max(4,n//ln+3); c=r.normal(size=(k,2)); t=np.linspace(0,k-1.001,n); i=t.astype(int); f=(t-i)[:,None]; f=f*f*(3-2*f); return ((c[i]*(1-f)+c[np.minimum(i+1,k-1)]*f)*amp).astype(F)
def stroke(m,p,w=11,seed=0,prog=1.,amp=2.2,taper=.0):
    """paint one stroke into the float mask m"""
    p=dense(p); n=len(p); k=int(np.ceil(n*np.clip(prog,0,1)))
    if k<2: return m
    q=p+wob(n,seed,amp); r=np.random.default_rng(seed+5); ww=w*(1+.16*wob(n,seed+9,1.,9)[:,0]); 
    if taper: t=np.linspace(0,1,n); ww=ww*(1-taper*np.maximum(ss(.75,1,t),1-ss(0,.12,t)))
    q=q[:k]; z=np.int32(np.round(q*16))
    for i in range(k-1): cv2.line(m,tuple(map(int,z[i])),tuple(map(int,z[i+1])),1.,max(1,int(round(ww[i]))),cv2.LINE_AA,4)
    return m
@functools.lru_cache(8)
def dry(s): return ss(.10,.24,fnoise(610+s,46,3,.75))*(.80+.20*fnoise(620+s,170,2,.6))
def ink(x,m,f,col=YEL,a=1.,sh=.25):
    """lay the marker mask over the picture: opaque, slightly dry, with a touch of thickness"""
    t=dry((f//3)%4); k=np.clip(m,0,1)*t*a
    if sh: s=cv2.GaussianBlur(np.roll(m,(5,4),(0,1)),(0,0),4)*sh*a; x=x*(1-np.clip(s,0,1)[...,None])
    return mix(x,col*(1-.05*(1-t))[...,None],k)
def new(): return np.zeros((H,W),F)
# ---- shapes (all return lists of point arrays, one per stroke)
def star(cx,cy,r,rot=0.,seed=0):
    q=np.random.default_rng(seed); a=np.deg2rad(rot-90+np.array([0,144,288,72,216,360,150])); rr=r*(1+q.normal(size=7)*.07); return [np.stack([cx+rr*np.cos(a),cy+rr*np.sin(a)],1)[:6+int(q.random()<.5)]]
def spark(cx,cy,r,rot=0.,n=4,seed=0):
    q=np.random.default_rng(seed); o=[]
    for k in range(n): a=np.deg2rad(rot+180*k/n); l=r*(1 if k%2==0 else .55)*(1+q.normal()*.08); o.append(np.array([[cx-l*np.cos(a),cy-l*np.sin(a)],[cx+l*np.cos(a),cy+l*np.sin(a)]]))
    return o
def ring(cx,cy,r,turns=1.12,seed=0,ecc=.03,a0=-120,grow=.03):
    q=np.random.default_rng(seed); n=int(44*turns); t=np.linspace(0,turns*2*np.pi,n)+np.deg2rad(a0); k=1+ecc*np.sin(2*t+q.random()*6)+np.linspace(-grow,grow,n); return [catmull(np.stack([cx+r*k*np.cos(t),cy+r*k*np.sin(t)],1))]
def rays(cx,cy,r0,r1,n=18,rot=0.,seed=0,jit=.18):
    q=np.random.default_rng(seed); o=[]
    for k in range(n):
        a=2*np.pi*(k+q.normal()*.12)/n+np.deg2rad(rot); l=1+q.normal()*jit; a2=a+q.normal()*.03; e=r0+(r1-r0)*l; o.append(np.array([[cx+r0*np.cos(a),cy+r0*np.sin(a)],[cx+e*np.cos(a2),cy+e*np.sin(a2)]]))
    return o
def heart(cx,cy,r,rot=0.,seed=0,turns=1.06):
    q=np.random.default_rng(seed); t=np.linspace(np.pi*.98,np.pi*(.98+2*turns),52); x=16*np.sin(t)**3; y=-(13*np.cos(t)-5*np.cos(2*t)-2*np.cos(3*t)-np.cos(4*t)); g=1+np.linspace(-.04,.05,len(t)); a=np.deg2rad(rot); x,y=x*g*r/16,y*g*r/16; return [catmull(np.stack([cx+x*np.cos(a)-y*np.sin(a),cy+x*np.sin(a)+y*np.cos(a)],1))]
def flower(cx,cy,r,rot=0.,n=7,seed=0,core=.24):
    q=np.random.default_rng(seed); o=[]
    for k in range(n):
        a=np.deg2rad(rot)+2*np.pi*k/n; l=r*(1+q.normal()*.06); w=np.pi/n*1.02; c=r*core
        pts=[(c,-w*.55),(l*.62,-w*1.0),(l*.95,-w*.45),(l,0),(l*.95,w*.45),(l*.62,w*1.0),(c,w*.55)]; o.append(catmull(np.array([[cx+d*np.cos(a+b),cy+d*np.sin(a+b)] for d,b in pts])))
    t=np.linspace(0,5.2*np.pi,60); s=c*np.linspace(.08,1.,60); o.append(catmull(np.stack([cx+s*np.cos(t),cy+s*np.sin(t)],1))); return o
def loops(x0,y0,x1,y1,r,n=6):
    t=np.linspace(0,1,n*14); a=t*n*2*np.pi; return [catmull(np.stack([x0+(x1-x0)*t+r*np.cos(a),y0+(y1-y0)*t+r*np.sin(a)],1))]
def paint(m,strokes,w=11,seed=0,prog=1.,amp=2.2,taper=0.,seq=True):
    """draw strokes one after the other (seq) or all together"""
    L=[np.linalg.norm(np.diff(s,axis=0),axis=1).sum() for s in strokes]; T=sum(L); done=0.
    for k,s in enumerate(strokes):
        pr=(prog*T-done)/max(L[k],1) if seq else prog; done+=L[k]
        if pr>0: stroke(m,s,w,seed*31+k,min(1,pr),amp,taper)
    return m
def outline(a,off=16,smooth=9,least=9000):
    """hand-traced line that keeps a small distance from a moving body"""
    q=4; s=cv2.resize(a,(W//q,H//q),interpolation=cv2.INTER_AREA); b=int(off/q)+30; s=cv2.copyMakeBorder(s,0,b,b,b,cv2.BORDER_REPLICATE); s=cv2.copyMakeBorder(s,b,0,0,0,cv2.BORDER_CONSTANT)
    k=max(1,int(off/q)); s=cv2.dilate((s>.5).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*k+1,2*k+1))); s=(cv2.GaussianBlur(s.astype(F),(0,0),smooth/q*1.6)>.5).astype(np.uint8)
    o=[]
    for c in cv2.findContours(s,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0]:
        if cv2.contourArea(c)*q*q<least: continue
        c=(c[:,0].astype(F)-b)*q; c=c[::3]; o.append(catmull(c,True))
    return o
# ---- flat print grounds
def ground(col,seed=3): return np.clip(paper(seed)/.86*col,0,1)
def film(x,k=.42,sat=1.10,cool=1.,yel=1.25,lift=.022):
    """rich print stock: deep blacks, cool shadows, warm skin, yellow a little louder than life"""
    x=np.clip(x,0,1).astype(F); y=lum(x); y2=scurve(y,k); b,g,r=x[...,0],x[...,1],x[...,2]; c=x.max(-1)-x.min(-1)
    yv=np.clip((np.minimum(r,g)-b)*4,0,1)*np.clip(1-np.abs(r-g)/(c+.02)*1.5,0,1); s=sat+(yel-1)*yv
    o=y2[...,None]+(x-y[...,None])*s[...,None]*(.72+.55*y2[...,None]); sh=np.clip(1-y2*2.4,0,1); hi=np.clip(y2*2-1,0,1)
    o=o+np.stack([.030*sh*cool-.030*hi,.010*sh*cool,-.012*sh*cool+.012*hi],-1); return np.clip(lift+o*(1-lift*1.4),0,1)
def sticker(bg,rgb,a,rim=9,sh=.45,f=0,col=None):
    """rough-cut paper figure"""
    n=fnoise(640+(f//3)%3,60,3,.6); k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*rim+1,2*rim+1)); r=cv2.GaussianBlur(cv2.dilate(a,k),(0,0),2.2); r=ss(.38,.62,r+(n-.5)*.35)
    s=cv2.GaussianBlur(np.roll(r,(12,10),(0,1)),(0,0),13)*sh; bg=bg*(1-s[...,None]); bg=mix(bg,paper(8)*1.13 if col is None else ground(col,8),r); return np.clip(mix(bg,rgb,a),0,1)
def cutw(i,m,dx=0):
    c=cut(i); a=ss(.3,.75,warp(c[...,3],m)); return warp(c[...,:3],m,'e'),a
def gate(x,f,w=16):
    """uneven black film gate around full-bleed photographs"""
    n=fnoise(650+(f//2)%5,22,4,.6); d=np.minimum(np.minimum(xx,W-1-xx),np.minimum(yy,H-1-yy)); return mix(np.zeros(3,F)+.02,x,ss(0,2.5,d-w*(.35+1.2*n)))
