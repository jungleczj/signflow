# 原创概念 B-roll

本目录只承担原创说明动效，不作为 Gemini 功能成功或真实实操的证据。全部画面由本地 Pillow 绘制并由 ffmpeg 编码；没有第三方参考视频画面、品牌 Logo、虚构产品 UI、产品照片、音乐或音轨。

## 交付合同

- 1920×1080、30 fps、每段 7 秒、H.264、yuv420p、无声 MP4。
- 深蓝黑底与淡紫蓝强调，中文文本字号至少 48 px。
- 所有帧右上角持续保留“概念示意”。排程段所有帧持续保留“排程草稿 · 未启用”。
- 动效是 `OUR DESIGN/我们的设计`，不陈述软件实际运行结果。
- 不安装依赖，不调用付费服务，不操作账号，不保存或启用排程。
- 文件所有权仅限本目录，其他代理负责实录与最终剪辑；无共享副作用。

## 素材

| 文件 | 时长 | 使用位置 |
| --- | --- | --- |
| `01_open.mp4` | 7 秒 | 开场：Gemini 个人 AI 助理、公开资料 → 执行 → 核对 |
| `02_workflow.mp4` | 7 秒 | 提示词讲解：目标 / 约束 / 输出 |
| `03_schedule.mp4` | 7 秒 | 定时任务说明：草稿未启用、等待人工确认 |
| `04_conclusion.mp4` | 7 秒 | 结论：能查到 ≠ 已完成，核对来源 / 文件 / 状态 |
| `05_microphone_concept.mp4` | 7 秒 | 可选：三种无品牌麦克风抽象轮廓与音波动画 |

所有运动均为原创程序生成，包括错峰淡入、轻浮动、轨道点、钟面、音波及卡片强调。不得将第五段标为三款真实产品或产品实拍。第一段出现“Gemini”仅为普通文字，不使用其 Logo。排程段的“每天”是说明性草稿，不表示已保存任何任务。

## 重渲染

使用本机已有 Pillow 12.1.0，不需要安装。系统 PingFang SC（regular index 3、semibold index 11）仅在本机读取，没有复制或分发字体文件。

```sh
cd /Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/youtube-gemini-2026-12-05/broll
/Users/chenzhijiang/.local/share/uv/tools/kimi-cli/bin/python render_broll.py
```

仅重渲染一段：

```sh
/Users/chenzhijiang/.local/share/uv/tools/kimi-cli/bin/python render_broll.py --clip 03_schedule
```

只输出设计 PNG：加 `--preview-only`；只核对已有 MP4：加 `--verify-only`。脚本默认顺序编码，避免同时与主智能体实录争抢大量 CPU。

底层编码命令模板（实际绝对路径和参数记于 `render_commands.json`）：

```sh
/opt/homebrew/bin/ffmpeg -hide_banner -loglevel error -y \
  -f rawvideo -pix_fmt rgb24 -s:v 1920x1080 -r 30 -i pipe:0 \
  -an -c:v libx264 -preset fast -crf 18 -pix_fmt yuv420p -r 30 \
  -movflags +faststart OUTPUT.mp4
```

## 验证证据

- `verification.json`：每段实际 ffprobe 规格、帧数、完整解码退出码、SHA-256。
- `*.ffprobe.json`：完整媒体探针输出。
- `*.ffmpeg.log`：实际编码日志，成功时为空。
- `previews/*_start.png`、`*_middle.png`、`*_end.png`：从编码后的 MP4 解码抽取的首、中、尾 PNG。
- `previews/*_design.png`：编码前原生尺寸设计检查图。
- `previews/contact_sheet.png`：五段首、中、尾画面合集。
- `assets/original_background.png`：原创背景，文本与图形源保留在 `render_broll.py`。

脚本断言每段只有一个视频流、没有音轨、7 秒、210 帧及指定规格，并对整个 MP4 解码检查。最终视觉抽帧观察记录在 `visual-review.txt`。本目录没有自动 Git 提交。
