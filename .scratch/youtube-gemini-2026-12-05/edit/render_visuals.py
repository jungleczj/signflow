#!/usr/bin/env python3
"""Render original chapter visuals from real recordings, without UI automation.

Ownership: this script, clips/, overlays/, visual-verification.json only.
Run using the existing Pillow environment; no installation or network calls.
"""
from __future__ import annotations
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, asdict
import hashlib
import json
import math
from pathlib import Path
import subprocess
import time

from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parents[1]
EDIT=ROOT/'edit'
CLIPS=EDIT/'clips'
OVER=EDIT/'overlays'
FF='/opt/homebrew/bin/ffmpeg'
PROBE='/opt/homebrew/bin/ffprobe'
FONT='/System/Library/AssetsV2/com_apple_MobileAsset_Font8/86ba2c91f017a3749571a82f2c6d890ac7ffb2fb.asset/AssetData/PingFang.ttc'
FPS=30
WIDTH,HEIGHT=1920,1080
BG='#090f20'
SOURCE1=ROOT/'raw/01_research-take.mov'
SOURCE2=ROOT/'raw/02_results-and-sources.mov'
SOURCE3=ROOT/'raw/03_schedule-and-intro.mov'
TITLES=['这次真的交办一个任务','先找到任务入口','把需求说清楚','观察真实执行过程','文件生成后先验货','打开来源核对一项','留意版本差异','把重复工作写成计划','排程的使用边界','这次实测的结论']
COMMANDS=[]


def text(im,value,xy,size=42,fill='#f3f3ff',bold=False):
    f=ImageFont.truetype(FONT,size,index=11 if bold else 3)
    b=f.getbbox(value)
    ImageDraw.Draw(im).text((xy[0]-b[0],xy[1]-b[1]),value,font=f,fill=fill)


def fact_card(name,title,lines,source_lines=()):
    im=Image.open(ROOT/'broll/assets/original_background.png').convert('RGB')
    d=ImageDraw.Draw(im)
    d.rounded_rectangle((100,215,1820,875),radius=35,fill='#141d34',outline='#53547e',width=3)
    text(im,'资料核对' if name=='version' else '使用边界',(140,250),48,'#b7a8ff')
    text(im,title,(140,345),78,bold=True)
    for i,line in enumerate(lines):text(im,line,(140,477+i*98),58,'#c4cce1')
    for i,line in enumerate(source_lines):text(im,line,(140,750+i*53),38,'#aeb8d5')
    out=OVER/f'card-{name}.png'
    im.save(out)
    return out


def prepare_cards():
    return {
      'version':fact_card('version','同一型号，也要确认版本',
           ['官网页面与旧说明书存在版本差异','购买前确认具体版本与库存'],
           ['Samson Q2U 官方产品页 / 官方说明书',
            'samsontech.com/products/microphones/usb-microphones/q2u/']),
      'limits':fact_card('limits','使用条件，以账号为准',
           ['免费功能有地区与账号限制','时间窗口与频率取决于方案','本片未验证长期自动运行']),
    }


@dataclass
class Shot:
    chapter:str
    index:int
    kind:str
    source:str
    source_in:float
    source_out:float
    frames:int
    crop:str=''
    note:str=''
    status:str=''
    @property
    def duration(self):return self.frames/FPS
    @property
    def speed(self):return (self.source_out-self.source_in)/self.duration if self.kind!='card' else 1.0
    @property
    def key(self):return f'{self.chapter}_{self.index:02}'


def real(src,start,end,weight,crop='',note='',status=''):
    return dict(kind='recording',source=str(src),source_in=start,source_out=end,
                weight=weight,crop=crop,note=note,status=status)


def concept(name,weight=7):
    return dict(kind='concept',source=str(ROOT/f'broll/{name}.mp4'),source_in=0,source_out=7,
                fixed=weight,crop='',note='原创概念动画；非实录',status='')


def card(name,duration):
    return dict(kind='card',source=str(OVER/f'card-{name}.png'),source_in=0,source_out=duration,
                fixed=duration,crop='',note='静态资料说明卡；非实录与产品UI',status='资料核对' if name=='version' else '使用边界')


