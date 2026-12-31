"""2026 — YELLOW, third cut: grungy but simple.  One full-frame shot at a time, hard cuts, black.
usage: render_v3.py stills OUT f1 f2..   |   render_v3.py full OUT [f0 f1]"""
import sys,os,subprocess
from grade_v3 import *
N=1191
def S(n,i0,sp,at,s0,s1=None,ev=0,wb=(1,1,1),gm=1.,hz=.30,k=1,vl=.04,cr=.35,rot=0,to=(W/2,H/2),fk={},**c):
    """a clip: n clip, i0 first frame, sp speed, at source point kept at `to`, s0->s1 scale, hz haze, k shutter frames, c = cold() settings"""
    s1=s1 or s0
    def go(u,d,f):
        p=u/max(1,d); z=s0+(s1-s0)*p; h,w=clip(n).shape[1:3]; X=np.clip(at[0],to[0]/z+3,w-(W-to[0])/z-3); Y=np.clip(at[1],to[1]/z+3,h-(H-to[1])/z-3); m=M(X,Y,z,rot,*to); x=drag(n,i0+u*sp,m,k); x=correct(crisp(x,cr) if cr else x,ev,wb,gm)
        return haze(cold(x,**c),hz,veil=vl),fk
    return go
def PHO(i,at,s,ev=0,wb=(1,1,1),hz=.22,z=.010,fk={},**c):
    def go(u,d,f): return haze(cold(correct(warp(photo(i),M(at[0],at[1],s*(1+z*u/6),0),'e'),ev,wb),**c),hz,veil=.03),fk
    return go
def sun(u,d,f):
    """the red sun of the light room, turned yellow"""
    i=44+u; m=M(577,414,1.60+.10*u/d,0,W/2,H*.52); x=drag('sunhold',i,m,1); red=ss(.30,.72,cv2.GaussianBlur(x[...,2],(0,0),1.4)); rim=np.clip(x[...,0],0,1); y=lum(x)
    y0=np.stack([.10+.05*rim,.66+0*rim,.90+0*rim],-1)*(.80+.42*np.clip(x[...,2],0,1))[...,None]; sky=np.stack([rim*.22,rim*.17,rim*.135],-1)+np.array([.052,.048,.046],F)
    return haze(np.clip(mix(sky,y0,red),0,1).astype(F),.42,70,veil=.02,col=(.55,.80,.92)),dict(g=.05,vig=.36)
BLACK=None
PH8=[(788,(760,1150),1.1,9,-0.3),(1290,(640,1130),1.12,8,0.3),(1360,(560,1230),1.4,7,-0.5),(1630,(720,1080),1.0,7,0.45),(725,(730,1020),1.02,6,-0.6),(1531,(660,1150),1.05,6,-0.1),(495,(690,1250),1.15,5,0.15),(1624,(720,983),1.05,5,0.45),(1943,(700,1010),.98,4,-0.6),(1669,(1024,576),.96,4,0.75),(270,(800,1350),1.0,4,-0.05),(1954,(576,1400),1.27,4,-0.15)]
def flurry(u,d,f):
    t=0
    for i,at,s,n,ev in PH8:
        if u<t+n: break
        t+=n
    return PHO(i,at,s,ev=ev-.18,hz=.20,k=.45)(u-t,n,f)
