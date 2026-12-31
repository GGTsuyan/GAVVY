"""drum hits of the song: kick and snare onsets."""
import subprocess,numpy as np
P=__file__.rsplit('/production/',1)[0]
def hits(T0,sr=22050):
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
