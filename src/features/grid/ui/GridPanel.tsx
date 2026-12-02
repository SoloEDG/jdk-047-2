import { useState } from 'react';
import type { CellEvent, EvolveMode, Grid } from '../../../shared/types';
import { population } from '../../../shared/grid';
import { GridCanvas } from './GridCanvas';
import type { ReactionMarks } from './GridCanvas';
import type { PatternName } from '../model/patterns';
import { lifePatterns, reactionPatterns } from '../model/patterns';
interface Props {
  grid: Grid; size: number; generation: number; events: CellEvent[]; disabled: boolean;
  mode: EvolveMode; marks: ReactionMarks | null;
  onPaint: (from: number, to: number, value: number) => void; onPattern: (pattern: PatternName) => void;
}
const brushNames = ['擦除', '燃料', '激发', '灰烬'];
export function GridPanel(props: Props) {
  const [brush, setBrush] = useState(1);
  const births = props.events.filter(event => event.kind === 'birth').length;
  const stateCounts = [0, 0, 0, 0];
  for (const value of props.grid) if (value >= 0 && value <= 3) stateCounts[value]++;
  const patterns = props.mode === 'reaction' ? reactionPatterns : lifePatterns;
  return <section className="grid-panel" aria-label="网格演化">
    <div className="grid-title"><div><span className="eyebrow">CELLULAR STAGE</span><h2>网格演化</h2></div><span className="mono">{String(props.generation).padStart(4, '0')} <small>代</small></span></div>
    <div className="pattern-row"><span>初始图案</span>{patterns.map(([value, label]) => <button key={value} disabled={props.disabled} onClick={() => props.onPattern(value)}>{label}</button>)}</div>
    {props.mode === 'reaction' && <div className="brush-row"><span>画笔</span>{brushNames.map((label, state) =>
      <button key={state} className={brush === state ? 'active' : ''} aria-pressed={brush === state} disabled={props.disabled} onClick={() => setBrush(state)}><i className={`state-dot s${state}`}/>{label}</button>)}</div>}
    <div className="canvas-frame"><div className="region-tag tag-0">钟琴</div><div className="region-tag tag-1">拨弦</div><GridCanvas {...props} brush={brush} /><div className="region-tag tag-2">低音</div><div className="region-tag tag-3">打击</div></div>
    {props.mode === 'reaction'
      ? <div className="grid-stats">
          <span><i className="state-dot s1"/>燃料 <strong data-testid="fuel">{stateCounts[1]}</strong></span>
          <span><i className="state-dot s2"/>激发 <strong data-testid="excited">{stateCounts[2]}</strong></span>
          <span><i className="state-dot s3"/>灰烬 <strong data-testid="ash">{stateCounts[3]}</strong></span>
          <span><i className="dot death"/>消耗 <strong data-testid="consumed">{props.marks?.consumed.length ?? 0}</strong></span>
          <span><i className="dot birth"/>产物 <strong data-testid="products">{props.marks?.products.length ?? 0}</strong></span>
          <span>冲突 <strong data-testid="conflicts">{props.marks?.rejected.length ?? 0}</strong></span>
          <span>24 × 24</span>
        </div>
      : <div className="grid-stats"><span><i className="dot alive"/>存活 <strong data-testid="population">{population(props.grid)}</strong></span><span><i className="dot birth"/>出生 <strong data-testid="births">{births}</strong></span><span><i className="dot death"/>消亡 <strong data-testid="deaths">{props.events.length - births}</strong></span><span>24 × 24</span></div>}
    <p className="hint">{props.mode === 'reaction' ? '点击或拖动绘制物质 · 红圈为消耗 · 亮点为产物 · 暗叉为冲突落选的申请' : '点击或拖动增删细胞 · 亮点表示本代出生 · 淡珊瑚表示消亡'}</p>
  </section>;
}
