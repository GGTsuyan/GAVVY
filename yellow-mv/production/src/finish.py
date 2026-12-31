"""assemble chunks + song -> master and preview.   usage: finish.py CHUNKDIR [NAME]"""
import sys,os,glob,subprocess
root=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..')); d=os.path.abspath(sys.argv[1])
NAME=sys.argv[2] if len(sys.argv)>2 else '2026_YELLOW'; FRAMES=1191; T0=97.0; DUR=FRAMES/30
c=sorted(glob.glob(d+'/c???.mkv')); assert len(c)==-(-FRAMES//24),len(c)
open(d+'/list.txt','w').write(''.join(f"file '{p}'\n" for p in c))
song=root+'/assets/audio/Wisp - Yellow.mp3'
af=f'afade=t=in:st=0:d=0.35,afade=t=out:st=38.1:d={DUR-38.1:.3f}:curve=qsin,volume=-1.2dB'
tag=['-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-color_range','tv']
def enc(out,vf,v,ab):
    os.makedirs(os.path.dirname(out),exist_ok=True)
    subprocess.check_call(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',d+'/list.txt','-ss',str(T0),'-t',f'{DUR:.4f}','-i',song,'-map','0:v','-map','1:a','-map_metadata','-1','-vf',vf+',format=yuv420p,setsar=1','-af',af,*v,*tag,'-r','30','-c:a','aac','-b:a',ab,'-ar','44100','-movflags','+faststart','-frames:v',str(FRAMES),out]); print(out,os.path.getsize(out)//1000,'kB')
CSC='scale=in_range=tv:out_range=tv:in_color_matrix=smpte170m:out_color_matrix=bt709:flags=lanczos+accurate_rnd'
from concurrent.futures import ThreadPoolExecutor
ex=ThreadPoolExecutor(2); J=[]
J.append(ex.submit(enc,root+f'/renders/final/{NAME}_final.mp4',CSC,['-c:v','libx264','-profile:v','high','-preset','medium','-tune','grain','-crf','18','-maxrate','26M','-bufsize','40M'],'320k'))
J.append(ex.submit(enc,root+f'/renders/previews/{NAME}_preview.mp4',CSC.replace('scale=','scale=960:720:'),['-c:v','libx264','-profile:v','high','-preset','medium','-crf','21','-maxrate','7M','-bufsize','12M'],'192k'))
[j.result() for j in J]
