import sys,json,numpy as np,librosa,subprocess
src,out=sys.argv[1],sys.argv[2]
raw=subprocess.run(['ffmpeg','-v','error','-i',src,'-ac','1','-ar','22050','-f','f32le','-'],capture_output=True).stdout
y=np.frombuffer(raw,np.float32).copy(); sr=22050; h=512
S=np.abs(librosa.stft(y,n_fft=2048,hop_length=h)); f=librosa.fft_frequencies(sr=sr)
rms=librosa.feature.rms(S=S,frame_length=2048)[0]; t=librosa.times_like(rms,sr=sr,hop_length=h)
db=20*np.log10(rms+1e-6)
band=lambda a,b:20*np.log10(S[(f>=a)&(f<b)].mean(0)+1e-6)
low,mid,hi=band(30,150),band(300,2500),band(5000,11000)
on=librosa.onset.onset_strength(y=y,sr=sr,hop_length=h)
tempo,b=librosa.beat.beat_track(onset_envelope=on,sr=sr,hop_length=h); bt=librosa.frames_to_time(b,sr=sr,hop_length=h)
print('dur',len(y)/sr,'tempo',tempo,'beats',len(bt),'median ibi',np.median(np.diff(bt)))
for s in range(0,int(len(y)/sr),4):
    m=(t>=s)&(t<s+4); print(f'{s:4d} rms {db[m].mean():6.1f} low {low[m].mean():6.1f} mid {mid[m].mean():6.1f} hi {hi[m].mean():6.1f} on {on[m].mean():4.2f}','#'*int(max(0,(db[m].mean()+40)*1.5)))
ch=librosa.feature.chroma_cqt(y=y,sr=sr,hop_length=h); cs=librosa.util.sync(np.vstack([ch,librosa.feature.mfcc(y=y,sr=sr,hop_length=h)/50]),b)
bd=librosa.segment.agglomerative(cs,14); print('sections',[round(float(bt[min(i,len(bt)-1)]),2) for i in bd])
json.dump(dict(tempo=float(np.atleast_1d(tempo)[0]),beats=bt.tolist(),t=t.tolist(),rms_db=db.tolist(),low=low.tolist(),mid=mid.tolist(),hi=hi.tolist(),onset=on.tolist()),open(out+'/music.json','w'))
