import type { BandDocument, PerformanceFrame, ReactionFrame } from './types';
export function copyDocument(document: BandDocument): BandDocument {
  return structuredClone(document);
}
const fallbackRule = { birth: [3], survive: [2, 3] };
export function frameDocument(frame: PerformanceFrame | ReactionFrame, size: number): BandDocument {
  if ('reactions' in frame) {
    return {
      size,
      seed: [...frame.input],
      mode: 'reaction',
      rule: { ...fallbackRule, boundary: frame.boundary },
      reactions: structuredClone(frame.reactions),
      voices: structuredClone(frame.voices),
      rhythm: structuredClone(frame.rhythm),
    };
  }
  return {
    size,
    seed: [...frame.input],
    mode: 'life',
    rule: structuredClone(frame.rule),
    reactions: [],
    voices: structuredClone(frame.voices),
    rhythm: structuredClone(frame.rhythm),
  };
}
