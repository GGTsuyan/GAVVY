"""Probe media, make thumbs, contact sheets. usage: inventory.py ROOT probe|sheets"""
import sys,json,os,subprocess,numpy as np,cv2
from concurrent.futures import ProcessPoolExecutor
root,mode=sys.argv[1:3]; cv2.setNumThreads(1)
inv=f'{root}/analysis/media_inventory'; th=f'{root}/analysis/video_thumbnails'; pt=f'{root}/analysis/photo_thumbs'
os.makedirs(pt,exist_ok=True)
def photo(it):
    im=cv2.imread(f"{root}/{it['file']}")
    if im is None: it['bad']=1; return it
    h,w=im.shape[:2]; it['w'],it['h']=w,h; s=200/h if h*1.0>w*200/200 else 200/w
    g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY); g1=cv2.resize(g,(512,int(512*h/w)),interpolation=cv2.INTER_AREA)
    it['sharp']=float(cv2.Laplacian(g1,cv2.CV_64F).var()); it['luma']=float(g1.mean())
    d=cv2.resize(g,(9,8),interpolation=cv2.INTER_AREA); it['dhash']=''.join('1' if x else '0' for x in (d[:,1:]>d[:,:-1]).ravel())
    k=360/max(h,w); cv2.imwrite(f"{pt}/{it['guid'][:8]}.jpg",cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA)); return it
def video(it):
    f=f"{root}/{it['file']}"
    j=json.loads(subprocess.run(['ffprobe','-v','error','-print_format','json','-show_streams','-show_format',f],capture_output=True,text=True).stdout or '{}')
    v=[s for s in j.get('streams',[]) if s['codec_type']=='video']
    if not v: it['bad']=1; return it
    v=v[0]; it.update(w=v['width'],h=v['height'],fps=v['avg_frame_rate'],dur=float(j['format']['duration']),codec=v['codec_name'],trc=v.get('color_transfer'),rot=[s.get('rotation') for s in v.get('side_data_list',[])])
    c=cv2.VideoCapture(f); n=int(c.get(7)); N=min(12,max(4,int(it['dur']/1.0))); fr=[]; prev=None; mot=[]
    for i in range(N):
        c.set(1,int((i+.5)*n/N)); ok,im=c.read()
        if ok: k=240/max(im.shape[:2]); fr.append(cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA)); cv2.putText(fr[-1],f'{(i+.5)*it["dur"]/N:.1f}',(3,13),0,.42,(0,255,255),1)
    if not fr: it['bad']=1; return it
    cv2.imwrite(f"{th}/{it['guid'][:8]}.jpg",np.hstack(fr)); it['luma']=float(np.mean(fr)); return it
def psheet(a):
    k,ch=a; T=150; C=14; R=-(-len(ch)//C); S=np.zeros((R*T,C*T,3),np.uint8)
    for i,(n,it) in enumerate(ch):
        im=cv2.imread(f"{pt}/{it['guid'][:8]}.jpg")
        s=T/max(im.shape[:2]); im=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); y,x=i//C*T,i%C*T
        S[y:y+im.shape[0],x:x+im.shape[1]]=im; cv2.rectangle(S,(x,y),(x+36,y+13),(0,0,0),-1); cv2.putText(S,str(n),(x+1,y+11),0,.42,(0,255,255),1)
    cv2.imwrite(f'{root}/analysis/contact_sheets/photos_{k:02d}.jpg',S,[1,82])
def vsheet(a):
    k,ch=a; rows=[]
    for n,it in ch:
        im=cv2.imread(f"{th}/{it['guid'][:8]}.jpg"); s=150/im.shape[0] if it['h']>=it['w'] else 100/im.shape[0]
        im=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA)[:,:1700]; r=np.zeros((im.shape[0]+2,1800,3),np.uint8); r[:im.shape[0],100:100+im.shape[1]]=im
        for j,tx in enumerate((f'V{n}',f"{it['dur']:.1f}s",f"{it['w']}x{it['h']}",it['date'][2:10])): cv2.putText(r,tx,(2,16+j*18),0,.45 if j else .6,(0,255,255),1)
        rows.append(r)
    cv2.imwrite(f'{root}/analysis/contact_sheets/videos_{k:02d}.jpg',np.vstack(rows),[1,82])
if __name__=='__main__':
    if mode=='probe':
        its=json.load(open(f'{inv}/items.json')); 
        with ProcessPoolExecutor(4) as ex:
            v=list(ex.map(video,[i for i in its if i['type']=='video'],chunksize=2)); p=list(ex.map(photo,[i for i in its if i['type']!='video'],chunksize=8))
        for l in (p,v): l.sort(key=lambda i:i['date'])
        json.dump(dict(photos=p,videos=v),open(f'{inv}/inventory.json','w'),indent=1); print('bad',[i['file'] for i in p+v if i.get('bad')])
    else:
        d=json.load(open(f'{inv}/inventory.json')); p=[(n,i) for n,i in enumerate(d['photos']) if not i.get('bad')]
        kept=[];
        for n,i in p:   # collapse near-identical bursts for review
            if any(sum(a!=b for a,b in zip(i['dhash'],k['dhash']))<=6 and i['date'][:10]==k['date'][:10] for _,k in kept[-25:]): i['near_dup']=1; continue
            kept.append((n,i))
        print(len(p),'->',len(kept),'after near-dup collapse'); json.dump(d,open(f'{inv}/inventory.json','w'),indent=1)
        v=[(n,i) for n,i in enumerate(d['videos']) if not i.get('bad')]
        with ProcessPoolExecutor(4) as ex:
            list(ex.map(psheet,[(k,kept[j:j+140]) for k,j in enumerate(range(0,len(kept),140))])); list(ex.map(vsheet,[(k,v[j:j+12]) for k,j in enumerate(range(0,len(v),12))]))
