import React from 'react';
import {interpolate, random, useCurrentFrame} from 'remotion';
import {FONT, progress} from '../../kits/rod-board';
import {MOL, Molecule, jitter} from '../../kits/molecule';
import {Banner, CX, EpisodeShell, H, LabPaper, Label, PANEL, SAFE, SummaryCard, W, enter, makeCueAt, pop, type Runtime, type SceneProps, type Shot} from '../../kits/episode-shell';
import {COPY, MILLION, MILLION_EE, SOAI, TOY, eeOf} from './model';
import content from './content.json';
import runtime from './runtime.json';

// 下集：只多 1 个 → 回顾 ee → 自催化 → 单纯复制比例不变 → 异手配对罢工（逐轮计数）→ 2003 年真实数据 → 意义与要点卡。

const RT = runtime as unknown as Runtime;
const cueAt = makeCueAt(RT, 'ChiralEp2');
const INK = '#1E2A36', MUTED = '#5D6B74', GOLD = '#B87A00', NO = '#D64545';
const fmt = (n: number) => n.toLocaleString('en-US');
const pct = (e: number) => `${(e * 100).toFixed(e < 0.1 ? 1 : 0)}%`;
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const Svg: React.FC<{children: React.ReactNode}> = ({children}) => (
  <svg style={{position: 'absolute', left: 0, top: 0}} width={W} height={H}>{children}</svg>
);
const Line: React.FC<{top: number; size: number; color?: string; style?: React.CSSProperties; children: React.ReactNode}> = ({top, size, color = INK, style, children}) => (
  <div data-safe style={{position: 'absolute', left: CX - 395, width: 790, top, textAlign: 'center', whiteSpace: 'pre-line', fontFamily: FONT,
    fontSize: size, fontWeight: 900, lineHeight: 1.25, color, fontVariantNumeric: 'tabular-nums', ...style}}>{children}</div>
);
const Count: React.FC<{L: React.ReactNode; R: React.ReactNode; top: number; size?: number}> = ({L, R, top, size = 68}) => (
  <div data-safe style={{position: 'absolute', left: CX - 390, width: 780, top, display: 'flex', justifyContent: 'space-between', lineHeight: 1.2,
    fontFamily: FONT, fontSize: size, fontWeight: 900, fontVariantNumeric: 'tabular-nums'}}>
    <span style={{color: MOL.L}}>左 {L}</span><span style={{color: MOL.R}}>右 {R}</span>
  </div>
);

