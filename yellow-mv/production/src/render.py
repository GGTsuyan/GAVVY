"""YELLOW - scene compositor. usage: render.py full|preview|stills f1 f2 ..."""
import sys,subprocess,os,time
from lib import *
T0=97.0; BEAT=.75875; SLAM=6.62; TOTAL=1191
def B(n): return int(round((SLAM+n*BEAT)*30))         # frame of beat n (slam = 0)
BLACK=np.zeros((H,W,3),F)

# ---- grades per source: individually balanced before the shared look
G=dict(
 porthole=dict(ev=.55,wb=(1.0,.99,.86),gamma=1.05), meet=dict(ev=.35,wb=(1.13,1.0,.84)), aqua=dict(ev=.5,wb=(1.12,1,.92)),
 night=dict(ev=.25,wb=(.93,1,1.08)), eyes=dict(ev=.12,wb=(.95,1,1.06)), camcorder=dict(ev=.05,wb=(1.04,1,.95)), rain=dict(ev=.55,wb=(.97,1,1.02)),
 feet=dict(ev=.1,wb=(.92,1,1.1)), wind=dict(ev=-.12,wb=(1.0,1,.98)), hair=dict(ev=.55,wb=(1.08,1,.93)), flowers=dict(ev=.55,wb=(1,1,1)),
 hills=dict(ev=0,wb=(1.03,1,.97)), sea=dict(ev=.1,wb=(1.05,1,.94)), pair=dict(ev=.12,wb=(1.17,1.0,.80)), boat=dict(ev=.12,wb=(1.02,1,.98)),
 glitter=dict(ev=.7,wb=(1.08,1,.86),gamma=1.1), tunnel=dict(ev=.45,wb=(1.25,1,.80)), river=dict(ev=0,wb=(1.03,1,.97)), shell=dict(ev=-.1,wb=(.97,1,1.0)),
 petalwall=dict(ev=.7),street=dict(ev=.5,wb=(.97,1,1.03)),fish=dict(ev=.25,wb=(1.2,1,.85)),rapids=dict(ev=0,wb=(1.03,1,.97)),
 lights=dict(ev=.8,wb=(1,1,.95)), dance=dict(ev=.18,wb=(.97,1.03,.90),gamma=1.12), swirl=dict(ev=.4))
def vid(n,i,m,look=True,border='e',**k):
    x=crisp(warp(fr(n,i),m,border),.45,1.4); x=correct(x,**G.get(n,{})); return grunge(x,**k) if look else x
def yellowise(x,a=1.):
    """rotate the red/orange/magenta family onto the film's yellow (flowers, projections)"""
    b,g,r=x[...,0],x[...,1],x[...,2]; w=np.clip((r-np.maximum(b*.55,g))*3.2,0,1)*a
    y=np.stack([b*.35,np.maximum(g,r*.77),r],-1); return mix(x,y,w)

# ================= ACT 1 : the porthole
PC=(379,638,328)     # porthole centre / radius in the source
def s_open(f):
    v=f/30
    if v<.52:
        return BLACK+.012,dict(g=.022,dirt=1.3,vig=.2)
    push=eio((v-1.2)/4.4); s=1.16*(1-push)+3.15*push; cx,cy=PC[0]-10*push,PC[1]-26*push
    m=M(cx,cy,s); i=int(round((v-.52)*30)); src=warp(fr('porthole',i),m); 
    dn=eio((v-2.0)/2.9); mb=M(cx,cy,s,0,W/2+90*dn,H/2+980*dn); sb=warp(fr('porthole',i),mb); a=ss(.08,.8,warp(al('porthole',i),mb))
    glass=grunge(correct(src,**G['porthole']),k=.7,yel=1.6)
    R=PC[2]*s; X=W/2+(PC[0]-cx)*s; Y=H/2+(PC[1]-cy)*s
    n=fnoise(21,7,6,.6); d=np.sqrt((xx-X)**2+(yy-Y)**2)
    disc=ss(0,1,(R-2-d+(n-.5)*5)/3.2)
    # the sea: two people walking towards each other (step-printed at half speed)
    q=max(0,v-1.9); j=int(q*30/2); zs=1.72+.55*eio((v-1.9)/4.2)
    sea=vid('meet',j,M(372,968-28*(1-push),zs*1.14,0,W/2,H*.60),k=.75,border='r')
    t=ss(1.75,3.5,v); grow=ss(-.16,.16,t*1.4-.2-(d/max(R,1))*.42-(n-.5)*.42)   # emulsion melts open from the centre
    inside=mix(glass,1-(1-sea)*(1-glass*(.16*(1-ss(0,.4,dn)))),grow)
    rim=np.exp(-((d-R+5)/7)**2)*.35*(1-push)
    x=inside*disc[...,None]+rim[...,None]*np.array([.42,.70,.86],F)
    body=grunge(correct(sb,ev=.9,wb=(1.1,1,.95)),k=.4)*.55; x=mix(x,body,a*(1-ss(4.6,5.6,v)*.0))
    if .52<=v<.72: x=x*[.75,.2,1.15,.55,.9,1,1][min(6,int((v-.52)*30))]
    fade=1-.35*ss(5.4,6.2,v); x=x*fade
    if f>=B(0)-8: x=BLACK+.01
    return x,dict(g=.036,dirt=1.1,vig=.30,weave=1.3)

