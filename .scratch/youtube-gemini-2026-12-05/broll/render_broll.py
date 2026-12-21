#!/usr/bin/env python3
"""Original, silent concept B-roll. No third-party imagery or product UI.

Run with the existing local Python containing Pillow, without installation:
/Users/chenzhijiang/.local/share/uv/tools/kimi-cli/bin/python render_broll.py
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import subprocess
import time

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / 'assets'
PREVIEWS = ROOT / 'previews'
FFMPEG = '/opt/homebrew/bin/ffmpeg'
FFPROBE = '/opt/homebrew/bin/ffprobe'
FONT = '/System/Library/AssetsV2/com_apple_MobileAsset_Font8/86ba2c91f017a3749571a82f2c6d890ac7ffb2fb.asset/AssetData/PingFang.ttc'
W, H, FPS, SECONDS = 1920, 1080, 30, 7
BG = '#090f20'
WHITE = '#f3f3ff'
MUTED = '#aeb8d5'
PURPLE = '#b7a8ff'
BLUE = '#8eb8ff'
EDGE = '#3a4265'
FONTS = {}
TEXT = {}


def font(size, bold=False):
    key = (size, bold)
    if key not in FONTS:
        FONTS[key] = ImageFont.truetype(FONT, size, index=11 if bold else 3)
    return FONTS[key]


def text_sprite(value, size=54, fill=WHITE, bold=False):
    """Cache sharp, native-resolution typesetting; minimum 48 px."""
    assert size >= 48
    key = (value, size, fill, bold)
    if key in TEXT:
        return TEXT[key]
    f = font(size, bold)
    b = f.getbbox(value)
    im = Image.new('RGBA', (b[2] - b[0] + 6, b[3] - b[1] + 6))
    ImageDraw.Draw(im).text((3 - b[0], 3 - b[1]), value, font=f, fill=fill)
    TEXT[key] = im
    return im


def put(im, value, xy, size=54, fill=WHITE, bold=False, opacity=1):
    sprite = text_sprite(value, size, fill, bold)
    if opacity < 1:
        sprite = sprite.copy()
        sprite.putalpha(sprite.getchannel('A').point(lambda a: round(a * max(0, opacity))))
    im.alpha_composite(sprite, (round(xy[0]), round(xy[1])))


def center_text(im, value, cx, y, size=54, fill=WHITE, bold=False, opacity=1):
    put(im, value, (cx - text_sprite(value, size, fill, bold).width / 2, y), size, fill, bold, opacity)


def ease(t):
    t = max(0, min(1, t))
    return 1 - (1 - t) ** 3


def mix(a, b, t):
    return a + (b - a) * t


def background():
    im = Image.new('RGB', (W, H), BG)
    # Entirely original light field: small blurred ellipses upscaled once.
    glow = Image.new('RGBA', (480, 270))
    d = ImageDraw.Draw(glow)
    d.ellipse((210, -80, 580, 240), fill=(78, 73, 158, 67))
    d.ellipse((-150, 130, 260, 430), fill=(35, 76, 134, 58))
    glow = glow.filter(ImageFilter.GaussianBlur(53)).resize((W, H), Image.Resampling.BICUBIC)
    im = Image.alpha_composite(im.convert('RGBA'), glow)
    d = ImageDraw.Draw(im)
    for x in range(120, 1801, 120):
        for y in range(90, 961, 120):
            d.ellipse((x, y, x + 2, y + 2), fill=(113, 127, 171, 39))
    d.line((120, 174, 1800, 174), fill=(144, 154, 194, 40), width=2)
    im.save(ASSETS / 'original_background.png')
    return im


BASE = None


def scene_base(section, t):
    im = BASE.copy()
    d = ImageDraw.Draw(im)
    put(im, section, (120, 89), size=48, fill=MUTED)
    # Fixed, legible state label on every single frame, including first/last.
    d.rounded_rectangle((1500, 76, 1800, 147), radius=20, fill='#171f37', outline=EDGE, width=2)
    put(im, '概念示意', (1551, 87), size=48, fill='#d2cafa')
    # Slow-moving dots reinforce that this is motion, not a static slide.
    for i in range(9):
        x = 122 + i * 205 + 7 * math.sin(t * .65 + i)
        y = 980 + 10 * math.sin(t * .85 + i * 1.25)
        c = PURPLE if i == int(t * 1.2) % 9 else '#374362'
        d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=c)
    return im


def panel(im, box, accent=False):
    d = ImageDraw.Draw(im)
    d.rounded_rectangle(box, radius=32, fill='#141d34', outline=PURPLE if accent else EDGE, width=3 if accent else 2)


def arrow(im, a, b, color=BLUE, width=4):
    d = ImageDraw.Draw(im)
    d.line((*a, *b), fill=color, width=width)
    angle = math.atan2(b[1]-a[1], b[0]-a[0])
    for delta in (-.6, .6):
        q = (b[0]-19*math.cos(angle+delta), b[1]-19*math.sin(angle+delta))
        d.line((*b, *q), fill=color, width=width)


def icon(im, kind, x, y, color=BLUE):
    d = ImageDraw.Draw(im)
    if kind == 'target':
        for r in (40, 26, 10):
            d.ellipse((x-r, y-r, x+r, y+r), outline=color, width=4)
        d.line((x+13, y-13, x+47, y-47), fill=color, width=5)
    elif kind == 'sliders':
        for yy, offset in ((y-30, -16), (y, 19), (y+30, -4)):
            d.line((x-42, yy, x+42, yy), fill=color, width=4)
            d.ellipse((x+offset-7, yy-7, x+offset+7, yy+7), fill='#141d34', outline=color, width=3)
    elif kind == 'document':
        d.rounded_rectangle((x-31, y-42, x+31, y+42), radius=8, outline=color, width=4)
        for yy in (y-18, y, y+18):
            d.line((x-17, yy, x+17, yy), fill=color, width=3)
    elif kind == 'link':
        d.rounded_rectangle((x-43, y-18, x+9, y+17), radius=16, outline=color, width=4)
        d.rounded_rectangle((x-7, y-2, x+44, y+33), radius=16, outline=color, width=4)
    elif kind == 'folder':
        d.line((x-42, y+32, x-42, y-30, x-7, y-30, x+6, y-15, x+42, y-15, x+42, y+32, x-42, y+32), fill=color, width=4, joint='curve')
    elif kind == 'state':
        for yy, rr in ((y-28, 9), (y, 9), (y+28, 9)):
            d.ellipse((x-40-rr, yy-rr, x-40+rr, yy+rr), outline=color, width=3)
            d.line((x-14, yy, x+43, yy), fill=color, width=4)


def open_scene(t):
    im = scene_base('真实上手', t)
    entry = ease(t / .85)
    put(im, 'Gemini', (120, 224 + 28*(1-entry)), size=118, bold=True, opacity=entry)
    put(im, '个人 AI 助理', (120, 365 + 28*(1-entry)), size=105, bold=True, opacity=entry)
    put(im, '从提出需求，到核对结果', (125, 517), size=52, fill=MUTED, opacity=ease((t-.3)/.8))
    d = ImageDraw.Draw(im)
    cx, cy = 1520, 405
    # An abstract constellation, deliberately unrelated to a brand mark.
    for j, r in enumerate((102, 148, 198)):
        d.ellipse((cx-r,cy-r*.62,cx+r,cy+r*.62), outline=('#635b9d' if j==0 else '#333b62'), width=2)
        ang=t*.22+j*2.3
        px,py=cx+r*math.cos(ang),cy+r*.62*math.sin(ang)
        d.ellipse((px-8,py-8,px+8,py+8), fill=PURPLE if j%2 else BLUE)
    d.rounded_rectangle((1482,367,1558,443), radius=20, fill='#25294e', outline=PURPLE, width=3)
    d.ellipse((1507,392,1533,418), fill=BLUE)
    names = ('公开资料', '执行', '核对')
    for i, title in enumerate(names):
        p = ease((t-.4-i*.22)/.8)
        x=120+i*590
        y=684+24*(1-p)+6*math.sin(t*1.15+i*.8)
        layer=Image.new('RGBA',(500,200))
        panel(layer,(0,0,498,198),accent=(int(max(0,t-1.2)/1.4)%3==i))
        put(layer,f'0{i+1}',(30,27),size=48,fill=PURPLE)
        put(layer,title,(30,97),size=62,bold=True)
        if p<1: layer.putalpha(layer.getchannel('A').point(lambda a: round(a*p)))
        im.alpha_composite(layer,(x,round(y)))
        if i<2:
            arrow(im,(x+520,790),(x+563,790),color='#716ca9')
    return im


def workflow_scene(t):
    im=scene_base('任务拆解',t)
    p=ease(t/.8)
    put(im,'把需求说清楚',(120,239+24*(1-p)),size=108,bold=True,opacity=p)
    put(im,'先定义任务，再交给助理执行',(124,389),size=52,fill=MUTED,opacity=ease((t-.3)/.7))
    titles=('目标','约束','输出')
    lines=(('研究什么','用来做什么'),('信息来自哪里','哪些动作不执行'),('需要什么格式','怎样检查结果'))
    for i in range(3):
        p=ease((t-.6-i*.28)/.9)
        x=120+i*590
        y=514+35*(1-p)
        layer=Image.new('RGBA',(500,385))
        panel(layer,(0,0,498,383),accent=(int(max(0,t-1.8)/1.45)%3==i))
        icon(layer,('target','sliders','document')[i],69,72,PURPLE if i==0 else BLUE)
        put(layer,titles[i],(34,142),size=76,bold=True)
        for j,line in enumerate(lines[i]): put(layer,line,(34,246+j*66),size=48,fill=MUTED)
        layer.putalpha(layer.getchannel('A').point(lambda a:round(a*p)))
        im.alpha_composite(layer,(x,round(y)))
    return im


def schedule_scene(t):
    im=scene_base('后续计划',t)
    p=ease(t/.8)
    put(im,'一次执行',(120,242+20*(1-p)),size=100,bold=True,opacity=p)
    arrow(im,(635,299),(791,299),color=PURPLE,width=5)
    put(im,'重复计划',(843,242+20*(1-p)),size=100,bold=True,opacity=p)
    # Explicit status remains fully visible throughout, never a success claim.
    d=ImageDraw.Draw(im)
    d.rounded_rectangle((120,397,972,497),radius=24,fill='#272342',outline='#736799',width=2)
    put(im,'排程草稿 · 未启用',(151,418),size=60,fill='#ded4ff',bold=True)
    panel(im,(120,552,1100,887))
    put(im,'频率  ·  每天',(157,594),size=52)
    put(im,'来源  ·  公开产品页面',(157,684),size=52,fill=MUTED)
    put(im,'输出  ·  变化与来源链接',(157,774),size=52,fill=MUTED)
    cx,cy,r=1497,698,166
    d.ellipse((cx-r,cy-r,cx+r,cy+r),fill='#131b31',outline='#595781',width=4)
    for i in range(12):
        a=i*math.tau/12-math.pi/2
        d.line((cx+(r-16)*math.cos(a),cy+(r-16)*math.sin(a),cx+(r-32)*math.cos(a),cy+(r-32)*math.sin(a)),fill='#8085ad',width=4)
    a=-math.pi/2+t*.4
    d.line((cx,cy,cx+105*math.cos(a),cy+105*math.sin(a)),fill=PURPLE,width=8)
    d.line((cx,cy,cx-58,cy-47),fill=BLUE,width=9)
    d.ellipse((cx-9,cy-9,cx+9,cy+9),fill=WHITE)
    d.arc((cx-r-26,cy-r-26,cx+r+26,cy+r+26),start=-70+t*6,end=185+t*6,fill='#6662a2',width=4)
    center_text(im,'等待人工确认',cx,916,size=48,fill=MUTED)
    return im


def conclusion_scene(t):
    im=scene_base('结果核对',t)
    p=ease(t/.75)
    put(im,'能查到',(120,245+24*(1-p)),size=104,bold=True,opacity=p)
    put(im,'≠',(505,232),size=126,fill=PURPLE,bold=True,opacity=p)
    put(im,'已完成',(685,245+24*(1-p)),size=104,bold=True,opacity=p)
    put(im,'交付之前，再核对三件事',(124,398),size=52,fill=MUTED,opacity=ease((t-.3)/.7))
    labels=('检查来源','检查文件','检查状态')
    sub=('能否打开并核实','产物是否真实可用','实际做到哪一步')
    for i in range(3):
        x=120+i*590
        p=ease((t-.55-i*.25)/.85)
        layer=Image.new('RGBA',(500,363))
        panel(layer,(0,0,498,361),accent=(int(max(0,t-1.8)/1.4)%3==i))
        icon(layer,('link','folder','state')[i],78,80,PURPLE if i==0 else BLUE)
        put(layer,labels[i],(33,157),size=67,bold=True)
        put(layer,sub[i],(33,271),size=48,fill=MUTED)
        layer.putalpha(layer.getchannel('A').point(lambda a:round(a*p)))
        im.alpha_composite(layer,(x,round(540+30*(1-p))))
    return im


def microphone_scene(t):
    im=scene_base('研究对象',t)
    p=ease(t/.8)
    put(im,'同一用途，三种选择',(120,239+24*(1-p)),size=104,bold=True,opacity=p)
    put(im,'麦克风轮廓为抽象示意',(124,392),size=52,fill=MUTED,opacity=p)
    d=ImageDraw.Draw(im)
    for i in range(3):
        cx=370+i*590
        cy=651+9*math.sin(t*.85+i)
        col=PURPLE if i==1 else BLUE
        if i==0:
            d.rounded_rectangle((cx-47,cy-117,cx+47,cy+63),radius=46,outline=col,width=5)
            for j in range(5):d.line((cx-27,cy-84+j*17,cx+27,cy-84+j*17),fill='#727da9',width=3)
            d.arc((cx-76,cy-12,cx+76,cy+112),0,180,fill=col,width=5)
            d.line((cx,cy+112,cx,cy+160),fill=col,width=6)
            d.line((cx-67,cy+162,cx+67,cy+162),fill=col,width=5)
        elif i==1:
            d.rounded_rectangle((cx-73,cy-108,cx+73,cy+93),radius=34,outline=col,width=5)
            for j in range(5):d.line((cx-46,cy-78+j*21,cx+46,cy-78+j*21),fill='#8d82bb',width=3)
            d.ellipse((cx-10,cy+52,cx+10,cy+72),outline=col,width=3)
            d.line((cx,cy+96,cx,cy+160),fill=col,width=6)
            d.ellipse((cx-85,cy+147,cx+85,cy+174),outline=col,width=4)
        else:
            d.rounded_rectangle((cx-49,cy-130,cx+49,cy+62),radius=30,outline=col,width=5)
            for yy in range(-99,-6,15):
                for xx in range(-28,30,14):d.ellipse((cx+xx-2,cy+yy-2,cx+xx+2,cy+yy+2),fill='#7c8aaf')
            d.line((cx,cy+65,cx,cy+146),fill=col,width=6)
            for angle in (-.3,math.pi+.3,math.pi/2):
                d.line((cx,cy+146,cx+88*math.cos(angle),cy+146+38*math.sin(angle)),fill=col,width=4)
        # Animated amplitude, with no claim to measured audio.
        for j in range(13):
            x=cx-130+j*21
            amp=7+18*(.5+.5*math.sin(t*3.1+j*.8+i))
            d.line((x,928-amp,x,928+amp),fill=col,width=5)
    return im


SCENES={'01_open':open_scene,'02_workflow':workflow_scene,'03_schedule':schedule_scene,
        '04_conclusion':conclusion_scene,'05_microphone_concept':microphone_scene}


def render(name):
    output=ROOT/f'{name}.mp4'
    cmd=[FFMPEG,'-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24',
         '-s:v',f'{W}x{H}','-r',str(FPS),'-i','pipe:0','-an','-c:v','libx264','-preset','fast',
         '-crf','18','-pix_fmt','yuv420p','-r',str(FPS),'-movflags','+faststart',str(output)]
    started=time.monotonic()
    with (ROOT/f'{name}.ffmpeg.log').open('wb') as log:
        proc=subprocess.Popen(cmd,stdin=subprocess.PIPE,stderr=log)
        try:
            for frame in range(SECONDS*FPS):
                im=SCENES[name](frame/FPS).convert('RGB')
                proc.stdin.write(im.tobytes())
        finally:
            proc.stdin.close()
        code=proc.wait()
    if code:raise RuntimeError(f'{name}: ffmpeg exit={code}; see log')
    print(f'{name}: rendered in {time.monotonic()-started:.1f}s',flush=True)
    return {'clip':name,'command':cmd,'exit_code':code,'file':str(output)}


def verify(name):
    output=ROOT/f'{name}.mp4'
    cmd=[FFPROBE,'-v','error','-show_streams','-show_format','-of','json',str(output)]
    p=subprocess.run(cmd,capture_output=True,text=True,check=True)
    data=json.loads(p.stdout)
    (ROOT/f'{name}.ffprobe.json').write_text(json.dumps(data,ensure_ascii=False,indent=2))
    vs=[s for s in data['streams'] if s['codec_type']=='video']
    assert len(vs)==1 and len(data['streams'])==1, f'{name}: expected one video, no audio'
    v=vs[0]
    assert (v['width'],v['height'],v['codec_name'],v['pix_fmt'],v['r_frame_rate'])==(W,H,'h264','yuv420p','30/1')
    assert v['avg_frame_rate']=='30/1'
    assert int(v['nb_frames'])==SECONDS*FPS
    assert abs(float(data['format']['duration'])-SECONDS)<.001
    # Decode the complete clip, then take start/middle/end from the actual MP4.
    dc=[FFMPEG,'-v','error','-i',str(output),'-f','null','-']
    subprocess.run(dc,check=True)
    for label,at in [('start',.0),('middle',3.5),('end',6.8)]:
        pc=[FFMPEG,'-hide_banner','-loglevel','error','-y','-ss',str(at),'-i',str(output),'-frames:v','1',str(PREVIEWS/f'{name}_{label}.png')]
        subprocess.run(pc,check=True)
    digest=hashlib.sha256(output.read_bytes()).hexdigest()
    return {'clip':name,'duration':float(data['format']['duration']),'width':W,'height':H,
            'fps':'30/1','codec':'h264','pixel_format':'yuv420p','audio_streams':0,
            'frames':int(v['nb_frames']),'probe_exit':0,'full_decode_exit':0,'sha256':digest,
            'ffprobe_command':cmd,'full_decode_command':dc}


def contact_sheet(names):
    thumb_w,thumb_h=640,360
    sheet=Image.new('RGB',(thumb_w*3,thumb_h*len(names)),BG)
    for row,name in enumerate(names):
        for col,label in enumerate(('start','middle','end')):
            p=PREVIEWS/f'{name}_{label}.png'
            if p.exists():
                im=Image.open(p).convert('RGB').resize((thumb_w,thumb_h),Image.Resampling.LANCZOS)
                sheet.paste(im,(col*thumb_w,row*thumb_h))
    sheet.save(PREVIEWS/'contact_sheet.png')


def main():
    global BASE
    parser=argparse.ArgumentParser()
    parser.add_argument('--clip',choices=SCENES)
    parser.add_argument('--preview-only',action='store_true')
    parser.add_argument('--verify-only',action='store_true')
    args=parser.parse_args()
    ASSETS.mkdir(exist_ok=True)
    PREVIEWS.mkdir(exist_ok=True)
    BASE=background()
    names=[args.clip] if args.clip else list(SCENES)
    if args.preview_only:
        for name in names:
            SCENES[name](3.5).convert('RGB').save(PREVIEWS/f'{name}_design.png')
        return
    commands=[]
    results=[]
    for name in names:
        if not args.verify_only:commands.append(render(name))
        results.append(verify(name))
        print(f'{name}: probe and full decode passed',flush=True)
    if commands:
        (ROOT/'render_commands.json').write_text(json.dumps(commands,ensure_ascii=False,indent=2))
    (ROOT/'verification.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
    contact_sheet(names)
    print(json.dumps(results,ensure_ascii=False,indent=2),flush=True)


if __name__=='__main__':main()
