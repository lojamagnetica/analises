# Fundos próprios dos modelos (água, areia, linho, sombra de palmeira), feitos por código: nenhuma foto de terceiros.
import numpy as np,math,random
from PIL import Image,ImageDraw,ImageFilter
W,H=720,960;r=np.random.default_rng(7);random.seed(4)
Y,X=np.mgrid[0:H,0:W].astype(np.float32)
def sm(w,h,b=0):
    im=Image.fromarray((r.random((h,w))*255).astype('uint8')).resize((W,H),Image.BICUBIC)
    return np.asarray(im,np.float32)/255
def fbm(k): return sum(sm(k*2**i,int(k*2**i*4/3))*.5**i for i in range(5))/1.94
def salva(n,g,a,b,q=72):
    g=np.clip(g,0,1)[...,None];im=np.array(a)*(1-g)+np.array(b)*g
    Image.fromarray(np.clip(im,0,255).astype('uint8')).save(f'tex/{n}.jpg',quality=q)
# água: rede de luz no fundo
u=(X/W*1.5+fbm(3)*.25)*2*math.pi-250;v=(Y/W*1.5+fbm(3)*.25)*2*math.pi-250;i,j=u.copy(),v.copy();c=np.ones_like(u);I=.005
for n in range(5):
    t=23*(1-3.5/(n+1));i,j=u+np.cos(t-i)+np.sin(t+j),v+np.sin(t-j)+np.cos(t+i)
    c+=1/np.hypot(u/(np.sin(i+t)/I),v/(np.cos(j+t)/I))
c=np.abs(1.17-(c/5)**1.4)**7
salva('agua',np.clip(c*.9,0,.95)+fbm(4)*.22,(150,143,130),(250,248,242))
# areia: ondas do vento e grão
w=fbm(4);o=np.sin((Y*.055+X*.018)+w*13);g=.5+.24*o*(.5+sm(3,4))+(w-.5)*.5+(r.random((H,W))-.5)*.16
salva('areia',g,(150,128,106),(226,210,188),66)
def linho(n,a,b,k):
    f=np.repeat(r.random((H,W//6)),6,1)[:,:W];h=np.repeat(r.random((H//6,W)),6,0)[:H]
    salva(n,.5+(f-.5)*k+(h-.5)*k+(fbm(2)-.5)*.3,a,b,60)
linho('linho',(226,219,209),(247,243,236),.55);linho('linhoesc',(38,34,31),(66,60,55),.6)
def folha(d,x,y,ang,L,s=1,n=26):
    for k in range(n):
        t=k/n;a=ang+t*.55;px=x+math.cos(a)*L*t;py=y+math.sin(a)*L*t+L*.22*t*t
        for lado in(-1,1):
            l=L*.42*math.sin(math.pi*(.12+.8*t))*s;b=a+lado*(1.05-.5*t);q=(px+math.cos(b)*l,py+math.sin(b)*l+l*.18);e=5*s+2
            d.polygon([(px-e*math.sin(b),py+e*math.cos(b)),q,(px+e*math.sin(b),py-e*math.cos(b))],fill=255)
def palma(n,fs,bl,a,b,f):
    m=Image.new('L',(W,H));d=ImageDraw.Draw(m)
    for z in fs: folha(d,*z)
    s=np.asarray(m.filter(ImageFilter.GaussianBlur(bl)),np.float32)/255
    salva(n,1-s*f-(Y/H)*.12+(fbm(3)-.5)*.1,a,b,74)
palma('sombra',[(-60,1010,-1.25,720),(-80,820,-.75,620),(120,1040,-.95,560),(780,-60,2.5,520)],9,(150,140,126),(238,233,224),.62)
palma('palmeira',[(-40,520,-.9,560,1),(-60,640,-.35,640,1),(-20,760,.15,560,1),(780,900,-2.5,560,1),(790,1000,-2.0,600,1),(-60,430,-1.35,430,1)],1.2,(34,32,29),(176,170,160),.93)
# As quatro claras viram relevo em cinza, com o tom mais claro no branco (a cor é da paleta de cada loja).
for n in ('sombra','linho','areia','agua'):
    a=np.asarray(Image.open(f'tex/{n}.jpg').convert('L'),np.float32);Image.fromarray(np.clip(a/np.percentile(a,99)*255,0,255).astype('uint8')).save(f'tex/{n}.jpg',quality=66)
