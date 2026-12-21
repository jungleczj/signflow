from pathlib import Path
import json,re,subprocess,hashlib

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'deliverables'
FILE=OUT/'gemini-personal-agent-cn.mp4'

def run(args):
    p=subprocess.run(args,text=True,capture_output=True)
    if p.returncode:raise RuntimeError(p.stderr[-2000:])
    return p.stdout

def seconds(s):
    a,b,c=s.replace(',','.').split(':');return int(a)*3600+int(b)*60+float(c)

def main():
    data=json.loads(run(['ffprobe','-v','error','-show_format','-show_streams','-of','json',str(FILE)]))
    vs=next(s for s in data['streams'] if s['codec_type']=='video')
    aus=next(s for s in data['streams'] if s['codec_type']=='audio')
    assert (vs['width'],vs['height'])==(1920,1080)
    assert vs['r_frame_rate']=='30/1',vs['r_frame_rate']
    assert vs['codec_name']=='h264' and vs['pix_fmt']=='yuv420p'
    assert aus['codec_name']=='aac'
    duration=float(data['format']['duration'])
    assert 240<=duration<=360,duration
    text=(OUT/'subtitles.zh-CN.srt').read_text()
    blocks=text.strip().split('\n\n');last=0
    for block in blocks:
        lines=block.splitlines();start,end=lines[1].split(' --> ')
        st,en=seconds(start),seconds(end)
        assert en>st>=last-0.01,(start,end,last)
        assert en<=duration+0.03
        assert len(lines[2:])<=2
        assert max(map(len,lines[2:]))<=32,lines
        last=en
    for filename in ['narration.txt','youtube-description.txt']:
        t=(OUT/filename).read_text()
        assert '[待实录填入' not in t and 'TODO' not in t
    run(['ffmpeg','-v','error','-i',str(FILE),'-map','0:v:0','-map','0:a:0','-f','null','-'])
    sha=hashlib.sha256(FILE.read_bytes()).hexdigest()
    result={'file':str(FILE),'duration_seconds':duration,'bytes':FILE.stat().st_size,'sha256':sha,
            'width':vs['width'],'height':vs['height'],'fps':vs['r_frame_rate'],
            'video_codec':vs['codec_name'],'audio_codec':aus['codec_name'],
            'subtitle_count':len(blocks),'last_subtitle_end':last,
            'full_video_audio_decode_exit':0,'technical_checks':'PASS',
            'visual_review':'See visual-review.txt; technical checks do not replace pixel inspection.'}
    (OUT/'verification.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
    print(json.dumps(result,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
