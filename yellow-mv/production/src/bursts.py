"""register photo bursts so each one plays back as stop-motion"""
from lib import *
SETS=dict(hall=(list(range(1354,1377)),1366),arch=(list(range(1234,1249)),1242),boatm=(list(range(1815,1826)),1822),torii=([297,299,300,303,304,305,308,311,312],303),neonm=([1528,1529,1530,1531,1532],1531),city=([1570,1572,1573,1574,1575,1577,1578,1579,1585],1578),mirror=([1937,1938,1939,1940,1941,1942,1943],1939))
def reg(a,b):
    s=cv2.SIFT_create(4000); g=[cv2.cvtColor(cv2.resize(x,None,fx=.5,fy=.5,interpolation=3),6) for x in(a,b)]; k=[s.detectAndCompute(x,None) for x in g]
    m=[p for p,q in cv2.BFMatcher().knnMatch(k[0][1],k[1][1],k=2) if p.distance<.75*q.distance]
    if len(m)<12: return None,0
    p=np.float32([k[0][0][q.queryIdx].pt for q in m])*2; q=np.float32([k[1][0][z.trainIdx].pt for z in m])*2; M_,i=cv2.estimateAffinePartial2D(p,q,method=cv2.RANSAC,ransacReprojThreshold=9); return M_,int(i.sum())
def one(a):
    n,i,r=a; m,c=reg(photo(i),photo(r)) if i!=r else (np.eye(2,3),999); return n,i,m,c
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    J=[(n,i,r) for n,(l,r) in SETS.items() for i in l]
    with ProcessPoolExecutor(4) as e: R=list(e.map(one,J))
    o={}
    for n,i,m,c in R:
        ok=m is not None and c>=14 and .5<np.hypot(m[0,0],m[1,0])<2 and abs(np.degrees(np.arctan2(m[1,0],m[0,0])))<25; print(n,i,c,None if m is None else (round(float(np.hypot(m[0,0],m[1,0])),2),round(float(np.degrees(np.arctan2(m[1,0],m[0,0]))),1)),'' if ok else 'DROP')
        if ok: o.setdefault(n,[]).append((i,np.asarray(m).tolist()))
    json.dump(o,open(C+'bursts.json','w'))
