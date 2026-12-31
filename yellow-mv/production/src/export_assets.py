"""export the mattes, key composites, graphics and before/after grades as viewable files"""
import subprocess,multiprocessing as mp,sys
import render as R
from render import *
from prep import P
G_=P+'/production/'
def matte(n):
    a=alpha(n); h,w=a.shape[1:]; p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','gray','-s',f'{w}x{h}','-r','30','-i','-','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-crf','14','-pix_fmt','yuv420p',G_+f'masks/{n}_matte.mp4'],stdin=subprocess.PIPE); p.stdin.write(np.ascontiguousarray(a).tobytes()); p.stdin.close(); p.wait()
def comp(f): cv2.imwrite(G_+f'composites/frame_{f:04d}.png',R.frame(f))
def grade(a):
    n,i=a; x=np.asarray(fr(n,i)).astype(F)/255; y=grunge(correct(x,**G.get(n,{}))); o=np.concatenate([x,y],1 if x.shape[0]>x.shape[1] else 0); cv2.imwrite(G_+f'grading/{n}_before_after.jpg',(np.clip(o,0,1)*255).astype(np.uint8),[1,92])
def go(j): j[0](j[1])
if __name__=='__main__':
    for k in(3,8): cv2.imwrite(G_+f'graphics/paper_{k}.png',(np.clip(paper(k),0,1)*255).astype(np.uint8))
    J=[(matte,n) for n in('porthole','aqua','wind','sunhold','sunhug')]+[(comp,f) for f in(50,77,140,225,275,310,350,372,392,460,500,540,565,612,623,637,648,700,749,790,842,880,910,955,985,1150)]+[(grade,(n,30)) for n in('porthole','meet','night','camcorder','wind','dance','pair','aqua')]
    with mp.Pool(4) as p: p.map(go,J,chunksize=1)
