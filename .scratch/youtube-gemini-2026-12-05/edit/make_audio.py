from pathlib import Path
import json, re, subprocess, wave, array

ROOT = Path(__file__).resolve().parents[1]
AUDIO = ROOT / 'audio'
OUT = ROOT / 'deliverables'
AUDIO.mkdir(exist_ok=True)
OUT.mkdir(exist_ok=True)

chapters = [
('01', '这次真的交办一个任务', '''让人工智能给建议很容易。今天，我们看看它能不能把事情往前做完。
我把三款入门麦克风交给 Gemini，让它查官网、做对比，再交回一份表格。
这次确实拿到了可以下载的文件。但拿到文件，还不算结束。
接下来，我们从任务入口开始，一起看它怎么执行，怎么核对，以及定时任务应该怎么写。'''),
('02', '先找到任务入口', '''打开 Gemini 首页，输入框下面有对话和任务两个选项。
点击任务，页面就切换到交办模式。这里展示的是拍摄账号当前真正能看到的界面。
免费任务功能有地区和账号条件，并不是全球所有人都能直接用。
入口找不到时，先检查官方支持范围、个人账号和历史记录设置，别把普通聊天当作任务模式。'''),
('03', '把需求说清楚', '''这次的目标很具体：研究三款用于桌面教程的麦克风。
我要求比较拾音类型、连接方式、耳机监听、静音控制和电脑兼容性。
每款都要附厂商来源，查不到就写未核实，价格还要标出查询日期。
最后再加上边界：只查公开网页，不读取私人应用，不购买，也不联系任何人。
这样的要求，才方便我们在最后逐项验收。'''),
('04', '观察真实执行过程', '''现在提交任务。画面里的等待过程做了加速，关键输入和结果保留下来。
这次界面先显示网页搜索，再提取官方手册规格，接着核对美元价格。
它还展示了生成表格、检查预览和调整排版的步骤。
这里看到的是这次任务的执行记录。并不是每个任务都会打开一个能观看的远程浏览器。
所以，讲解要跟着实际出现的界面走。'''),
('05', '文件生成后先验货', '''结果交回来了：一份中文对比表，还有可以展开的表格预览。
我们把它打开，先看标题、查询日期，再看比较维度和来源列是否齐全。
表格里有些价格写着未核实。保留未知，比填一个没有依据的数字更有用。
点击导出，再选下载，这次拿到了真正的电子表格文件。
文件可以交给后续工作使用，但里面的结论仍需要检查。'''),
('06', '打开来源核对一项', '''接下来，点开罗德麦克风对应的官网链接。
先确认品牌和型号，再在页面里找到输出接口这一项。
这里官网写的是 USB-C，旁边还能看到耳机输出、位深和采样率等规格。
我们只核对了这几个可见字段，不能因此宣布整张表所有内容都正确。
链接能打开，是检查的起点；把原文和表格逐项对上，才是核对。'''),
('07', '留意版本差异', '''这次还有一个值得注意的地方：产品页和旧说明书，也可能写得不一样。
例如山逊这款麦克风，当前官网标注一种接口，官网链接的说明书仍有旧接口描述。
遇到这种情况，应该再确认具体版本和库存，不能把不同资料混成一个确定答案。
同样，资料研究不能代替真实音质测试。本片不根据这张表直接推荐购买。'''),
('08', '把重复工作写成计划', '''一次研究做完了，下一步可以考虑重复检查。
我们打开左侧的已安排页面，在输入框写清产品名称、每天白天检查什么，以及输出要带来源和时间。
这里也明确写了，只用公开网页，不读取个人应用，不购买或联系商家。
注意，这次没有点击发送，也没有创建或启用排程。
你看到的是在真实页面里填写的计划草稿。'''),
('09', '排程的使用边界', '''定时任务并不等于随时实时监控。
按照官方说明，免费版和谷歌的 Plus 方案，可以把单个任务安排为每天最多运行一次，并选择大致时间窗口。
精确时间、更高频率和部分监控能力，需要更高订阅，实际执行也可能延迟。
本片没有验证长期自动运行，也不承诺所有任务在电脑关机后都能继续。
真正启用之前，还要看自己账号当前显示的计划和权限。'''),
('10', '这次实测的结论', '''回看这次操作，三个结果是清楚的。
第一，任务模式确实开始执行公开资料研究，并生成了可下载的表格。
第二，我们打开厂商页面，核对了一部分规格，同时保留了未核实和版本差异。
第三，排程只做到输入草稿，没有启用。
如果你也想上手，就先交给它一个范围明确、结果能检查的小任务。
把目标说清楚，观察过程，打开产物，再核对来源。'''),
]

