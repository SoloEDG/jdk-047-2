import type { Boundary, Instrument, NeighborNeed, Reaction } from '../../../shared/types';
import { instrumentNames } from '../../mapping';
import { createReaction, defaultReactions, validateReaction, MAX_NEIGHBORS, MAX_PRIORITY, MAX_REACTIONS, STATE_NAMES } from '../model/reaction';
interface Props {
  reactions: Reaction[];
  boundary: Boundary;
  disabled: boolean;
  onChange: (reactions: Reaction[]) => void;
  onBoundary: (boundary: Boundary) => void;
}
const instruments = Object.entries(instrumentNames) as [Instrument, string][];
export function ReactionPanel({ reactions, boundary, disabled, onChange, onBoundary }: Props) {
  const invalidCount = reactions.filter(reaction => validateReaction(reaction).length > 0).length;
  return <section className="panel reaction-panel" aria-label="反应编辑">
    <div className="section-heading"><h2>反应编辑</h2><span className="small-label">{reactions.length} / {MAX_REACTIONS} 条{invalidCount > 0 ? ` · ${invalidCount} 条未守恒` : ''}</span></div>
    <div className="reaction-tools">
      <button disabled={disabled || reactions.length >= MAX_REACTIONS} onClick={() => onChange([...reactions, createReaction(reactions.length)])}>＋ 新反应</button>
      <button disabled={disabled} onClick={() => onChange(defaultReactions())}>示例乐谱</button>
    </div>
    <div className="reaction-list">{reactions.map(reaction =>
      <ReactionCard key={reaction.id} reaction={reaction} disabled={disabled}
        onChange={next => onChange(reactions.map(value => value.id === reaction.id ? next : value))}
        onRemove={() => onChange(reactions.filter(value => value.id !== reaction.id))}/>)}</div>
    <label className="inline-label">边界<select aria-label="边界" disabled={disabled} value={boundary} onChange={e => onBoundary(e.target.value as Boundary)}><option value="wrap">环绕相接</option><option value="wall">边缘外全为空</option></select></label>
    <p className="hint">同代申请 · 联合分配：同一格不被两次消耗，产物不占同格。未通过守恒校验的反应不会投入演奏。</p>
  </section>;
}
function ReactionCard({ reaction, disabled, onChange, onRemove }: { reaction: Reaction; disabled: boolean; onChange: (reaction: Reaction) => void; onRemove: () => void }) {
  const errors = validateReaction(reaction);
  const set = (patch: Partial<Reaction>) => onChange({ ...reaction, ...patch });
  const setNeed = (index: number, need: NeighborNeed) => set({ neighbors: reaction.neighbors.map((value, i) => i === index ? need : value) });
  return <div className={`reaction-card ${errors.length ? 'invalid' : ''}`}>
    <div className="reaction-head">
      <input type="text" value={reaction.name} maxLength={20} aria-label="反应名称" disabled={disabled} onChange={e => set({ name: e.target.value })}/>
      <label className="priority-label">优先级<select aria-label={`${reaction.name}优先级`} disabled={disabled} value={reaction.priority} onChange={e => set({ priority: Number(e.target.value) })}>
        {Array.from({ length: MAX_PRIORITY }, (_, i) => MAX_PRIORITY - i).map(p => <option key={p} value={p}>{p}</option>)}
      </select></label>
      <select aria-label={`${reaction.name}乐器`} disabled={disabled} value={reaction.instrument} onChange={e => set({ instrument: e.target.value as Instrument })}>
        {instruments.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <button aria-label={`删除${reaction.name}`} disabled={disabled} onClick={onRemove}>×</button>
    </div>
    <div className="center-row">
      <span>中心</span>
      <select aria-label="中心状态" disabled={disabled} value={reaction.center} onChange={e => set({ center: Number(e.target.value) })}>
        {[1, 2, 3].map(state => <option key={state} value={state}>{STATE_NAMES[state]}</option>)}
      </select>
      <button className={`toggle-chip ${reaction.consumeCenter ? 'on' : ''}`} aria-pressed={reaction.consumeCenter} disabled={disabled}
        onClick={() => set({ consumeCenter: !reaction.consumeCenter, centerProduct: reaction.consumeCenter ? 0 : reaction.centerProduct })}>消耗</button>
      <select aria-label="中心产物" disabled={disabled || !reaction.consumeCenter} value={reaction.centerProduct} onChange={e => set({ centerProduct: Number(e.target.value) })}>
        <option value={0}>无产物</option>
        {[1, 2, 3].map(state => <option key={state} value={state}>产{STATE_NAMES[state]}</option>)}
      </select>
      {errors.length > 0 && <span className="invalid-badge">未守恒 · 不演奏</span>}
    </div>
    <div className="need-list">
      {reaction.neighbors.map((need, index) => <span className="need-chip" key={index}>
        <select aria-label={`邻格${index + 1}状态`} disabled={disabled} value={need.state}
          onChange={e => setNeed(index, { state: Number(e.target.value), consume: false, product: 0 })}>
          {STATE_NAMES.map((label, state) => <option key={state} value={state}>{label}</option>)}
        </select>
        {need.state === 0
          ? <select aria-label={`邻格${index + 1}产物`} disabled={disabled} value={need.product} onChange={e => setNeed(index, { ...need, product: Number(e.target.value) })}>
              <option value={0}>不产</option>
              {[1, 2, 3].map(state => <option key={state} value={state}>产{STATE_NAMES[state]}</option>)}
            </select>
          : <button className={`toggle-chip ${need.consume ? 'on' : ''}`} aria-pressed={need.consume} aria-label={`邻格${index + 1}消耗`} disabled={disabled}
              onClick={() => setNeed(index, { ...need, consume: !need.consume })}>耗</button>}
        <button className="chip-remove" aria-label={`删除邻格${index + 1}`} disabled={disabled} onClick={() => set({ neighbors: reaction.neighbors.filter((_, i) => i !== index) })}>×</button>
      </span>)}
      {reaction.neighbors.length < MAX_NEIGHBORS && <button className="add-need" disabled={disabled}
        onClick={() => set({ neighbors: [...reaction.neighbors, { state: 1, consume: false, product: 0 }] })}>＋邻格</button>}
    </div>
    {errors.length > 0 && <ul className="reaction-errors">{errors.map(error => <li key={error}>{error}</li>)}</ul>}
  </div>;
}