T=[(0,BLACK),
 # ---- one breath
 (16,S('hairB',36,.5,(690,300),1.56,1.62,ev=-.55,hz=.55,vl=.06,k=2,skin=.30,blue=1.2)),(76,BLACK),
 (92,S('surf',10,.6,(360,560),2.05,2.12,ev=.25,hz=.25)),(126,BLACK),
 (134,S('wind2',16,.5,(690,330),1.75,1.82,ev=-.45,hz=.55,vl=.06,k=2,skin=.32,blue=1.2)),(176,BLACK),
 # ---- the band: night
 (199,S('night',12,1.,(590,370),1.55,1.62,ev=.30,k=3,skin=.4)),(222,S('sign',28,.8,(735,330),1.62,1.70,ev=.10,yel=1.25)),(233,S('cross',40,1.,(690,360),1.62,ev=.15,k=2)),
 (245,BLACK),(250,S('rain2',28,1.,(620,340),1.62,1.70,ev=.55,k=2)),(267,S('cars',18,.8,(690,370),1.60,1.66,ev=.05,k=2,skin=.30)),(279,S('crowd',30,1.,(560,330),1.7,ev=.45,k=2)),
 (290,S('shoot',14,1.,(640,350),1.55,1.62,ev=.30,k=1,skin=.4)),(313,BLACK),(318,S('gold',12,1.,(560,360),1.62,1.68,ev=.10,yel=1.15,skin=.45)),
 (347,S('skate',26,1.,(420,440),2.02,2.08,ev=0,k=2)),(370,BLACK),
 # ---- wind
 (381,S('hairS',24,1.,(760,350),1.62,1.70,ev=-.40,hz=.50,k=1,skin=.32,blue=1.2)),(404,S('cape',10,1.,(610,400),1.75,1.82,ev=-.40,hz=.50,blue=1.2)),(427,S('hand',2,.6,(655,480),2.7,ev=-.30,skin=.36)),(441,BLACK),
 (449,S('pull',2,1.,(640,330),1.70,1.78,ev=-.42,hz=.50,k=3,skin=.32,blue=1.2)),(472,S('scarf',14,1.,(500,350),1.62,1.70,ev=.45)),(495,BLACK),(500,S('sea',10,1.,(640,400),1.6,ev=.1)),(513,S('camcorder',22,1.,(640,350),1.62,1.66,ev=-.40,hz=.50,skin=.32,blue=1.2)),
 (529,S('flowers',92,1.,(700,380),1.55,1.7,ev=.10,base=.10,skin=.16)),(555,BLACK),
 # ---- behind glass
 (563,S('tank2',62,1.2,(560,350),1.60,1.72,ev=.35)),(586,S('window',30,1.,(560,350),1.7,ev=.10,mx=.85)),(597,S('violet',22,1.,(330,850),2.02,2.08,ev=-.35,mx=.7)),(613,S('reach',18,1.,(400,560),2.05,2.12,ev=.05)),(632,BLACK),
 (637,S('porthole',50,1.,(380,640),2.05,2.12,ev=.45)),(654,S('tunnelH',10,.65,(640,350),1.56,ev=-.12,k=1)),(677,S('coral',30,1.,(760,360),1.6,ev=.4)),(688,S('camT',30,1.,(640,370),1.6,ev=.15)),
 (700,S('jelly',42,1.,(370,650),2.02,2.08,ev=-.25,mx=.7)),(718,S('tank',206,1.,(600,330),1.75,1.82,ev=.0)),(739,BLACK),
 # ---- the only warm thing
 (745,sun),(791,S('dance',110,1.5,(618,392),2.0,2.15,ev=.55,wb=(1,1.02,.86),k=1,yel=1.25,skin=.5)),
 (836,flurry),(905,BLACK),
 # ---- quiet
 (927,S('pairL',0,.5,(352,868),2.03,2.08,ev=-.1,hz=.4,vl=.06)),(1000,BLACK),(1018,S('shore',10,.6,(360,640),2.05,2.10,ev=.25)),(1062,BLACK),(1076,S('meetL',14,.8,(380,880),2.15,2.35,ev=-.1,hz=.4,vl=.06)),(N,None)]
GL={199:5,245-3:3,347:3,563:4,836:3,902:3}     # glitches: start -> frames, only on big hits
NEG={654:3}; FADE=1143
def shot(f):
    k=max(j for j,t in enumerate(T) if f>=t[0]); a,fn=T[k]; return k,a,T[k+1][0],fn
def pic(f):
    k,a,b,fn=shot(f)
    if fn is None: return np.zeros((H,W,3),F)+np.array([.050,.050,.047],F),dict(g=.030,vig=.10,hal=0)
    x,kw=fn(f-a,b-a,f); return x,dict(kw)
def frame(f):
    x,kw=pic(f); f=int(f)
    for a,n in GL.items():
        if a<=f<a+n:
            k,_,_,_=shot(f); q=k-1
            while T[q][1] is None: q-=1
            o,_=T[q][1](T[q+1][0]-T[q][0]-1,T[q+1][0]-T[q][0],f); x=glitch(x,f//2 if n>3 else f,o,1. if f-a<n-1 else .55)
    for a,n in NEG.items():
        if a<=f<a+n: y=1-lum(x); y=scurve(np.clip(y,0,1),.8); x=np.stack([np.interp(y,RAMP_Y,RAMP[:,q]) for q in range(3)],-1).astype(F)
    if f>=FADE: x=x*(1-ss(FADE,N-3,f))+np.array([.050,.050,.047],F)*ss(FADE,N-3,f)
    return (film3(np.clip(x,0,1).astype(F),f,**kw)*255+.5).astype(np.uint8)
def still(a): f,o=a; cv2.imwrite(f'{o}/f{f:04d}.jpg',frame(f),[1,92])
def chunk(a):
    f0,o=a; p=f'{o}/c{f0//24:03d}.mkv'
    if os.path.exists(p): return
    q=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','30','-i','-','-c:v','libx264','-preset','veryfast','-crf','8','-pix_fmt','yuv444p',p+'.part.mkv'],stdin=subprocess.PIPE)
    for f in range(f0,min(f0+24,N)): q.stdin.write(frame(f).tobytes())
    q.stdin.close(); assert q.wait()==0; os.rename(p+'.part.mkv',p); print(f0,flush=True)
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    o=sys.argv[2]; os.makedirs(o,exist_ok=True)
    with ProcessPoolExecutor(4) as e:
        if sys.argv[1]=='stills': list(e.map(still,[(int(f),o) for f in sys.argv[3:]]))
        else: r=[int(v) for v in sys.argv[3:]] or [0,N]; list(e.map(chunk,[(f,o) for f in range(r[0]//24*24,r[1],24)]))
