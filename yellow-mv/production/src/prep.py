"""Decode the selected clips to 30fps arrays and generate temporal subject mattes (Robust Video Matting)."""
import json,os,subprocess,sys,numpy as np,cv2
P=os.path.abspath(os.path.dirname(__file__)+'/../..'); C=P+'/production/cache'
INV=json.load(open(P+'/analysis/media_inventory/inventory.json'))
# name: (video index, start, duration, matte?, denoise strength)
CLIPS=dict(
 porthole=(238,3.4,4.6,1,6), meet=(152,0.0,3.0,0,3), aqua=(230,18.6,3.4,1,4), night=(30,0.0,3.1,0,4), eyes=(32,1.5,1.4,0,3),
 camcorder=(133,1.0,3.2,1,2), rain=(36,2.6,3.2,0,5), feet=(25,1.0,3.0,0,4), wind=(145,30.6,5.2,1,2), hair=(140,1.2,3.2,1,2),
 flowers=(273,0.0,4.3,0,3), hills=(187,3.0,2.6,0,2), sunhold=(262,18.9,3.4,1,5), sunhug=(262,11.6,4.2,1,5), swirl=(257,0.0,4.6,0,4),
 dance=(93,7.4,7.2,1,8), sea=(146,2.0,3.4,0,2), pair=(150,14.4,4.2,0,3), boat=(51,0.2,3.0,0,2), glitter=(295,0.0,3.2,0,3),
 tunnel=(246,8.4,3.0,0,4), river=(180,2.0,2.6,0,2), shell=(298,3.8,2.6,0,2), lights=(263,3.6,2.6,0,5),
 petalwall=(274,.1,1.8,0,3), street=(24,.2,1.8,0,4), fish=(250,1.0,1.8,0,3), rapids=(177,.1,1.8,0,2),
 # second cut
 meetL=(152,0,8.0,0,3), pairL=(150,0,4.6,0,3), rinkA=(101,0,2.0,1,4), rinkB=(114,1.4,2.6,1,4), rinkC=(107,1.0,1.3,0,4), rinkD=(99,.3,1.8,0,4),
 rain2=(36,15.6,3.0,0,5), neon=(122,2.7,1.5,0,4), hand=(296,0,3.6,1,2), scarf=(295,.8,2.8,1,3), boat2=(51,1.2,2.2,1,2), wind2=(140,2.0,2.4,1,2),
 tank=(244,21.5,8.5,1,3), tunn=(246,8.0,3.4,0,3), reef=(226,1.0,2.2,1,3), kal=(276,9.0,3.0,0,3), red=(199,4.2,5.0,1,5), fire=(270,1.5,3.0,0,3), pink=(126,0,1.8,1,5), cafe=(14,.6,1.4,0,3),
 # third cut
 hairB=(138,2.8,2.2,1,2), hairS=(139,3.9,2.8,0,2), cape=(134,1.8,3.0,0,2), pull=(147,7.6,3.4,0,2), surf=(148,13.0,3.4,0,3), shore=(144,3.0,3.6,0,3),
 cross=(18,1.0,2.6,0,4), cars=(20,.6,1.7,0,4), sign=(24,.7,2.2,0,4), hood=(26,0,.8,0,4), shoot=(28,1.0,2.6,0,4), gold=(29,0,1.6,0,4), crowd=(31,.4,2.4,1,4), skate=(44,.9,2.7,0,3),
 violet=(228,.3,2.8,0,4), coral=(224,6.2,2.2,0,3), reach=(231,.3,3.0,0,3), window=(237,3.4,2.6,0,5), tunnelH=(242,1.6,3.0,0,3), camT=(247,1.2,2.8,0,3), tank2=(230,24.6,8.0,0,4), jelly=(96,2.2,2.6,1,5),
 # fourth cut
 calm=(147,12.8,2.6,1,2), tankM=(230,26.4,3.0,1,4))
def decode(n):
    i,t,d,_,dn=CLIPS[n]; v=INV['videos'][i]; f=f"{C}/{n}.npy"
    if os.path.exists(f): return
    w,h=v['w'],v['h']
    raw=subprocess.run(['ffmpeg','-v','error','-ss',str(t),'-i',P+'/'+v['file'],'-t',str(d),'-vf',f'fps=30,hqdn3d={dn*.6}:{dn*.5}:{dn}:{dn}','-pix_fmt','bgr24','-f','rawvideo','-'],capture_output=True).stdout
    a=np.frombuffer(raw,np.uint8).reshape(-1,h,w,3); np.save(f,a); print(n,a.shape,flush=True)
def matte(n):
    import onnxruntime as ort
    f=f"{C}/{n}_a.npy"
    if not CLIPS[n][3] or os.path.exists(f): return
    a=np.load(f"{C}/{n}.npy"); so=ort.SessionOptions(); so.intra_op_num_threads=1
    s=ort.InferenceSession(P+'/production/models/rvm_resnet50_fp32.onnx',so,providers=['CPUExecutionProvider'])
    r=[np.zeros((1,1,1,1),np.float32)]*4; dr=np.array([.4],np.float32); out=np.zeros(a.shape[:3],np.uint8)
    seq=[0]*6+list(range(len(a)))      # warm the recurrent state on the first frame
    for k,j in enumerate(seq):
        x=a[j][:,:,::-1]
        if n in('porthole','aqua','sunhold','sunhug','dance','jelly','tankM'):   # lift silhouettes so the net can see bodies
            x=(255*(x/255.)**.6).astype(np.uint8)
        x=x.astype(np.float32).transpose(2,0,1)[None]/255
        fg,pha,*r=s.run(None,dict(src=x,r1i=r[0],r2i=r[1],r3i=r[2],r4i=r[3],downsample_ratio=dr))
        if k>=6: out[j]=(pha[0,0]*255).astype(np.uint8)
    np.save(f,out); print('matte',n,out.shape,flush=True)
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    names=sys.argv[1:] or list(CLIPS)
    with ProcessPoolExecutor(4) as e: list(e.map(decode,names)); list(e.map(matte,names))
