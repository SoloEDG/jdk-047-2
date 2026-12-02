export type Grid = number[];
export type Boundary = 'wrap' | 'wall';
export interface Rule { birth: number[]; survive: number[]; boundary: Boundary }
export type Instrument = 'bell' | 'pluck' | 'bass' | 'drum';
export type EventKind = 'birth' | 'death';
export interface CellEvent { index: number; x: number; y: number; kind: EventKind }
export interface Voice {
  name: string;
  birth: Instrument;
  death: Instrument;
  root: number;
  gain: number;
  muted: boolean;
}
export interface Rhythm { bpm: number; gates: boolean[][] }

/* 多状态反应：0 空 · 1 燃料 · 2 激发 · 3 灰烬 */
export type EvolveMode = 'life' | 'reaction';
export interface NeighborNeed {
  state: number;      // 需要的邻格输入状态 0..3
  consume: boolean;   // 是否消耗该邻格（仅 state 非 0 时允许）
  product: number;    // 在该空格放置的产物状态（仅 state 为 0 时允许，0 表示不产）
}
export interface Reaction {
  id: string;
  name: string;
  center: number;          // 需要的中心状态 1..3
  consumeCenter: boolean;  // 是否消耗中心
  centerProduct: number;   // 中心产物状态（0 表示无，非 0 时必须先消耗中心）
  neighbors: NeighborNeed[];
  instrument: Instrument;
  priority: number;        // 1..5，越大越优先
}
export interface ReactionInstance {
  reaction: string;   // 反应 id
  center: number;     // 中心格索引
  consumes: number[]; // 实际消耗的格子（升序）
  products: { index: number; state: number }[]; // 实际产物落点（按索引升序）
}

export interface BandDocument {
  size: number;
  seed: Grid;
  mode: EvolveMode;
  rule: Rule;
  reactions: Reaction[];
  voices: Voice[];
  rhythm: Rhythm;
}
export interface Note {
  index: number;
  region: number;
  kind: EventKind;
  instrument: Instrument;
  midi: number;
  pan: number;
  gain: number;
  duration: number;
}
export interface PerformanceFrame {
  generation: number;
  input: Grid;
  rule: Rule;
  voices: Voice[];
  rhythm: Rhythm;
  outputHash: string;
}
export interface ReactionFrame {
  generation: number;
  input: Grid;
  reactions: Reaction[];
  boundary: Boundary;
  combo: ReactionInstance[];
  voices: Voice[];
  rhythm: Rhythm;
  outputHash: string;
}
interface PerformanceBase {
  id: string;
  name: string;
  created: string;
  size: number;
}
export interface PerformanceV1 extends PerformanceBase { version: 1; frames: PerformanceFrame[] }
export interface PerformanceV2 extends PerformanceBase { version: 2; frames: ReactionFrame[] }
export type Performance = PerformanceV1 | PerformanceV2;
export interface Evolution {
  grid: Grid;
  events: CellEvent[];
}
