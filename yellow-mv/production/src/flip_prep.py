"""measurements the flipbook needs: where every face is and which of the two people it belongs to, and the drum hits.
usage: flip_prep.py faces [LIMIT] | flip_prep.py hits          (models: yunet.onnx and sface.onnx from the OpenCV Zoo)"""
import sys,json,numpy as np,cv2,test_c
from flip_prep_hits import hits
from concurrent.futures import ProcessPoolExecutor
cv2.setNumThreads(1); P=__file__.rsplit('/production/',1)[0] if '/production/' in __file__ else '../..'; MOD=P+'/production/models/'; T0=214.1312; rec=None
def detect(i,im):
    """faces found on a 1000 px copy, and the scale of that copy"""
    a=cv2.imread(f"{P}/{PH[i]['file']}",cv2.IMREAD_REDUCED_COLOR_2); q=1000/max(a.shape[:2]); a=cv2.resize(a,None,fx=q,fy=q,interpolation=3); d=cv2.FaceDetectorYN.create(MOD+'yunet.onnx','',(a.shape[1],a.shape[0]),.6,.3,50); f=d.detect(a)[1]
    return ([] if f is None else f),a.shape[1]/im.shape[1]
def look(i):
    """faces of one photo: [embedding, box and landmarks in full-size pixels], left to right"""
    global rec
    im=cv2.imread(f"{P}/{PH[i]['file']}")
    if im is None: return i,[]
    f,s=detect(i,im); f=[x for x in f if x[14]>.72]
    if not f or len(f)>2: return i,[]
    if rec is None: rec=cv2.FaceRecognizerSF.create(MOD+'sface.onnx','')
    o=[]
    for x in sorted(f,key=lambda x:x[0]):
        b=np.array(x,np.float32); b[:14]/=s; e=rec.feature(rec.alignCrop(im,b.reshape(1,-1)))[0]; o.append(((e/np.linalg.norm(e)).tolist(),[round(float(v),1) for v in b[:14]]))
    return i,o
def faces(limit=None):
    ids=range(len(PH)) if limit is None else sorted(set(range(limit))|set(test_c.HE)|set(test_c.SHE))
    with ProcessPoolExecutor(4) as e: W=dict(e.map(look,ids,chunksize=8))
    # the hand-checked couple photos of test C are the reference for who is who
    A=[W[i] for i in test_c.HE if len(W[i])==2]; B=[W[i] for i in test_c.SHE if len(W[i])==2]; him=np.array([a[0][0] for a in A]+[b[1][0] for b in B]); her=np.array([a[1][0] for a in A]+[b[0][0] for b in B])
    top=lambda e,R:round(float(np.sort(R@np.array(e))[-8:].mean()),2)
    return {i:[dict(him=top(e,him),her=top(e,her),box=b) for e,b in f] for i,f in W.items() if f}
if __name__=='__main__':
    if sys.argv[1]=='hits': json.dump(hits(T0),open(P+'/analysis/music_analysis/hits_flip.json','w')); sys.exit()
PH=json.load(open(P+'/analysis/media_inventory/inventory.json'))['photos']
if __name__=='__main__':
    r=faces(int(sys.argv[2]) if len(sys.argv)>2 else None); out=P+'/analysis/faces.json' if len(sys.argv)<3 else sys.argv[3]; json.dump(r,open(out,'w')); print(len(r),'photos with one or two faces')
