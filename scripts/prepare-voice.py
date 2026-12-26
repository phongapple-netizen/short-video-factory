"""Generate or reuse per-cue narration, then build a measured common timeline."""
import argparse,asyncio,hashlib,json,math,os,re,subprocess
from pathlib import Path
from xml.sax.saxutils import escape
root=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser();p.add_argument('case');p.add_argument('--cached-only',action='store_true');a=p.parse_args()
rows=json.loads((root/'cases.json').read_text());entry=next((c for c in rows if c['id']==a.case or c['key']==a.case),None)
if not entry or not entry.get('content'):raise SystemExit('此命令用于新模板；现有三个案例的配音脚本见 standards/WORKFLOW.md。')
content=json.loads((root/entry['content']).read_text());profile=json.loads((root/'standards/douyin-profile.json').read_text());settings={**profile['speech'],**content.get('voice',{})};fps=profile['video']['fps']
voice=settings.get('voice') or settings['history_voice' if content['subject']=='history' else 'math_voice'];rate=settings['rate'];directory=root/'public'/entry['assets']/'audio';directory.mkdir(parents=True,exist_ok=True)
def speech_edges(path,duration):
 """Seconds of silence before and after the spoken part of one clip."""
 log=subprocess.run(['ffmpeg','-hide_banner','-nostdin','-i',str(path),'-af','silencedetect=noise=-42dB:d=0.08','-f','null','-'],capture_output=True,text=True,check=True).stderr
 starts=[float(x) for x in re.findall(r'silence_start: (-?[\d.]+)',log)];ends=[float(x) for x in re.findall(r'silence_end: ([\d.]+)',log)]
 lead=ends[0] if starts and ends and starts[0]<=.03 else 0.0
 trail=duration-starts[-1] if starts and (len(ends)<len(starts) or ends[-1]>=duration-.05) else 0.0
 return (lead,trail) if lead+trail<duration*.8 else (0.0,0.0)
def place(clips,first):
 """Offsets of each clip inside its scene: ([(start,end)],spoken seconds,scene seconds)."""
 if not settings.get('trim_silence'):
  at=settings['lead_in_seconds'];spans=[]
  for c in clips:spans.append((at,at+c[3]));at+=c[3]+settings['cue_gap_seconds']
  return spans,sum(c[3] for c in clips),spans[-1][1]+settings['tail_seconds']
 # TTS clips carry their own silence (about 0.2s before, 0.55s after). Pauses are measured between spoken sounds;
 # the audio files stay untouched, playback simply stops after the last sound.
 mouth=settings['opening_pause_seconds'] if first else settings['scene_pause_seconds']/2;spans=[];spoken=0
 for c in clips:
  lead,trail=speech_edges(c[2],c[3]);start=max(spans[-1][1] if spans else 0,mouth-lead);last=start+c[3]-trail
  spans.append((start,min(start+c[3],last+settings['clip_tail_keep_seconds'])));spoken+=c[3]-lead-trail;mouth=last+settings['sentence_pause_seconds']
 return spans,spoken,last+settings['scene_pause_seconds']/2
