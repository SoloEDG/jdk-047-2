import { useEffect, useRef, useState } from 'react';
import type { Performance, Grid, BandDocument, EvolveMode } from '../shared/types';
import { frameDocument } from '../shared/copy';
import { gridHash } from '../shared/grid';
import { RulesPanel } from '../features/rules';
import { GridPanel, evolve, makePattern, paintLine } from '../features/grid';
import type { PatternName, ReactionMarks } from '../features/grid';
import { MappingPanel, createAudioEngine, mapEvents, mapReactionNotes } from '../features/mapping';
import { RhythmPanel, gateNotes, stepDuration } from '../features/rhythm';
import { RecordingPanel, appendFrame, appendReactionFrame, replaceLastReactionFrame, createTake, exportPerformance, MAX_FRAMES } from '../features/recording';
import { ReactionPanel, ScorePanel, solveReactions, applyCombo, legalCombo, conflictReport, validateReaction } from '../features/reactions';
import type { ReactionView } from '../features/reactions';
import { useBand } from './useBand';
import { useArchive } from './useArchive';
import { useTransport } from './useTransport';
import { TransportBar } from './TransportBar';
export function App() {
  const band = useBand();
  const archive = useArchive();
  const engine = useRef<ReturnType<typeof createAudioEngine> | null>(null);
  engine.current ??= createAudioEngine();
  const [sound, setSound] = useState(false);
  const audible = useRef(false);
  const [busy, setBusy] = useState(false);
  const operation = useRef(0);
  const [recording, setRecording] = useState(false);
  const take = useRef<Performance | null>(null);
  const [frameCount, setFrameCount] = useState(0);
  const [replaying, setReplaying] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const replay = useRef<{ take: Performance; index: number; saved: { document: BandDocument; grid: Grid; generation: number } } | null>(null);
  const [reactionView, setReactionView] = useState<ReactionView | null>(null);
  const randomSeed = useRef(47);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  useEffect(() => () => { engine.current?.dispose(); }, []);
  function finishRecording() {
    if (take.current?.frames.length) archive.store(take.current);
    else archive.setStatus('录制尚未包含演化，可单步或开始演奏。');
    take.current = null;
    setRecording(false);
  }
  function endReplay() {
    const active = replay.current;
    if (active) band.restore(active.saved);
    replay.current = null;
    setReplaying(false);
    setReactionView(null);
    archive.setStatus('重放结束，已回到演出前的工作区。');
  }
  function publish(document: BandDocument, input: Grid, generation: number) {
    const output = evolve(input, document.size, document.rule);
    const notes = gateNotes(mapEvents(output.events, document.voices, document.size), document.rhythm, generation);
    band.updateGrid(output.grid, generation + 1);
    band.setEvents(output.events);
    band.setNotes(notes);
    if (audible.current) engine.current?.play(notes);
    return output;
  }
  function publishReaction(document: BandDocument, input: Grid, generation: number) {
    const solve = solveReactions(input, document.size, document.reactions, document.rule.boundary);
    const combo = solve.combinations[0] ?? [];
    const output = applyCombo(input, combo);
    const notes = gateNotes(mapReactionNotes(combo, document.reactions, document.voices, document.size), document.rhythm, generation);
    band.updateGrid(output, generation + 1);
    band.setEvents([]);
    band.setNotes(notes);
    setReactionView({ input: [...input], size: document.size, generation, solve, selected: 0, reactions: document.reactions, readonly: false });
    if (audible.current) engine.current?.play(notes);
    return { output, combo };
  }
  function tick(): number | null {
    const active = replay.current;
    if (active) {
      const current = active.take;
      if (current.version === 2) {
        const frame = current.frames[active.index];
        if (!frame) { endReplay(); return null; }
        const document = frameDocument(frame, current.size);
        const output = legalCombo(frame.input, current.size, frame.reactions, frame.boundary, frame.combo) ? applyCombo(frame.input, frame.combo) : null;
        if (!output || gridHash(output) !== frame.outputHash) {
          endReplay(); archive.setStatus('录制校验失败，已恢复工作区。'); return null;
        }
        band.updateDocument(document);
        const notes = gateNotes(mapReactionNotes(frame.combo, frame.reactions, document.voices, current.size), frame.rhythm, frame.generation);
        band.updateGrid(output, frame.generation + 1);
        band.setEvents([]);
        band.setNotes(notes);
        setReactionView({ input: [...frame.input], size: current.size, generation: frame.generation, solve: { candidates: [...frame.combo], combinations: [frame.combo], totalCombinations: 1, capped: false, bounded: false }, selected: 0, reactions: frame.reactions, readonly: true });
        if (audible.current) engine.current?.play(notes);
        active.index++;
        setReplayIndex(active.index);
        return stepDuration(frame.rhythm);
      }
      const frame = current.frames[active.index];
      if (!frame) { endReplay(); return null; }
      const document = frameDocument(frame, current.size);
      const verified = evolve(frame.input, document.size, document.rule);
      if (gridHash(verified.grid) !== frame.outputHash) {
        endReplay(); archive.setStatus('录制校验失败，已恢复工作区。'); return null;
      }
      band.updateDocument(document);
      publish(document, frame.input, frame.generation);
      active.index++;
      setReplayIndex(active.index);
      return stepDuration(frame.rhythm);
    }
    const { document, grid, generation } = band.current.current;
    if (document.mode === 'reaction') {
      const { output, combo } = publishReaction(document, grid, generation);
      if (take.current && take.current.version === 2) {
        take.current = appendReactionFrame(take.current, document, grid, generation, combo, output);
        setFrameCount(take.current.frames.length);
        if (take.current.frames.length === MAX_FRAMES) finishRecording();
      }
      return stepDuration(document.rhythm);
    }
    const output = publish(document, grid, generation);
    if (take.current && take.current.version === 1) {
      take.current = appendFrame(take.current, document, grid, generation, output.grid);
      setFrameCount(take.current.frames.length);
      if (take.current.frames.length === MAX_FRAMES) finishRecording();
    }
    return stepDuration(document.rhythm);
  }
  const transport = useTransport(tick, () => engine.current?.stop());
  async function enableSound(): Promise<boolean> {
    try { await engine.current?.unlock(); return true; }
    catch { archive.setStatus('浏览器未能启动声音，可继续无声演化。'); return false; }
  }
  async function play() {
    if (transport.running) { transport.stop(); return; }
    const token = ++operation.current;
    setBusy(true);
    if (soundRef.current) audible.current = await enableSound();
    if (token === operation.current) transport.start();
    setBusy(false);
  }
  async function audition() {
    if (!band.notes.length) { archive.setStatus('本代没有可试听的反应音符。'); return; }
    if (await enableSound()) engine.current?.play(band.notes);
  }
  function selectCombo(index: number) {
    const view = reactionView;
    if (!view || view.readonly || transport.running) return;
    const combo = view.solve.combinations[index];
    if (!combo) return;
    const { document } = band.current.current;
    const output = applyCombo(view.input, combo);
    const notes = gateNotes(mapReactionNotes(combo, view.reactions, document.voices, view.size), document.rhythm, view.generation);
    band.updateGrid(output, view.generation + 1);
    band.setNotes(notes);
    setReactionView({ ...view, selected: index });
    if (audible.current) engine.current?.play(notes);
    if (take.current && take.current.version === 2) {
      take.current = replaceLastReactionFrame(take.current, view.generation, combo, output);
    }
  }
  function reset() {
    operation.current++;
    transport.stop();
    setReactionView(null);
    if (replay.current) endReplay();
    else { band.updateGrid([...band.current.current.document.seed], 0); band.setEvents([]); band.setNotes([]); }
  }
  function pattern(name: PatternName) {
    transport.stop();
    const document = band.current.current.document;
    const grid = makePattern(name, document.size, randomSeed.current++);
    band.updateDocument({ ...document, seed: [...grid] });
    band.updateGrid(grid, 0); band.setEvents([]); band.setNotes([]);
    setReactionView(null);
  }
  function paint(from: number, to: number, value: number) {
    const document = band.current.current.document;
    const grid = paintLine(band.current.current.grid, document.size, from, to, value);
    band.updateGrid(grid);
    if (band.current.current.generation === 0) band.updateDocument({ ...document, seed: [...grid] });
  }
  function switchMode(mode: EvolveMode) {
    if (band.current.current.document.mode === mode) return;
    transport.stop();
    if (take.current) finishRecording();
    band.updateDocument({ ...band.current.current.document, mode });
    band.setEvents([]); band.setNotes([]);
    setReactionView(null);
  }
  function beginReplay(selected: Performance) {
    transport.stop();
    setReactionView(null);
    replay.current = { take: selected, index: 0, saved: structuredClone(band.current.current) };
    setReplaying(true); setReplayIndex(0); transport.start();
  }
  const mode = band.document.mode;
  const activeCombo = reactionView?.solve.combinations[reactionView.selected] ?? null;
  const report = reactionView && activeCombo ? conflictReport(reactionView.solve.candidates, activeCombo) : [];
  const marks: ReactionMarks | null = mode === 'reaction' && activeCombo ? {
    consumed: activeCombo.flatMap(instance => instance.consumes),
    products: activeCombo.flatMap(instance => instance.products),
    rejected: [...new Set(report.map(entry => entry.proposal.center))],
  } : null;
  const invalidCount = (reactionView?.reactions ?? band.document.reactions).filter(reaction => validateReaction(reaction).length > 0).length;
  return <main>
    <header className="page-header"><div className="brand-mark" aria-hidden="true"><span/><span/><span/><span/></div><div className="brand"><span className="eyebrow">CELLULAR BAND</span><h1>细胞自动机乐队</h1></div><p>让规则生长，让变化发声。</p><span className="studio-label">演奏工作台</span></header>
    <TransportBar running={transport.running} replaying={replaying} generation={band.generation} sound={sound} busy={busy} onPlay={() => { void play(); }} onStep={() => { tick(); }} onReset={reset} onSound={() => {
      const next = !sound;
      soundRef.current = next;
      setSound(next);
      if (!next) { audible.current = false; engine.current?.stop(); }
      else { void enableSound().then(ok => { if (soundRef.current) audible.current = ok; }); }
    }}/>
    <div className="workspace"><GridPanel grid={band.grid} size={band.document.size} generation={band.generation} events={band.events} disabled={replaying} mode={mode} marks={marks} onPaint={paint} onPattern={pattern}/><aside>
      <div className="mode-switch" role="tablist" aria-label="演化方式">
        <button role="tab" aria-selected={mode === 'life'} className={mode === 'life' ? 'active' : ''} disabled={replaying} onClick={() => switchMode('life')}>二态生命</button>
        <button role="tab" aria-selected={mode === 'reaction'} className={mode === 'reaction' ? 'active' : ''} disabled={replaying} onClick={() => switchMode('reaction')}>反应乐谱</button>
      </div>
      {mode === 'life'
        ? <RulesPanel rule={band.document.rule} disabled={replaying} onChange={rule => band.updateDocument({ ...band.current.current.document, rule })}/>
        : <ReactionPanel reactions={band.document.reactions} boundary={band.document.rule.boundary} disabled={replaying}
            onChange={reactions => band.updateDocument({ ...band.current.current.document, reactions })}
            onBoundary={boundary => band.updateDocument({ ...band.current.current.document, rule: { ...band.current.current.document.rule, boundary } })}/>}
      <MappingPanel voices={band.document.voices} notes={band.notes} disabled={replaying} mode={mode} onChange={voices => band.updateDocument({ ...band.current.current.document, voices })}/>
    </aside></div>
    {mode === 'reaction' && <ScorePanel view={reactionView} report={report} invalidCount={invalidCount} running={transport.running} replaying={replaying} onSelect={selectCombo} onAudition={() => { void audition(); }}/>}
    <RhythmPanel rhythm={band.document.rhythm} voices={band.document.voices} generation={band.generation} disabled={replaying} onChange={rhythm => band.updateDocument({ ...band.current.current.document, rhythm })}/>
    <RecordingPanel takes={archive.takes} recording={recording} frameCount={frameCount} replaying={replaying} replayIndex={replayIndex} status={archive.status} onRecord={() => {
      if (take.current) finishRecording();
      else { take.current = createTake(band.document.size, band.document.mode === 'reaction' ? 2 : 1); setRecording(true); setFrameCount(0); archive.setStatus('录制中，演奏或单步以写入每一代。'); }
    }} onReplay={beginReplay} onExport={exportPerformance} onDelete={archive.remove} onImport={archive.importTake}/>
    <footer className="page-footer"><span>出生与消亡，都是一次演奏。</span><span className="mono">BAND / JDK–047</span></footer>
  </main>;
}
