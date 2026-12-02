import type { Reaction, ReactionInstance } from '../../../shared/types';
import { instrumentNames } from '../../mapping';
import { STATE_NAMES } from '../model/reaction';
import { contestedCells } from '../lib/solve';
import type { ConflictEntry } from '../lib/solve';
import type { ReactionView } from '../model/view';
interface Props {
  view: ReactionView | null;
  report: ConflictEntry[];
  invalidCount: number;
  running: boolean;
  replaying: boolean;
  onSelect: (index: number) => void;
  onAudition: () => void;
}
const REJECTED_LIMIT = 6;
function position(index: number, size: number): string {
  return `(${index % size},${Math.floor(index / size)})`;
}
export function ScorePanel({ view, report, invalidCount, running, replaying, onSelect, onAudition }: Props) {
  const combo = view?.solve.combinations[view.selected] ?? null;
  const byId = new Map<string, Reaction>((view?.reactions ?? []).map(reaction => [reaction.id, reaction]));
  const nameOf = (instance: ReactionInstance) => byId.get(instance.reaction)?.name ?? '未知反应';
  const instrumentOf = (instance: ReactionInstance) => byId.get(instance.reaction)?.instrument;
  const size = view?.size ?? 24;
  const total = view?.solve.totalCombinations ?? 0;
  const listed = view?.solve.combinations.length ?? 0;
  return <section className="panel score-panel" aria-label="反应乐谱">
    <div className="section-heading">
      <div><h2>反应乐谱</h2><p className="hint">同代申请 · 联合分配 · 先高优先级，再比总反应数</p></div>
      {view && combo && <div className="combo-picker">
        {view.readonly
          ? <span className="combo-label">重放录制组合</span>
          : total > 1 && <>
              <button aria-label="上一组合" disabled={running || view.selected <= 0} onClick={() => onSelect(view.selected - 1)}>‹</button>
              <span className="combo-label">等价最优 {view.selected + 1} / {listed}{view.solve.capped ? `（共 ${total} 种）` : ''}</span>
              <button aria-label="下一组合" disabled={running || view.selected >= listed - 1} onClick={() => onSelect(view.selected + 1)}>›</button>
            </>}
        <button disabled={replaying} onClick={onAudition}>试听</button>
      </div>}
    </div>
    {!view || !combo
      ? <p className="score-empty">单步或开始演奏后，这里会列出本代真实发生的消耗、产物与冲突来源。</p>
      : <>
        {(view.solve.bounded || invalidCount > 0) && <p className="score-warning">
          {view.solve.bounded && '冲突簇过大，本代已用有界搜索兜底。'}
          {invalidCount > 0 && `${invalidCount} 条反应未通过守恒校验，未投入演奏。`}
        </p>}
        <div className="score-columns">
          <div>
            <h3>采用 · {combo.length} 次反应</h3>
            {combo.length === 0
              ? <p className="score-empty">本代没有可发生的反应。</p>
              : <ul className="score-list">{combo.map(instance => {
                  const instrument = instrumentOf(instance);
                  return <li key={`${instance.reaction}@${instance.center}`}>
                    <strong>{nameOf(instance)}</strong>
                    <span className="mono"> @{position(instance.center, size)}</span>
                    {instrument && <em>{instrumentNames[instrument]}</em>}
                    <small>消耗 {instance.consumes.length ? instance.consumes.map(cell => position(cell, size)).join(' ') : '无'} · 产物 {instance.products.length ? instance.products.map(product => `${position(product.index, size)}→${STATE_NAMES[product.state]}`).join(' ') : '无'}</small>
                  </li>;
                })}</ul>}
          </div>
          <div>
            <h3>落选 · {report.length} 条申请</h3>
            {view.readonly
              ? <p className="score-empty">重放仅复算录制时选用的组合，落选申请未收录。</p>
              : report.length === 0
              ? <p className="score-empty">本代没有因冲突落选的申请。</p>
              : <>
                <ul className="score-list rejected">{report.slice(0, REJECTED_LIMIT).map(entry => {
                    const contested = [...new Set(entry.blockedBy.flatMap(blocker => contestedCells(entry.proposal, blocker)))];
                    return <li key={`${entry.proposal.reaction}@${entry.proposal.center}|${entry.proposal.consumes.join(',')}|${entry.proposal.products.map(product => `${product.index}:${product.state}`).join(',')}`}>
                    <strong>{nameOf(entry.proposal)}</strong>
                    <span className="mono"> @{position(entry.proposal.center, size)}</span>
                    <small>{entry.blockedBy.length
                      ? `与 ${entry.blockedBy.map(blocker => `${nameOf(blocker)}@${position(blocker.center, size)}`).join('、')} 争夺 ${contested.map(cell => position(cell, size)).join(' ')}`
                      : '被更高优先级的分配挤出'}</small>
                  </li>;
                  })}</ul>
                {report.length > REJECTED_LIMIT && <p className="score-more">… 另 {report.length - REJECTED_LIMIT} 条落选申请</p>}
              </>}
          </div>
        </div>
      </>}
  </section>;
}