// ---------- 点阵：536 左 + 536 右，正中间再多 1 个左 ----------
const FIELD = {cols: 37, rows: 29, step: 22, y0: 500};
const MIDDLE = {i: (FIELD.cols * FIELD.rows - 1) / 2, x: CX, y: FIELD.y0 + ((FIELD.rows - 1) / 2) * FIELD.step};
const DOTS = (() => {
  const all = Array.from({length: FIELD.cols * FIELD.rows}, (_, i) => ({
    i, x: CX + ((i % FIELD.cols) - (FIELD.cols - 1) / 2) * FIELD.step, y: FIELD.y0 + Math.floor(i / FIELD.cols) * FIELD.step,
  }));
  const others = all.filter(d => d.i !== MIDDLE.i);
  const left = new Set([...others].sort((a, b) => random(`mix${a.i}`) - random(`mix${b.i}`)).slice(0, others.length / 2).map(d => d.i));
  // 右手点变左手的先后：从中间那一个向外扩散
  const reach = (d: {i: number; x: number; y: number}) => Math.hypot(d.x - MIDDLE.x, d.y - MIDDLE.y) + random(`wave${d.i}`) * 90;
  const order = new Map(others.filter(d => !left.has(d.i)).sort((a, b) => reach(a) - reach(b)).map((d, k) => [d.i, k]));
  return all.map(d => ({...d, order: order.get(d.i) ?? -1}));
})();
const RIGHTS = DOTS.filter(d => d.order >= 0).length;
if (DOTS.length - RIGHTS !== RIGHTS + 1) throw new Error('[ChiralEp2] 点阵应为左边恰好多 1 个');
/** 给定 ee，点阵里还剩几个右手点 */
const rightsAt = (ee: number) => Math.floor((DOTS.length * (1 - ee)) / 2);
type Wave = {at: number; frames: number; left: number};
const Field: React.FC<{frame: number; waves: Wave[]; halo: number}> = ({frame, waves, halo}) => (
  <Svg>
    {DOTS.map(d => {
      let from = 0;
      let flip = d.order < 0 ? 1 : 0;
      for (const w of waves) {
        const to = RIGHTS - w.left;
        if (d.order >= from && d.order < to) flip = progress(frame, w.at + ((d.order - from) / (to - from)) * w.frames, w.at + ((d.order - from) / (to - from)) * w.frames + 7);
        from = to;
      }
      return <circle key={d.i} cx={d.x} cy={d.y} r={8 * (1 + (d.order < 0 ? 0 : 0.55 * Math.sin(Math.PI * flip)))} fill={flip > 0.5 ? MOL.L : MOL.R} />;
    })}
    <g opacity={halo}>
      <circle cx={MIDDLE.x} cy={MIDDLE.y} r={11} fill={MOL.L} stroke="#FFFFFF" strokeWidth={2} />
      <circle cx={MIDDLE.x} cy={MIDDLE.y} r={16 + 2.5 * Math.sin(frame / 5)} fill="none" stroke="#F2B632" strokeWidth={4} />
    </g>
  </Svg>
);
const Callout: React.FC<{opacity: number}> = ({opacity}) => (
  <div style={{opacity}}>
    <Svg><path d={`M${CX},${MIDDLE.y - 150} L${CX},${MIDDLE.y - 88} M${CX - 16},${MIDDLE.y - 106} L${CX},${MIDDLE.y - 84} L${CX + 16},${MIDDLE.y - 106}`} stroke={GOLD} strokeWidth={9} fill="none" strokeLinecap="round" /></Svg>
    <div data-safe style={{position: 'absolute', left: CX - 170, width: 340, top: MIDDLE.y - 238, boxSizing: 'border-box', textAlign: 'center', background: '#FFFFFF',
      border: `5px solid ${GOLD}`, borderRadius: 26, padding: '8px 6px', fontFamily: FONT, fontSize: 52, fontWeight: 900, lineHeight: 1.25, color: MOL.L}}>多出的 1 个</div>
  </div>
);

// ---------- 01 钩子：从“多出的 1 个”拉远，再看它带动全场 ----------
const roundAt = (r: number, fps: number) => cueAt('s01-02', 0.03 + 0.17 * (r - 1)) * fps;
const Scene01 = ({frame, fps}: SceneProps) => (
  <Field frame={frame} halo={1} waves={[1, 2, 3].map(r => ({at: roundAt(r, fps), frames: 17, left: rightsAt(SOAI[r].ee)}))} />
);
const Hud01 = ({frame, fps}: SceneProps) => {
  const step = [1, 2, 3].filter(r => frame >= roundAt(r, fps) + 8).length, name = cueAt('s01-02', 0.68) * fps;
  const share = (1 + SOAI[step].ee) / 2;
  return (
    <div>
      <Callout opacity={1 - progress(frame, roundAt(1, fps) - 6, roundAt(1, fps))} />
      <div style={{position: 'absolute', left: PANEL.x0, width: PANEL.x1 - PANEL.x0, top: 1150, height: PANEL.y1 - 1150, borderRadius: '0 0 44px 44px', background: 'rgba(255,255,255,0.96)'}} />
      <Count L={step === 0 ? fmt(MILLION.L) : step === 3 ? '>99.7%' : `${(share * 100).toFixed(1)}%`} R={step === 0 ? fmt(MILLION.R) : step === 3 ? '<0.3%' : `${((1 - share) * 100).toFixed(1)}%`} top={1166} size={56} />
      <Line top={1248} size={46} color={step === 0 ? MUTED : GOLD}>{step === 0 ? '混在一起，几乎一半一半' : `第 ${step} 轮反应后`}</Line>
      {frame >= name && <Banner frame={frame} at={name} top={760} tone="#F2B632" size={50} text={'硖合反应\n2026 诺贝尔化学奖'} />}
    </div>
  );
};

