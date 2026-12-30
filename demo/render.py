from PIL import Image,ImageDraw,ImageFont
import math,numpy as np,sys,subprocess
from functools import lru_cache
from pathlib import Path
W=1080
red='#ff665e'; white='#faf8f5'; gray='#b8b8c5'; mint='#80edbe'; dark='#101014'
root='/usr/share/fonts/truetype/'
fonts={'b':'open-sans/OpenSans-Bold.ttf','r':'open-sans/OpenSans-Regular.ttf','m':'dejavu/DejaVuSansMono.ttf','x':'open-sans/OpenSans-ExtraBold.ttf'}
@lru_cache(None)
def font(n,f):return ImageFont.truetype(root+fonts[f],n)
def text(x,y,s,n=32,col=white,f='b',anchor='lm'):
    ft=font(n,f)
    if ft.getlength(s)>1020:raise ValueError(s)
    d.text((int(x),int(y)),s,font=ft,fill=col,anchor=anchor)
def box(x,y,w,h,c,r=16,stroke=None):
    d.rounded_rectangle((x,y,x+w,y+h),radius=r,fill=c,outline=stroke,width=2)
def ease(t):
    t=min(1,max(t,0))
    return t*t*(3-2*t)
def clamp(t):return min(1,max(0,t))
Y,X=np.mgrid[:W,:W]
bg=np.zeros((W,W,3))
bg[:]=[13,13,17]
bg+=np.exp(-(((X-880)/510)**2+((Y-340)/620)**2))[...,None]*np.array([37,8,8])
bg+=np.random.default_rng(1).normal(0,1.1,(W,W,1))
bg=Image.fromarray(bg.clip(0,255).astype('uint8'))
bd=ImageDraw.Draw(bg)
for j in range(154,953,30):
    for i in range(60,1040,30):
        bd.ellipse((i,j,i+1,j+1),fill=(52,39,44))
del X,Y
def logo(x,y):
    d.ellipse((x,y,x+44,y+44),fill=red)
    d.polygon([(x+22,y-17),(x+3,y+11),(x+41,y+11)],fill=red)
    d.line((x+9,y+18,x+35,y+18),fill=dark,width=4)
    d.line((x+9,y+26,x+26,y+26),fill=dark,width=4)
def paper(x,y,t):
    for j in range(6,-1,-1):
        dy=j*(18+4*math.sin(t*2.2))+math.sin(t*2-j*.3)*10
        p=[(x-275,y+dy),(x+8,y+dy-124),(x+275,y+dy),(x-8,y+dy+124)]
        d.polygon(p,fill=(76-8*j,32-3*j,37-3*j))
        d.line(p+[p[0]],fill=(255-25*j,105-11*j,99-9*j),width=4,joint='curve')
        if j==0:
            for i in range(7):
                a=x-4-i*26;b=y-83+dy+i*11.8;w=[88,175,145,170,0,158,94][i]
                if w:d.line((a,b,a+w,b+w*.457),fill=white if i==0 else '#ff9187',width=12 if i==0 else 6)
    for a,b in [(-316,42),(262,-103),(302,85)]:
        r=7+4*math.sin(t*3+a)
        d.line((x+a-r,y+b,x+a+r,y+b),fill=red,width=3)
        d.line((x+a,y+b-r,x+a,y+b+r),fill=red,width=3)