# ================= slam : two bodies, two memories
def _split():
    a=alpha('aqua'); o=[]
    for i in range(len(a)):
        c=a[i][60:420].astype(F).sum(0); xs=np.arange(250,760); w=c[250:760]; cen=(xs*w).sum()/max(w.sum(),1); lo,hi=int(cen-75),int(cen+45)
        k=cv2.GaussianBlur(c[None],(0,0),3)[0]; o.append(lo+int(np.argmin(k[lo:hi])))
    o=np.array(o,F); o=np.array([np.median(o[max(0,i-5):i+6]) for i in range(len(o))]); return cv2.GaussianBlur(o[None].astype(F),(0,0),3)[0]
@functools.lru_cache(None)
def split(): return _split()
def s_bodies(f):
    u=f-B(0); i=u+4; p=u/91; s=1.52+.13*eo(p,2); m=M(498,372,s,.0,W/2,H*.52)
    src=warp(fr('aqua',i),m,'e'); a=ss(.22,.78,cv2.GaussianBlur(warp(al('aqua',i),m,'e'),(0,0),1.6)); d0=(lum(src)<.13).astype(F); bx=np.zeros((H,W),F); p0=m@np.array([404,384,1],F); p1=m@np.array([506,428,1],F); bx[int(p0[1]):int(p1[1]),int(p0[0]):int(p1[0])]=1; ph=cv2.dilate(((d0*bx*(a<.5))>0).astype(np.uint8),np.ones((9,9),np.uint8))   # a phone bridging the gap: lift it out of the backdrop
    if ph.any(): fill=cv2.GaussianBlur(src*(1-ph)[...,None]*(a<.1)[...,None],(0,0),26)/np.maximum(cv2.GaussianBlur((1.-ph)*(a<.1),(0,0),26),1e-3)[...,None]; src=mix(src,fill.astype(F),cv2.GaussianBlur(ph.astype(F),(0,0),2)*(1-a))
    if u<2: return mix(negative(correct(src,ev=1.4)),1-negative(correct(src,ev=1.4)),0.),dict(g=.05,dirt=1.6,vig=.1)
    q0=(m@np.array([340,370,1],F)).astype(int); q1=(m@np.array([500,440,1],F)).astype(int); y0,y1=max(q0[1]-70,0),q1[1]+70      # drop thin horizontal stubs (a phone edge) from the matte
    op=cv2.morphologyEx(a[y0:y1,q0[0]:q1[0]],cv2.MORPH_OPEN,np.ones((57,1),np.uint8)); a=a.copy(); a[q0[1]:q1[1],q0[0]:q1[0]]=np.minimum(a,1)[q0[1]:q1[1],q0[0]:q1[0]]*0+op[q0[1]-y0:q1[1]-y0]
    x0=split()[min(i,len(split())-1)]*m[0,0]+m[0,2]; left=ss(-5,5,x0+7*(fnoise(33,20,4)-.5)-xx)
    bg=negative(correct(src,ev=.9))*.93+.05; bg=mix(bg,bg*paper(3)/.8,.6)
    swap=u>=B(2)-B(0)
    A=vid('night',30+u//2,M(1010,360,1.5+.1*p,0,W*.36,H*.42),k=.8,yel=1.7)
    Bz=vid('glitter',u,M(560,380,1.62,0,W*.62,H*.55),k=1.0,yel=1.7); Bz=np.clip(Bz*np.array([.72,.98,1.12],F),0,1)
    if swap:
        mw=M(415,300,1.72,0,W*.345,H*.42); A=vid('wind',u-20,mw,k=.7,yel=1.5); A=A*(.16+.84*ss(.1,.8,warp(al('wind',u-20),mw)))[...,None]; Bz=vid('hills',u-46,M(640,330,1.6,0,W*.62,H*.55),k=.8,yel=1.4)
    x=mix(bg,mix(Bz,A,left),a)
    e=np.clip(cv2.GaussianBlur(a,(0,0),3)-a,0,1); x=x*(1-e*.9)[...,None]      # ink the outline
    return x,dict(g=.045,dirt=1.5,vig=.30,weave=1.6,hal=.3)

# ================= xerox / torn paper collage
def circ(cx,cy,r,n=40,j=0,seed=0):
    q=np.random.default_rng(seed); t=np.linspace(0,2*np.pi,n,endpoint=False); return np.stack([cx+(r+q.normal(size=n)*j)*np.cos(t),cy+(r+q.normal(size=n)*j)*np.sin(t)],1)
def s_collage(f):
    u=f-B(4); b=0 if f<B(5) else 1 if f<B(6) else 2 if f<B(7) else 3; h=f//3; q=np.random.default_rng(h)
    j=lambda a=3.: q.normal(size=2)*a
    x=paper(3).copy(); x=mix(x,x*(.80+.2*halftone(.5+.5*fnoise(60,3,4),9)[...,None]),.6)
    dr=u/91
    if b>=1:   # the yellow sun: the real trumpet-flower tree, torn into a disc
        dx,dy=j(2.5); r=475+26*dr; fl=correct(warp(photo(261),M(800,640,.92+.05*dr,3,W*.5+dx,H*.42+dy),'r'),ev=.15,wb=(1.05,1,.8)); fl=np.clip(grunge(yellowise(fl,.8),yel=1.55,k=.6),0,1)
        x=put_torn(x,fl,circ(W*.5+dx,H*.445+dy,r,60,5,h%3),41+h%3,34,13)
    if b>=2:
        dx,dy=j(); g=lambda z:grunge(correct(z,ev=.1),k=.6)
        x=put_cut(x,cut(909),M(1700,860,.54,-4,W*.905+dx,H*.72+dy),7,g)
        dx,dy=j(); x=put_cut(x,cut(259),M(480,1300,.56,4,W*.135+dx,H*.66+dy),7,g)
    # the halftone pair, printed onto torn paper; on the last beat the kiss
    n=684 if b==3 else 683; dx,dy=j(2.2); rot=-2.5+1.4*(b%2)+q.normal()*.35; s=.50+.012*b+.02*dr
    im=warp(photo(n),M(1010,1000 if n==683 else 1010,s,rot,W*.5+dx,H*.60+dy),'e'); ink=np.clip(paper(8)*1.1*(.07+.95*ss(.12,.80,cv2.GaussianBlur(lum(im),(0,0),.8)))[...,None],0,1)
    c,sn=np.cos(np.deg2rad(rot)),np.sin(np.deg2rad(rot)); hw,hh=452,430; P4=[(-hw,-hh+40),(-hw*.4,-hh-6),(hw*.5,-hh+26),(hw,-hh),(hw-26,hh*.2),(hw+6,hh+90),(-hw+14,hh+90),(-hw-10,hh*.1)]
    poly=[(W*.5+dx+c*a-sn*d,H*.60+dy+sn*a+c*d) for a,d in P4]
    ca=(warp(cut(n)[...,3],M(1010,1010 if n==684 else 1000,s,rot,W*.5+dx,H*.60+dy))>.45).astype(np.uint8); ca[int(H*.80):]=0
    ca=cv2.dilate(ca,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(75,75))); sp=np.array([(-250,60),(210,70),(330,230),(480,330),(500,700),(-500,700),(-470,330),(-330,250)],F)
    cv2.fillPoly(ca,[np.int32([(W*.5+dx+c*a0-sn*d0,H*.60+dy+sn*a0+c*d0) for a0,d0 in sp])],1); ca=(cv2.GaussianBlur(ca.astype(F),(0,0),14)>.5).astype(np.uint8)
    x=put_torn(x,ink,None,51+h%2,15,13,.6,mask=ca*255)
    if b==3 and f<B(7)+2: x=1-x*np.array([1.,.98,.95],F)
    x=grunge(x,.35,k=.5,yel=1.35,skin=.75)
    return x,dict(g=.042,dirt=1.6,vig=.26,weave=1.2,hal=.15,flick=.03)

