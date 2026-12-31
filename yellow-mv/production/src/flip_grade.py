"""colour grade for the flipbook: every photo is balanced on its own first, then gets one rich, contrasty film look. skin stays natural."""
from fast import *
def balance(x,amt=.45):
    """partial neutral balance from the mid-tones, so tungsten, shade and flash photos sit together without losing their own light"""
    y=lum(x); mx=x.max(2); m=(y>.12)&(y<.85)&((mx-x.min(2))<.42*mx); n=m.mean()     # only near-neutral pixels vote, so red or neon light is left alone
    if n<.04: return x
    amt=amt*min(1,n/.30)
    c=x[m].mean(0); g=(c.mean()/np.maximum(c,.02))**amt; g=np.clip(g,.78,1.28); return x*(g/float(g@np.array([.0722,.7152,.2126]))).astype(F)
def grade(x,k=.50,sat=1.13):
    x=np.clip(balance(np.clip(x,0,1.3)),0,1.25); y=np.clip(lum(x),0,1); lo=cv2.GaussianBlur(y,(0,0),H/9); y1=np.clip(y+.26*np.clip(.36-lo,0,1),0,1); y2=curve(y1,k,.41); y2=np.where(y2>.78,.78+(y2-.78)*.80,y2)
    r,g,b=x[...,2],x[...,1],x[...,0]; mx=np.maximum(np.maximum(r,g),b); mn=np.minimum(np.minimum(r,g),b); c=(mx-mn)/np.maximum(mx,.05); sk=np.clip((r-g)*7,0,1)*np.clip((g-b)*7+.6,0,1)*np.clip((.72-c)*5,0,1)
    s=sat*(1-.10*sk)*np.clip(1.25-.55*c,.7,1.25)          # lift weak colours more than strong ones
    d=(x-y[...,None])*(np.clip(y2/np.maximum(y,.03),.6,1.7)*s)[...,None]; o=y2[...,None]+d
    sh=np.clip(1-y2*2.6,0,1)*(1-.5*sk); hi=np.clip(y2*2-1,0,1)*(1-.5*sk)
    o=o+np.stack([.030*sh-.040*hi,.012*sh+.004*hi,-.014*sh+.018*hi],-1); gl=cv2.GaussianBlur(np.clip(y2-.70,0,1),(0,0),H/50)[...,None]*np.array([.10,.22,.42],F); return np.clip(.020+o*.965+gl,0,1)
