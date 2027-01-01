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
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    o=sys.argv[2]; os.makedirs(o,exist_ok=True)
    with ProcessPoolExecutor(4) as e:
        if sys.argv[1]=='stills': list(e.map(V.still,[(int(f),o) for f in sys.argv[3:]]))
        else: r=[int(v) for v in sys.argv[3:]] or [0,1191]; list(e.map(V.chunk,[(f,o) for f in range(r[0]//24*24,r[1],24)]))
