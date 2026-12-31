"""2026 — YELLOW, second cut.  Everything is yours; the only thing added is one yellow paint marker.
usage: render_v2.py stills OUT f1 f2..   |   render_v2.py full OUT [f0 f1]"""
import sys,os
from draw import *
from wall import wall,NW
BEAT=60/79.076; SLAM=6.62
def B(n): return int(round((SLAM+n*BEAT)*30))
BU=json.load(open(C+'bursts.json')) if os.path.exists(C+'bursts.json') else {}
def sd(f,k=0): return k*100+(f//3)%4
def vid(n,i,at,s,rot=0,g={},fk={},to=(W/2,H/2),cr=.45):
    m=M(at[0],at[1],s,rot,*to); return film(correct(crisp(warp(fr(n,i),m,'e'),cr),**g),**fk),m
def mat(n,i,m): return ss(.2,.8,cv2.GaussianBlur(warp(al(n,i),m,'e'),(0,0),1.4))
def pho(i,at,s,rot=0,g={},fk={},to=(W/2,H/2)): m=M(at[0],at[1],s,rot,*to); return film(correct(warp(photo(i),m,'e'),**g),**fk)
def scatter(m,f,seed,n,r=(16,44),area=(60,60,W-60,H-60),t0=0,dt=2,u=0,w=8,avoid=None,kind='mix'):
    q=np.random.default_rng(seed); k=0; tr=0
    while k<n and tr<n*30:
        tr+=1; x,y=q.uniform(area[0],area[2]),q.uniform(area[1],area[3]); R=q.uniform(*r); c=q.integers(3)
        if avoid is not None and avoid[int(np.clip(y,0,H-1)),int(np.clip(x,0,W-1))]>.05: continue
        p=(u-t0-k*dt)/6.; k+=1
        if p<=0: continue
        s=star(x,y,R,q.uniform(-30,30),k) if (kind=='star' or (kind=='mix' and c<2)) else spark(x,y,R*1.1,q.uniform(0,90),4,k)
        paint(m,s,w*(.7+R/60),sd(f,k),min(1,p),1.8)
    return m
def echo(x,a,f,cols=((YEL,20,11),),prog=1.,w=11,smooth=9):
    for c,off,ww in cols:
        m=new(); L=outline(a,off,smooth)
        for k,s in enumerate(L): stroke(m,s,ww,sd(f,off+k),prog,3.0)
        x=ink(x,m*(1-a),f,c)
    return x
D=dict(g=.022,dirt=.55,vig=.24,weave=1.,hal=.55,soft=.18)
def K(**k): return {**D,**k}

# ================= 0 : look at the stars
STARS=[(720,360,150,0),(300,190,42,40),(1105,150,50,50),(520,110,30,60),(930,300,34,70),(180,390,30,78),(1290,330,38,86),(700,130,26,94),(420,300,28,100),(1010,100,24,106),(120,120,30,112),(1370,140,28,117),(590,420,22,122),(860,170,24,126),(250,300,20,130),(1190,430,26,134),(380,100,22,138),(1330,480,22,142),(660,250,20,146),(80,270,22,150),(1060,390,22,153),(800,60,20,156),(480,210,18,159),(1240,70,24,162)]
def s_open(u,n):
    f=u; i=np.clip((f-22)//2,0,110); p=np.clip((f-22)/170,0,1); m=M(372+30*eio(p),842+26*eio(p),2.0+.34*eio(p),0,W/2,H/2)
    x=film(correct(warp(fr('meetL',i),m,'e'),ev=-.35,wb=(.92,1.,1.12),gamma=.94),k=.75,sat=1.35,cool=1.5); x=x*eio((f-20)/34)
    k=new(); big=eio((f-46)/22)
    for j,(sx,sy,r,t) in enumerate(STARS):
        if j==0:
            pr=(f-16)/13; R=mix(150,58,big); X,Y=mix(720,742,big),mix(400,232,big); 
            if pr>0: paint(k,star(X,Y,R,-6+8*big,1),mix(15,10,big),sd(f),min(1,pr),2.2)
        elif f>t: paint(k,star(sx,sy,r,(j*37)%50-25,j),7 if r<30 else 8.5,sd(f,j),min(1,(f-t)/7),1.7)
    # when they reach each other the light goes round them
    e=(f-141)/16
    if e>0:
        cx,cy=m[0,0]*362+m[0,2],m[1,1]*955+m[1,2]; paint(k,rays(cx,cy,245,330+12*np.sin(f),22,(f//3)%4*2,sd(f),.22),9,sd(f,60),min(1,e),2,seq=False)
    x=ink(x,k,f,sh=.12)
    if f>=192: x=x*0+.02
    return x,K(vig=.36,dirt=.7,g=.026)

# ================= 1 : cut out and pasted down
def paste(u,f,i,at,s,to,rot=0,col=YEL,g={},rim=11,dx=0,x=None):
    st=u//3; j=np.random.default_rng(i+st); m=M(at[0],at[1],s*(1+.05*(1-eo(u/5))),rot+j.normal()*.7,to[0]+j.normal()*3+dx,to[1]+j.normal()*3); rgb,a=cutw(i,m); return film(correct(rgb,**g),sat=1.08),a
def burst(x,cx,cy,r0,r1,f,col=BLK,n=26,w=15,u=9): m=new(); paint(m,rays(cx,cy,r0,r1,n,(f//3)%4*5,sd(f),.25),w,sd(f,3),min(1,(u+1)/4),2.6,.5,False); return ink(x,m,f,col,sh=0)
def s_bouquet(u,n,f):
    x=burst(ground(YEL),720,470,330,900,f,BLK,30,17,u); rgb,a=paste(u,f,1598,(500,1130),.74,(720,560)); return sticker(x,rgb,a,12,f=f),K(vig=.12)
def s_cap(u,n,f):
    x=ground(CRM); k=new(); cv2.circle(k,(830,430),330,1.,-1,cv2.LINE_AA); x=ink(x,k,f,YEL,sh=0); x=burst(x,830,430,370,560,f,YEL,24,17,u); rgb,a=paste(u,f,1888,(760,1240),1.12,(700,560),g=dict(ev=.1)); return sticker(x,rgb,a,12,f=f),K(vig=.12)
def s_devil(u,n,f):
    x=ground(np.array([.12,.12,.74],F)); k=scatter(new(),f,41,16,(30,80),t0=-6,dt=1,u=u,w=11); x=ink(x,k,f,YEL); rgb,a=paste(u,f,1342,(760,900),.86,(700,600)); return sticker(x,rgb,a,12,f=f),K(vig=.14)
def s_him(u,n,f):
    x=ground(YEL,5); k=paint(new(),loops(-60,300,1500,640,230,6),16,sd(f),min(1,(u+3)/9),3); x=ink(x,k,f,WHT,sh=0); rgb,a=paste(u,f,780,(800,1130),.90,(720,640)); return sticker(x,rgb,a,12,f=f),K(vig=.12)
KISS=[1937,1938,1939,1940,1941,1942,1943]
def s_kiss(u,n,f):
    L=[1937,1939,1938,1942,1943]; j=min(len(L)-1,u//6); i=L[j]; mm=dict((a,np.array(b,F)) for a,b in BU['mirror']); m0=np.vstack([mm[i],[0,0,1]]); v=u-24
    z=.92+.10*eo((u-24)/20); hm=np.vstack([M(700,1010,z,(-1.5,1.2,-.8,1.4,0)[j],720,470),[0,0,1]])@m0; hm=hm[:2].astype(F); rgb,a=cutw(i,hm); x=ground(YEL if j%2==0 else CRM,3+j%2)
    k=new()
    if v>=0:
        x=ground(YEL); paint(k,heart(700,330,415+8*np.sin(f*.9),-4,sd(f)),24,sd(f),min(1,(v+2)/8),3.5); x=ink(x,k,f,RED,sh=0)
        q=new(); [paint(q,heart(X,Y,R,A,sd(f)),11,sd(f,7+b),np.clip((v-4-2*b)/5,0,1),2) for b,(X,Y,R,A) in enumerate([(150,250,70,-18),(1290,230,86,14),(1330,720,60,20),(120,720,56,-10),(1130,90,44,8)])]; x=ink(x,q,f,RED,sh=0)
    return sticker(x,film(correct(rgb,ev=.35,wb=(.98,1,1.06)),sat=1.05),a,12,f=f),K(vig=.12)

# ================= 2 : nights out
def s_rinkA(u,n,f):
    i=8+u; x,m=vid('rinkA',i,(690,340),1.52+.05*u/n,g=dict(ev=.4),fk=dict(k=.5,sat=1.05)); a=mat('rinkA',i,m); x=echo(x,a,f,((YEL,22,13),(YEL,62,8)),min(1,(u+2)/8)); k=scatter(new(),f,12,10,(22,54),u=u,t0=2,dt=1,w=9,avoid=cv2.dilate(a,np.ones((90,90)))); return ink(x,k,f),K()
def s_rinkD(u,n,f):
    x,m=vid('rinkD',22+u*2,(640,360),1.5,fk=dict(k=.55,sat=1.1)); k=paint(new(),loops(-80,820,1050,560,95,7),13,sd(f),min(1,(u+2)/n*1.05),3); return ink(x,k,f),K()
def s_rinkB(u,n,f):
    x,m=vid('rinkC',21+u*.95,(690,390),1.62,g=dict(ev=.15),fk=dict(k=.52,sat=1.08)); k=paint(new(),rays(790,470,560,860,26,(f//3)%4*4,sd(f),.2),14,sd(f,2),min(1,(u+1)/5),2.4,.4,False); return ink(x,k,f),K()
def s_neon(u,n,f):
    x,m=vid('neon',18+u,(700,360),1.5,g=dict(ev=.15),fk=dict(k=.5,sat=.98)); k=new(); [paint(k,spark(X,Y,R*(1+.12*np.sin(f*1.3+j)),10+j*20,4,j),9,sd(f,j),min(1,(u-j)/4),1.6) for j,(X,Y,R) in enumerate([(1010,250,70),(180,160,56),(1230,830,60),(250,900,48)]) if u>j]; return ink(x,k,f),K()
CITY=[(1572,(790,1060),1.3),(1573,(745,1110),1.3),(1570,(800,1010),1.3),(1579,(872,850),1.12),(1578,(850,835),1.12)]
def s_city(u,n,f):
    i,at,z=CITY[min(len(CITY)-1,u//4)]; x=pho(i,at,z*(1+.004*u),fk=dict(k=.5,sat=1.15,yel=1.35),g=dict(ev=.15),to=(W/2,430)); k=new(); q=np.random.default_rng(9)
    for j in range(15):
        X,Y,l=q.uniform(-200,W),q.uniform(20,400),q.uniform(120,230); p=(u-j*1.1)/7
        if 300<X+l/2<1000 and Y>60: continue
        if p>0: stroke(k,np.array([[X,Y-l*.45],[X+l*p,Y+l*.45*(2*p-1)]]),8,j+sd(f),1,1.6); paint(k,star(X+l*min(p,1),Y+l*.45*(2*min(p,1)-1),30,j*17,j),8,sd(f,j),1,1.5)
    return ink(gate(x,f),k,f),K()

# ================= 3 : every circle is the same circle
CX,CY,CR=720,540,400
def circ(i,c,col,g={},fk={}):
    x=pho(i,c[:2],(CR+4)/c[2],0,g,fk,(CX,CY))
    if col is None: return x
    d=ss(CR+2,CR-1,np.hypot(xx-CX,yy-CY)); bg=ground(np.array(col,F),3+i%3); sh=ss(CR+60,CR-10,np.hypot(xx-CX-12,yy-CY-16))*.45; return mix(bg*(1-sh[...,None]),x,d)
def s_circ(u,n,f):
    w=dict(ev=.35,wb=(.95,1,1.08)); N_=(.24,.13,.07); T=[(0,1624,(720,983,557),N_,w,{}),(4,1625,(782,940,587),N_,w,{}),(8,1626,(634,1153,618),N_,w,{}),(11,1627,(645,1150,618),N_,w,{}),(15,1626,(634,1153,618),N_,w,{}),(18,1627,(645,1150,618),N_,w,{}),(23,729,(720,900,655),(.13,.15,.72),{},dict(k=.5)),(34,51,(785,1060,700),(.45,.22,.06),dict(ev=.35),dict(k=.5)),(46,1443,(768,1131,512),None,dict(ev=.45),dict(k=.4,sat=1.4)),(57,1746,(580,1120,560),(.80,.90,.93),dict(ev=.05),dict(k=.5))]
    j=max(k for k,t in enumerate(T) if u>=t[0]); t=T[j]; x=circ(*t[1:]); k=new(); paint(k,ring(CX,CY,CR+14,1.15,sd(f),.02,-120+u*2),19,sd(f),min(1,(u+3)/11),3.2)
    if u>6: paint(k,rays(CX,CY,CR+62,CR+175,28,(f//3)%4*3,sd(f),.25),15,sd(f,8),min(1,(u-6)/4),2.2,.4,False)
    x=ink(x,k,f)
    if u>=69:      # the marker colours the circle in until it is the sun
        v=(u-69)/(n-69); s=new(); a=np.linspace(0,1,60); z=[]; R=CR*(1+2.4*eio((v-.45)/.55))
        for q in range(60): yq=CY-R+2*R*q/59; h=np.sqrt(max(0,R*R-(yq-CY)**2)); z.append([CX+(h if q%2 else -h),yq+(-24 if q%2 else 24)])
        stroke(s,np.array(z),int(38+60*v),sd(f),min(1,v*2.0+.08),4); x=mix(ink(x,s,f,sh=.1),YEL,np.clip(s,0,1)*ss(.55,.95,v))
    return x,K()

# ================= 4 : bursts — the seconds around a photograph
@functools.lru_cache(None)
def full(name,at,s,to):
    o=[]
    for i,m0 in BU[name]:
        if name=='arch' and i not in (1235,1236,1238,1239,1243,1245): continue
        if name=='torii' and i in (304,308,312): continue
        m=np.vstack([M(at[0],at[1],s,0,*to),[0,0,1]])@np.vstack([np.array(m0),[0,0,1]]); h,w=photo(i).shape[:2]; c=(np.linalg.inv(m)@np.array([[0,W,0,W],[0,0,H,H],[1,1,1,1.]]))[:2]
        if c[0].min()>-12 and c[0].max()<w+12 and c[1].min()>-12 and c[1].max()<h+12: o.append((i,m0))
    return o or BU[name][:1]
def flip(name,j,at,s,to=(W/2,H/2),g={},fk={}):
    L=full(name,at,s,to); n_=len(L); q=int(j)%max(1,2*n_-2); i,m0=L[q if q<n_ else 2*n_-2-q]; m=(np.vstack([M(at[0],at[1],s,0,*to),[0,0,1]])@np.vstack([np.array(m0),[0,0,1]]))[:2].astype(F); return film(correct(warp(photo(i),m,'e'),**g),**fk),i
def s_hall(u,n,f):
    x,i=flip('hall',u//2,(735,1230),1.12,g=dict(ev=.1,wb=(1.0,1.,1.0)),fk=dict(k=.55)); k=new(); [paint(k,heart(X,Y,R,A,sd(f)),12,sd(f,j),np.clip((u-6-5*j)/7,0,1),2.2) for j,(X,Y,R,A) in enumerate([(1230,250,92,12),(215,300,80,-14),(1335,660,56,18),(150,620,60,-8),(1330,90,46,0)])]; return ink(gate(x,f),k,f),K()
def s_arch(u,n,f):
    x,i=flip('arch',u//2,(730,1250),1.24,g=dict(ev=.42),fk=dict(k=.55,yel=1.1)); k=paint(new(),rays(720,560,620,900,30,(f//3)%4*4,sd(f),.2),14,sd(f),min(1,(u+1)/6),2.4,.4,False); return ink(gate(x,f),k,f),K()
def s_torii(u,n,f):
    x,i=flip('torii',u//4,(740,1230),1.2,fk=dict(k=.6,sat=1.15)); k=scatter(new(),f,30,9,(24,52),(60,60,W-60,430),0,1,u+3,9,kind='star'); return ink(gate(x,f),k,f),K()

# ================= 5 : the sea
def s_hand(u,n,f):
    i=2+u*.6; x,m=vid('hand',i,(655,470),2.6,g=dict(ev=.05),fk=dict(k=.5,sat=1.05),to=(W/2,H*.56)); k=paint(new(),ring(720,590,330,1.9,sd(f),.05,-140,.07),14,sd(f),min(1,(u+2)/12),3.4); return ink(x,k,f),K()
def s_wind(u,n,f):
    i=14+u; x,m=vid('wind2',i,(650,352),1.54+.05*u/n,g=dict(ev=.05,wb=(1.03,1,.98)),fk=dict(k=.6,sat=1.15)); a=mat('wind2',i,m); return echo(x,a,f,((YEL,24,13),(YEL,66,10),(YEL,112,7)),min(1,(u+2)/12)),K()
SEA=[(1853,(760,1130),1.22),(1865,(760,1230),1.22),(1861,(780,1250),1.18),(1879,(610,1200),1.24)]
def s_sea(u,n,f):
    i,at,s=SEA[min(3,u*4//n)]; x=pho(i,at,s,fk=dict(k=.6,sat=1.1)); av=new(); av[:,430:1040]=1; k=scatter(new(),f,60+i%7,8,(26,56),(60,50,W-60,360),0,1,u%6+4,10,avoid=av); return ink(gate(x,f),k,f),K()
def s_scarf(u,n,f):
    i=30+u; x,m=vid('scarf',i,(560,330),1.62,g=dict(ev=.55,wb=(1.1,1.,.9)),fk=dict(k=.55,sat=1.2)); a=mat('scarf',i,m); k=new(); cv2.circle(k,(420,250),120,1.,-1,cv2.LINE_AA); paint(k,rays(420,250,160,330,20,(f//3)%4*4,sd(f),.25),14,sd(f),min(1,(u+1)/7),2.2,.4,False); return ink(x,k*(1-a),f),K()

# ================= 6 : rooms made of light
def s_kal(u,n,f):
    x,m=vid('kal',56+u*1.5,(560,360),1.5+.08*u/n,fk=dict(k=.5,sat=1.05)); k=paint(new(),ring(720,560,470,1.1,sd(f)),15,sd(f),min(1,(u+2)/9),3); return ink(x,k,f),K()
def s_fire(u,n,f):
    x,m=vid('fire',14+u,(400,610),2.05,g=dict(ev=.1),fk=dict(k=.6,sat=1.15)); k=new(); [paint(k,rays(X,Y,R*.25,R,14,j*9,j,.25),9,sd(f,j),np.clip((u-j*4)/5,0,1),1.8,.4,False) for j,(X,Y,R) in enumerate([(300,250,170),(1190,200,150),(1240,640,120),(180,700,110)])]; return ink(x,k,f),K()
def s_pink(u,n,f):
    x=np.zeros((H,W,3),F)+.02; 
    for j,dx in enumerate((-430,430,0)):
        i=np.clip(u*3+[0,14,28][j],0,53)//4*4; m=M(370,985,1.5 if j==2 else 1.38,0,720+dx,600 if j==2 else 610); rgb=film(correct(warp(fr('pink',i),m,'e'),ev=.9),k=.5,sat=1.1); a=mat('pink',i,m); x=mix(x,rgb,a) if j==2 else mix(x,(YEL*(.35+.9*lum(rgb)[...,None])),a); x=echo(x,a,f,((YEL if j==2 else WHT,16,11),),1.)
    return x,K()
def s_tank(u,n,f):
    i=200+u*.9; x,m=vid('tank',i,(600,330),1.72+.12*u/n,g=dict(ev=.12,wb=(1.08,1,.94)),fk=dict(k=.55,sat=1.08)); a=mat('tank',i,m); x=echo(x,a,f,((YEL,22,13),(YEL,58,8)),min(1,(u+2)/12)); k=new(); q=np.random.default_rng(4)
    for j in range(20): X,Y,R=q.uniform(40,W-40),q.uniform(0,H),q.uniform(10,30); Y=(Y-u*q.uniform(5,10))%(H+60)-30; paint(k,ring(X,Y,R,1.1,j),6,sd(f,j),1,1.2)
    return ink(x,k*(1-cv2.dilate(a,np.ones((40,40)))),f),K()

# ================= 7 : it was all yellow
def s_sun(u,n,f):
    i=44+u; p=u/n; s=1.62+.12*eio(p); m=M(577,414,s,0,W/2,H*.52); src=warp(fr('sunhold',i),m,'e'); a=ss(.15,.85,cv2.GaussianBlur(warp(al('sunhold',i),m,'e'),(0,0),1.3)); red=ss(.30,.72,cv2.GaussianBlur(src[...,2],(0,0),1.2)); ringl=np.clip(src[...,0],0,1); nz=fnoise(140,5,7,.6)
    disc=np.stack([.05+.05*nz,.76+.08*nz,.99+0*nz],-1); sky=np.stack([ringl*.30,ringl*.16,ringl*.10],-1)*(.8+.4*nz)[...,None]; x=mix(sky+.02,disc,red); cx,cy=W/2,H*.52
    k=new(); paint(k,rays(cx,cy,392*s/1.62,640+420*eo(p*1.4),34,(f//3)%4*3,sd(f),.3),19,sd(f),min(1,(u+1)/9),3,.35,False); paint(k,ring(cx,cy,368*s/1.62,1.2,sd(f)),17,sd(f,4),min(1,(u+2)/9),3); x=ink(x,k*(1-a),f,sh=0)
    x=mix(x,np.array([.035,.03,.035],F)+(lum(src)*.10)[...,None],a); g=np.exp(-(np.hypot(xx-cx,yy-cy)/420)**2)*.16; x=1-(1-x)*(1-g[...,None]*np.array([.05,.55,.95],F)); return x,K(vig=.3)
def s_dance(u,n,f):
    i=110+u*1.6; p=u/n; m=M(618,392,1.95+.2*eio(p),0,W/2,H*.52); x,_=vid('dance',i,(618,392),1.95+.2*eio(p),g=dict(ev=.75,wb=(1.0,1.02,.9),gamma=1.05),fk=dict(k=.6,sat=1.25,yel=1.5),to=(W/2,H*.52)); a=mat('dance',i,m); k=paint(new(),flower(720,470,640*(.75+.35*eo(p)),(f//3)%4*1.5+u*.3,9,sd(f),.0),17,sd(f),min(1,(u+2)/16),3.4,seq=False); return ink(x,k*(1-a),f),K()

# ================= 8 : faster than you can keep up
FL=json.load(open(os.path.dirname(os.path.abspath(__file__))+'/flurry.json'))
def s_red(u,n,f):
    x,m=vid('red',54+u,(370,470),2.0,g=dict(ev=.3,wb=(.95,1.05,1.1)),fk=dict(k=.45,sat=.95)); a=mat('red',54+u,m); return echo(x,a,f,((YEL,22,14),(YEL,60,9)),min(1,(u+2)/7)),K()
def s_flurry(u,n,f):
    t=0
    for j,(i,at,s,g,d) in enumerate(FL):
        if u<t+d: break
        t+=d
    v=u-t; x=pho(i,at,s*(1+.012*v),0,g,dict(k=.42,sat=1.08)); k=new(); q=j%5
    if q==0: scatter(k,f,j,8,(26,60),(40,40,W-40,170),-9,1,v,10)
    elif q==1: paint(k,rays(720,540,640,980,30,j*4,sd(f),.25),16,sd(f),1,2.6,.4,False)
    elif q==2: paint(k,heart(1300,170,92,12,sd(f)),14,sd(f),1,2.6); paint(k,heart(230,840,76,-14,sd(f)),11,sd(f,3),1,2.2)
    elif q==3: [paint(k,spark(X,Y,R,15+j*9,4,j),12,sd(f,j+int(X)),1,2) for X,Y,R in ((160,170,95),(1290,900,80),(1330,150,56))]
    else: paint(k,flower(1220,220,150,j*9,7,sd(f)),11,sd(f),1,2); paint(k,star(200,240,90,-10,j),12,sd(f,4),1,2)
    return ink(gate(x,f),k,f),K()
def s_blk(u,n,f): return np.zeros((H,W,3),F)+.02,K(dirt=.8)

# ================= 9 : all of it
def s_wall(u,n,f): return wall(u,n,f),K(vig=.16,g=.018,dirt=.35,weave=.8,hal=.4,soft=.0)

T=[(0,lambda u,n,f:s_open(u,n)),(199,s_bouquet),(211,s_cap),(222,s_devil),(233,s_him),(245,s_kiss),
 (290,s_rinkA),(313,s_rinkD),(324,s_rinkB),(336,s_neon),(358,s_city),(381,s_circ),(472,s_hall),(518,s_arch),(541,s_torii),
 (563,s_hand),(586,s_wind),(609,s_sea),(632,s_scarf),(654,s_kal),(677,s_fire),(700,s_pink),(711,s_tank),(745,s_sun),(791,s_dance),
 (836,s_red),(848,s_flurry),(922,s_blk),(927,s_wall),(1191,None)]
BLK_AT={312:0,471:0,653:0,744:0}
def frame(f):
    k=max(j for j,t in enumerate(T) if f>=t[0]); a,fn=T[k]; b=T[k+1][0]
    if f in BLK_AT: fn=s_blk
    x,kw=fn(f-a,b-a,f); return (finish(np.clip(x,0,1).astype(F),f,**kw)*255+.5).astype(np.uint8)
def still(a): f,o=a; cv2.imwrite(f'{o}/f{f:04d}.jpg',frame(f),[1,92])
def chunk(a):
    f0,o=a; p=f'{o}/c{f0//24:03d}.mkv'
    if os.path.exists(p): return
    import subprocess; q=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','30','-i','-','-c:v','libx264','-preset','veryfast','-crf','8','-pix_fmt','yuv444p',p+'.part.mkv'],stdin=subprocess.PIPE)
    for f in range(f0,min(f0+24,1191)): q.stdin.write(frame(f).tobytes())
    q.stdin.close(); assert q.wait()==0; os.rename(p+'.part.mkv',p); print(f0,flush=True)
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    o=sys.argv[2]; os.makedirs(o,exist_ok=True)
    with ProcessPoolExecutor(4) as e:
        if sys.argv[1]=='stills': list(e.map(still,[(int(f),o) for f in sys.argv[3:]]))
        else: r=[int(v) for v in sys.argv[3:]] or [0,1191]; list(e.map(chunk,[(f,o) for f in range(r[0]//24*24,r[1],24)]))
