"""2026 — YELLOW, fourth cut: the cold grungy footage of cut three, with masks and overlays made only from the footage itself.
Dark shapes (hair, coats, shadows, silhouettes) hold another place; bright shapes (windows, a sun, headlights) open onto one.
usage: render_v4.py stills OUT f1 f2..   |   render_v4.py full OUT [f0 f1]"""
import sys,os,subprocess
import render_v3 as V3
from render_v3 import *
from lib import alpha,al
G1=lambda x,s: cv2.GaussianBlur(x,(0,0),s)
def scr(a,b): return 1-(1-a)*(1-b)
def dk(x,lo=.10,hi=.34,s=1.6): return 1-ss(lo,hi,G1(lum(x),s))                 # 1 in the shadows
def br(x,lo=.45,hi=.75,s=1.6): return ss(lo,hi,G1(lum(x),s))
def cam(n,at,s,to=(W/2,H/2),rot=0):
    """same framing rule as S(): the crop never leaves the clip"""
    h,w=clip(n).shape[1:3]; X=np.clip(at[0],to[0]/s+3,w-(W-to[0])/s-3); Y=np.clip(at[1],to[1]/s+3,h-(H-to[1])/s-3); return M(X,Y,s,rot,*to)
def mt(n,i,m,s=1.2): x=warp(al(n,round(i)),m,'e'); return G1(x,s) if s else x
def hold(a,b,k): return scr(a,b*(k[...,None] if k.ndim==2 else k))                  # double exposure: b lives in the part of a selected by k
def B(fn,u,d=60,f=0): return fn(u,d,f)[0]
def tinysun(u,cx,cy,sc):
    """the two of them in front of the sun, small enough to fit in a thought"""
    m=M(575,412,sc,0,cx,cy); a=warp(fr('sunhold',10+u*.8),m); red=ss(.30,.72,G1(a[...,2],1.)); r=np.hypot(xx-cx,yy-cy)/sc; y=(.78+.42*np.clip(a[...,2],0,1))*red*(1-ss(203,209,r)); x=y[...,None]*np.array([.10,.68,.92],F)
    x=G1(x,1.6); return np.clip(x+G1(cv2.resize(y,(W//8,H//8)),9).repeat(8,0).repeat(8,1)[...,None]*np.array([.03,.17,.23],F),0,1)
# ------------------------------------------------------------------ scenes
_hB=S('hairB',36,.5,(690,300),1.56,1.62,ev=-.55,hz=.55,vl=.06,k=2,skin=.30,blue=1.2)
def s_open(u,d,f):
    x,k=_hB(u,d,f); m=cam('hairB',(690,300),1.56+.06*u/d); q=mt('hairB',36+u*.5,m)*dk(x,.14,.30); p=(u-29)/25
    return hold(x,tinysun(u,W*(.598-.024*p),H*(.325+.022*p),.80+.03*u/d),q*ss(12,44,u)),k
def s_sky(u,d,f):
    x,k=S('surf',10,.6,(360,560),2.05,2.12,ev=.25,hz=.25)(u,d,f); i=44+u*.4; m=M(520,350,2.05+.04*u/d,0,W*.63,H*.47); a=G1(mt('tankM',i,m,0),5)
    a*=ss(H*.93,H*.55,yy)*ss(0,24,u); return x*(1-.68*a[...,None]),k
def s_dive(u,d,f):
    """her hand in her hair; the camera goes into the dark of it until there is nothing else"""
    p=np.clip((u-14)/34,0,1); s=1.75*np.exp(2.25*p*p); hx,hy=775,205; t=ss(0,.75,p); at=(690+(hx-690)*t,330+(hy-330)*t); m=cam('wind2',at,s); x=drag('wind2',16+u*.5,m,2); x=correct(crisp(x,.3) if s<3 else x,-.55)
    x=haze(cold(x,skin=.32,blue=1.2),.55*(1-p),veil=.06*(1-p)); return mix(x,np.zeros_like(x)+.05,ss(.72,1.,p)),dict(hal=.35*(1-p))
def s_crowd(u,d,f):
    x,k=S('crowd',22,1.,(560,330),1.62,1.70,ev=.45,k=1)(u,d,f); q=mt('crowd',22+u,cam('crowd',(560,330),1.62+.08*u/d),1.6); sea=B(S('glitter',10,1.,(330,475),2.2,ev=.45,hz=.25),u)
    q*=ss(0,5,u); return mix(x,scr(x*.12,sea*.92),q*.96),k
def s_shoot(u,d,f):
    x,k=S('shoot',14,1.,(640,350),1.55,1.62,ev=.30,k=1,skin=.4)(u,d,f)
    return x,k
def s_gold(u,d,f): return S('gold',12,1.,(560,360),1.635,1.68,ev=.10,yel=1.15,skin=.45)(u,d,f)
def s_skate(u,d,f):
    x,k=S('skate',26,1.,(420,440),2.02,2.08,ev=0,k=2)(u,d,f); q=br(x,.55,.80,3)*ss(H*.62,H*.50,yy); w=B(S('sea',30,1.,(640,400),1.62,ev=.1),u); return mix(x,x*(.12+1.05*w),q),k
def s_scarf(u,d,f): return S('scarf',14,1.,(500,350),1.75,1.95,ev=.45)(u,d,f)
def s_foam(u,d,f): return S('sea',10,1.,(640,400),1.6,ev=.1)(u,d,f)
_cam=S('camcorder',14,1.,(640,350),1.62,1.70,ev=-.40,hz=.50,skin=.32,blue=1.2)
_flo=S('flowers',92,1.,(700,380),1.55,1.7,ev=.10,base=.10,skin=.16)
def s_camc(u,d,f):
    """what she is filming fills her hair, then the whole frame"""
    x,k=_cam(u+4,40,f); q=mt('camcorder',14+u+4,cam('camcorder',(640,350),1.62+.08*(u+4)/40),1.4)*dk(x,.14,.32); w=B(S('petalwall',4,1.,(640,360),1.7,ev=.35,base=.10,skin=.12),u)
    return hold(x*(1-.97*ss(d-9,d-1,u)),w,np.clip(q*ss(4,14,u),0,1)),k
def s_tank(u,d,f):
    """the tank they stand at shows the two of them"""
    m=cam('tankM',(640,350),1.55+.09*u/d); x=drag('tankM',6+u,m,1); x=haze(cold(correct(x,.35)),.3); body=mt('tankM',6+u,m,1.5); y=lum(x); g=cv2.resize(np.maximum(y,body*.3),(W//4,H//4),interpolation=cv2.INTER_AREA)
    g=(cv2.GaussianBlur(g,(0,0),3)>.15).astype(F); K=cv2.getStructuringElement(2,(41,41)); g=cv2.erode(cv2.dilate(g,K),cv2.getStructuringElement(2,(45,45))); gl=G1(cv2.resize(g,(W,H),interpolation=cv2.INTER_LINEAR),5)*(1-np.clip(body*1.1,0,1))
    p=haze(cold(correct(warp(photo(1669),M(1010,560,1.02*(1+.02*u/d),0,W*.685,H*.40),'e'),1.0),k=.35),.3); c=G1(y,16)[...,None]; return mix(x,np.clip(p*(.70+.45*c)+.10*x,0,1),gl*ss(3,13,u)*.94),{}
def s_window(u,d,f):
    """the window he looks through opens on her"""
    m=cam('window',(560,400),1.62+.10*u/d); x0=drag('window',20+u,m,1); x=haze(cold(correct(x0,.0),mx=.85),.25,veil=.03); b=x0[...,0]; q=ss(.42,.72,G1(b,1.3)); w=B(S('calm',8,1.,(640,330),1.42,1.46,ev=-.30,hz=.45,skin=.36,blue=1.15,to=(W*.27,H*.52)),u) if 0 else calm(u)
    return mix(x,w*(.35+.65*np.clip(b*1.05,0,1))[...,None],q),{}
def calm(u):
    i=8+u; x=warp(fr('calm',i),M(660,330,1.45,0,W*.30,H*.50),'e'); return haze(cold(correct(x,-.25),skin=.36,blue=1.15),.4)
def s_port(u,d,f):
    """through the round window into the tunnel"""
    c=(384,640); p=np.clip((u-13)/18,0,1); s=1.80*np.exp(1.0*p**1.6); R0=318
    m=M(c[0]+(1-ss(0,.7,p))*20,c[1],s,0,W/2,H/2); x=drag('porthole',50+u*.5,m,1); x=haze(cold(correct(x,.45)),.3); cx,cy=(m@np.array([c[0],c[1],1.],F)); r=np.hypot(xx-cx,yy-cy); disc=1-ss(R0*s-5,R0*s+3,r)
    t=B(S('tunnelH',9,.6,(640,350),1.56,ev=-.05,k=1),max(0,u-10)); her=mt('porthole',50+u*.5,m,1.6); q=disc*ss(8,15,u)*(1-her*(1-ss(.30,.85,p))); return mix(x*(1-.6*(p**2)),t,q),{}
def s_jelly(u,d,f): return S('jelly',42,1.,(370,650),2.02,2.08,ev=-.25,mx=.7)(u,d,f)
def s_sun(u,d,f):
    """the sun opens until the light of it is the room they dance in"""
    x,k=V3.sun(u,d+8,f); p=np.clip((u-22)/(d-22),0,1)
    if p<=0: return x,k
    s=1.60+.10*u/(d+8); cx,cy=W/2+(575-577)*s,H*.52+(412-414)*s; r=np.hypot(xx-cx,yy-cy); R=207*s*np.exp(1.5*p**1.6); disc=1-ss(R-10,R+8,r); body=mt('sunhold',44+u,M(577,414,s,0,W/2,H*.52),1.3)*ss(H*.97,H*.90,yy)
    flat=np.zeros((H,W,3),F)+np.array([.10,.66,.90],F); x=mix(x,flat,disc*ss(0,.12,p)); x=mix(x,np.zeros_like(x)+.05,body*(1-ss(.34,.52,p)))
    w=B(_dan,u-22,96); y=lum(w)[...,None]; yel=np.clip(y*np.array([.13,.80,1.06],F),0,1); w=mix(yel,w,ss(.66,1.,p)); return mix(x,w,disc*ss(.50,.74,p)),k
_dan=S('dance',86,1.,(618,392),2.0,2.18,ev=.55,wb=(1,1.02,.86),k=1,yel=1.25,skin=.5)
def s_dance(u,d,f): return _dan(u+29,96,f)
def s_photos(u,d,f): return V3.flurry(u,d,f)
def s_pair(u,d,f): return S('pairL',0,.5,(352,868),2.03,2.08,ev=-.1,hz=.4,vl=.06)(u,d,f)
def s_sky2(u,d,f):
    x,k=S('shore',10,.6,(360,640),2.05,2.10,ev=.25)(u,d,f); a=G1(mt('tank',206+u*.5,M(600,330,1.95+.05*u/d,0,W*.50,H*.45),0),4)*ss(H*.88,H*.55,yy); return x*(1-.62*(a*ss(0,20,u))[...,None]),k
def s_end(u,d,f):
    """the sea goes dark; the two of them stay lit"""
    s=2.15+.42*eio(u/d); at,to=(366,950),(W/2,H*.56); m=cam('meetL',at,s,to); i=14+u*.8; x=drag('meetL',i,m,1); x=haze(cold(correct(crisp(x,.35),-.1)),.4,veil=.06)
    a=np.clip(mt('meetL',i,m,1.3)*1.15-.08,0,1); g=ss(38,78,u); o=1-ss(50,92,u); j=6+u*.6
    y=lum(correct(warp(fr('glitter',int(j)),M(400,500,1.35,0,W*.47,H*.62),'e')*(1-(j%1))+warp(fr('glitter',int(j)+1),M(400,500,1.35,0,W*.47,H*.62),'e')*(j%1),1.1)); y=np.clip(y,0,1)[...,None]
    gold=np.clip(y*np.array([.16,.84,1.12],F)*1.15+np.maximum(y-.72,0)*np.array([1.6,.6,.1],F),0,1)
    x=x*(.0+o); x=mix(x,scr(x,gold),a*g); gw=G1(cv2.resize(a,(W//8,H//8)),6); x=x+cv2.resize(gw,(W,H))[...,None]*g*(1-o)*np.array([.02,.10,.13],F); return np.maximum(x,.045),dict(vig=.10+.20*o,g=.034)
T=[(0,BLACK),(16,s_open),(76,BLACK),(90,s_sky),(130,BLACK),(136,s_dive),(190,BLACK),
 (199,S('night',12,1.,(590,370),1.55,1.62,ev=.30,k=3,skin=.4)),(222,S('sign',28,.8,(735,330),1.62,1.70,ev=.10,yel=1.25)),(233,S('cross',40,1.,(690,360),1.62,ev=.15,k=2)),(245,BLACK),
 (250,S('rain2',28,1.,(620,340),1.62,1.70,ev=.55,k=2)),(267,s_crowd),(290,s_shoot),(318,s_gold),(345,s_skate),(370,BLACK),
 (381,S('hairS',24,1.,(760,350),1.62,1.70,ev=-.40,hz=.50,k=1,skin=.32,blue=1.2)),(404,S('cape',10,1.,(610,400),1.75,1.82,ev=-.40,hz=.50,blue=1.2)),(427,S('hand',2,.6,(655,480),2.7,ev=-.30,skin=.36)),(441,BLACK),
 (449,S('pull',2,1.,(640,330),1.70,1.78,ev=-.42,hz=.50,k=3,skin=.32,blue=1.2)),(472,s_scarf),(499,s_foam),(511,s_camc),(537,_flo),(557,BLACK),
 (563,s_tank),(588,s_window),(613,S('reach',18,1.,(400,560),2.05,2.12,ev=.05)),(632,BLACK),(637,s_port),(674,S('coral',30,1.,(760,360),1.6,ev=.4)),(685,S('camT',30,1.,(640,370),1.6,ev=.15)),
 (697,s_jelly),(718,S('tank',206,1.,(600,330),1.75,1.82,ev=.0)),(739,BLACK),
 (745,s_sun),(796,s_dance),(836,s_photos),(905,BLACK),(927,s_pair),(1000,BLACK),(1018,s_sky2),(1062,BLACK),(1076,s_end),(N,None)]
GL={199:5,242:3,345:3,563:4,836:3,902:3}; NEG={}
PH8=V3.PH8=[(1243,(700,940),1.05,4,.1) if p[0]==1669 else p for p in V3.PH8]            # 1669 is already on the aquarium glass
V3.T=T; V3.GL=GL; V3.NEG=NEG; V3.FADE=1172                                                      # the frame loop of cut three runs this list
_f=V3.frame
def frame(f): return _f(f)
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    o=sys.argv[2]; os.makedirs(o,exist_ok=True)
    with ProcessPoolExecutor(4) as e:
        if sys.argv[1]=='stills': list(e.map(V3.still,[(int(f),o) for f in sys.argv[3:]]))
        else: r=[int(v) for v in sys.argv[3:]] or [0,N]; list(e.map(V3.chunk,[(f,o) for f in range(r[0]//24*24,r[1],24)]))
