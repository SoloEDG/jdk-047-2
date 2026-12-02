import type { Performance } from '../../../shared/types';
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const integer = (value: unknown, low: number, high: number) => typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high;
const finite = (value: unknown, low: number, high: number) => typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;
function counts(value: unknown): boolean {
  return Array.isArray(value) && value.length <= 9 && value.every(n => integer(n, 0, 8)) && new Set(value).size === value.length;
}
function cells(value: unknown, stateLow: number, stateHigh: number): boolean {
  return Array.isArray(value) && value.length === 576 && value.every(n => integer(n, stateLow, stateHigh));
}
function voices(value: unknown): boolean {
  if (!Array.isArray(value) || value.length !== 4) return false;
  return value.every(voice => object(voice) && typeof voice.name === 'string' && voice.name.length <= 20
    && ['bell', 'pluck', 'bass', 'drum'].includes(String(voice.birth)) && ['bell', 'pluck', 'bass', 'drum'].includes(String(voice.death))
    && integer(voice.root, 24, 84) && finite(voice.gain, 0, 1) && typeof voice.muted === 'boolean');
}
function rhythm(value: unknown): boolean {
  return object(value) && finite(value.bpm, 40, 200) && Array.isArray(value.gates) && value.gates.length === 4
    && value.gates.every(row => Array.isArray(row) && row.length === 16 && row.every(n => typeof n === 'boolean'));
}
function hash(value: unknown): boolean {
  return typeof value === 'string' && /^[a-f0-9]{8}$/.test(value);
}
function reactions(value: unknown): boolean {
  if (!Array.isArray(value) || value.length > 12) return false;
  const valid = value.every(reaction => object(reaction)
    && typeof reaction.id === 'string' && reaction.id.length > 0 && reaction.id.length <= 48
    && typeof reaction.name === 'string' && reaction.name.length <= 20
    && integer(reaction.center, 1, 3) && typeof reaction.consumeCenter === 'boolean' && integer(reaction.centerProduct, 0, 3)
    && Array.isArray(reaction.neighbors) && reaction.neighbors.length <= 8
    && reaction.neighbors.every(need => object(need) && integer(need.state, 0, 3) && typeof need.consume === 'boolean' && integer(need.product, 0, 3))
    && ['bell', 'pluck', 'bass', 'drum'].includes(String(reaction.instrument))
    && integer(reaction.priority, 1, 5));
  if (!valid) return false;
  const ids = value.map(reaction => (reaction as { id: string }).id);
  return new Set(ids).size === ids.length;
}
function combo(value: unknown): boolean {
  if (!Array.isArray(value) || value.length > 600) return false;
  return value.every(instance => object(instance)
    && typeof instance.reaction === 'string' && instance.reaction.length > 0 && instance.reaction.length <= 48
    && integer(instance.center, 0, 575)
    && Array.isArray(instance.consumes) && instance.consumes.length <= 9 && instance.consumes.every(cell => integer(cell, 0, 575))
    && Array.isArray(instance.products) && instance.products.length <= 9
    && instance.products.every(product => object(product) && integer(product.index, 0, 575) && integer(product.state, 1, 3)));
}
function base(value: unknown): value is Record<string, unknown> & { frames: unknown[] } {
  return object(value) && value.size === 24
    && typeof value.id === 'string' && value.id.length > 0 && value.id.length <= 100
    && typeof value.name === 'string' && value.name.length <= 100
    && typeof value.created === 'string' && Number.isFinite(Date.parse(value.created))
    && Array.isArray(value.frames) && value.frames.length >= 1 && value.frames.length <= 512;
}
export function validatePerformance(value: unknown): asserts value is Performance {
  if (!object(value) || (value.version !== 1 && value.version !== 2) || !base(value)) {
    throw new Error('演出文件的版本、尺寸或帧数不受支持');
  }
  if (value.version === 1) {
    for (const frame of value.frames) {
      if (!object(frame) || !integer(frame.generation, 0, Number.MAX_SAFE_INTEGER) || !cells(frame.input, 0, 1) || !hash(frame.outputHash)) throw new Error('演出包含损坏的网格或校验值');
      const rule = frame.rule;
      if (!object(rule) || !counts(rule.birth) || !counts(rule.survive) || !['wrap', 'wall'].includes(String(rule.boundary))) throw new Error('演出包含非法演化规则');
      if (!voices(frame.voices)) throw new Error('演出必须包含四个合法声部');
      if (!rhythm(frame.rhythm)) throw new Error('演出包含非法节奏');
    }
    return;
  }
  for (const frame of value.frames) {
    if (!object(frame) || !integer(frame.generation, 0, Number.MAX_SAFE_INTEGER) || !cells(frame.input, 0, 3) || !hash(frame.outputHash)) throw new Error('演出包含损坏的网格或校验值');
    if (!reactions(frame.reactions)) throw new Error('演出包含非法反应');
    if (!['wrap', 'wall'].includes(String(frame.boundary))) throw new Error('演出包含非法边界');
    if (!combo(frame.combo)) throw new Error('演出包含非法反应组合');
    if (!voices(frame.voices)) throw new Error('演出必须包含四个合法声部');
    if (!rhythm(frame.rhythm)) throw new Error('演出包含非法节奏');
  }
}
