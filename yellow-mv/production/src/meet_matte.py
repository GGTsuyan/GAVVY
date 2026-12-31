"""Body matte for the closing embrace: the figures are tiny in frame, so the crop around them is enlarged before matting."""
import numpy as np,cv2,onnxruntime as ort,os
from lib import *
a=clip('meetL'); x0,y0,w,h=130,790,480,320; so=ort.SessionOptions(); so.intra_op_num_threads=2
s=ort.InferenceSession(P+'/production/models/rvm_resnet50_fp32.onnx',so,providers=['CPUExecutionProvider']); r=[np.zeros((1,1,1,1),np.float32)]*4; dr=np.array([.45],np.float32); out=np.zeros((125,)+a.shape[1:3],np.uint8)
for k,j in enumerate([10]*5+list(range(10,125))):
    x=cv2.resize(a[j][y0:y0+h,x0:x0+w],None,fx=2.4,fy=2.4,interpolation=cv2.INTER_CUBIC)[:,:,::-1].astype(np.float32).transpose(2,0,1)[None]/255
    fg,p,*r=s.run(None,dict(src=x,r1i=r[0],r2i=r[1],r3i=r[2],r4i=r[3],downsample_ratio=dr))
    if k>=5: out[j][y0:y0+h,x0:x0+w]=cv2.resize((p[0,0]*255).astype(np.uint8),(w,h),interpolation=cv2.INTER_AREA)
out[:10]=out[10]; np.save(C+'meetL_a.npy',out); print('ok')
