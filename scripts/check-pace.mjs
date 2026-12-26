// 量一部成片的节奏：配音之间的空白、讲解区几乎不动的时间、开头多久才有变化。只提示，不拦截交付。
// 用法: npm run pace:case -- <Id> [视频路径] [--json]；不写路径时先找 out/<Id>/，再用登记的预览成片。
import {existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {ROOT,getCase,profile} from './lib/factory.mjs';
process.chdir(ROOT);
const [selector,given]=process.argv.slice(2).filter(a=>!a.startsWith('--')),entry=getCase(selector||'MathExplainer');
const video=given||[`out/${entry.id}/${entry.id}.mp4`,entry.smallPreview,entry.preview].find(f=>f&&existsSync(f));
if(!video||!existsSync(video))throw Error(`没有可测量的视频：${entry.id}；先渲染，或在命令后写上视频路径`);
const probe=JSON.parse(spawnSync('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_type','-of','json',video],{encoding:'utf8'}).stdout||'{}');
const duration=Number(probe.format?.duration),hasAudio=(probe.streams||[]).some(s=>s.codec_type==='audio');
if(!(duration>0))throw Error(`读不出视频时长: ${video}`);
const {width:W,height:H}=profile.video,{left,right}=profile.safe_area,{content_top:top,content_bottom:bottom}=profile.layout;
// 只看讲解区，背景飘动和字幕切换不算“画面在动”
const crop=`crop=iw*${(right-left)/W}:ih*${(bottom-top)/H}:iw*${left/W}:ih*${top/H}`;
const graph=`[0:v]${crop},fps=10,scale=216:-2,freezedetect=n=0.0008:d=1[v]`+(hasAudio?';[0:a]silencedetect=noise=-42dB:d=0.25[a]':'');
const run=spawnSync('ffmpeg',['-hide_banner','-nostdin','-threads','2','-i',video,'-filter_complex',graph,'-map','[v]',...(hasAudio?['-map','[a]']:[]),'-f','null','-'],{encoding:'utf8',maxBuffer:1<<26});
if(run.status!==0)throw Error(`ffmpeg 分析失败:\n${run.stderr.slice(-600)}`);
const spans=name=>{
 const at=key=>[...run.stderr.matchAll(new RegExp(`${name}_${key}: (-?[\\d.]+)`,'g'))].map(m=>Math.max(0,Number(m[1])));
 const starts=at('start'),ends=at('end');return starts.map((start,i)=>({start,seconds:Math.max(0,(ends[i]??duration)-start)}));
};
const total=rows=>rows.reduce((n,s)=>n+s.seconds,0),still=spans('freeze'),quiet=hasAudio?spans('silence'):[];
const longest=still.reduce((a,b)=>b.seconds>a.seconds?b:a,{start:0,seconds:0}),opening=still.find(s=>s.start<.2)?.seconds||0;
const result={id:entry.id,video,duration,silenceSeconds:total(quiet),silenceShare:total(quiet)/duration,stillSeconds:total(still),stillShare:total(still)/duration,longestStill:longest,openingStillSeconds:opening};
const {max_silence_share,max_still_seconds,max_still_share}=profile.pace,pct=n=>`${(n*100).toFixed(0)}%`,warnings=[];
if(entry.narrated&&result.silenceShare>max_silence_share)warnings.push(`空白占${pct(result.silenceShare)}，建议不超过${pct(max_silence_share)}；用 npm run voice:case -- ${entry.id} --cached-only 重算停顿`);
if(longest.seconds>max_still_seconds)warnings.push(`${longest.start.toFixed(1)}秒起，讲解区连续${longest.seconds.toFixed(1)}秒几乎不动；加一个随讲解出现的步骤或镜头推拉`);
if(result.stillShare>max_still_share)warnings.push(`讲解区有${pct(result.stillShare)}的时间几乎不动，建议不超过${pct(max_still_share)}`);
if(opening)warnings.push(`开头${opening.toFixed(1)}秒讲解区没有变化；让第一帧就在动`);
if(process.argv.includes('--json'))console.log(JSON.stringify({...result,warnings}));
else{
 console.log(`节奏：${entry.id}，${duration.toFixed(1)}秒（${video}）`);
 console.log(`  配音空白 ${hasAudio?`${result.silenceSeconds.toFixed(1)}秒，占${pct(result.silenceShare)}`:'无音轨'}；讲解区几乎不动 ${result.stillSeconds.toFixed(1)}秒，占${pct(result.stillShare)}，最长${longest.seconds.toFixed(1)}秒`);
 for(const w of warnings)console.warn(`  提示: ${w}`);
}