// ---------- 02 回顾 ----------
const Scene02 = ({frame, fps}: SceneProps) => {
  const formula = cueAt('s02-01', 0.55) * fps, calc = cueAt('s02-02', 0.05) * fps, result = cueAt('s02-02', 0.5) * fps;
  const slide = progress(frame, 0, 16);
  return (
    <div>
      <Svg>
        <line x1={CX} y1={500} x2={CX} y2={860} stroke={MUTED} strokeWidth={5} strokeDasharray="14 10" />
        <Molecule x={CX - 205 - (1 - slide) * 60} y={650} s={1.4} ring={MOL.L} dim={slide} />
        <Molecule x={CX + 205 + (1 - slide) * 60} y={650} s={1.4} flip={-1} ring={MOL.R} dim={slide} />
      </Svg>
      <Label text="左手" x={CX - 205} y={806} color={MOL.L} frame={frame} at={8} w={180} size={42} />
      <Label text="右手" x={CX + 205} y={806} color={MOL.R} frame={frame} at={14} w={180} size={42} />
      <div data-safe style={{position: 'absolute', left: CX - 390, width: 780, top: 912, boxSizing: 'border-box', textAlign: 'center', background: '#FFFFFF',
        border: `5px solid ${GOLD}`, borderRadius: 26, padding: '14px 8px', fontFamily: FONT, fontSize: 50, fontWeight: 900, color: INK, ...enter(frame, formula)}}>ee =（多的 − 少的）÷ 总数</div>
      {frame >= calc && <Line top={1050} size={52} style={enter(frame, calc)}>1 ÷ {fmt(MILLION.L + MILLION.R)}</Line>}
      {frame >= result && <Line top={1134} size={102} color={MOL.L} style={pop(frame, result)}>≈ {(MILLION_EE * 100).toFixed(5)}%</Line>}
    </div>
  );
};

// ---------- 03 自催化：一个变两个，两个变四个 ----------
const Tree: React.FC<{x: number; flip: number; color: string; frame: number; steps: number[]}> = ({x, flip, color, frame, steps}) => {
  const rows = [{y: 610, s: 0.95, xs: [0]}, {y: 860, s: 0.68, xs: [-98, 98]}, {y: 1080, s: 0.46, xs: [-147, -49, 49, 147]}];
  return (
    <g>
      {steps.map((at, g) => rows[g].xs.map((dx, k) => {
        const parent = g ? rows[g - 1] : null, px = parent ? parent.xs[Math.floor(k / 2)] : dx, p = progress(frame, at, at + 16);
        if (p <= 0) return null;
        const y = parent ? mix(parent.y, rows[g].y, p) : rows[g].y, cx = x + mix(px, dx, p);
        return (
          <g key={`${g}-${k}`}>
            {parent && <line x1={x + px} y1={parent.y + 92 * parent.s + 6} x2={cx} y2={Math.max(parent.y + 92 * parent.s + 6, y - 92 * rows[g].s - 6)} stroke={GOLD} strokeWidth={7} strokeLinecap="round" opacity={p} />}
            <Molecule x={cx} y={y} s={rows[g].s} flip={flip} ring={color} dim={p} />
          </g>
        );
      }))}
    </g>
  );
};
const Scene03 = ({frame, fps}: SceneProps) => {
  const copy = cueAt('s03-01', 0.5) * fps, again = cueAt('s03-01', 0.78) * fps, both = cueAt('s03-02') * fps;
  return (
    <div>
      <Svg>
        {frame < both ? <Tree x={CX} flip={1} color={MOL.L} frame={frame} steps={[-20, copy, again]} /> : (
          <>
            <Tree x={CX - 212} flip={1} color={MOL.L} frame={frame} steps={[-20, -20, both + 8]} />
            <Tree x={CX + 212} flip={-1} color={MOL.R} frame={frame} steps={[both, both + 14, both + 34]} />
          </>
        )}
      </Svg>
      {frame >= copy && frame < both && <Banner frame={frame} at={copy} top={1190} tone={GOLD} size={54} text="产物 = 催化剂" />}
      {frame >= both && <Banner frame={frame} at={both + 6} top={1190} size={50} text={<><span style={{color: MOL.L}}>左手造左手</span>，<span style={{color: MOL.R}}>右手造右手</span></>} />}
    </div>
  );
};

