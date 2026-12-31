"""Still-photo cut-outs for the paper collage (IS-Net)."""
import json,os,sys,numpy as np,cv2,onnxruntime as ort
P=os.path.abspath(os.path.dirname(__file__)+'/../..'); O=P+'/production/masks/cutouts'; os.makedirs(O,exist_ok=True)
ph=json.load(open(P+'/analysis/media_inventory/inventory.json'))['photos']
so=ort.SessionOptions(); so.intra_op_num_threads=int(os.environ.get('T',4)); s=ort.InferenceSession(P+'/production/models/isnet.onnx',so)
for n in [int(a) for a in sys.argv[1:]] or (683,684,942,909,1304,188,943,522,259,1784,1598,1888,1342,780,1937,1938,1939,1942,1943):
    if os.path.exists(f'{O}/p{n}.png'): continue
    im=cv2.imread(f"{P}/{ph[n]['file']}"); h,w=im.shape[:2]
    x=cv2.resize(im,(1024,1024),interpolation=cv2.INTER_AREA)[:,:,::-1].astype(np.float32); x=(x/x.max()-.5).transpose(2,0,1)[None]
    m=s.run(None,{s.get_inputs()[0].name:x.astype(np.float32)})[0][0,0]; m=(m-m.min())/(m.max()-m.min())
    m=cv2.resize(m,(w,h),interpolation=cv2.INTER_CUBIC); m=np.clip((m-.15)/.7,0,1)
    cv2.imwrite(f'{O}/p{n}.png',np.dstack([im,(m*255).astype(np.uint8)])); print(n,w,h)