# ================= night, then the strip of eyes
def s_night(f):
    u=f-B(8); half=B(10)-B(8)
    if u<half:
        i=u*2; acc=None
        for k in range(9):       # shutter drag: light smears through time
            z=warp(fr('night',max(0,i-k)),M(660,360,1.56+.03*k+.10*u/half,.35*k*(1 if u%2 else -1)*.4,W/2,H/2),'e'); w=.86**k; acc=z*w if acc is None else np.maximum(acc,z*w)
        x=mix(acc,warp(fr('night',i),M(660,360,1.56+.10*u/half),'e'),.42); x=grunge(correct(crisp(x,.3),**G['night']),k=.75,yel=1.75)
        if u in(20,21): x=negative(x)
        return x,dict(g=.045,dirt=1.3,vig=.42,weave=2.2,hal=.9)
    w=u-half; x=vid('camcorder',w,M(560,372,1.54+.03*w/46,0),k=.7)
    e=eo(w/9,4); off=(1-e)*-W*1.15; h=(w//3)
    im=vid('eyes',23+min(w*.17,7),M(645+11*min(w*.17,7),372-5*min(w*.17,7),1.31,-1.5,W*.5+off,H*.265),k=.65,skin=.85)
    y0,y1=H*.115,H*.415; poly=[(-60+off,y0+14),(W*.3+off,y0-10),(W*.7+off,y0+18),(W+80+off,y0-4),(W+80+off,y1+6),(W*.55+off,y1-16),(W*.2+off,y1+12),(-60+off,y1-6)]
    x=put_torn(x,im,poly,71+h%2,24,14)
    if w>=23:
        e=eo((w-23)/8,4); off=(1-e)*W*1.15; im=vid('feet',w+20,M(690,372,1.15,2,W*.62+off,H*.875),k=.75,skin=.5); y0=H*.735
        x=put_torn(x,im,[(W*.22+off,y0+20),(W*.6+off,y0-8),(W+80+off,y0+16),(W+80+off,H+60),(W*.27+off,H+60)],75+h%2,24,14)
    return x,dict(g=.042,dirt=1.4,vig=.32,weave=1.4,hal=.35)

# ================= contact sheet -> photograph -> the moment itself
CELLS=[95,('shell',1.45),728,1360,('river',1.5),495, 846,('boat',1.5),99,63,('feet',1.5),522, 1238,('lights',1.5),878,('rain',1.6),1919,307, ('tunnel',1.5),1937,1562,('camcorder',1.5),1744,318, 1822,('flowers',1.5),56,338,('hills',1.5),1187]
FOC={95:(.5,.55),728:(.5,.42),1360:(.5,.62),495:(.5,.6),63:(.5,.42),99:(.5,.42),1238:(.42,.55),1919:(.42,.5),307:(.5,.6),1937:(.52,.5),1562:(.35,.62),1744:(.5,.68),318:(.4,.4),1822:(.46,.42),56:(.5,.62),338:(.5,.62)}
CW,CH,GX,GY=600,450,26,120
def cell_xy(k): c,r=k%6,k//6; return c*(CW+GX)+[0,-150,60,-70,40][r],r*(CH+GY)+[0,8,-6,10,0][r]
def view878(u,moving):
    """photograph 878 and the clip shot seconds later share one framing"""
    a=warp(photo(878),M(1024,768,.703),'e'); a=grunge(correct(a,ev=-.05),k=.55); return a
def s_contact(f):
    u=f-B(12); L=B(16)-B(12); z=eio((u-L*.50)/(L*.50)); K=14; X,Y=cell_xy(K); tx,ty=X+CW/2,Y+CH/2
    s0=.70; s1=W/CW; s=np.exp(np.log(s0)*(1-z)+np.log(s1)*z)
    px=tx+(-250+190*u/L)*(1-z); py=ty+(210-250*u/L)*(1-z)     # lab-table drift, then the loupe goes in
    rot=-2.2*(1-z); m=M(px,py,s,rot)
    x=BLACK+np.array([.030,.032,.036],F)
    fog=fnoise(88,4,5); x=x+fog[...,None]*.03
    for r in range(5):     # film rebate + perforations per strip
        X0,Y0=cell_xy(r*6); X1=X0+6*(CW+GX)
        q=np.array([[X0-300,Y0-52],[X1+300,Y0-52],[X1+300,Y0+CH+52],[X0-300,Y0+CH+52]],F); q=q@m[:,:2].T+m[:,2]
        if q[:,1].max()<0 or q[:,1].min()>H: continue
        l=np.zeros((H,W),F); cv2.fillPoly(l,[np.int32(q*16)],1.,cv2.LINE_AA,4); x=mix(x,x*0+np.array([.052,.058,.068],F),l)
        l=np.zeros((H,W),F)
        for k in range(int((X1-X0+600)/62)):
            for yo in(Y0-38,Y0+CH+16):
                a=X0-300+k*62; q=np.array([[a,yo],[a+30,yo],[a+30,yo+22],[a,yo+22]],F)@m[:,:2].T+m[:,2]
                if q[:,0].max()>0 and q[:,0].min()<W and q[:,1].max()>0 and q[:,1].min()<H: cv2.fillPoly(l,[np.int32(q*16)],1.,cv2.LINE_AA,4)
        x=mix(x,np.zeros(3,F)+.72,l*.9)
    for k,c in enumerate(CELLS):
        X,Y=cell_xy(k); q=np.array([[X,Y],[X+CW,Y],[X+CW,Y+CH],[X,Y+CH]],F)@m[:,:2].T+m[:,2]
        if q[:,0].max()<0 or q[:,0].min()>W or q[:,1].max()<0 or q[:,1].min()>H: continue
        x0,y0=np.maximum(np.floor(q.min(0)).astype(int)-1,0); x1,y1=np.minimum(np.ceil(q.max(0)).astype(int)+2,(W,H))
        if isinstance(c,tuple):
            im=fr(c[0],int(u*.8)+4*(k%5)); hh,ww=im.shape[:2]; sc=max(CW/ww,CH/hh); fx,fy=ww/2,hh/2; g=G.get(c[0],{})
        else:
            im=photo(c,1024 if k!=K else 2048); hh,ww=im.shape[:2]; sc=max(CW/ww,CH/hh); a,b=FOC.get(c,(.5,.5)); fx,fy=ww*a,np.clip(hh*b,CH/2/sc,hh-CH/2/sc); fx=np.clip(fx,CW/2/sc,ww-CW/2/sc); g={}
        A=np.array([[sc,0,X+CW/2-fx*sc],[0,sc,Y+CH/2-fy*sc],[0,0,1]],F); mm=(np.vstack([m,[0,0,1]])@A)[:2]; mm[:,2]-=(x0,y0)
        im=warp(im,mm.astype(F),'e',(int(x1-x0),int(y1-y0))); im=grunge(correct(im,**g),k=.55 if k==K else .75,yel=1.45)
        if k in(3,10,19,27) and z<.99: im=negative(im)
        l=np.zeros((y1-y0,x1-x0),F); cv2.fillPoly(l,[np.int32((q-(x0,y0))*16)],1.,cv2.LINE_AA,4)
        dim=1 if k==K else 1-.45*ss(.05,.7,z); x[y0:y1,x0:x1]=mix(x[y0:y1,x0:x1],im*dim,l)
    # china-marker ring, drawn in yellow around the chosen frame
    d=np.clip((f-B(13))/16,0,1)
    if d>0:
        X,Y=cell_xy(K); t=np.linspace(-2.3,-2.3+2*np.pi*1.12*eo(d,2),max(3,int(130*d))); wob=1+.018*np.sin(t*3+1)+.012*np.sin(t*7)
        pts=np.stack([X+CW/2+(CW*.565+10*t)*np.cos(t)*wob,Y+CH/2+(CH*.60+5*t)*np.sin(t)*wob],1)@m[:,:2].T+m[:,2]
        l=np.zeros((H,W),F); cv2.polylines(l,[np.int32(pts*16)],False,1.,max(2,int(11*s)),cv2.LINE_AA,4); l=l*ss(.18,.5,fnoise(91,150,3,.7)); x=mix(x,np.array([.10,.80,.98],F),l*.95)
    return x,dict(g=.036,dirt=1.2*(1-.4*z),vig=.36,weave=1.2,hal=.3)

# ================= wind : she stays, the world changes behind her
def windM(u): return M(640,360,1.5+.03*u/91,0,W/2-0,H/2)
def s_wind(f):
    u=f-B(16); half=B(18)-B(16); m=windM(u); x=correct(crisp(warp(fr('wind',u),m,'e'),.35),**G['wind'])
    if u<7:   # the photograph starts to breathe
        n=fnoise(120,8,6); t=ss(-.12,.12,(u+1)/7*1.3-.15-n); x=mix(correct(warp(photo(878),M(1024,768,.703),'e'),ev=-.05),x,t)
    if u<half: return grunge(x,k=.55),dict(g=.034,dirt=.8,vig=.28,weave=1.2,hal=.45)
    w=u-half; a=warp(al('wind',u),m,'e'); a=ss(.10,.92,a); e=1-np.clip(np.abs(a-.5)*2,0,1)
    fgc=grunge(x,k=.6)*(1-.55*e[...,None])
    beats=[('petalwall',M(560,370,1.9),{}),('street',M(700,360,1.6),{}),('fish',M(640,360,1.6),{}),('rapids',M(560,330,1.6),{})]
    st=[0,B(19)-B(18),B(19)-B(18)+11,B(20)-B(18)+99]; k=0 if w<11 else 1 if w<23 else 2 if w<34 else 3
    def bgf(k):
        n,mm,_=beats[k]; z=correct(warp(fr(n,(u-half)*1.0),mm,'e'),**G[n]); z=cv2.GaussianBlur(yellowise(z,1.) if n=='petalwall' else z,(0,0),2.2); return grunge(z,k=.8,yel=1.6)
    bg=bgf(k); t0=[0,11,23,34][k]; t=(w-t0+1)/4
    if t<1:
        pv=bgf(k-1) if k else grunge(x,k=.55); n=fnoise(130+k,6,6,.62)*.55+(yy/H if k%2 else 1-xx/W)*.45; g=ss(-.03,.03,t*1.1-n); bg=mix(pv,bg,g); bg=bg+(np.exp(-((t*1.1-n)/.03)**2)*.8)[...,None]*paper(8)
    return np.clip(mix(bg,fgc,a),0,1),dict(g=.042,dirt=1.2,vig=.34,weave=1.5,hal=.5)

# ================= the sun turns yellow
def sunmap(src,lift=1.):
    b,g,r=src[...,0],src[...,1],src[...,2]; red=ss(.30,.72,cv2.GaussianBlur(r,(0,0),1.2)); br=np.clip(np.maximum(b,r),0,1)
    return red,br
def s_sun(f):
    u=f-B(20); p=u/91; z=ss(78,91,u); s=1.52+.34*eo(p,1.6)+7*z**2.2; cx,cy=643,402
    m=M(cx+(-3)*p,cy-20*(1-p)*0,s,0,W/2,H*.53); src=warp(fr('sunhold',u),m,'e'); a=ss(.15,.85,cv2.GaussianBlur(warp(al('sunhold',u),m,'e'),(0,0),1.3))
    red,br=sunmap(src); n=fnoise(140,5,7,.6); d=np.sqrt((xx-W/2)**2+(yy-H*.53)**2)
    sw=lum(warp(fr('swirl',u),M(645,395,2.3+.6*p,u*.35,W/2,H*.53),'r')); sw=(sw-.5)*.30     # painted brush-rings inside the sun
    disc=np.stack([.10+.10*n,.74+.10*n+sw*.8,.985+0*n],-1)*(.90+.12*n+sw)[...,None]
    ring=np.clip(src[...,0],0,1); sky=np.stack([ring*.46,ring*.40,ring*.33],-1)*(.75+.45*n)[...,None]
    x=mix(sky,disc,red); x=mix(x,src[...,::1]*0+np.array([.050,.046,.052],F)+(lum(src)*.16)[...,None],a)
    e=np.clip(cv2.GaussianBlur(a,(0,0),2.5)-a,0,1); x=x*(1-e*.35)[...,None]
    g=np.exp(-(d/(330*s/1.52))**2)*.20; x=1-(1-x)*(1-g[...,None]*np.array([.12,.62,.95],F))
    if z>0: x=mix(x,np.stack([.13+.1*n,.78+.1*n,.99+0*n],-1).astype(F),z**1.5*.6)
    return np.clip(x,0,1),dict(g=.040,dirt=1.1,vig=.36,weave=1.1,hal=.5)

# ================= dancing inside the flower
def s_dance(f):
    u=f-B(24); p=u/91; i=22+u; s=1.86+.16*eio(p); m=M(618,392,s,0,W/2,H*.52)
    x=warp(fr('dance',i),m,'e'); a=ss(.2,.8,cv2.GaussianBlur(warp(al('dance',i),m,'e'),(0,0),1.8))
    x=correct(x,**G['dance']); x=yellowise(x,1.); base=grunge(x,k=.75,yel=1.6)
    # petals refuse to stay inside the projection: the same flower grows across the room
    gs=2.6+2.3*eo(p,2); fl=warp(fr('dance',i),M(603,346,gs,-6+10*p,W/2-20,H*.46),'r'); fl=yellowise(correct(fl,ev=.05,wb=(.98,1.02,.8),gamma=1.0),1.)
    fl=cv2.GaussianBlur(fl,(0,0),3); fl=np.clip(scurve(fl,.5)*np.array([.40,.84,.98],F),0,1); d=np.sqrt((xx-W/2)**2+(yy-H*.46)**2); n=fnoise(150,7,6,.6)
    R=250+1150*eo(p*1.05,1.7); g=ss(0,1,(R-d+(n-.5)*340)/150)*(.72*ss(4,30,u)); body=np.clip(1-a*1.0,0,1)
    fa=warp(al('dance',i),M(603,346,gs,-6+10*p,W/2-20,H*.46),0); g=g*(1-.96*ss(.05,.5,cv2.GaussianBlur(fa,(0,0),8)))
    x=mix(base,1-(1-base*.72)*(1-fl),g*body)
    if u<9:
        q=(u+1)/10; n2=fnoise(140,5,7,.6); x=mix(np.stack([.13+.1*n2,.78+.1*n2,.99+0*n2],-1).astype(F),x,ss(-.2,.2,q*1.4-.2-n2))
    return np.clip(x,0,1),dict(g=.030,dirt=.9,vig=.42,weave=1.2,hal=.55,soft=.2)

# ================= a whole year inside one embrace
FILL=[(261,.42,.62,.8),(313,.48,.72,1.05),(495,.52,.58,1.0),(322,.36,.34,.72),(522,.52,.48,.62),(670,.45,.42,.62),(728,.45,.46,.7),(819,.38,.68,.9),(846,.52,.50,.62),(942,.52,.30,.60),(1187,.55,.36,.66),(1238,.42,.52,.72),(1304,.55,.46,.64),(1360,.52,.60,.9),(1531,.34,.50,.85),(1624,.5,.44,.80),(1784,.5,.66,.75),(1937,.54,.42,.80),(1955,.45,.66,.85),(943,.60,.30,.68)]
def fillimg(k,zoom=1.):
    n,a,b,z=FILL[k]; im=photo(n); h,w=im.shape[:2]; x=correct(warp(im,M(w*a,h*b,z*zoom*(.80 if w>h else .74),0,W/2+5,H*.42),'r')); y=float(np.clip(lum(x)[100:980,460:980].mean(),.05,.9))
    x=np.clip(x,0,1)**(np.log(.44)/np.log(y)*.75+.25); return grunge(x,k=.5,yel=1.5,skin=.85)     # equal luminance: images change, the light does not strobe
def s_embrace(f):
    u=f-B(28); p=u/91; i=24+u; s=2.66+.34*eo(p,1.8); m=M(577,392,s,0,W/2,H*.52)
    src=warp(fr('sunhug',i),m,'e'); a=ss(.30,.70,cv2.GaussianBlur(warp(al('sunhug',i),m,'e'),(0,0),3.2))
    n=fnoise(141,5,7,.6); d=np.sqrt((xx-W/2)**2+(yy-H*.50)**2); R=575+80*p; red=ss(0,1,(R-d+(n-.5)*16)/5)
    sw=lum(warp(fr('swirl',u),M(645,395,3.0+.5*p,20+u*.4,W/2,H*.50),'r')); sw=(sw-.5)*.30
    disc=np.stack([.10+.10*n,.74+.10*n+sw*.8,.985+0*n],-1)*(.90+.12*n+sw)[...,None]
    sky=np.array([.17,.15,.13],F)*(.55+.9*n)[...,None]; x=mix(sky,disc.astype(F),red)
    fy=(546-392)*s+H*.52; x=mix(x,np.array([.075,.066,.060],F)*(.6+.8*n)[...,None],ss(-2,2,yy-fy+(n-.5)*4)); a=a*(1-ss(-6,3,yy-fy))
    # flicker decelerates and settles on the photograph that ends the film
    t=[0]; hold=[4]*13+[5]*3+[6]*4
    for h in hold: t.append(t[-1]+h)
    k=min(len(FILL)-1,int(np.searchsorted(t,u,'right')-1)); im=fillimg(k,1+.0025*(u-t[k]))
    e=np.clip(cv2.GaussianBlur(a,(0,0),5)-a,0,1); x=x*(1-e*.75)[...,None]; x=mix(x,im,a)
    if u<2: x=negative(x)
    return np.clip(x,0,1),dict(g=.040,dirt=1.2,vig=.36,weave=1.5,hal=.45)

# ================= quiet, then one photograph
def last(col,develop=1.):
    x=warp(photo(943),M(1024,768,W/2048.),'e'); w=correct(x,ev=.02,wb=(1.045,1.0,.93)); y=lum(w)[...,None]
    w=y+(w-y)*1.06; w=np.clip(.022+w*.955,0,1); w=w+np.stack([-.012*w[...,2],.004*w[...,1],.012*w[...,2]],-1)
    return mix(grunge(x,k=.5),np.clip(w,0,1),col)
def s_end(f):
    u=f-B(32); land=B(36)-B(32)
    if u<4: return BLACK+.01,dict(g=.022,dirt=1.,vig=.2)
    z=eio((u-26)/(land-26)); col=ss(land-26,land+34,u)
    q=1-ss(land-10,land+30,u); fin=dict(g=.036*(1-z)+.021*z,dirt=.9*(1-z)+.05*z,vig=.32*(1-z)+.12*z,weave=1.2*(1-z)+.28*z,hal=.4*(1-z)+.22*z,flick=.018*(1-z)+.007*z,scr=1-z,soft=.35*(1-z)+.10*z)
    if u>=land: return last(col),fin
    x=vid('pair',u*1.0,M(384,905,1.96+.03*u/91,0,W*.655,H*.60),k=.7,border='r'); x=x*ss(3,10,u)
    # a print, laid on the sea; it develops while it comes closer
    s=.245*(1-z)+1.0*z; rot=-4.5*(1-z); cx=W*.5+(-250)*(1-z); cy=H*.5-215*(1-z)
    pm=M(W/2,H/2,s,rot,cx,cy); im=last(col); dev=ss(6,34,u); n=fnoise(170,6,6); im=mix(np.zeros(3,F)+np.array([.66,.70,.71],F),im,ss(-.18,.18,dev*1.4-.2-n*.8))
    bd=np.array([[-70,-70],[W+70,-70],[W+70,H+190],[-70,H+190]],F)@pm[:,:2].T+pm[:,2]; q4=np.array([[0,0],[W,0],[W,H],[0,H]],F)@pm[:,:2].T+pm[:,2]
    o=ss(6,12,u); l=np.zeros((H,W),F); cv2.fillPoly(l,[np.int32(bd*16)],1.,cv2.LINE_AA,4); sh=cv2.GaussianBlur(np.roll(l,(12,9),(0,1)),(0,0),14)*.5*o
    x=x*(1-sh[...,None]); x=mix(x,paper(8)*1.10,l*o); l=np.zeros((H,W),F); cv2.fillPoly(l,[np.int32(q4*16)],1.,cv2.LINE_AA,4)
    k8=cv2.warpAffine(im,pm,(W,H),flags=cv2.INTER_AREA if s<.5 else cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); x=mix(x,k8,l*o)
    return np.clip(x,0,1),fin

SC=[(B(0),s_open),(B(4),s_bodies),(B(8),s_collage),(B(12),s_night),(B(16),s_contact),(B(20),s_wind),(B(24),s_sun),(B(28),s_dance),(B(32),s_embrace),(TOTAL,s_end)]
CUTS=[B(8)-2,B(8)-1,B(20)-2,B(20)-1,B(28)-2,B(28)-1]      # shutter blacks before the biggest changes
LEAK={B(4):(.75,1),B(12):(.8,2),B(16)+1:(.5,3),B(20):(.8,4),B(32)-3:(.5,1)}
def frame(f):
    fn=next(s for e,s in SC if f<e); x,o=fn(f)
    if f in CUTS: x=x*0+.012
    for t,(a,sd) in LEAK.items():
        if 0<=f-t<10: x=leak(np.clip(x,0,1).astype(F),f,a*(1-(f-t)/10)**1.5,sd)
    x=finish(np.clip(x,0,1).astype(F),f,**o)
    r=np.random.default_rng(f); return (np.clip(x*255+r.random((H,W,1),F)-.5,0,255)).astype(np.uint8)
def chunk(a):
    k,f0,f1,out=a; fn=f'{out}/c{k:03d}.mkv'
    if os.path.exists(fn): return
    p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','30','-i','-','-c:v','libx264','-preset','ultrafast','-qp','4','-pix_fmt','yuv444p','-threads','1',fn+'.part.mkv'],stdin=subprocess.PIPE)
    for f in range(f0,f1): p.stdin.write(frame(f).tobytes())
    p.stdin.close(); p.wait(); os.rename(fn+'.part.mkv',fn); print(k,f0,f1,round(time.time()-T,1),flush=True)
T=time.time()
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    if sys.argv[1]=='stills':
        o=sys.argv[2]; os.makedirs(o,exist_ok=True); fs=[int(z) for z in sys.argv[3:]]
        def w(f): cv2.imwrite(f'{o}/{f:04d}.jpg',frame(f),[1,92])
        import multiprocessing as mp
        ps=[]
        def run(l): [w(f) for f in l]
        for k in range(4): q=mp.Process(target=run,args=(fs[k::4],)); q.start(); ps.append(q)
        [q.join() for q in ps]; print('stills',round(time.time()-T,1),'s')
    else:
        out=sys.argv[2]; os.makedirs(out,exist_ok=True); sel=[int(z) for z in sys.argv[3:]]
        ch=[(k,f,min(f+24,TOTAL),out) for k,f in enumerate(range(0,TOTAL,24))]
        if sel: ch=[c for c in ch if any(c[1]<=z<c[2] for z in range(sel[0],sel[1]))]
        with ProcessPoolExecutor(4) as e: list(e.map(chunk,ch))
        print('done',round(time.time()-T,1))
