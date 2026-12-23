# AI-Model: claude-opus-5-6
# Makes web/assets/hall.webp: a view along the cloister from the 16k HDRI "Historic Cloister Passage" of Poly Haven.
# The notice board, the lamp and the memorial tablets are covered with stones of the same wall.
#   python hall.py historic_cloister_passage_16k.hdr hall.webp     needs ffmpeg, numpy, pillow
import subprocess,numpy as np,sys
from PIL import Image
W,H=16384,8192; source,target=sys.argv[1:3];yaw=133; hw=np.tan(np.radians(56)); vh=np.tan(np.radians(38)); w,h=3400,int(3400*vh/hw)
cx=yaw/360*W; x0=int(cx-W*60/360); cw=int(W*120/360); y0=int(H*.5-H*42/180); ch=int(H*84/180)
raw=subprocess.run(['ffmpeg','-v','error','-i',source,'-vf',f'crop={cw}:{ch}:{x0}:{y0}','-f','rawvideo','-pix_fmt','gbrpf32le','-'],stdout=subprocess.PIPE).stdout
a=np.frombuffer(raw,np.float32).reshape(3,ch,cw)[[2,0,1]]
X,Y=np.meshgrid((np.arange(w)+.5)/w*2*hw-hw, vh-(np.arange(h)+.5)/h*2*vh)
lon=np.arctan(X); lat=np.arctan(Y*np.cos(lon))
u=(lon/(2*np.pi))*W+cx-x0-.5; v=H*.5-lat/np.pi*H-y0-.5
i=np.floor(u).astype(int);j=np.floor(v).astype(int);fu=(u-i).astype(np.float32);fv=(v-j).astype(np.float32)
o=np.empty((h,w,3),np.float32)
for c in range(3):
  s=a[c];o[...,c]=(s[j,i]*(1-fu)+s[j,i+1]*fu)*(1-fv)+(s[j+1,i]*(1-fu)+s[j+1,i+1]*fu)*fv
original=o.copy();src=original
wall=2.16
X,Y=np.meshgrid((np.arange(w)+.5)/w*2*hw-hw,vh-(np.arange(h)+.5)/h*2*vh)
D=wall/np.maximum(1e-3,-X);H=1.6+Y*D
def sample(d,y):
    px=(-wall/d+hw)/(2*hw)*w-.5;py=(vh-(y-1.6)/d)/(2*vh)*h-.5
    i=np.clip(px.astype(int),0,w-2);j=np.clip(py.astype(int),0,h-2);a=(px-i)[...,None];b=(py-j)[...,None]
    return (src[j,i]*(1-a)+src[j,i+1]*a)*(1-b)+(src[j+1,i]*(1-a)+src[j+1,i+1]*a)*b
def patch(d0,d1,y0,y1,ds,f=.05):
    m=(X<0)&(D>d0-f)&(D<d1+f)&(H>y0-f)&(H<y1+f)
    d,y=D[m],H[m]
    lo,hi=.16,1.12;p=(y-y0)%(2*(hi-lo));p=np.where(p>hi-lo,2*(hi-lo)-p,p)
    s=sample(ds+(d-d0),lo+p)
    e=np.minimum.reduce([d-d0+f,d1+f-d,y-y0+f,y1+f-y])/(2*f);e=np.clip(e,0,1)[:,None]
    ring=(X<0)&(D>d0-.2)&(D<d1+.2)&(H>y0-.1)&(H<y1+.2)&~m
    s*=np.median(src[ring],0)/np.median(s,0)
    o[m]=o[m]*(1-e)+s*e
patch(1.44,1.80,1.95,2.42,2.6)
patch(1.55,2.76,1.235,2.06,2.2)
patch(3.02,3.86,1.39,3.0,2.2)
patch(5.7,6.66,1.39,3.02,4.0)
patch(8.3,9.55,1.39,3.02,5.0)
patch(11.2,12.7,1.39,3.02,5.0)
m=np.median(original);x=o/(m*2.5);v=np.sqrt(x/(1+x))
Image.fromarray((v*255+.5).clip(0,255).astype(np.uint8)).save(target,quality=90,method=6)
