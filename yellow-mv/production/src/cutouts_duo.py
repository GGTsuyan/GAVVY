"""Cut-outs of both people for the four paper shots: a person matte from the video model, joined with IS-Net for what they hold."""
import json,os,numpy as np,cv2,onnxruntime as ort
P=os.path.abspath(os.path.dirname(__file__)+'/../..'); O=P+'/production/masks/cutouts'
ph=json.load(open(P+'/analysis/media_inventory/inventory.json'))['photos']; so=ort.SessionOptions(); so.intra_op_num_threads=4
iso=ort.InferenceSession(P+'/production/models/isnet.onnx',so); rvm=ort.InferenceSession(P+'/production/models/rvm_resnet50_fp32.onnx',so)
def isn(im):
    h,w=im.shape[:2]; x=cv2.resize(im,(1024,1024),interpolation=cv2.INTER_AREA)[:,:,::-1].astype(np.float32); x=(x/x.max()-.5).transpose(2,0,1)[None]; m=iso.run(None,{iso.get_inputs()[0].name:x.astype(np.float32)})[0][0,0]; m=(m-m.min())/(m.max()-m.min()); return cv2.resize(m,(w,h),interpolation=cv2.INTER_CUBIC)
def person(im,r=.35):
    x=(im[:,:,::-1].astype(np.float32)/255).transpose(2,0,1)[None]; z=[np.zeros((1,1,1,1),np.float32)]*4
    for _ in range(4): o=rvm.run(None,dict(src=x,r1i=z[0],r2i=z[1],r3i=z[2],r4i=z[3],downsample_ratio=np.array([r],np.float32))); z=o[2:]
    return o[1][0,0]
def tidy(a,k=9):
    """drop loose wisps and holes so the scissors line is calm"""
    b=(a>.5).astype(np.uint8); e=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(k,k)); b=cv2.morphologyEx(cv2.morphologyEx(b,cv2.MORPH_OPEN,e),cv2.MORPH_CLOSE,e); n,l,s,_=cv2.connectedComponentsWithStats(b); b=(l==1+s[1:,4].argmax()).astype(np.float32); return np.clip(np.minimum(a,cv2.GaussianBlur(cv2.dilate(b,e),(0,0),2))+0*b,0,1)
if __name__=='__main__':
    for n,(x0,y0,x1,y1) in [(2024,(330,1180,1130,2500)),(670,(0,0,2048,1536)),(525,(0,0,2048,1536)),(789,(0,0,1536,2048))]:
        im=cv2.imread(f"{P}/{ph[n]['file']}"); c=im[y0:y1,x0:x1]; a=np.minimum(np.clip((person(c)-.2)/.6,0,1),np.clip((isn(c)-.3)/.5,0,1)); m=np.zeros(im.shape[:2],np.float32); m[y0:y1,x0:x1]=tidy(a,13 if n==2024 else 19); cv2.imwrite(f'{O}/p{n}.png',np.dstack([im,(m*255).astype(np.uint8)])); print(n)
