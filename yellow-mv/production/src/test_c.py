"""test C, 'flipbook': photos of the two, faces nailed to the same two spots, hard black and white where only real yellow survives"""
from fast import *
T0,N=223.2363,252; STOP=245/30; LOOK=dict(level=.45,grain=.075); EYES=((W*.355,H*.40),(W*.645,H*.40))
def GRADE(x,o):
    x=np.clip(x,0,1); r,g,b=x[...,2],x[...,1],x[...,0]; y=np.clip(.45*r+.45*g+.10*b,0,1); lo=cv2.GaussianBlur(y,(0,0),H/9); y=np.clip(y+.35*np.clip(.36-lo,0,1),0,1)
    y2=curve(y,.85,.40); y2=np.clip((y2-.05)/.9,0,1); hsv=cv2.cvtColor(x.astype(F),cv2.COLOR_BGR2HSV); m=np.clip(1-np.abs(hsv[...,0]-51)/9,0,1)*np.clip((hsv[...,1]-.50)*5,0,1)*np.clip((hsv[...,2]-.4)*4,0,1); m=cv2.GaussianBlur(np.clip(m*1.8,0,1),(0,0),2)
    k=np.repeat(y2[...,None],3,2)*np.array([.985,1.,1.01],F); yl=np.stack([y2*.12,y2*.86+.05,y2*1.02+.08],-1); return .02+mix(k,yl,m)*.965
HITS=[0,5,12,17,22,29,34,43,46,49,54,57,61,67,73,80,87,91,95,102,107,113,116,121,125,138,143,148,152,155,159,166,171,174,179,186,190,194,199,202,205,211,216,227,232,235,239,245]
HOLD={34:64,80:1326,125:1943,166:308,216:2028,239:789}      # dead stops
HE=[1217,1235,1630,1364,1941,1276,1624,1245,1322,435,1378,1820,1604,1243,1937,1370,1625,1324,1365,1631,1241,1818,1358,1944,1605,1669,1236,1627,1363,1938,1275,1328,1325,1361,1374,1936,1815,1238,1321,1373]
SHE=[2024,496,725,1291,669,788,1822,495,670,1290,306,723,51,674,1826,497,1292,671,498,2027,420,726,302,1823,494,1289,668,311,724,1821,666]
def order(lum_of):
    """fast but not strobing: brightness moves in slow waves, neighbours never come from the same place"""
    out=[]; pool={0:list(HE),1:list(SHE)}
    for a,b in zip(HITS,HITS[1:]):
        if a in HOLD: out.append((a,HOLD[a],dict(z1=1.05))); continue
        n=max(1,round((b-a)/2.8)); 
        for j in range(n):
            f=round(a+(b-a)*j/n); s=int(f>=125); L=.42+.20*np.sin(2*np.pi*f/62); last=[q[1] for q in out[-3:]]
            p=min(pool[s],key=lambda i:abs(lum_of[i]-L)+sum(.22 for q in last if abs(q-i)<34)); pool[s].remove(p); out.append((f,p))
    return out+[(245,None)]
_o=os.path.join(TMP,'flip_order.json')
def measure():
    st=sys.modules[__name__]; r={}
    for i in set(HE+SHE):
        x=still(i,1,{},st)[0]; r[i]=float(lum(x/255.).mean())
    json.dump(r,open(_o,'w')); return r
SHOTS=order({int(k):v for k,v in json.load(open(_o)).items()}) if os.path.exists(_o) else []
BEND=[(124,7),(215,7),(243,5),(244,9)]
def AFTER(q): return np.repeat(cv2.cvtColor(q,6)[...,None],3,2)
