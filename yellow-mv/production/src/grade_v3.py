"""third cut: one cold, hazy, grungy grade and three simple effects.  No drawing, no collage."""
from lib import *
RAMP_Y=np.array([0,.12,.30,.50,.72,1.],F)
RAMP=np.array([[.052,.048,.046],[.132,.103,.086],[.325,.252,.204],[.560,.476,.418],[.785,.722,.674],[.955,.930,.908]],F)     # BGR print curve: soft black, blue-grey body, pale highlights
def cold(x,k=.55,blue=1.,skin=.50,yel=1.05,base=.16,ev=0.,mx=0.):
    if mx: x=mix(x,np.repeat(x.max(-1)[...,None],3,-1),mx)       # single-colour light (blue rooms) is read by its brightest channel
    x=np.clip(x*2**ev if ev else x,0,1).astype(F); b,g,r=x[...,0],x[...,1],x[...,2]; y=lum(x); c=x.max(-1)-x.min(-1)
    yv=np.clip((np.minimum(r,g)-b)*4,0,1)*np.clip(1-np.maximum(r-g,0)/(c+.02)*1.9,0,1)*np.clip(1-np.maximum(g-r,0)/(c+.02)*5,0,1); yv=cv2.GaussianBlur(yv,(0,0),2)
    sk=np.clip((r-g)*7,0,1)*np.clip((g-b)*8+.95,0,1)*np.clip((.60-c)*4,0,1)*(r>=g); sk=cv2.GaussianBlur(sk.astype(F),(0,0),3)*(1-yv)
    y2=scurve(y,k); t=np.stack([np.interp(y2,RAMP_Y,RAMP[:,q]) for q in range(3)],-1).astype(F); n=lum(t)[...,None]; t=n+(t-n)*(blue*(1-.80*sk)*(1-.85*yv))[...,None]
    keep=base+(skin-base)*sk+(yel-base)*yv; o=t+(x-y[...,None])*(keep*(.55+.7*y2))[...,None]
    return np.clip(o,0,1)
def haze(x,a=.35,s=46,veil=.05,col=(.90,.84,.79)):
    """backlight spilling round the subject"""
    q=cv2.resize(np.clip(x,0,1),(W//8,H//8),interpolation=cv2.INTER_AREA); q=cv2.GaussianBlur(np.clip(q-.18,0,1)*1.2,(0,0),s/8); q=cv2.resize(q,(W,H),interpolation=cv2.INTER_LINEAR)
    x=1-(1-x)*(1-a*q); return np.clip(x*(1-veil)+veil*np.array(col,F),0,1)
def drag(n,i,m,k=1,step=1.):
    """slow shutter: average the k frames before i (fractional positions blend, so slow motion stays liquid)"""
    o=0; w=0
    for q in range(k):
        p=max(0.,i-q*step); a=int(p); b=p-a; g=1-.12*q; v=warp(fr(n,a),m,'e')
        if b>.04: v=v*(1-b)+warp(fr(n,a+1),m,'e')*b
        o=o+v*g; w+=g
    return o/w
def glitch(x,f,other=None,a=1.):
    """tape losing its place: strips slide, chroma separates, some strips still hold the previous shot"""
    r=np.random.default_rng(7000+f); y=0; o=x.copy(); G=np.array([.84,1.04,.82],F); V=np.array([.98,.84,.94],F)
    while y<H:
        h=int(r.choice([12,20,36,70,130,210],p=[.2,.22,.22,.18,.12,.06])); s=slice(y,min(H,y+h)); q=r.random()
        if q<.62*a:
            d=int(r.normal()*150*a); src=other if (other is not None and r.random()<.45) else x; b=np.roll(src[s],d,1); e=int(r.integers(6,26)); b=np.stack([np.roll(b[...,0],e,1),b[...,1],np.roll(b[...,2],-e,1)],-1); b=b*(G if r.random()<.6 else V)
            if r.random()<.30: b=cv2.resize(cv2.resize(b,(W//24,max(1,b.shape[0]//12)),interpolation=cv2.INTER_AREA),(W,b.shape[0]),interpolation=cv2.INTER_NEAREST)
            if r.random()<.16: b=b*.12
            o[s]=b
        y+=h
    ln=(np.arange(H)%3==0).astype(F)[:,None,None]; return np.clip(o*(1-.16*a*ln),0,1)
def film3(x,f,**k):
    """finishing: grain and gate movement only; dust and scratches almost off"""
    return finish(x,f,**{**dict(g=.030,dirt=.10,scr=0.,vig=.30,weave=.7,hal=.35,flick=.018,soft=.30),**k})
