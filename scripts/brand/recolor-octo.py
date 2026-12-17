import sys, glob, os
import numpy as np
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
def rgb2hsv(c):
    r,g,b=c[...,0],c[...,1],c[...,2]
    mx=c.max(-1); mn=c.min(-1); d=mx-mn
    h=np.zeros_like(mx)
    m=d>1e-6
    rm=m&(mx==r); gm=m&(mx==g)&~rm; bm=m&~rm&~gm
    h[rm]=((g-b)[rm]/d[rm])%6; h[gm]=(b-r)[gm]/d[gm]+2; h[bm]=(r-g)[bm]/d[bm]+4
    h=h/6; s=np.where(mx>0,d/np.maximum(mx,1e-6),0); return np.stack([h,s,mx],-1)
def hsv2rgb(x):
    h,s,v=x[...,0],x[...,1],x[...,2]
    i=np.floor(h*6)%6; f=h*6-np.floor(h*6)
    p=v*(1-s); q=v*(1-f*s); t=v*(1-(1-f)*s)
    out=np.zeros(x.shape)
    for k,(a,b,c) in enumerate([(v,t,p),(q,v,p),(p,v,t),(p,q,v),(t,p,v),(v,p,q)]):
        m=i==k; out[...,0][m]=a[m]; out[...,1][m]=b[m]; out[...,2][m]=c[m]
    return out
INK=np.array([20,20,20])/255
for f in sorted(glob.glob(os.path.join(src,'*.webp'))):
    im=Image.open(f).convert('RGBA'); a=np.array(im).astype(float)/255
    rgb=a[...,:3]; hsv=rgb2hsv(rgb)
    h,s,v=hsv[...,0],hsv[...,1],hsv[...,2]
    # orange felt (and pink cheeks) -> vermillon #F34225 (h .0235, s .85, v .95)
    warm=((h<0.095)|(h>0.95))&(s>0.25)
    w=np.clip((s-0.25)/0.2,0,1)*warm
    nh=np.where(h>0.5,h,h-0.019*(h/0.042).clip(0,1)); nh=nh%1
    ns=np.clip(s*1.14,0,1); nv=v*0.955
    new=hsv2rgb(np.stack([nh,ns,nv],-1))
    rgb=rgb*(1-w[...,None])+new*w[...,None]
    # yellow props (loupe, star, cup, pen tips) -> ink, keeping a hint of shading
    yel=(h>0.10)&(h<0.22)&(s>0.18)
    from scipy import ndimage
    lab,n=ndimage.label(ndimage.binary_dilation(yel,iterations=2))
    sizes=ndimage.sum(yel,lab,range(1,n+1))
    minpx=120*(a.shape[0]/560)**2
    keep=np.isin(lab,[i+1 for i,sz in enumerate(sizes) if sz>=minpx])
    yel=yel&keep
    wy=np.clip((s-0.18)/0.07,0,1)*yel
    ink=INK+ (v[...,None]-0.9).clip(0,None)*0.3
    rgb=rgb*(1-wy[...,None])+ink*wy[...,None]
    a[...,:3]=rgb
    Image.fromarray((a*255).round().astype('uint8')).save(os.path.join(dst,os.path.basename(f)),'WEBP',quality=90,method=6)
print('ok')