HOME='1800:810:500:350'
PROMPT='1800:810:500:470'
PROGRESS='1800:810:540:60'
TABLE_FULL='2820:1326:0:260'
TABLE_CLOSE='2380:1070:0:400'
EXPORT='1700:765:1120:260'
PRODUCT='2820:880:0:260'
SPECS='1560:860:1200:390'
SCHEDULE='1660:746:570:50'


def layout(cid,d):
    # No repeated key clicks within a chapter. Recaps elsewhere are labeled.
    if cid=='01':return [concept('01_open'),
        real(SOURCE1,55,64,.30,PROGRESS,'开场快剪：真实研究过程','片段回看'),
        real(SOURCE2,28,39,.43,TABLE_FULL,'开场快剪：真实表格预览','片段回看'),
        real(SOURCE2,145,154,.27,SPECS,'开场快剪：真实来源规格','RØDE 官方规格 · 局部放大')]
    if cid=='02':return [
        real(SOURCE3,58,74,.43,HOME,'首页与对话模式'),
        real(SOURCE3,74,89,.57,HOME,'实际切换到任务模式')]
    if cid=='03':return [concept('02_workflow'),
        real(SOURCE1,24,30,.52,PROMPT,'完整需求与真实提交'),
        real(SOURCE1,36,42,.48,PROGRESS,'提交后的原始需求气泡')]
    if cid=='04':return [
        real(SOURCE1,36,74,.37,PROGRESS,'搜索与官方资料提取','等待已加速'),
        real(SOURCE1,74,109,.34,PROGRESS,'价格及表格生成过程','等待已加速'),
        real(SOURCE1,109,139,.29,PROGRESS,'预览与排版检查','等待已加速')]
    if cid=='05':return [
        real(SOURCE2,27,48,.40,TABLE_FULL,'实际展开的表格预览'),
        real(SOURCE2,48,83,.33,TABLE_CLOSE,'维度与价格字段局部放大','表格预览 · 局部放大'),
        real(SOURCE2,83,94,.27,EXPORT,'真实导出菜单与下载动作','导出 / 下载 · 局部放大')]
    if cid=='06':return [
        real(SOURCE2,115,138,.35,PRODUCT,'RØDE产品页归属，底部裁除cookie弹窗','RØDE 官方产品页'),
        real(SOURCE2,139,153,.35,SPECS,'USB-C等官网规格','RØDE 官方规格 · 局部放大'),
        real(SOURCE2,153,166,.30,SPECS,'规格原文停留核对','RØDE 官方规格 · 局部放大')]
    if cid=='07':return [concept('05_microphone_concept'),card('version',min(14,max(8,d*.4))),
        real(SOURCE2,48,60,1,TABLE_CLOSE,'已核实xlsx预览回看；排除167–180的生成产品图','录屏回放 · 资料研究非音质测试')]
    if cid=='08':return [
        real(SOURCE3,18,36,.5,SCHEDULE,'完整产品名的真实计划草稿','排程草稿 · 未发送 / 未启用'),
        real(SOURCE3,36,54,.5,SCHEDULE,'草稿停留与边界说明','排程草稿 · 未发送 / 未启用')]
    if cid=='09':return [concept('03_schedule'),card('limits',min(17,max(8,d*.48))),
        real(SOURCE3,37,53,1,SCHEDULE,'回看未发送的草稿，不宣称运行','排程草稿 · 未发送 / 未启用')]
    if cid=='10':return [concept('04_conclusion'),
        real(SOURCE2,40,49,.34,TABLE_FULL,'真实结果一：可下载表格','回看 ①  已生成可下载表格'),
        real(SOURCE2,145,155,.33,SPECS,'真实结果二：部分规格来源核对','回看 ②  已核对部分官网规格'),
        real(SOURCE3,40,52,.33,SCHEDULE,'真实结果三：排程仅草稿','回看 ③  排程草稿 · 未启用')]
    raise ValueError(cid)


