import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {ROOT,loadCases,allCompositions,readJSON,ID_PATTERN,profile,repositoryPath} from './lib/factory.mjs';
process.chdir(ROOT);
const id=process.argv[2],index=process.argv.indexOf('--subject'),subject=index<0?'math':process.argv[index+1];
if(!id||!ID_PATTERN.test(id))throw Error('用法: npm run new:video -- MyVideo --subject math|history|physics|chemistry');
if(!['math','history','physics','chemistry'].includes(subject))throw Error('不支持的subject');
const registered=new Set(allCompositions().flatMap(c=>[c.id,c.cover,...(c.reservedStills||[])].filter(Boolean)));
if(registered.has(id)||registered.has(id+'Cover'))throw Error(`ID已登记: ${id}`);
const slug=id.replace(/([a-z0-9])([A-Z])/g,'$1-$2').replace(/_/g,'-').toLowerCase(),dir=`src/videos/${slug}`;
if(loadCases().some(c=>c.key===slug))throw Error(`案例key已登记，保留现有入口: ${slug}`);
if(existsSync(dir)||existsSync(`public/assets/${slug}`))throw Error(`目录已存在，保留现有内容: ${slug}`);
const content=readJSON(`templates/${subject}.json`);content.id=id;
const json=data=>JSON.stringify(data,null,2)+'\n';
let cursor=0;const scenes=[],captions=[];
for(const s of content.scenes){const start=cursor,end=start+s.plannedSeconds;scenes.push({id:s.id,start,end,durationInFrames:Math.round(s.plannedSeconds*profile.video.fps)});for(const [i,c] of s.cues.entries())captions.push({...c,scene:s.id,start:start+.3+i*(s.plannedSeconds-.8)/s.cues.length,end:start+.3+(i+1)*(s.plannedSeconds-.8)/s.cues.length,audio:null});cursor=end;}
mkdirSync(dir,{recursive:true});mkdirSync(`public/assets/${slug}/audio`,{recursive:true});
writeFileSync(`${dir}/content.json`,json(content));writeFileSync(`${dir}/runtime.json`,json({timingMode:'planned',duration:cursor,durationInFrames:Math.round(cursor*profile.video.fps),scenes,captions}));
writeFileSync(`${dir}/Diagram.tsx`,"// Replace this component with this topic's geometry, map or experiment model.\nexport {SampleDiagram as Diagram} from '../../shared/SampleDiagram';\n");
const paper=['physics','chemistry'].includes(subject)?'lab':'paper';
writeFileSync(`${dir}/Registration.tsx`,`import {Composition, Still} from 'remotion';
import {EpisodeShell, LabPaper, diagramScenes, type Runtime} from '../../kits/episode-shell';
import {StoryCover, type StoryContent} from '../../shared/story';
import {W, H, FPS} from '../../shared/profile';
import content from './content.json';
import runtime from './runtime.json';
import {Diagram} from './Diagram';

// 起步时每一镜都用同一个 Diagram。正式制作时把 SCENES 换成逐镜的场景组件，
// 用 camera 让镜头跟着讲解走，用 overlays 放不随镜头动的数字；写法见 src/videos/chiral-ep2/Episode.tsx。
const rt = runtime as unknown as Runtime;
const SCENES = diagramScenes(content, rt, Diagram);
const Video = (props: {debugAudit?: boolean; showSafeArea?: boolean}) => (
  <EpisodeShell rt={rt} content={content} scenes={SCENES} tag={content.tag} background={<LabPaper tone="${paper}" />} {...props} />
);
const Cover = () => <StoryCover content={content as StoryContent} Diagram={Diagram} />;
export const Registration = () => (
  <>
    <Composition id={content.id} component={Video} durationInFrames={runtime.durationInFrames} fps={FPS} width={W} height={H} defaultProps={{debugAudit: false, showSafeArea: false}} />
    <Still id={content.id + 'Cover'} component={Cover} width={W} height={H} />
  </>
);
`);
const rows=loadCases();rows.push({key:slug,id,title:content.title.replaceAll('\n',''),subject,template:content.template,stage:'draft',status:'模板草稿；需替换内容并生成真实配音',seconds:cursor,cover:id+'Cover',narrated:true,registration:`${dir}/Registration.tsx`,dependencies:['src/kits/episode-shell','src/kits/rod-board'],content:`${dir}/content.json`,assets:`assets/${slug}`,captions:{file:`${dir}/runtime.json`},timeline:{file:`${dir}/runtime.json`,format:'scenes'}});writeFileSync('cases.json',json(rows));
const result=spawnSync(process.execPath,['scripts/sync-registry.mjs'],{stdio:'inherit'});if(result.status)process.exit(result.status);
console.log(`已建立 ${id}；编辑 ${dir}/content.json 和 Diagram.tsx。当前时间轴为计划值，不是配音测量值。`);