import json
osroot=Path(__file__).resolve().parents[1]
pages=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
import {initSync} from './index.mjs'
import fs from 'node:fs'
const engine=initSync(fs.readFileSync('docs/anydoc.wasm'))
console.log(JSON.stringify(['inventory','urdu'].map(n=>engine.pdfPages(fs.readFileSync('demo/'+n+'.pdf'),{layout:'auto',rtl:'auto'}).pages[0])))
"""],cwd=osroot))
table=pages[0]['tables'][0]
lines=pages[1]['text'].splitlines()
fonts['u']='dejavu/DejaVuSans.ttf'
cuts=[0,4,10,16,22,27]
def frame(t):
    global d
    im=bg.copy();d=ImageDraw.Draw(im)
    logo(66,61)
    text(131,80,'Blood AnyDoc',39)
    s=max(i for i,v in enumerate(cuts) if v<=t)
    u=t-cuts[s]
    text(1014,81,['BLOOD  /  WASM','PDF  /  TABLES','PDF  /  RTL','PDF  /  TIMING','OPEN SOURCE'][s],24,gray,'m','rm')
    d.line((64,139,1016,139),fill='#454044',width=2)
    def title(title,sub):
        y=round(30*(1-ease(u/.58)))
        text(61,230+y,title,62,white,'x')
        text(65,312+y,sub,33,gray,'r')
    def panel(y,h):box(65,y,950,h,'#19191f',22,'#413840')
    if s==0:
        title('Documents to Markdown','14 formats. One local WebAssembly module.')
        paper(540,561,u)
        for j,label in enumerate(['PDF','DOCX','XLSX','EPUB','CSV']):
            x=118+172*j;y=874+int(35*(1-ease((u-.25-j*.1)/.7)))
            box(x,y,152,58,'#201a20',13,'#52363c')
            text(x+76,y+28,label,27,white,'m','mm')
    elif s==1:
        title('Recover a sparse table','Keep values under the right year, even with gaps.')
        panel(380,435)
        text(98,422,'inventory.pdf',25,gray,'m')
        text(976,422,'page.tables[0]',24,mint,'m','rm')
        for i,row in enumerate(table):
            y=487+46*i
            if i==0:box(91,y-21,896,42,'#342126',7)
            for j,v in enumerate(row):
                x=[111,531,729,934][j]
                k=ease((u-.22-.11*i-.09*j)/.68)
                if not k:continue
                if v:text(x,y+round(14*(1-k)),v,28,red if i==0 else white,'m','rm' if j else 'lm')
                elif i and u>1.85:
                    box(x-81,y-17,91,34,'#172823',6,'#3f8066')
                    text(x-36,y,'""',22,mint,'m','mm')
        if u<2.1:
            y=459+round(321*ease(u/2.1));d.line((86,y,992,y),fill=mint,width=3)
        text(66,886,'87.81% recall',41,red,'x')
        text(1010,886,'96.44% precision',41,white,'b','rm')
        text(66,941,'Adjacent cells across 67 ICDAR PDFs',26,gray,'m')
    elif s==2:
        title('Read right to left','Keep Urdu, Latin identifiers and numbers together.')
        panel(384,412)
        text(101,431,'urdu.pdf',25,gray,'m')
        text(976,431,"rtl: 'auto'",25,mint,'m','rm')
        for j,i in enumerate([2,5,8]):
            y=513+j*105; k=ease((u-.35-j*.35)/.75)
            if k>0:
                text(111,y,'0'+str(i+1),24,gray,'m')
                d.text((950-round(260*(1-k)),y),lines[i],font=font(52,'u'),anchor='rm',direction='rtl',language='ur',fill=white)
                if j<2:d.line((100,y+53,973,y+53),fill='#37363d',width=1)
        text(63,875,'26 / 26',54,red,'x')
        text(317,877,'reading-order passages recovered',34,white)
        text(66,945,'Separate manual Urdu check   44 / 50 complete',26,gray,'m')
    elif s==3:
        title('18.8× faster in this test','15,032 PDFs tested   ·   Median of 14,754 pairs')
        panel(382,372)
        for j,(label,ms,col) in enumerate([('Blood AnyDoc',.984,red),('LiteParse 2.26.0',18.545,'#b5b5c5')]):
            y=456+156*j
            text(105,y,label,34,white);text(969,y,'%.3f ms'%ms,35,col,'m','rm')
            box(105,y+46,860,24,'#303038',10)
            w=860*ms/18.545*ease((u-.3)/2)
            if w>2:box(105,y+46,w,24,col,min(10,int(w/2)))
        text(64,835,'Token recall',34,gray)
        text(1011,835,'97.96%   vs   98.60%',38,white,'b','rm')
        text(66,915,'Node.js 24  /  Warm runs  /  OCR off',25,gray,'m')
        text(66,953,'Different API workloads. Timings vary by file.',25,gray,'r')
    elif s==4:
        title('Try it in your browser','Drop a file or run the table and Urdu samples.')
        paper(540,537,u)
        text(540,824,'github.com/saravanan10393/blood-anydoc',34,mint,'m','mm')
        text(540,913,'Preview build   /   No OCR   /   Review the output',28,gray,'r','mm')
    for j in range(5):
        x=65+192*j;box(x,995,180,6,'#40373c',3)
        w=180*clamp((t-cuts[j])/(cuts[j+1]-cuts[j]))
        if w>1:box(x,995,w,6,red,3)
    for v in cuts[1:-1]:
        if abs(t-v)<.24:
            x=round(-1350+2660*ease((t-v+.24)/.48))
            d.polygon([(x,0),(x+1320,0),(x+1120,1080),(x-200,1080)],fill=red)
    return im
if 'cover' in sys.argv:
    im=Image.new('RGB',(1200,630),'#101014')
    im.paste(bg.crop((0,0,1080,630)),(120,0))
    d=ImageDraw.Draw(im)
    logo(69,81)
    text(135,101,'Blood AnyDoc',41)
    text(62,268,'Documents to',69,white,'x')
    text(62,358,'Markdown.',79,red,'x')
    text(65,508,'14 formats  /  Local WebAssembly',28,gray,'m')
    paper(880,260,1.9)
    im.save(osroot/'docs/share.png')
elif 'preview' in sys.argv:
    sheet=Image.new('RGB',(1200,800))
    for i,t in enumerate([2,7,13,19,24,5]):sheet.paste(frame(t).resize((400,400)),(400*(i%3),400*(i//3)))
    sheet.save('/tmp/newpreview.png')
else:
    proc=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1080','-r','30','-i','-','-c:v','libx264','-threads','4','-preset','fast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',str(osroot/'docs/demo.mp4')],stdin=subprocess.PIPE)
    for i in range(810):proc.stdin.write(frame(i/30).tobytes())
    proc.stdin.close()
    sys.exit(proc.wait())