def build_edl(timing):
    chapters=[]
    allshots=[]
    for chapter in timing['chapters']:
        cid=chapter['id']
        # Cumulative rounding avoids drift across independently rendered chapters.
        first=round((chapter['start']-1)*FPS)
        last=round((chapter['end']-1)*FPS)
        total_frames=last-first
        specs=layout(cid,chapter['duration'])
        fixed=sum(round(s.get('fixed',0)*FPS) for s in specs)
        remaining=total_frames-fixed
        assert remaining>=FPS*2,f'Chapter {cid} too short for planned content'
        weights=sum(s.get('weight',0) for s in specs)
        weights_done=0
        allocated=0
        shots=[]
        for index,s in enumerate(specs,1):
            if 'fixed' in s:
                nf=round(s['fixed']*FPS)
            else:
                weights_done+=s['weight']
                cumulative=round(remaining*weights_done/weights)
                nf=cumulative-allocated
                allocated=cumulative
            shot=Shot(cid,index,s['kind'],s['source'],s['source_in'],s['source_out'],nf,s['crop'],s['note'],s['status'])
            if shot.kind=='recording' and Path(shot.source)==SOURCE2:
                # All uses of this recording must mechanically remove Chrome chrome.
                assert shot.crop and int(shot.crop.split(':')[3])>=260,'Chrome top/bookmarks must be cropped'
            shots.append(shot)
        assert sum(s.frames for s in shots)==total_frames
        chapters.append({**chapter,'render_duration':total_frames/FPS,'render_frames':total_frames,
                         'duration_error':total_frames/FPS-chapter['duration'],
                         'output':str(CLIPS/f'{cid}.mp4'),
                         'shots':[{**asdict(s),'duration':s.duration,'playback_speed':s.speed} for s in shots]})
        allshots.extend(shots)
    concept_frames=sum(s.frames for s in allshots if s.kind!='recording')
    total_frames=sum(s.frames for s in allshots)
    ratio=concept_frames/total_frames
    assert ratio<.35,f'Concept/card share {ratio:.1%} exceeds 35%'
    result={'fps':FPS,'width':WIDTH,'height':HEIGHT,'narration_duration':timing['duration'],
            'render_duration':total_frames/FPS,'concept_and_card_share':ratio,
            'recording_share':1-ratio,'subtitle_safe_zone':[0,940,1920,1080],
            'method':'Continuous source video cuts; PTS retiming; static cards labeled; no screenshot substitutes for recordings',
            'review_notes':['Chrome recording always crops y>=260.','RØDE product shot retains logo/model; specs are a labeled crop.',
                'Source prompt uses 24–30 seconds only; partial entry at 7–23 is excluded.',
                'Source record repetition only in explicitly labeled intro/recap or replay.',
                'Cards are original explanatory graphics, not product UI.',
                '30 fps quantization follows cumulative chapter edges; narration start/end pads added by main editor.'],
            'chapters':chapters}
    return result,allshots


def make_overlay(shot,title):
    im=Image.new('RGBA',(WIDTH,HEIGHT))
    d=ImageDraw.Draw(im)
    d.rectangle((0,0,WIDTH,79),fill=(9,15,32,255))
    d.rectangle((0,940,WIDTH,HEIGHT),fill=(9,15,32,255))
    text(im,f'{shot.chapter}  {title}',(48,20),40,bold=True)
    stamp='实操录屏 · 2026-12-06' if shot.kind=='recording' else ('资料核对 · 说明卡' if shot.kind=='card' else '概念示意')
    text(im,stamp,(1350 if shot.kind=='recording' else 1480,25),32,'#c4cce5')
    labels=[]
    if shot.status:labels.append(shot.status)
    if shot.kind=='recording':
        if shot.speed<.96:labels.append('录屏回放 · 慢放')
        elif shot.speed>1.04:
            speed_label=f'{shot.speed:.1f}×'
            if shot.status=='等待已加速':labels[-1]+=' · '+speed_label
            else:labels.append('录屏已加速 · '+speed_label)
    for i,label in enumerate(labels):
        f=ImageFont.truetype(FONT,34,index=3)
        b=f.getbbox(label)
        width=b[2]-b[0]+34
        x=WIDTH-width-28
        y=95+i*54
        d.rounded_rectangle((x,y,x+width,y+46),radius=12,fill=(17,25,46,240),outline=(100,100,147,230),width=2)
        text(im,label,(x+17,y+6),34,'#e1dcff')
    out=OVER/f'{shot.key}-overlay.png'
    im.save(out)
    return out


