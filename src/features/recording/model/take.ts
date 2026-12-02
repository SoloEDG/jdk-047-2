import type { BandDocument, Grid, Performance, PerformanceV1, PerformanceV2, ReactionInstance } from '../../../shared/types';
import { gridHash } from '../../../shared/grid';
export const MAX_FRAMES = 512;
export function createTake(size: number, version: 1 | 2): Performance {
  return { version, id: crypto.randomUUID(), name: `演出 ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`, created: new Date().toISOString(), size, frames: [] } as Performance;
}
export function appendFrame(take: PerformanceV1, document: BandDocument, input: Grid, generation: number, output: Grid): PerformanceV1 {
  if (take.frames.length >= MAX_FRAMES) return take;
  return { ...take, frames: [...take.frames, {
    generation, input: [...input], rule: structuredClone(document.rule), voices: structuredClone(document.voices), rhythm: structuredClone(document.rhythm), outputHash: gridHash(output),
  }] };
}
export function appendReactionFrame(take: PerformanceV2, document: BandDocument, input: Grid, generation: number, combo: ReactionInstance[], output: Grid): PerformanceV2 {
  if (take.frames.length >= MAX_FRAMES) return take;
  return { ...take, frames: [...take.frames, {
    generation, input: [...input], reactions: structuredClone(document.reactions), boundary: document.rule.boundary,
    combo: structuredClone(combo), voices: structuredClone(document.voices), rhythm: structuredClone(document.rhythm), outputHash: gridHash(output),
  }] };
}
/** 同一世代改选等价组合时，回写最后一帧选用的组合与校验值 */
export function replaceLastReactionFrame(take: PerformanceV2, generation: number, combo: ReactionInstance[], output: Grid): PerformanceV2 {
  const last = take.frames[take.frames.length - 1];
  if (!last || last.generation !== generation) return take;
  return { ...take, frames: [...take.frames.slice(0, -1), { ...last, combo: structuredClone(combo), outputHash: gridHash(output) }] };
}
