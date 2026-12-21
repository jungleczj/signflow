#!/usr/bin/env python3
"""Original local YouTube thumbnail, no external imagery or logo."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math

ROOT = Path(__file__).resolve().parent
FONT = '/System/Library/AssetsV2/com_apple_MobileAsset_Font8/86ba2c91f017a3749571a82f2c6d890ac7ffb2fb.asset/AssetData/PingFang.ttc'
S=2
W,H=1280,720
im=Image.open(ROOT/'assets/original_background.png').convert('RGB').resize((W*S,H*S),Image.Resampling.LANCZOS).convert('RGBA')
d=ImageDraw.Draw(im)

def xy(box):return tuple(round(n*S) for n in box)
def rr(box,radius,fill,outline=None,width=1):
    d.rounded_rectangle(xy(box),radius=radius*S,fill=fill,outline=outline,width=width*S)
def text(value,x,y,size,fill,bold=False):
    f=ImageFont.truetype(FONT,size*S,index=11 if bold else 3)
    b=f.getbbox(value)
    d.text((x*S-b[0],y*S-b[1]),value,font=f,fill=fill)
def line(points,fill,width=1):d.line(xy(points),fill=fill,width=width*S)
def ellipse(box,fill=None,outline=None,width=1):d.ellipse(xy(box),fill=fill,outline=outline,width=width*S)

# A restrained graphic accent taken from our own B-roll constellation.
cx,cy=1047,315
for r in (100,145,190):
    ellipse((cx-r,cy-r*.66,cx+r,cy+r*.66),outline='#45476d',width=2)
for r,a,c in ((100,2.7,'#b7a8ff'),(145,-.75,'#8eb8ff'),(190,1.05,'#b7a8ff')):
    px,py=cx+r*math.cos(a),cy+r*.66*math.sin(a)
    ellipse((px-7,py-7,px+7,py+7),fill=c)
rr((1007,275,1087,355),20,'#262c4c','#b7a8ff',3)
ellipse((1034,302,1060,328),fill='#8eb8ff')

# Two detached abstract cards add depth without suggesting a software UI.
rr((961,455,1177,516),16,'#1b2440','#535478',2)
ellipse((983,475,1003,495),outline='#b7a8ff',width=3)
line((1020,484,1147,484),'#929ac2',4)
rr((913,536,1129,597),16,'#17223b','#424d71',2)
ellipse((935,556,955,576),outline='#8eb8ff',width=3)
line((972,565,1099,565),'#929ac2',4)

# Main type is intentionally dominant at YouTube's small preview size.
rr((76,71,148,79),4,'#b7a8ff')
text('Gemini',76,119,116,'#f3f3ff',True)
text('真能干活？',72,277,150,'#c5b9ff',True)
text('任务模式 · 实操全流程',79,459,50,'#c3cce5')

for x,label in ((80,'查资料'),(323,'做表格'),(566,'排程草稿')):
    rr((x,579,x+218,651),18,'#1b2440','#596089',2)
    f=ImageFont.truetype(FONT,40*S,index=11)
    b=f.getbbox(label)
    width=(b[2]-b[0])/S
    text(label,x+(218-width)/2,593,40,'#f1eeff',True)

rr((1038,45,1203,94),13,'#19213a','#4c4d72',1)
text('概念示意',1059,54,30,'#c6baf0')

im.convert('RGB').resize((W,H),Image.Resampling.LANCZOS).save(ROOT/'thumbnail.png',optimize=True)
out=Image.open(ROOT/'thumbnail.png')
assert out.size==(1280,720) and out.format=='PNG'
print(f'{ROOT / "thumbnail.png"} | {out.size} | {out.mode} | {out.format}')
