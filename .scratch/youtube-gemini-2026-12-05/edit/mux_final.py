from pathlib import Path
import json,subprocess,shutil,os

ROOT=Path(__file__).resolve().parents[1]
EDIT=ROOT/'edit'; OUT=ROOT/'deliverables'; CLIPS=EDIT/'clips'
FONTDIR=Path('/System/Library/AssetsV2/com_apple_MobileAsset_Font8/86ba2c91f017a3749571a82f2c6d890ac7ffb2fb.asset/AssetData')

def run(args,log):
    with open(EDIT/log,'w') as f:
        p=subprocess.run(args,stdout=f,stderr=subprocess.STDOUT,env=ENV)
    if p.returncode:raise RuntimeError(f'{log}: exit {p.returncode}')

def astime(t):
    cs=round(t*100);return f'{cs//360000}:{cs//6000%60:02}:{cs//100%60:02}.{cs%100:02}'

def main():
    timing=json.loads((EDIT/'narration-timing.json').read_text())
    assert all((CLIPS/f'{i:02}.mp4').exists() for i in range(1,11))
    commands=[]
    for name,source in [('head','01_open'),('tail','04_conclusion')]:
        args=['ffmpeg','-v','error','-y','-i',str(ROOT/'broll'/f'{source}.mp4'),'-t','1','-an','-r','30','-c:v','libx264','-preset','ultrafast','-crf','19','-threads','2','-pix_fmt','yuv420p',str(CLIPS/f'{name}.mp4')]
        commands.append(args);run(args,f'{name}-render.log')
    sources=[CLIPS/'head.mp4']+[CLIPS/f'{i:02}.mp4' for i in range(1,11)]+[CLIPS/'tail.mp4']
    concat=EDIT/'concat.txt'
    concat.write_text('\n'.join("file '"+str(f)+"'" for f in sources)+'\n')
    srt=(OUT/'subtitles.zh-CN.srt').read_text()
    blocks=srt.strip().split('\n\n')
    def t(s):
        a,b,c=s.replace(',','.').split(':');return int(a)*3600+int(b)*60+float(c)
    header='''[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,PingFang SC,44,&H00FFFFFF,&H000000FF,&H00202020,&H80000000,0,0,0,0,100,100,0,0,1,2.5,0,2,140,140,35,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
'''
    events=[]
    for block in blocks:
        lines=block.splitlines();st,en=lines[1].split(' --> ')
        text='\\N'.join(lines[2:]).replace('{','(').replace('}',')')
        events.append(f'Dialogue: 0,{astime(t(st))},{astime(t(en))},Default,,0,0,0,,{text}')
    ass=OUT/'subtitles.zh-CN.ass';ass.write_text(header+'\n'.join(events)+'\n')
    args=['ffmpeg','-hide_banner','-y','-filter_threads','2','-f','concat','-safe','0','-i',str(concat),'-i',str(OUT/'narration.wav'),'-i',str(OUT/'subtitles.zh-CN.srt'),
          '-map','0:v:0','-map','1:a:0','-map','2:0',
          '-vf',f"tpad=stop_mode=clone:stop_duration=0.1,ass=filename='{ass}':fontsdir='{FONTDIR}'",
          '-af','loudnorm=I=-16:TP=-1.5:LRA=11','-t',str(timing['duration']),
          '-c:v','libx264','-preset','ultrafast','-crf','19','-threads','3','-pix_fmt','yuv420p','-r','30',
          '-c:a','aac','-b:a','192k','-ac','2','-ar','48000','-c:s','mov_text','-disposition:s:0','0',
          '-metadata:s:s:0','language=zho','-metadata','title=Gemini 个人 AI 助理：真实操作教程',
          '-movflags','+faststart',str(OUT/'gemini-personal-agent-cn.mp4')]
    commands.append(args);(EDIT/'mux-commands.json').write_text(json.dumps(commands,ensure_ascii=False,indent=2))
    print('Rendering final MP4',flush=True)
    run(args,'final-render.log')
    shutil.copy2(ROOT/'broll'/'thumbnail.png',OUT/'thumbnail.png')
    chapter_text='\n章节\n'+'\n'.join(f'{int(c["start"])//60:02}:{int(c["start"])%60:02} {c["title"]}' for c in timing['chapters'])+'\n'
    desc=OUT/'youtube-description.txt';base=desc.read_text().split('\n章节\n')[0]
    desc.write_text(base+chapter_text)
    print('Final render complete',flush=True)

if __name__=='__main__':
    (EDIT/'font-cache').mkdir(exist_ok=True)
    config=EDIT/'fonts.conf'
    config.write_text(f'''<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>{FONTDIR}</dir><dir>/System/Library/Fonts</dir><dir>/System/Library/Fonts/Supplemental</dir><cachedir>{EDIT/'font-cache'}</cachedir></fontconfig>''')
    ENV={**os.environ,'FONTCONFIG_FILE':str(config)}
    main()
