export { ReactionPanel } from './ui/ReactionPanel';
export { ScorePanel } from './ui/ScorePanel';
export { createReaction, defaultReactions, validateReaction, STATE_NAMES, STATE_COUNT, MAX_REACTIONS } from './model/reaction';
export { solveReactions, applyCombo, legalCombo, conflictReport, contestedCells } from './lib/solve';
export type { ReactionSolve, ConflictEntry } from './lib/solve';
export type { ReactionView } from './model/view';
