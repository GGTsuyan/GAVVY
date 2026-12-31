"""measurements the flipbook needs: where every face is and which of the two people it belongs to, and the drum hits.
usage: flip_prep.py faces [LIMIT] | flip_prep.py hits          (models: yunet.onnx and sface.onnx from the OpenCV Zoo)"""
import sys,json,subprocess,numpy as np,cv2,test_c
from concurrent.futures import ProcessPoolExecutor
cv2.setNumThreads(1); P=__file__.rsplit('/production/',1)[0] if '/production/' in __file__ else '../..'; MOD=P+'/production/models/'; T0=214.1312; rec=None
def look(i):
    """faces of one photo: [embedding, box and landmarks in full-size pixels], left to right"""
    global rec
    im=cv2.imread(f"{P}/{PH[i]['file']}")
    if im is None: return i,[]
    h,w=im.shape[:2]; s=min(1,1000/max(h,w)); a=cv2.resize(im,None,fx=s,fy=s,interpolation=3); d=cv2.FaceDetectorYN.create(MOD+'yunet.onnx','',(a.shape[1],a.shape[0]),.6,.3); _,f=d.detect(a); f=[x for x in (f if f is not None else []) if x[14]>.72]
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
def hits(sr=22050):
    """kick and snare onsets, in video frames from the start of the section, with a strength"""
    from scipy.signal import stft,find_peaks
    x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',P+'/assets/audio/Wisp - Yellow.mp3','-ac','1','-ar',str(sr),'-f','f32le','-'],capture_output=True).stdout,np.float32)[int((T0-1)*sr):int((T0+41)*sr)]
    f,t,Z=stft(x,sr,nperseg=1024,noverlap=960); M=np.log1p(80*np.abs(Z)); fl=np.maximum(M[:,4:]-M[:,:-4],0); t=t[4:]-1
    def pk(b,h): e=fl[b].mean(0); e=e/np.percentile(e,99); p,_=find_peaks(e,height=h,distance=int(.13*sr/64)); return [(float(t[k]*30),float(e[k])) for k in p if -.05<t[k]<40.5]
    H=[]
    for a,s in sorted(pk((f>30)&(f<120),.5)+pk((f>1800)&(f<6000),.55)):
        if H and a-H[-1][0]<2.2: H[-1]=(H[-1][0] if H[-1][1]>=s else a,H[-1][1]+s*.6)
        else: H.append((a,s))
    return [(int(round(a)),round(s,2)) for a,s in H]
if __name__=='__main__':
    if sys.argv[1]=='hits': json.dump(hits(),open(P+'/analysis/music_analysis/hits_flip.json','w')); sys.exit()
PH=json.load(open(P+'/analysis/media_inventory/inventory.json'))['photos']
if __name__=='__main__':
    r=faces(int(sys.argv[2]) if len(sys.argv)>2 else None); out=P+'/analysis/faces.json' if len(sys.argv)<3 else sys.argv[3]; json.dump(r,open(out,'w')); print(len(r),'photos with one or two faces')
