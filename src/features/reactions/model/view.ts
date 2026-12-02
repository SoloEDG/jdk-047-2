import type { Grid, Reaction } from '../../../shared/types';
import type { ReactionSolve } from '../lib/solve';

/** 本代反应乐谱的展示状态：输入、求解结果与当前选用的组合 */
export interface ReactionView {
  input: Grid;
  size: number;
  generation: number;
  solve: ReactionSolve;
  selected: number;
  reactions: Reaction[];
  readonly: boolean; // 重放时不可切换组合
}
