import React from 'react';
import {AbsoluteFill, Audio, Easing, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import profile, {SAFE as PROFILE_SAFE} from '../../shared/profile';
import {useFrameAudit} from '../../shared/story';
import {FONT, progress} from '../rod-board';

// 单集外壳：章节进度、品牌行、每镜标题（第一镜不淡入）、内容卡片与镜头、字幕、逐句配音、审计与安全区显示。
// 各集只需提供 runtime、content 和 {镜号: 场景组件}；camera 让镜头跟着讲解走，content 里每句的 emphasis 决定字幕重点词。

export const W = 1080, H = 1920;
export const SAFE = {x0: PROFILE_SAFE.left + 15, x1: PROFILE_SAFE.right - 15};
export const CX = (SAFE.x0 + SAFE.x1) / 2;
/** 内容卡片范围：标题以下、字幕以上 */
export const PANEL = {x0: PROFILE_SAFE.left, x1: PROFILE_SAFE.right, y0: profile.layout.content_top, y1: profile.layout.content_bottom};

export type Cue = {id: string; scene: string; start: number; end: number; text: string; audio?: string | null; emphasis?: string[]};
export type Runtime = {scenes: {id: string; start: number; end: number}[]; durationInFrames: number; captions: Cue[]};
export type SceneProps = {frame: number; fps: number};
type Content = {brand: string; scenes: {id: string; title: string}[]};
/** 一个机位：从 cue 的 frac 处开始，用 seconds 秒把 (x,y) 附近放大到 scale；不写 cue 表示本镜一开始就在这个机位 */
export type Shot = {cue?: string; frac?: number; x?: number; y?: number; scale: number; seconds?: number};

/** cue 在所属场景内的开始秒数；frac 取 cue 时长的比例 */
export const makeCueAt = (rt: Runtime, label: string) => (id: string, frac = 0): number => {
  const cue = rt.captions.find(c => c.id === id);
  if (!cue) throw new Error(`${label} missing cue ${id}`);
  const scene = rt.scenes.find(s => s.id === cue.scene)!;
  return cue.start - scene.start + frac * (cue.end - cue.start);
};

export const pop = (frame: number, at: number) => {
  const s = spring({frame: frame - at, fps: 30, config: {damping: 10, stiffness: 170}});
  return {opacity: progress(frame, at, at + 5), transform: `scale(${Math.max(0.01, s)})`};
};
export const enter = (frame: number, at: number) => ({
  opacity: progress(frame, at, at + 12), transform: `translateY(${interpolate(progress(frame, at, at + 12), [0, 1], [20, 0])}px)`,
});

const CAPTION = profile.caption;
const CAPTION_PAD = 18;
/** 一行的视觉宽度：汉字和全角标点算 1，数字和拉丁字母算 0.6 */
const lineUnits = (line: string) => [...line].reduce((n, ch) => n + (ch.codePointAt(0)! >= 0x2000 ? 1 : 0.6), 0);
/** 字幕字号按最长一行在配置的上下限之间自动取值 */
export const captionSize = (text: string, width = SAFE.x1 - SAFE.x0 - CAPTION_PAD * 2) =>
  Math.max(CAPTION.min_px, Math.min(CAPTION.max_px, Math.floor(width / Math.max(1, ...text.split('\n').map(lineUnits)))));

const Emphasis: React.FC<{text: string; words?: string[]}> = ({text, words = []}) => {
  if (!words.length) return <>{text}</>;
  const pattern = new RegExp(`(${words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`);
  return <>{text.split(pattern).map((part, i) => words.includes(part) ? <span key={i} style={{color: CAPTION.emphasis_color}}>{part}</span> : part)}</>;
};

const Caption: React.FC<{cue: Cue; since: number}> = ({cue, since}) => (
  <div data-safe data-caption style={{position: 'absolute', left: SAFE.x0, bottom: H - PROFILE_SAFE.bottom + 2, width: SAFE.x1 - SAFE.x0, minHeight: 124,
    boxSizing: 'border-box', background: 'rgba(255,255,255,0.97)', border: '1px solid #CFD8D2', borderRadius: 28, boxShadow: '0 10px 26px rgba(30,42,54,0.10)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontFamily: FONT, fontSize: captionSize(cue.text),
    fontWeight: 800, color: '#1E2A36', padding: `10px ${CAPTION_PAD}px`, lineHeight: CAPTION.line_height}}>
    <span style={{whiteSpace: 'pre-line', opacity: progress(since, -3, 3)}}><Emphasis text={cue.text} words={cue.emphasis} /></span>
  </div>
);

/** 顶部章节进度：每镜一段，按时长分配宽度 */
const Chapters: React.FC<{rt: Runtime; seconds: number; color: string}> = ({rt, seconds, color}) => (
  <div style={{position: 'absolute', left: SAFE.x0, width: SAFE.x1 - SAFE.x0, top: PROFILE_SAFE.top, height: 7, display: 'flex', gap: 8}}>
    {rt.scenes.map(s => (
      <div key={s.id} style={{flexGrow: s.end - s.start, flexBasis: 0, borderRadius: 4, background: 'rgba(30,42,54,0.15)', overflow: 'hidden'}}>
        <div style={{width: `${Math.min(1, Math.max(0, (seconds - s.start) / (s.end - s.start))) * 100}%`, height: '100%', background: color}} />
      </div>
    ))}
  </div>
);

const STAGE = {x: CX, y: 860};
/** 依次走过各机位，平滑移动；没写机位的镜头自动缓推 2%，讲解停留时画面也不会定住 */
const cameraTransform = (shots: Shot[], frame: number, fps: number, length: number, startOf: (shot: Shot) => number) => {
  const view = shots.reduce<{scale: number; dx: number; dy: number}>((from, shot) => {
    const at = startOf(shot);
    const p = shot.cue ? interpolate(frame, [at, at + (shot.seconds ?? 0.7) * fps], [0, 1], {easing: Easing.bezier(0.4, 0, 0.2, 1), extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : 1;
    const x = shot.x ?? STAGE.x, y = shot.y ?? STAGE.y;
    return {scale: from.scale + (shot.scale - from.scale) * p, dx: from.dx + (x * (1 - shot.scale) - from.dx) * p, dy: from.dy + (y * (1 - shot.scale) - from.dy) * p};
  }, {scale: 1, dx: 0, dy: 0});
  const push = shots.length ? 1 : 1 + 0.02 * Math.min(1, Math.max(0, frame / length));
  return `translate(${view.dx * push + STAGE.x * (1 - push)}px, ${view.dy * push + STAGE.y * (1 - push)}px) scale(${view.scale * push})`;
};

/** 结尾要点卡：一屏说完，方便观众截图和收藏 */
export const SummaryCard: React.FC<{points: React.ReactNode[]; frame: number; at: number; top: number; step?: number; title?: string; tone?: string}> =
  ({points, frame, at, top, step = 14, title = '一图记住', tone = '#2F7BD9'}) => (
    <div style={{position: 'absolute', left: SAFE.x0 + 10, width: SAFE.x1 - SAFE.x0 - 20, top, boxSizing: 'border-box', background: '#FFFFFF', borderRadius: 36,
      border: `5px solid ${tone}`, padding: '24px 30px 30px', fontFamily: FONT, color: '#1E2A36', boxShadow: '0 18px 40px rgba(30,42,54,0.14)', ...enter(frame, at)}}>
      <div data-safe style={{fontSize: 44, fontWeight: 900, color: tone}}>{title}</div>
      {points.map((point, i) => (
        <div key={i} data-safe style={{display: 'flex', gap: 20, alignItems: 'center', marginTop: 20, fontSize: 46, fontWeight: 800, lineHeight: 1.26, ...enter(frame, at + step * (i + 1))}}>
          <span style={{flex: 'none', width: 60, height: 60, borderRadius: 30, background: tone, color: '#FFFFFF', fontSize: 38, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>{i + 1}</span>
          <span style={{whiteSpace: 'pre-line'}}>{point}</span>
        </div>
      ))}
    </div>
  );

export const Banner: React.FC<{text: React.ReactNode; frame: number; at: number; top: number; tone?: string; size?: number; ink?: string}> =
  ({text, frame, at, top, tone = '#1E2A36', size = 40, ink = '#1E2A36'}) => (
    <div data-safe style={{position: 'absolute', left: CX - 390, width: 780, boxSizing: 'border-box', top, textAlign: 'center',
      background: '#FFFFFF', border: `4px solid ${tone}`, borderRadius: 26, padding: '12px 16px', whiteSpace: 'pre-line',
      fontFamily: FONT, fontSize: size, fontWeight: 900, lineHeight: 1.3, color: ink, ...enter(frame, at)}}>{text}</div>
  );

export const Label: React.FC<{text: React.ReactNode; x: number; y: number; color: string; frame: number; at: number; w?: number; size?: number; boxed?: boolean}> =
  ({text, x, y, color, frame, at, w = 260, size = 36, boxed = true}) => (
    <div data-safe style={{position: 'absolute', left: x - w / 2, top: y, width: w, boxSizing: 'border-box', textAlign: 'center',
      background: boxed ? '#FFFFFF' : 'transparent', border: boxed ? `4px solid ${color}` : 'none', borderRadius: 20, padding: boxed ? '6px 4px' : 0,
      fontFamily: FONT, fontSize: size, fontWeight: 900, color, whiteSpace: 'pre-line', lineHeight: 1.25, ...pop(frame, at)}}>{text}</div>
  );

export const EpisodeShell: React.FC<{
  rt: Runtime; content: Content; scenes: Record<string, React.FC<SceneProps>>; tag: string; background: React.ReactNode;
  titleOverride?: Record<string, React.ReactNode>; firstTitlePx?: number; camera?: Record<string, Shot[]>; overlays?: Record<string, React.FC<SceneProps>>; accent?: string; panel?: boolean;
  debugAudit?: boolean; showSafeArea?: boolean;
}> = ({rt, content, scenes, tag, background, titleOverride = {}, firstTitlePx = 96, camera = {}, overlays = {}, accent = '#2F7BD9', panel = true, debugAudit = false, showSafeArea = false}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const ref = React.useRef<HTMLDivElement>(null);
  useFrameAudit(ref, frame, debugAudit);
  const seconds = frame / fps;
  let idx = rt.scenes.findIndex(s => seconds >= s.start && seconds < s.end);
  if (idx < 0) idx = rt.scenes.length - 1;
  const sc = rt.scenes[idx];
  const Scene = scenes[sc.id], Overlay = overlays[sc.id];
  const local = Math.round(frame - sc.start * fps);
  const first = idx === 0;
  const startOf = (shot: Shot) => shot.cue ? makeCueAt(rt, 'camera')(shot.cue, shot.frac) * fps : 0;
  const cues = rt.captions.filter(c => c.scene === sc.id);
  // 每镜第一句的字幕框随镜头一起出现，换镜时不闪
  const cue = [...cues].reverse().find((c, i) => (seconds >= c.start || i === cues.length - 1) && seconds < c.end + 0.6);
  return (
    <AbsoluteFill ref={ref} style={{fontFamily: FONT}}>
      {background}
      <Chapters rt={rt} seconds={seconds} color={accent} />
      <div data-safe style={{position: 'absolute', left: SAFE.x0, width: SAFE.x1 - SAFE.x0, top: 172, display: 'flex',
        justifyContent: 'space-between', fontFamily: FONT, fontSize: 32, fontWeight: 800, color: '#5D6B74'}}>
        <span>{content.brand}</span><span>{tag}</span>
      </div>
      <div data-safe data-title style={{position: 'absolute', left: SAFE.x0, width: SAFE.x1 - SAFE.x0, top: 220, textAlign: 'center',
        fontFamily: FONT, fontSize: first ? firstTitlePx : 88, lineHeight: 1.1, fontWeight: 900, color: '#1E2A36', whiteSpace: 'pre-line',
        opacity: first ? 1 : progress(local, -5, 8)}}>
        {titleOverride[sc.id] ?? content.scenes[idx].title}
      </div>
      {/* 卡片底板全程不动，换镜时只淡入内容；scenes 跟随镜头缩放并裁在卡片内，overlays 放数字和说明，不随镜头动 */}
      {panel && <div style={{position: 'absolute', left: PANEL.x0, width: PANEL.x1 - PANEL.x0, top: PANEL.y0, height: PANEL.y1 - PANEL.y0, borderRadius: 44,
        background: 'rgba(255,255,255,0.78)', boxShadow: '0 16px 44px rgba(30,42,54,0.10)'}} />}
      <div style={{position: 'absolute', inset: 0, transformOrigin: `${CX}px ${STAGE.y}px`, opacity: first ? 1 : progress(local, -2, 5),
        transform: `scale(${first ? 1 : 0.98 + 0.02 * progress(local, 0, 10)})`}}>
        <div style={{position: 'absolute', left: 0, top: 0, width: W, height: H,
          clipPath: panel ? `inset(${PANEL.y0}px ${W - PANEL.x1}px ${H - PANEL.y1}px ${PANEL.x0}px round 44px)` : undefined}}>
          <div style={{position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: '0 0',
            transform: cameraTransform(camera[sc.id] ?? [], local, fps, Math.max(1, (sc.end - sc.start) * fps), startOf)}}>
            <Scene frame={local} fps={fps} />
          </div>
        </div>
        {Overlay && <Overlay frame={local} fps={fps} />}
      </div>
      {/* 全片第一句从第一帧就完整显示，首帧不留空字幕框 */}
      {cue && <Caption cue={cue} since={cue.id === rt.captions[0].id ? 99 : Math.round(frame - cue.start * fps)} />}
      {rt.captions.filter(c => c.audio).map(c => (
        <Sequence key={c.id} from={Math.round(c.start * fps)} durationInFrames={Math.ceil((c.end - c.start) * fps)} premountFor={fps}>
          <Audio src={staticFile(c.audio!)} />
        </Sequence>
      ))}
      {showSafeArea && (
        <svg width={W} height={H} style={{position: 'absolute'}}>
          <rect x={PROFILE_SAFE.left} y={PROFILE_SAFE.top} width={PROFILE_SAFE.right - PROFILE_SAFE.left}
            height={PROFILE_SAFE.bottom - PROFILE_SAFE.top} fill="none" stroke="#C72C44" strokeDasharray="12 8" />
        </svg>
      )}
    </AbsoluteFill>
  );
};

const BUBBLES = [
  {x: 130, y: 420, r: 120, c: '#BFE3D4'}, {x: 960, y: 760, r: 170, c: '#C9DFF3'}, {x: 210, y: 1240, r: 90, c: '#F3E3B8'},
  {x: 880, y: 1620, r: 210, c: '#BFE3D4'}, {x: 300, y: 1760, r: 150, c: '#C9DFF3'},
];
/** 网格纸和缓慢上升的气泡；lab 用于理化，paper 是暖色纸面，用于数学和历史。网格不动：细线每帧微移会让成片大几倍，平台压缩后也更糊 */
export const LabPaper: React.FC<{tone?: 'lab' | 'paper'}> = ({tone = 'lab'}) => {
  const frame = useCurrentFrame();
  const line = tone === 'lab' ? '#D6E4DA' : '#E9E2CF';
  return (
    <div style={{position: 'absolute', left: 0, top: 0, width: W, height: H, overflow: 'hidden', background: tone === 'lab' ? 'linear-gradient(180deg, #E4F1EA 0%, #F2F6F1 42%, #E3EEF5 100%)' : 'linear-gradient(180deg, #F6EFDF 0%, #F9F6EE 42%, #EFEBE0 100%)'}}>
      <div style={{position: 'absolute', inset: 0, backgroundImage: `linear-gradient(${line} 2px, transparent 2px), linear-gradient(90deg, ${line} 2px, transparent 2px)`,
        backgroundSize: '60px 60px'}} />
      {BUBBLES.map((b, i) => {
        const span = H + b.r * 2, y = ((b.y + b.r - frame * (0.5 + i * 0.12)) % span + span) % span - b.r;
        return <div key={i} style={{position: 'absolute', left: b.x - b.r + 26 * Math.sin(frame / 70 + i * 2), top: y - b.r, width: b.r * 2, height: b.r * 2,
          borderRadius: '50%', background: b.c, opacity: tone === 'lab' ? 0.42 : 0.2}} />;
      })}
    </div>
  );
};

/** 模板起步用：把同一个 Diagram 组件接到每一镜；正式制作时逐镜换成自己的场景组件 */
export const diagramScenes = <M extends Record<string, unknown>>(content: {model: M; takeaways?: string[]; scenes: {id: string}[]}, rt: Runtime,
  Diagram: React.FC<{model: M; progress: number; sceneIndex: number}>): Record<string, React.FC<SceneProps>> =>
  Object.fromEntries(content.scenes.map((scene, i) => {
    const timing = rt.scenes[i], last = i === content.scenes.length - 1;
    const DiagramScene: React.FC<SceneProps> = ({frame, fps}) => last && content.takeaways?.length
      ? <SummaryCard points={content.takeaways} frame={frame} at={4} top={520} />
      : <svg style={{position: 'absolute', left: PROFILE_SAFE.left + 10, top: 500}} width={850} height={760}>
          <Diagram model={content.model} progress={Math.min(1, frame / Math.max(1, (timing.end - timing.start) * fps))} sceneIndex={i} />
        </svg>;
    return [scene.id, DiagramScene];
  }));