// ---------- 点群：给定个数和分裂进度，画出每个点 ----------
type Grid = {cols: number; gap: number; r: number};
/** 点越少画得越大，始终占满约 360×330 的区域 */
const gridFor = (n: number): Grid => n > 72 ? {cols: 11, gap: 32, r: 12} : n > 54 ? {cols: 9, gap: 40, r: 15} : n > 42 ? {cols: 8, gap: 45, r: 17} : n > 36 ? {cols: 7, gap: 52, r: 20} : {cols: 6, gap: 57, r: 22};
const cell = (i: number, g: Grid) => ({x: (i % g.cols) * g.gap, y: Math.floor(i / g.cols) * g.gap});
const Cluster: React.FC<{x: number; color: string; n: number; before: number; from: Grid; to: Grid; split: number; dead?: number; fade?: number; toward?: number; frame: number}> =
  ({x, color, n, before, from, to, split, dead = 0, fade = 0, toward = 0, frame}) => (
    <g>
      {Array.from({length: n}).map((_, i) => {
        const a = cell(i % before, from), b = cell(i, to), {dx, dy} = jitter(frame, i);
        const isDead = i >= n - dead, q = isDead ? fade : 0;
        const r = mix(from.r, to.r, split) * (1 - 0.45 * q);
        return <circle key={i} cx={x + mix(a.x, b.x, split) + dx + toward * q} cy={520 + mix(a.y, b.y, split) + dy} r={r} fill={q > 0.25 ? MOL.dead : color} opacity={1 - Math.max(0, q - 0.55) / 0.45}
          stroke="rgba(0,0,0,0.22)" strokeWidth={2} />;
      })}
    </g>
  );
const LEFT_X = CX - 372, RIGHT_X = CX + 46;