def run(cmd,log):
    COMMANDS.append({'command':cmd,'log':str(log)})
    with log.open('w') as out:
        p=subprocess.run(cmd,stdout=out,stderr=subprocess.STDOUT)
    if p.returncode:raise RuntimeError(f'ffmpeg exit {p.returncode}; {log}')


def render_shot(shot,title,resume=False):
    out=CLIPS/f'{shot.key}.mp4'
    signature=hashlib.sha256(json.dumps({**asdict(shot),'title':title,'version':3},sort_keys=True).encode()).hexdigest()
    marker=OVER/f'{shot.key}-signature.txt'
    if resume and out.exists() and marker.exists() and marker.read_text()==signature:
        try:
            cached=probe(out)['streams'][0]
            valid=int(cached.get('nb_frames',0))==shot.frames and cached['r_frame_rate']=='30/1'
        except (ValueError,KeyError,subprocess.CalledProcessError):
            valid=False
        if valid:
            print(f'{shot.key}: cached',flush=True)
            return out
        print(f'{shot.key}: interrupted cache rejected; rendering exact frame count',flush=True)
    overlay=make_overlay(shot,title)
    cmd=[FF,'-hide_banner','-loglevel','error','-y','-threads','2']
    if shot.kind=='card':cmd+=['-loop','1','-framerate',str(FPS),'-i',shot.source]
    else:cmd+=['-ss',str(shot.source_in),'-t',str(shot.source_out-shot.source_in),'-i',shot.source]
    # Overlay's single decoded frame is repeated by framesync, avoiding PNG decode
    # on every output frame. Capture is 60fps/VFR; decimate before crop/scale.
    cmd+=['-i',str(overlay)]
    filters=['fps=30']
    if shot.crop:filters+=['crop='+shot.crop]
    if shot.kind=='recording':
        filters+=[f'setpts=(PTS-STARTPTS)/{shot.speed:.12f}','fps=30',
            'scale=1920:860:force_original_aspect_ratio=decrease:flags=lanczos',
            'pad=1920:860:(ow-iw)/2:(oh-ih)/2:color=0x090f20',
            'pad=1920:1080:0:80:color=0x090f20']
    else:
        filters+=['setpts=PTS-STARTPTS','fps=30','scale=1920:1080:flags=lanczos']
    # A sub-frame tail pad covers capture/VFR rounding only; no long freeze fillers.
    filters+=['setsar=1','tpad=stop_mode=clone:stop_duration=0.1']
    graph='[0:v]'+','.join(filters)+'[base];[base][1:v]overlay=0:0:format=yuv420:eof_action=repeat:shortest=0,format=yuv420p[v]'
    cmd+=['-filter_complex_threads','2','-filter_complex',graph,'-map','[v]','-an',
          '-frames:v',str(shot.frames),'-r','30','-c:v','libx264','-preset','ultrafast','-crf','20',
          '-threads','2','-pix_fmt','yuv420p','-movflags','+faststart',str(out)]
    started=time.monotonic()
    run(cmd,CLIPS/f'{shot.key}.log')
    marker.write_text(signature)
    print(f'{shot.key}: {shot.duration:.3f}s rendered in {time.monotonic()-started:.1f}s',flush=True)
    return out


def probe(path):
    cmd=[PROBE,'-v','error','-show_streams','-show_format','-of','json',str(path)]
    r=subprocess.run(cmd,capture_output=True,text=True,check=True)
    return json.loads(r.stdout)