def probe(p):
    r = subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','json',str(p)])
    return float(json.loads(r)['format']['duration'])

def stamp(t):
    ms = round(t*1000)
    return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}'

def split_captions(s):
    # Each utterance is at most two short subtitle lines. Punctuation stays audible.
    chunks=[]
    for sentence in re.split(r'(?<=[。！？])',s.replace('\n','')):
        if not sentence.strip(): continue
        if len(sentence)<=42:
            chunks.append(sentence)
        else:
            part=''
            for phrase in re.split(r'(?<=[，；：])',sentence):
                if len(part)+len(phrase)>42 and part:
                    chunks.append(part); part=''
                part+=phrase
            if part: chunks.append(part)
    return chunks

def main():
    utterances=[]; time=1.0; marks=[]; pieces=[]
    for cid,title,text in chapters:
        start=time
        for n,chunk in enumerate(split_captions(text)):
            stem=f'{cid}_{n:02}'
            txt=AUDIO/f'{stem}.txt'; aiff=AUDIO/f'{stem}.aiff'; wav=AUDIO/f'{stem}.wav'
            changed = not txt.exists() or txt.read_text() != chunk
            txt.write_text(chunk)
            if changed or not aiff.exists() or aiff.stat().st_size<5000:
                subprocess.run(['say','-v','Tingting','-r','175','-f',str(txt),'-o',str(aiff)],check=True)
            subprocess.run(['ffmpeg','-v','error','-y','-i',str(aiff),'-ar','48000','-ac','1','-c:a','pcm_s16le',str(wav)],check=True)
            duration=probe(wav)
            if duration<0.25: raise RuntimeError(f'Invalid speech {stem}')
            utterances.append({'id':stem,'text':chunk,'start':time,'end':time+duration,'duration':duration,'file':str(wav)})
            pieces.append((wav,0.20))
            time+=duration+0.20
        time+=0.65
        pieces[-1]=(pieces[-1][0],0.85)
        marks.append({'id':cid,'title':title,'start':start,'end':time,'duration':time-start})
        print(f'{cid} {title}: {time-start:.2f}s',flush=True)
    out=OUT/'narration.wav'
    with wave.open(str(out),'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(48000)
        w.writeframes(bytes(2*48000))
        for f,gap in pieces:
            with wave.open(str(f),'rb') as r: w.writeframes(r.readframes(r.getnframes()))
            w.writeframes(bytes(round(gap*48000)*2))
        w.writeframes(bytes(2*48000))
    def wrap(s):
        if len(s)<=28:return s
        # Prefer a natural break near the middle, keeping line lengths readable.
        mid=len(s)//2
        nearby=[i+1 for i,c in enumerate(s) if c in '，；：' and abs(i-mid)<9]
        p=min(nearby,key=lambda x:abs(x-mid)) if nearby else mid
        return s[:p]+'\n'+s[p:]
    (OUT/'subtitles.zh-CN.srt').write_text('\n\n'.join(f'{i}\n{stamp(u["start"])} --> {stamp(u["end"])}\n{wrap(u["text"])}' for i,u in enumerate(utterances,1))+'\n')
    (ROOT/'edit'/'narration-timing.json').write_text(json.dumps({'chapters':marks,'utterances':utterances,'duration':probe(out)},ensure_ascii=False,indent=2))
    (OUT/'narration.txt').write_text('\n\n'.join(title+'\n'+text for _,title,text in chapters)+'\n')
    print('TOTAL',probe(out),'utterances',len(utterances),flush=True)

if __name__=='__main__':main()
