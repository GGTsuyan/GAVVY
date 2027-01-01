"""2026 — YELLOW, the second cut exactly as it was, with the drawn marker lines taken off
and four new photos of both people on the paper at the start.
Paper grounds, cut-outs, circles, borders, timing and colours all come from render_v2.py unchanged.
usage: render_v8.py stills OUT f1 f2..   |   render_v8.py full OUT [f0 f1]"""
import sys,os
import render_v2 as V, wall as WL
V.ink=WL.ink=lambda x,*a,**k:x            # every star, heart, ray, ring, flower and scribble goes through ink()
V.echo=lambda x,*a,**k:x                  # the hand-drawn outlines round bodies
_circ=V.s_circ
def s_circ(u,n,f): return _circ(min(u,68),n,f)      # the last circle stays a photo instead of being scribbled over
V.T=[(a,s_circ if fn is _circ else fn) for a,fn in V.T]
# ---- four new cut-outs, both people in each (they take the place of four solo ones)
from render_v2 import *
NEW={199:(2024,(715,1640),1.14,(720,560),{},YEL,3),211:(525,(1060,800),.80,(720,600),dict(ev=.1),CRM,3),222:(670,(1010,800),.80,(720,590),{},np.array([.12,.12,.74],F),3),233:(789,(810,1130),1.12,(720,600),dict(ev=.1),YEL,5)}
def s_new(u,n,f):
    i,at,s,to,g,col,sd_=NEW[max(k for k in NEW if f>=k)]; rgb,a=V.paste(u,f,i,at,s,to,g=g); return sticker(ground(col,sd_),rgb,a,12,f=f),V.K(vig=.12)
V.T=[(a,s_new if a in NEW else fn) for a,fn in V.T]
V.FL=[[1826,[790,1080],1.22,dict(ev=.1),t[4]] if t[0]==788 else t for t in V.FL]      # 788 is the same moment as 789 above
# ---- the four solo photos leave the wall too
GONE={1888,780,1342,1597,1598,1599}; PAIR=[670,525,2024,789,1530,1330,1275,1301,974,1950,1212,2008,496,435,64,1604]
_data=functools.lru_cache(None)(WL.data.__wrapped__)
@functools.lru_cache(None)
def data():
    a,b,c,lay,ids=_data(); lay=lay.copy(); c=dict(c); pos={int(i):k for k,i in enumerate(ids)}; new=[i for i in PAIR if i in pos]
    for k,g in enumerate(sorted(GONE&set(pos))):
        i=new[k%len(new)]; lay[lay==pos[g]]=pos[i]; c[i]=cv2.resize(WL.crop43(photo(i),.52),(640,480),interpolation=cv2.INTER_AREA)
    return a,b,c,lay,ids
WL.data=data
# ---- 23.3 s: both of you in the room of light, three photos flipped like stop motion (takes the place of the tinted dancers)
KICK=[(1528,(790,1235)),(1529,(790,1112)),(1530,(768,1122))]
def s_kick(u,n,f):
    i,at=KICK[min(2,u//4)]; return gate(pho(i,at,.955+.002*u,0,dict(ev=.38),dict(k=.5,sat=1.1)),f),V.K()
def s_fire(u,n,f): return vid('fire',14+u,(367,610),2.05,g=dict(ev=.1),fk=dict(k=.6,sat=1.15))[0],V.K()      # slid 64 px so the clip fills the frame to its right edge
V.T=[(a,{V.s_pink:s_kick,V.s_fire:s_fire}.get(fn,fn)) for a,fn in V.T]
# ---- the last shot: the wall of photos draws the two of you, you close the hug on the last chord (u=180), the photos fade and the silhouette stays (real clip)
def target(u):
    q=28+28*float(ss(112,192,u))+6*float(ss(192,264,u)); i=int(q); b=q-i; m=M(568,412,2.06+.16*float(ss(184,270,u)),0,W/2,H*.5); two=lambda g:mix(warp(g('sunhug',i),m,'e'),warp(g('sunhug',i+1),m,'e'),b)
    src=two(fr); a=ss(.25,.75,cv2.GaussianBlur(two(al),(0,0),2.)); red=ss(.30,.66,cv2.GaussianBlur(src[...,2],(0,0),1.6)); d=np.hypot(xx-W/2,yy-H/2)
    x=mix(np.array([.36,.17,.07],F)*(1.05-.45*np.clip(d/900,0,1))[...,None],np.array([.03,.80,1.0],F),red); l=src[...,0]*.7+src[...,1]*.3; body=np.array([.022,.016,.014],F)+np.array([.20,.115,.06],F)*np.clip((l-.10)/.45,0,1)[...,None]      # a little of the real light on the clothes, so it reads as two people
    return mix(x,body,a),red,a
WL.target=target
def s_end(u,n,f):
    x,kw=V.s_wall(u,n,f); c=float(ss(150,206,u))
    if c>0:
        G=WL.G; p=(u-6)/176; ww=G**(eio(p)*.62+.38*ss(0,1,p)); x0=WL.CI*(G-ww)/(G-1); y0=WL.CJ*(G-ww)/(G-1); cs=W/ww; T_,red,a=target(u)
        if ww<G-.01: q=np.array([[G/ww,0,-x0*cs],[0,G/ww,-y0*cs*.75]],F); T_,a=(cv2.warpAffine(z,q,(W,H),flags=cv2.INTER_LINEAR) for z in (T_,a))
        g=np.exp(-(np.hypot(xx-W/2,yy-H/2)/430)**2)*.10*c; y=T_+(1-a)[...,None]*.16*(x-cv2.GaussianBlur(x,(0,0),30)); x=mix(x,y,np.clip(c*(.90+.10*a),0,1)[...,None]); x=1-(1-x)*(1-g[...,None]*np.array([.05,.55,.95],F))
    return np.clip(x,0,1),kw
V.T=[(a,s_end if fn is V.s_wall else fn) for a,fn in V.T]
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    o=sys.argv[2]; os.makedirs(o,exist_ok=True)
    with ProcessPoolExecutor(4) as e:
        if sys.argv[1]=='stills': list(e.map(V.still,[(int(f),o) for f in sys.argv[3:]]))
        else: r=[int(v) for v in sys.argv[3:]] or [0,1191]; list(e.map(V.chunk,[(f,o) for f in range(r[0]//24*24,r[1],24)]))