def chapter_concat(cid,shots,frames):
    listing=OVER/f'{cid}-concat.txt'
    # All paths are script-controlled inside this directory; no shell interpolation.
    listing.write_text(''.join(f"file '{CLIPS / (s.key+'.mp4')}'\n" for s in shots))
    out=CLIPS/f'{cid}.mp4'
    # Each file gets its own decoder. A concat demuxer reuses codec extradata
    # and can drop pictures when legacy High/B-frame and new Baseline clips
    # are mixed. The concat filter combines decoded frames instead.
    cmd=[FF,'-hide_banner','-loglevel','error','-y']
    for s in shots:cmd+=['-threads','1','-i',str(CLIPS/(s.key+'.mp4'))]
    graph=';'.join(f'[{i}:v]setpts=N/(30*TB),setsar=1[v{i}]' for i in range(len(shots)))
    graph+=';'+''.join(f'[v{i}]' for i in range(len(shots)))+f'concat=n={len(shots)}:v=1:a=0[v]'
    cmd+=['-filter_complex_threads','2','-filter_complex',graph,'-map','[v]','-an',
          '-frames:v',str(frames),'-r','30','-c:v','libx264','-preset','ultrafast','-crf','20','-threads','2']
    cmd+=['-movflags','+faststart',str(out)]
    run(cmd,CLIPS/f'{cid}-concat.log')
    data=probe(out)
    v=data['streams'][0]
    assert len(data['streams'])==1 and v['codec_type']=='video'
    assert v['codec_name']=='h264' and v['pix_fmt']=='yuv420p'
    assert (v['width'],v['height'])==(WIDTH,HEIGHT)
    assert v['r_frame_rate']=='30/1' and v['avg_frame_rate']=='30/1'
    assert int(v['nb_frames'])==frames,(cid,v['nb_frames'],frames)
    actual=float(data['format']['duration'])
    assert abs(actual-frames/FPS)<.002,(cid,actual,frames/FPS)
    dec=[FF,'-v','error','-threads','2','-i',str(out),'-f','null','-']
    run(dec,CLIPS/f'{cid}-decode.log')
    # One decoded frame from every constituent shot, plus whole-chapter first/last.
    cursor=0
    for s in shots:
        at=cursor+s.duration*.5
        image=OVER/f'{s.key}-decoded.png'
        cmd=[FF,'-v','error','-y','-ss',str(at),'-i',str(out),'-frames:v','1',str(image)]
        run(cmd,CLIPS/f'{s.key}-preview.log')
        cursor+=s.duration
    for key,at in [('start',0),('end',max(0,actual-.1))]:
        cmd=[FF,'-v','error','-y','-ss',str(at),'-i',str(out),'-frames:v','1',str(OVER/f'{cid}-{key}.png')]
        run(cmd,CLIPS/f'{cid}-{key}-preview.log')
    return {'id':cid,'file':str(out),'duration':actual,'frames':int(v['nb_frames']),
            'fps':'30/1','width':WIDTH,'height':HEIGHT,'codec':'h264','pixel_format':'yuv420p',
            'audio_streams':0,'ffprobe_exit':0,'full_decode_exit':0,'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),
            'target_duration':sum(s.duration for s in shots),'shot_previews':[str(OVER/f'{s.key}-decoded.png') for s in shots]}


