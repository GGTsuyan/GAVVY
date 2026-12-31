"""Fast & hard engine: short shots cut on drum hits, real codec damage, nothing drawn or masked.
usage: fast.py STYLE sheet OUT.jpg      one cell per shot
       fast.py STYLE render OUT.mp4 [HEIGHT]
STYLE is a module name with: T0 (song second), N (frames), SHOTS, GRADE, LOOK and optional MOSH / BEND lists."""
import sys,os,json,subprocess,functools,importlib,numpy as np,cv2
from concurrent.futures import ProcessPoolExecutor
cv2.setNumThreads(1)
P=os.path.abspath(os.path.dirname(__file__)+'/../..'); INV=json.load(open(P+'/analysis/media_inventory/inventory.json')); V,PH=INV['videos'],INV['photos']
F=np.float32; W,H=960,720; TMP=os.environ.get('FAST_TMP',P+'/production/cache')
lum=lambda x:x[...,0]*.0722+x[...,1]*.7152+x[...,2]*.2126
mix=lambda a,b,m:a+(b-a)*(m[...,None] if isinstance(m,np.ndarray) and m.ndim==2 else m)
def curve(y,k,p=.42): return np.clip(y+k*(y-p)*(1-np.abs(2*y-1))*1.6,0,1)

# ---------- sources
def decode(v,t,n,rot=0):
    m=V[v]; vf='fps=30'+{0:'',90:',transpose=2',-90:',transpose=1'}[rot]; w,h=(m['w'],m['h']) if not rot else (m['h'],m['w'])
    raw=subprocess.run(['ffmpeg','-v','error','-threads','2','-ss',f'{t:.3f}','-i',P+'/'+m['file'],'-frames:v',str(n),'-vf',vf,'-pix_fmt','bgr24','-f','rawvideo','-'],capture_output=True).stdout
    return np.frombuffer(raw,np.uint8).reshape(-1,h,w,3)
_yn=None
def faces(im,thr=.7,d=640):
    global _yn
    if _yn is None: _yn=cv2.FaceDetectorYN.create(P+'/production/models/yunet.onnx','',(640,640),.6,.3,50)
    s=d/max(im.shape[:2]); q=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); _yn.setInputSize((q.shape[1],q.shape[0])); f=_yn.detect(q)[1]
    return [] if f is None else sorted([(x[:14]/s).tolist() for x in f if x[14]>thr],key=lambda x:-x[2]*x[3])