cache=[]
for scene in content['scenes']:
 for cue in scene['cues']:
  identity=json.dumps({'voice':voice,'rate':rate,'text':cue['voiceText']},ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
  digest=hashlib.sha256(identity).hexdigest()[:16];target=directory/f"{cue['id']}-{digest}.mp3"
  if not target.exists():
   if a.cached_only:raise SystemExit(f'缺少配音缓存: {cue["id"]}')
   temp=target.with_suffix('.pending.mp3');provider=settings['provider']
   try:
    if provider=='edge-tts':
     import edge_tts
     async def synth():await asyncio.wait_for(edge_tts.Communicate(cue['voiceText'],voice,rate=rate,proxy=os.environ.get('HTTPS_PROXY')).save(str(temp)),timeout=40)
     asyncio.run(synth())
    else:raise RuntimeError('Use Azure')
   except Exception:
    if settings.get('fallback')!='azure' or not os.environ.get('AZURE_SPEECH_KEY') or not os.environ.get('AZURE_SPEECH_REGION'):
     temp.unlink(missing_ok=True);raise SystemExit('配音服务不可用；保留已有缓存。可配置 Azure 环境变量后重试。')
    import requests
    ssml=f'<speak version="1.0" xml:lang="zh-CN"><voice name="{escape(voice)}"><prosody rate="{escape(rate)}">{escape(cue["voiceText"])}</prosody></voice></speak>'
    response=requests.post(f'https://{os.environ["AZURE_SPEECH_REGION"]}.tts.speech.microsoft.com/cognitiveservices/v1',headers={'Ocp-Apim-Subscription-Key':os.environ['AZURE_SPEECH_KEY'],'Content-Type':'application/ssml+xml','X-Microsoft-OutputFormat':'audio-48khz-192kbitrate-mono-mp3'},data=ssml.encode(),timeout=(15,45))
    if response.status_code!=200:temp.unlink(missing_ok=True);raise SystemExit(f'Azure 合成失败: HTTP {response.status_code}；保留已有音频')
    temp.write_bytes(response.content);provider='Azure Speech'
   duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(temp)]));assert duration>0
   temp.replace(target);target.with_suffix('.cache.json').write_text(json.dumps({'identity':digest,'provider':provider,'voice':voice,'rate':rate},ensure_ascii=False)+'\n')
  duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(target)]));assert duration>0
  metadata=target.with_suffix('.cache.json');actual_provider=json.loads(metadata.read_text()).get('provider','cached') if metadata.exists() else 'cached'
  cache.append((scene,cue,target,duration,actual_provider))
# Existing audio and runtime remain usable if any earlier synthesis failed.
scenes=[];captions=[];cursor=0
for scene in content['scenes']:
 clips=[c for c in cache if c[0]['id']==scene['id']]
 spans,voice_seconds,measured_seconds=place(clips,not scenes)
 duration=math.ceil(round((measured_seconds if settings.get('align_to_voice') else max(scene['plannedSeconds'],measured_seconds))*fps,6))/fps
 start=cursor;cursor+=duration;characters=sum(sum(ch.isalnum() for ch in c[1]['voiceText']) for c in clips);cps=characters/max(.001,voice_seconds)
 limit=settings['warn_spoken_characters_per_second' if settings.get('trim_silence') else 'warn_characters_per_second']
 scenes.append({'id':scene['id'],'start':start,'end':cursor,'durationInFrames':round(duration*fps),'audioDuration':sum(c[3] for c in clips),'charactersPerSecond':round(cps,2)})
 for (_,cue,path,length,actual_provider),(begin,finish) in zip(clips,spans):
  captions.append({**cue,'scene':scene['id'],'start':start+begin,'end':start+finish,'duration':finish-begin,'provider':actual_provider,'audio':path.relative_to(root/'public').as_posix()})
 print(f'{scene["id"]}: {start:.2f}–{cursor:.2f}s | 配音 {voice_seconds:.2f}s | {cps:.2f}字/秒'+(f' WARNING: 超过{limit}字/秒' if cps>limit else ''))
narration_source={'voice':voice,'rate':rate,'scenes':[{'id':s['id'],'plannedSeconds':s['plannedSeconds'],'cues':[{k:c[k] for k in ['id','text','voiceText']} for c in s['cues']]} for s in content['scenes']]}
runtime={'providers':sorted({c[4] for c in cache}),'narrationSource':narration_source,'timingMode':'measured','duration':cursor,'durationInFrames':round(cursor*fps),'voice':voice,'rate':rate,'scenes':scenes,'captions':captions}
(root/entry['captions']['file']).write_text(json.dumps(runtime,ensure_ascii=False,indent=2)+'\n');entry['seconds']=cursor;(root/'cases.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
if entry['id']=='PirateGold':
 subprocess.run(['python3','scripts/build-pirate-audio.py'],cwd=root,check=True)
subprocess.run(['node','scripts/sync-registry.mjs'],cwd=root,check=True)
