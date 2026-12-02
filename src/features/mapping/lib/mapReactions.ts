import type { Note, Reaction, ReactionInstance, Voice } from '../../../shared/types';
import { regionAt } from '../../../shared/grid';
const scale = [0, 2, 4, 7, 9];
/** 每个被采用的反应实例在其中心位置发声，乐器由反应指定 */
export function mapReactionNotes(combo: ReactionInstance[], reactions: Reaction[], voices: Voice[], size: number): Note[] {
  const byId = new Map(reactions.map(reaction => [reaction.id, reaction]));
  const counts = [0, 0, 0, 0];
  const notes: Note[] = [];
  for (const instance of combo) {
    const reaction = byId.get(instance.reaction);
    if (!reaction) continue;
    const x = instance.center % size;
    const y = Math.floor(instance.center / size);
    const region = regionAt(x, y, size);
    const voice = voices[region];
    if (voice.muted || counts[region] >= 8) continue;
    counts[region]++;
    const rank = size - 1 - y;
    const midi = Math.min(108, voice.root + Math.floor(rank / scale.length) * 12 + scale[rank % scale.length]);
    notes.push({
      index: instance.center, region, kind: 'birth', instrument: reaction.instrument, midi,
      pan: x / (size - 1) * 2 - 1, gain: voice.gain, duration: 0.22,
    });
  }
  return notes;
}
