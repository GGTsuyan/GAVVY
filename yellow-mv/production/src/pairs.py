"""finds every photo with both people in it, also when other people are around, and saves their two faces to analysis/pairs.json"""
import json,numpy as np,cv2,flip_prep as Q
from concurrent.futures import ProcessPoolExecutor
def look(i):
    im=cv2.imread(f"{Q.P}/{Q.PH[i]['file']}")
    if im is None: return i,[]
    f,s=Q.detect(i,im)
    if len(f)<2: return i,[]
    if Q.rec is None: Q.rec=cv2.FaceRecognizerSF.create(Q.MOD+'sface.onnx','')
    o=[]
    for x in f[:12]:
        b=np.array(x,np.float32); b[:14]/=s; e=Q.rec.feature(Q.rec.alignCrop(im,b.reshape(1,-1)))[0]; o.append(((e/np.linalg.norm(e)).tolist(),[round(float(v),1) for v in b[:14]]))
    return i,sorted(o,key=lambda q:q[1][0])
if __name__=='__main__':
    with ProcessPoolExecutor(4) as e: W=dict(e.map(look,range(len(Q.PH)),chunksize=8))
    A=[W[i] for i in Q.test_c.HE if len(W[i])==2]; B=[W[i] for i in Q.test_c.SHE if len(W[i])==2]; him=np.array([a[0][0] for a in A]+[b[1][0] for b in B]); her=np.array([a[1][0] for a in A]+[b[0][0] for b in B])
    top=lambda e,R:round(float(np.sort(R@np.array(e))[-8:].mean()),2); o={}
    for i,f in W.items():
        v=[dict(him=top(e,him),her=top(e,her),box=b) for e,b in f]
        if len(v)>1: a=max(v,key=lambda q:q['him']-.5*q['her']); o[i]=[a,max((q for q in v if q is not a),key=lambda q:q['her']-.5*q['him'])]
    json.dump(o,open(Q.P+'/analysis/pairs.json','w')); print(len(o),'photos with two or more faces')