def sheets(chapter_ids):
    for cid in chapter_ids:
        files=sorted(OVER.glob(f'{cid}_*-decoded.png'))
        if not files:continue
        sheet=Image.new('RGB',(960,270*math.ceil(len(files)/2)),BG)
        for i,p in enumerate(files):
            im=Image.open(p).convert('RGB').resize((480,270),Image.Resampling.LANCZOS)
            sheet.paste(im,((i%2)*480,(i//2)*270))
        sheet.save(OVER/f'{cid}-contact.png')


def smoke():
    # Short actual clips to inspect cropping/overlays before the narration is ready.
    examples=[Shot('02',99,'recording',str(SOURCE3),78,79,30,HOME,'入口样本'),
              Shot('05',99,'recording',str(SOURCE2),89,90,30,EXPORT,'下载样本','导出 / 下载 · 局部放大'),
              Shot('06',99,'recording',str(SOURCE2),145,146,30,SPECS,'规格样本','RØDE 官方规格 · 局部放大'),
              Shot('08',99,'recording',str(SOURCE3),35,36,30,SCHEDULE,'草稿样本','排程草稿 · 未发送 / 未启用')]
    for s in examples:
        out=render_shot(s,TITLES[int(s.chapter)-1])
        cmd=[FF,'-v','error','-y','-ss','0.5','-i',str(out),'-frames:v','1',str(OVER/f'smoke-{s.chapter}.png')]
        run(cmd,CLIPS/f'smoke-{s.chapter}.log')
    (OVER/'smoke-commands.json').write_text(json.dumps(COMMANDS,ensure_ascii=False,indent=2))


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--chapters',nargs='+',default=None)
    parser.add_argument('--jobs',type=int,default=2)
    parser.add_argument('--resume',action='store_true')
    parser.add_argument('--plan-only',action='store_true')
    parser.add_argument('--smoke',action='store_true')
    args=parser.parse_args()
    CLIPS.mkdir(exist_ok=True);OVER.mkdir(exist_ok=True)
    prepare_cards()
    if args.smoke:
        smoke();return
    timing_path=EDIT/'narration-timing.json'
    if not timing_path.exists():
        print('Prepared fact cards. narration-timing.json is not ready; no chapter videos rendered.',flush=True)
        return
    timing=json.loads(timing_path.read_text())
    edl,shots=build_edl(timing)
    (OVER/'visual-edl.json').write_text(json.dumps(edl,ensure_ascii=False,indent=2))
    if args.plan_only:
        print(f"EDL ready; concept/card share={edl['concept_and_card_share']:.1%}");return
    wanted=set(args.chapters or [c['id'] for c in edl['chapters']])
    selected=[s for s in shots if s.chapter in wanted]
    print(f"Rendering chapters {sorted(wanted)}; concept/card share={edl['concept_and_card_share']:.1%}",flush=True)
    verification=[]
    for c in edl['chapters']:
        if c['id'] not in wanted:continue
        chapter_shots=[s for s in shots if s.chapter==c['id']]
        # Deliver each finished chapter immediately instead of waiting for all ten.
        with ThreadPoolExecutor(max_workers=max(1,min(2,args.jobs))) as pool:
            futures=[pool.submit(render_shot,s,TITLES[int(s.chapter)-1],args.resume) for s in chapter_shots]
            for f in as_completed(futures):f.result()
        result=chapter_concat(c['id'],chapter_shots,c['render_frames'])
        result['narration_target_duration']=c['duration']
        result['duration_error']=c['duration_error']
        verification.append(result)
        print(f"Chapter {c['id']}: verified {result['duration']:.3f}s",flush=True)
        # Persist delivery evidence incrementally so the mux can start reviewing.
        incremental_path=EDIT/'visual-verification.json'
        old={}
        if incremental_path.exists():
            old={v['id']:v for v in json.loads(incremental_path.read_text()).get('chapters',[])}
        old.update({v['id']:v for v in verification})
        incremental_path.write_text(json.dumps({'edl':str(OVER/'visual-edl.json'),
             'concept_and_card_share':edl['concept_and_card_share'],
             'recording_share':edl['recording_share'],'chapters':[old[k] for k in sorted(old)],
             'status':'IN_PROGRESS; listed chapters fully probed and decoded'},ensure_ascii=False,indent=2))
        sheets([c['id']])
    sheets(wanted)
    report_path=EDIT/'visual-verification.json'
    existing={}
    if report_path.exists():
        existing={c['id']:c for c in json.loads(report_path.read_text()).get('chapters',[])}
    existing.update({c['id']:c for c in verification})
    report={'edl':str(OVER/'visual-edl.json'),'concept_and_card_share':edl['concept_and_card_share'],
            'recording_share':edl['recording_share'],'chapters':[existing[k] for k in sorted(existing)],
            'validation':'ffprobe exact frame counts / codec / size / fps / no audio; entire chapter decode; sampled PNGs',
            'source_crop_rule':'Every raw/02 shot has crop y>=260; no Chrome bars/bookmarks in final chapter frames',
            'status':'RENDERED_AND_DECODED; visual sample inspection separately recorded by editor',
            'narration_timing_sha256':hashlib.sha256(timing_path.read_bytes()).hexdigest()}
    report_path.write_text(json.dumps(report,ensure_ascii=False,indent=2))
    commands_path=OVER/'render-commands.json'
    previous=[]
    if commands_path.exists():previous=json.loads(commands_path.read_text())
    commands_path.write_text(json.dumps(previous+COMMANDS,ensure_ascii=False,indent=2))
    print('Done:',report_path,flush=True)


if __name__=='__main__':main()