// ---------- 04 单纯复制：比例不变 ----------
const Ratio: React.FC<{L: number; R: number; top: number; name: string; frame: number; at: number}> = ({L, R, top, name, frame, at}) => (
  <div style={{position: 'absolute', left: CX - 390, width: 780, top, height: 84, display: 'flex', alignItems: 'center', fontFamily: FONT, fontWeight: 900, ...enter(frame, at)}}>
    <div data-safe style={{width: 150, fontSize: 42, color: INK}}>{name}</div>
    <div data-safe style={{flex: 1, height: 84, borderRadius: 20, overflow: 'hidden', display: 'flex', color: '#FFFFFF', fontSize: 44}}>
      <div style={{width: `${(L / (L + R)) * 100}%`, background: MOL.L, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>{Math.round((L / (L + R)) * 100)}%</div>
      <div style={{flex: 1, background: MOL.R, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>{Math.round((R / (L + R)) * 100)}%</div>
    </div>
  </div>
);
const Scene04 = ({frame, fps}: SceneProps) => {
  const dbl = cueAt('s04-02', 0.3) * fps, end = cueAt('s04-02', 0.7) * fps, p = progress(frame, dbl, dbl + 24), done = p > 0.5;
  const n = done ? COPY.after : COPY.before;
  return (
    <div>
      <Svg>
        <Cluster x={LEFT_X} color={MOL.L} n={p > 0 ? COPY.after.L : COPY.before.L} before={COPY.before.L} from={gridFor(COPY.before.L)} to={gridFor(COPY.after.L)} split={p} frame={frame} />
        <Cluster x={RIGHT_X} color={MOL.R} n={p > 0 ? COPY.after.R : COPY.before.R} before={COPY.before.R} from={gridFor(COPY.before.L)} to={gridFor(COPY.after.L)} split={p} frame={frame} />
      </Svg>
      <Count L={n.L} R={n.R} top={868} />
      <Ratio L={COPY.before.L} R={COPY.before.R} top={976} name="翻倍前" frame={frame} at={cueAt('s04-01', 0.45) * fps} />
      {p > 0 && <Ratio L={COPY.after.L} R={COPY.after.R} top={1076} name="翻倍后" frame={frame} at={dbl + 18} />}
      {frame >= end && <Line top={1196} size={56} color={NO} style={pop(frame, end)}>ee 还是 {pct(eeOf(n.L, n.R))}，一点没变 ✕</Line>}
    </div>
  );
};

// ---------- 05 异手配对：先看一对，再逐轮计数（简化示意） ----------
const Scene05 = ({frame, fps}: SceneProps) => {
  const start = cueAt('s05-02') * fps, end = cueAt('s05-03', 0.82) * fps;
  if (frame < start) {
    const meet = cueAt('s05-01', 0.3) * fps, strike = cueAt('s05-01', 0.68) * fps, p = progress(frame, meet, meet + 26), off = progress(frame, strike, strike + 10);
    return (
      <div>
        <Svg>
          <rect x={CX - 285} y={620} width={570} height={360} rx={66} fill="none" stroke={off > 0.5 ? MOL.dead : GOLD} strokeWidth={8} strokeDasharray="20 14" opacity={p} />
          <Molecule x={CX - mix(275, 129, p)} y={800} s={1.38} ring={off > 0.5 ? MOL.dead : MOL.L} dim={1 - 0.55 * off} />
          <Molecule x={CX + mix(275, 129, p)} y={800} s={1.38} flip={-1} ring={off > 0.5 ? MOL.dead : MOL.R} dim={1 - 0.55 * off} />
        </Svg>
        {frame >= meet + 14 && <Line top={510} size={58} style={enter(frame, meet + 14)}>一左一右，配成一对</Line>}
        {off > 0 && <Line top={1026} size={120} color={NO} style={pop(frame, strike)}>罢工！</Line>}
        {off > 0 && <Line top={1200} size={50} color={MUTED} style={enter(frame, strike + 8)}>这一对不再帮忙造新分子</Line>}
      </div>
    );
  }
  const per = (end - start) / (TOY.length - 1), k = Math.min(TOY.length - 1, Math.floor((frame - start) / per) + 1), local = frame - start - (k - 1) * per;
  const r = TOY[k], prev = TOY[k - 1], split = progress(local, 0, per * 0.28), fade = progress(local, per * 0.42, per * 0.8), paired = fade > 0.5;
  const ee = mix(prev.ee, r.ee, fade), from = gridFor(prev.doubled.L), to = gridFor(r.doubled.L);
  return (
    <div>
      <Svg>
        <Cluster x={LEFT_X} color={MOL.L} n={r.doubled.L} before={prev.L} from={from} to={to} split={split} dead={r.paired} fade={fade} toward={70} frame={frame} />
        <Cluster x={RIGHT_X} color={MOL.R} n={r.doubled.R} before={prev.R} from={from} to={to} split={split} dead={r.paired} fade={fade} toward={-70} frame={frame} />
      </Svg>
      <Count L={paired ? r.L : r.doubled.L} R={paired ? r.R : r.doubled.R} top={862} />
      <Line top={956} size={46} color={paired ? MUTED : INK}>第 {k} 轮：{paired ? `${r.paired} 对罢工` : '各自翻倍'}</Line>
      <div style={{position: 'absolute', left: CX - 390, width: 780, top: 1034, height: 92, borderRadius: 24, background: '#E3EAEF', overflow: 'hidden'}}>
        <div style={{width: `${ee * 100}%`, height: '100%', background: MOL.L}} />
      </div>
      <Line top={1046} size={54} color={ee > 0.55 ? '#FFFFFF' : INK}>ee {pct(ee)}</Line>
      <Line top={1146} size={44} color={GOLD}>左右之差：{prev.L - prev.R} → {r.L - r.R}，没有被抵消</Line>
      <Line top={1232} size={34} color={MUTED}>简化示意：每轮先翻倍，再让八成少数派配对</Line>
    </div>
  );
};

// ---------- 06 真实数据 ----------
const Scene06 = ({frame, fps}: SceneProps) => {
  const at = [cueAt('s06-01', 0.35), cueAt('s06-02', 0.02), cueAt('s06-02', 0.33), cueAt('s06-02', 0.64)].map(t => t * fps);
  const base = 1170, full = 520, intro = 1 - progress(frame, at[1] - 8, at[1]);
  return (
    <div>
      <Svg>
        {[0.25, 0.5, 0.75, 1].map(v => <line key={v} x1={CX - 392} y1={base - v * full} x2={CX + 392} y2={base - v * full} stroke="#DCE4E8" strokeWidth={3} strokeDasharray="4 12" opacity={1 - intro} />)}
        <line x1={CX - 392} y1={base} x2={CX + 392} y2={base} stroke={INK} strokeWidth={6} strokeLinecap="round" />
        {SOAI.map((r, i) => {
          const p = progress(frame, at[i], at[i] + 22), h = Math.max(6, r.ee * full) * p, x = CX + (i - 1.5) * 200;
          return p > 0 && <rect key={i} x={x - 66} y={base - h} width={132} height={h} rx={Math.min(18, h / 2)} fill={i === 3 ? '#F2B632' : MOL.L} />;
        })}
      </Svg>
      {SOAI.map((r, i) => {
        const x = CX + (i - 1.5) * 200, p = progress(frame, at[i], at[i] + 22), h = Math.max(6, r.ee * full) * p;
        return (
          <React.Fragment key={i}>
            <div data-safe style={{position: 'absolute', left: x - 90, width: 180, top: base + 14, textAlign: 'center', fontFamily: FONT, fontSize: 44, fontWeight: 900, color: INK}}>{i === 0 ? '起点' : `第${i}轮`}</div>
            {p > 0 && <div data-safe style={{position: 'absolute', left: x - 100, width: 200, top: base - h - (i ? 80 : 64), textAlign: 'center', whiteSpace: 'nowrap', fontFamily: FONT, lineHeight: 1.2,
              fontSize: i ? 56 : 38, fontWeight: 900, color: i === 3 ? GOLD : MOL.L, opacity: p}}>{i === 0 ? r.label : p < 1 ? `${Math.round(r.ee * p * 100)}%` : r.label}</div>}
          </React.Fragment>
        );
      })}
      {intro > 0 && (
        <div style={{opacity: intro}}>
          <Line top={540} size={58} style={enter(frame, 2)}>2003 年的真实实验</Line>
          {frame >= at[0] - 6 && <Line top={690} size={140} color={MOL.L} style={pop(frame, at[0] - 6)}>0.00005%</Line>}
          {frame >= at[0] + 8 && <Line top={890} size={50} color={MUTED} style={enter(frame, at[0] + 8)}>起点：左右手几乎一样多</Line>}
        </div>
      )}
      <Line top={1256} size={34} color={MUTED}>数据：Sato、Soai 等，2003 年（对映体过量 ee）</Line>
    </div>
  );
};

// ---------- 07 意义与要点卡 ----------
const Scene07 = ({frame, fps}: SceneProps) => {
  const grow = cueAt('s07-01', 0.22) * fps, life = cueAt('s07-02') * fps, ask = cueAt('s07-03') * fps;
  if (frame < life) return <Field frame={frame} halo={1} waves={[{at: grow, frames: 62, left: rightsAt(SOAI[3].ee)}]} />;
  if (frame >= ask) return null;
  const chain = Array.from({length: 7}, (_, i) => ({x: SAFE.x0 + 66 + i * 118, y: 700 + 78 * Math.sin(i * 0.95 + frame / 24)}));
  return (
    <Svg>
      <path d={chain.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ')} stroke={GOLD} strokeWidth={14} fill="none" strokeLinejoin="round" opacity={progress(frame, life + 20, life + 34)} />
      {chain.map((p, i) => <Molecule key={i} x={p.x} y={p.y} s={0.56} ring={MOL.L} dim={progress(frame, life + i * 4, life + 10 + i * 4)} />)}
    </Svg>
  );
};
const Hud07 = ({frame, fps}: SceneProps) => {
  const grow = cueAt('s07-01', 0.22) * fps, life = cueAt('s07-02') * fps, maybe = cueAt('s07-02', 0.55) * fps, ask = cueAt('s07-03') * fps;
  if (frame < life) return (
    <div>
      <div style={{position: 'absolute', left: PANEL.x0, width: PANEL.x1 - PANEL.x0, top: 1150, height: PANEL.y1 - 1150, borderRadius: '0 0 44px 44px', background: 'rgba(255,255,255,0.96)'}} />
      <div data-safe style={{position: 'absolute', left: CX - 400, width: 800, top: 1196, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: FONT, fontSize: 54, fontWeight: 900}}>
        <span style={{color: INK}}>一点偏差</span><span style={{color: GOLD, opacity: progress(frame, grow, grow + 10)}}>自己放大</span>
        <span style={{color: MOL.L, opacity: progress(frame, grow + 50, grow + 62)}}>几乎全部</span>
      </div>
    </div>
  );
  if (frame < ask) return (
    <div>
      <Line top={930} size={56} color={MOL.L} style={enter(frame, life + 10)}>{'蛋白质里的氨基酸\n几乎都是 L 型'}</Line>
      {frame >= maybe && <Banner frame={frame} at={maybe} top={1120} size={44} tone={MUTED} text={'一种可能的解释\n生命单一手性的起源仍在研究中'} />}
    </div>
  );
  return (
    <div>
      <SummaryCard points={content.takeaways} frame={frame} at={ask} top={486} />
      <Banner frame={frame} at={ask + 62} top={1196} tone="#F2B632" size={44} text="最初那一点偏差从哪来？评论区聊聊" />
    </div>
  );
};

const SCENES = {'01': Scene01, '02': Scene02, '03': Scene03, '04': Scene04, '05': Scene05, '06': Scene06, '07': Scene07};
const OVERLAYS = {'01': Hud01, '07': Hud07};
const CAMERA: Record<string, Shot[]> = {
  '01': [{x: MIDDLE.x, y: MIDDLE.y, scale: 3.6}, {cue: 's01-01', frac: 0.16, scale: 1, seconds: 1.4}],
  '03': [{x: CX, y: 297, scale: 1.9}, {cue: 's03-01', frac: 0.46, scale: 1, seconds: 0.8}],
  '07': [{scale: 1}], // 上千个点一起缓推会让文件大很多，这一镜固定机位
};

export const ChiralEp2Video: React.FC<{debugAudit?: boolean; showSafeArea?: boolean}> = props => (
  <EpisodeShell rt={RT} content={content} scenes={SCENES} overlays={OVERLAYS} camera={CAMERA} tag="诺奖解读 · 下集" background={<LabPaper />} {...props} />
);

export const ChiralEp2Cover: React.FC = () => {
  const frame = useCurrentFrame(), zoom = 2.6;
  return (
    <div style={{position: 'absolute', inset: 0}}>
      <LabPaper />
      <div style={{position: 'absolute', left: SAFE.x0, width: SAFE.x1 - SAFE.x0, top: 172, display: 'flex', justifyContent: 'space-between',
        fontFamily: FONT, fontSize: 32, fontWeight: 800, color: MUTED}}><span>{content.brand}</span><span>诺奖解读 · 下集</span></div>
      <div style={{position: 'absolute', left: SAFE.x0, width: SAFE.x1 - SAFE.x0, top: 220, textAlign: 'center', fontFamily: FONT, fontSize: 104,
        lineHeight: 1.08, fontWeight: 900, color: INK, whiteSpace: 'pre-line'}}>{content.title}</div>
      <div style={{position: 'absolute', left: PANEL.x0, width: PANEL.x1 - PANEL.x0, top: 470, height: PANEL.y1 - 470, borderRadius: 44, background: '#FFFFFF', boxShadow: '0 16px 44px rgba(30,42,54,0.12)'}} />
      <div style={{position: 'absolute', inset: 0, clipPath: `inset(470px ${W - PANEL.x1}px ${H - PANEL.y1}px ${PANEL.x0}px round 44px)`}}>
        <div style={{position: 'absolute', inset: 0, transformOrigin: `${MIDDLE.x}px ${MIDDLE.y}px`, transform: `scale(${zoom})`}}><Field frame={frame} halo={1} waves={[]} /></div>
      </div>
      <Callout opacity={1} />
      <Banner frame={30} at={0} top={1130} tone="#F2B632" size={64} text={<span style={{color: MOL.L}}>0.00005% → 99.5%</span>} />
      <Banner frame={30} at={0} top={1370} tone="#F2B632" text={content.coverSubtitle} />
    </div>
  );
};
