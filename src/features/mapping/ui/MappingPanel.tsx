import type { EvolveMode, Note, Voice } from '../../../shared/types';
import { VoiceStrip } from './VoiceStrip';
interface Props { voices: Voice[]; notes: Note[]; disabled: boolean; mode: EvolveMode; onChange: (voices: Voice[]) => void }
export function MappingPanel({ voices, notes, disabled, mode, onChange }: Props) {
  return <section className="panel mapping-panel" aria-label="声部映射">
    <div className="section-heading"><h2>声部映射</h2><span className="small-label">四象限 / 五声音阶</span></div>
    <div>{voices.map((voice, region) => <VoiceStrip key={region} voice={voice} region={region} disabled={disabled} mode={mode} noteCount={notes.filter(note => note.region === region).length} onChange={next => onChange(voices.map((value, index) => index === region ? next : value))}/>)}</div>
    <p className="hint">{mode === 'reaction' ? '乐器由每条反应指定，声部控制根音、音量与静音。每声部每代保留前八次反应。' : '越高音越高，越靠左声像越偏左。每声部每代保留前八个变化。'}</p>
  </section>;
}