def shake(a):
    """the camera's own movement, minus its slow drift, in fractions of the frame"""
    g=[cv2.resize(cv2.cvtColor(x,6),(160,int(160*x.shape[0]/x.shape[1]))).astype(F) for x in a]; w=cv2.createHanningWindow(g[0].shape[::-1],cv2.CV_32F); p=[np.zeros(2)]
    for u,v in zip(g,g[1:]):
        d,r=cv2.phaseCorrelate(u,v,w); p.append(p[-1]+np.array(d)/160*(r>.08))
    p=np.array(p); k=min(9,len(p)); sm=np.stack([np.convolve(np.pad(p[:,j],k//2,mode='edge'),np.ones(k)/k,'valid')[:len(p)] for j in (0,1)],1); return np.clip(p-sm,-.03,.03)

# ---------- one shot -> list of frames.  opts: cx cy z z1 sp rot ev sh wb
def shot(a):
    s,n,src,o,style=a; st=importlib.import_module(style)
    if src is None: return [np.zeros((H,W,3),np.uint8)]*n
    if isinstance(src,int): return still(src,n,o,st)
    v,t=src; sp=o.get('sp',1.); L=int(np.ceil(abs(sp)*(n-1)))+1; f=decode(v,t,L,o.get('rot',0)); f=f if sp>0 else f[::-1]; h,w=f.shape[1:3]; c=max(W/w,H/h)
    fc=faces(f[len(f)//2]); z0=o.get('z',1.06); z1=o.get('z1',z0); cx=o.get('cx'); cy=o.get('cy')
    if cx is None: cx=(fc[0][0]+fc[0][2]/2)/w if fc else .5
    if cy is None: cy=((fc[0][1]+fc[0][3]*.5)/h if fc else .42)
    ty=o.get('ty',.44 if fc or 'cy' in o else .5); jit=shake(f)*o.get('sh',st.LOOK.get('shake',1.8)); out=[]; g=st.GRADE; gain=None
    for k in range(n):
        i=min(int(round(k*abs(sp))),len(f)-1); u=k/max(1,n-1); e=lambda q:z0*(z1/z0)**(1-(1-min(max(q,0),1))**3); subs=[e(u+d/max(1,n-1)) for d in (np.arange(12)/14 if z1!=z0 else (0,))]; acc=0
        for z in subs:
            q=c*z; x=np.clip(cx*w+jit[i][0]*w,W/2/q,w-W/2/q); y=np.clip(cy*h+(.5-ty)*H/q+jit[i][1]*w,H/2/q,h-H/2/q)
            acc=acc+cv2.warpAffine(f[i],np.array([[q,0,W/2-q*x],[0,q,H/2-q*y]],F),(W,H),flags=cv2.INTER_CUBIC if q>1.02 else cv2.INTER_AREA,borderMode=cv2.BORDER_REPLICATE).astype(F)
        x=acc/len(subs)/255
        if gain is None: gain=expo(x,st.LOOK['level'],o.get('ev',0))
        out.append((np.clip(g(x*gain,o),0,1)*255+.5).astype(np.uint8))
    return out
def expo(x,level,ev):
    y=float(np.clip(lum(x),0,1)[H//10:H*9//10].mean()); return float(np.clip((level/max(y,.02))**.75,.55,2.1))*2**ev
@functools.lru_cache(8)
def photo(i,d=2000):
    im=cv2.imread(P+'/'+PH[i]['file']); s=d/max(im.shape[:2]); return cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA) if s<1 else im
def lock(im,L,R,o):
    """move/scale/rotate the whole photo so the left face lands on L and the right face on R (never warped)"""
    f=sorted(faces(im,.6,1000)[:2],key=lambda q:q[0]); h,w=im.shape[:2]; e=[np.array([(q[4]+q[6])/2,(q[5]+q[7])/2]) for q in f]; a,b=e; d=b-a; D=np.array(R)-np.array(L); s=np.hypot(*D)/np.hypot(*d); r=np.arctan2(D[1],D[0])-np.arctan2(d[1],d[0]); r=np.clip(r,-.21,.21)
    fh=np.mean([q[3] for q in f])*s; s*=np.clip(fh,.25*H,.42*H)/fh; ca,sa=s*np.cos(r),s*np.sin(r); m=(a+b)/2; T=(np.array(L)+np.array(R))/2; A=np.array([[ca,-sa,T[0]-ca*m[0]+sa*m[1]],[sa,ca,T[1]-sa*m[0]-ca*m[1]]])
    def inside(A):
        I=cv2.invertAffineTransform(A); q=(I[:,:2]@np.array([[0,W,W,0],[0,0,H,H]])).T+I[:,2]; return min(q[:,0].min(),q[:,1].min(),w-q[:,0].max(),h-q[:,1].max())
    k=1.
    while inside(A)<0 and k<1.35: k*=1.02; A=np.array([[ca*k,-sa*k,T[0]-k*(ca*m[0]-sa*m[1])],[sa*k,ca*k,T[1]-k*(sa*m[0]+ca*m[1])]])
    if inside(A)<0:       # last resort: slide the photo until the frame is covered
        I=cv2.invertAffineTransform(A); q=(I[:,:2]@np.array([[0,W,W,0],[0,0,H,H]])).T+I[:,2]; d=np.array([max(0,-q[:,0].min())-max(0,q[:,0].max()-w),max(0,-q[:,1].min())-max(0,q[:,1].max()-h)]); A[:,2]-=A[:,:2]@d
    return A.astype(F),inside(A)
def still(i,n,o,st):
    im=photo(i)
    if len(faces(im,.6,1000))<2: print('only one face',i,flush=True); return [np.zeros((H,W,3),np.uint8)]*n
    A,ins=lock(im,*st.EYES,o); s=np.hypot(A[0,0],A[1,0]); k=min(1,s*1.5)
    if k<1: im=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA); A=A.copy(); A[:,:2]/=k
    out=[]; gain=None
    for j in range(n):
        z=o.get('z',1)*(o.get('z1',1))**(j/max(1,n-1)); c=np.array(st.EYES).mean(0); B=A.copy(); B[:,:2]*=z; B[:,2]=c+(A[:,2]-c)*z
        x=cv2.warpAffine(im,B,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).astype(F)/255
        if gain is None: gain=expo(x,st.LOOK['level'],o.get('ev',0))
        out.append((np.clip(st.GRADE(x*gain,o),0,1)*255+.5).astype(np.uint8)); 
    return out

# ---------- real damage
def run(cmd,data): return subprocess.run(cmd,input=data,capture_output=True).stdout
def mpeg4(fr,q=5): h,w=fr[0].shape[:2]; return run(['ffmpeg','-v','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{w}x{h}','-r','30','-i','-','-c:v','mpeg4','-q:v',str(q),'-g','600','-bf','0','-sc_threshold','1000000000','-me_range','64','-intra_penalty','100000','-f','m4v','-'],np.stack(fr).tobytes())
def mosh(a,b,bloom=0):
    """encode two shots, throw away the key frame of the second: its motion drags the first shot's picture. returns len(b) frames"""
    A,B=mpeg4(a),mpeg4(b); k=b'\x00\x00\x01\xb6'; v=B.split(k)[1:]; assert v[0][0]>>6==0; ps=[k+x for x in v[1:] if x[0]>>6==1]; ps=(ps[:1]*bloom+ps+ps[-1:])[:len(b)] if ps else []
    h,w=a[0].shape[:2]; r=run(['ffmpeg','-v','quiet','-f','m4v','-i','-','-fps_mode','passthrough','-pix_fmt','bgr24','-f','rawvideo','-'],A+b''.join(ps)); r=np.frombuffer(r,np.uint8).reshape(-1,h,w,3); return list(r[len(a):len(a)+len(b)])
def bend(im,seed,k=5,q=70):
    """flip a few bytes inside a JPEG and open the broken file; keep the first break that tears the picture without blowing it out or blacking it"""
    j0=cv2.imencode('.jpg',im,[1,q])[1].tobytes(); s=j0.index(b'\xff\xda')+14; m=float(im.mean())
    for t in range(90):
        r=np.random.default_rng(seed*100+t); j=bytearray(j0)
        for p in r.integers(s+(len(j)-s)//12,len(j)-200,k):
            if j[p]!=255 and j[p-1]!=255: j[p]=int(r.integers(1,250))
        o=cv2.imdecode(np.frombuffer(bytes(j),np.uint8),1)
        if o is None or o.shape!=im.shape: continue
        rows=np.abs(o.astype(F).mean((1,2))-im.astype(F).mean((1,2)))
        if abs(float(o.mean())-m)<14 and rows.max()<55 and 9<float(np.abs(o.astype(F)-im).mean())<46: return o
    return im
def dv_enc(fr): h,w=fr[0].shape[:2]; return np.frombuffer(run(['ffmpeg','-v','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{w}x{h}','-r','30000/1001','-i','-','-vf','scale=720:480:flags=area','-pix_fmt','yuv411p','-c:v','dvvideo','-f','rawvideo','-'],np.stack(fr).tobytes()),np.uint8).reshape(-1,10,150,80).copy()
def dv_dec(d): r=run(['ffmpeg','-v','error','-f','dv','-i','-','-fps_mode','passthrough','-vf',f'scale={W}:{H}:flags=bicubic','-pix_fmt','bgr24','-f','rawvideo','-'],d.tobytes()); return list(np.frombuffer(r,np.uint8).reshape(-1,H,W,3))
SEG=[[6+16*g+1+5*k+j for j in range(5)] for g in range(9) for k in range(3)]     # 27 five-block video segments per tape sequence
def shuttle(d,rate,seed=1):
    """what a deck shows while winding: the head crosses several tracks, so one picture is built from data of several frames"""
    r=np.random.default_rng(seed); o=d.copy(); n=len(d)
    for f in range(n):
        if rate[f]<=0: continue
        for s in range(10):
            g=0
            while g<27:
                L=int(r.integers(5,19)); 
                if r.random()<rate[f]: q=int(np.clip(f+r.integers(-3,4),0,n-1)); b=sum(SEG[g:g+L],[]); o[f,s,b]=d[q,s,b]
                g+=L
    return o
def grain(x,amt,f):
    r=np.random.default_rng(f*7+1); s=H/720; g=r.normal(size=(int(H/s),int(W/s))).astype(F); g=cv2.resize(cv2.GaussianBlur(g,(0,0),.75),(W,H),interpolation=cv2.INTER_CUBIC); y=lum(x)[...,None]; return x+g[...,None]*amt*1.9*(.35+1.3*np.sqrt(np.clip(y,0,1))*(1-y*.55))

# ---------- assemble
def build(style):
    st=importlib.import_module(style); T=[(q[0],q[1],q[2] if len(q)>2 else {}) for q in st.SHOTS]; J=[(s,(T[k+1][0] if k+1<len(T) else st.N)-s,src,o,style) for k,(s,src,o) in enumerate(T)]; assert all(j[1]>0 for j in J),[j[:3] for j in J if j[1]<=0]
    with ProcessPoolExecutor(4) as e: R=list(e.map(shot,J))
    return st,J,R
def sheet(style,out,cols=8,cw=240):
    st,J,R=build(style); ch=cw*3//4; C=[]
    for j,r in zip(J,R):
        c=cv2.resize(r[len(r)//2],(cw,ch),interpolation=3); t=f'{j[0]} {"V%d %.1f"%j[2] if isinstance(j[2],tuple) else j[2]} n{j[1]}'
        for q,k in (((0,0,0),3),((0,255,255),1)): cv2.putText(c,t,(4,14),0,.42,q,k)
        C.append(c)
    C+=[C[0]*0]*(-len(C)%cols); cv2.imwrite(out,np.vstack([np.hstack(C[k:k+cols]) for k in range(0,len(C),cols)]),[1,88])
def frames(style):
    st,J,R=build(style); X=[x for r in R for x in r]; S={j[0]:j for j in J}
    for s,n,b in getattr(st,'MOSH',[]):       # (cut frame, frames affected, bloom)
        X[s:s+n]=mosh(X[max(0,s-3):s],X[s:s+n],b)
    if getattr(st,'TAPE',None):
        d=dv_enc(X); rate=[0.]*len(X)
        for a,b,r in st.TAPE: rate[a:b]=[r]*(b-a)
        X=dv_dec(shuttle(d,rate)); assert len(X)==st.N,len(X)
    for f,k in getattr(st,'BEND',[]): X[f]=getattr(st,'AFTER',lambda q:q)(bend(X[f],f,k))
    return st,X
def finish(a): x,f,amt=a; return (np.clip(grain(x.astype(F)/255,amt,f),0,1)*255+.5).astype(np.uint8) if x.any() else x
def render(style,out,h=720):
    global W,H
    st,X=frames(style)
    with ProcessPoolExecutor(4) as e: X=list(e.map(finish,[(x,k,st.LOOK['grain']) for k,x in enumerate(X)],chunksize=8))
    D=st.N/30; tag=['-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-color_range','tv']; end=getattr(st,'STOP',D)
    p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r','30','-i','-','-ss',f'{st.T0:.4f}','-t',f'{D:.4f}','-i',P+'/assets/audio/Wisp - Yellow.mp3','-map','0:v','-map','1:a','-map_metadata','-1','-vf','scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd,format=yuv420p,setsar=1','-af',f'afade=t=in:d=0.01,afade=t=out:st={end:.3f}:d=0.10,volume=-3.6dB','-c:v','libx264','-profile:v','high','-preset','medium','-crf',os.environ.get('CRF','17'),'-c:a','aac','-b:a','256k','-ar','44100',*tag,'-movflags','+faststart',out],stdin=subprocess.PIPE)
    for x in X: p.stdin.write(x.tobytes())
    p.stdin.close(); assert p.wait()==0; print(out,len(X))
if __name__=='__main__':
    sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); m=importlib.import_module('fast'); {'sheet':m.sheet,'render':m.render}[sys.argv[2]](sys.argv[1],sys.argv[3])
