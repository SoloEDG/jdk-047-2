import { useEffect, useRef } from 'react';
import type { CellEvent, EvolveMode, Grid } from '../../../shared/types';
import { regionAt } from '../../../shared/grid';
export interface ReactionMarks {
  consumed: number[];
  products: { index: number; state: number }[];
  rejected: number[];
}
interface Props {
  grid: Grid; size: number; events: CellEvent[]; disabled: boolean;
  mode: EvolveMode; brush: number; marks: ReactionMarks | null;
  onPaint: (from: number, to: number, value: number) => void;
}
const colors = ['#367e89', '#d77b60', '#7472a3', '#af8d4e'];
const stateColors = ['#e7e9eb', '#3f7d5d', '#e08a3c', '#71767f'];
export function GridCanvas({ grid, size, events, disabled, mode, brush, marks, onPaint }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<{ last: number; value: number } | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!context || !canvas) return;
    const step = canvas.width / size;
    context.clearRect(0, 0, canvas.width, canvas.height);
    const changed = new Map(events.map(event => [event.index, event.kind]));
    const consumed = new Set(marks?.consumed ?? []);
    const products = new Set((marks?.products ?? []).map(product => product.index));
    const rejected = new Set(marks?.rejected ?? []);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = y * size + x;
        const state = grid[index];
        const fill = mode === 'reaction'
          ? stateColors[state] ?? stateColors[0]
          : state ? colors[regionAt(x, y, size)] : changed.get(index) === 'death' ? '#dfbfb4' : '#e7e9eb';
        context.fillStyle = fill;
        const inset = state ? 2.4 : 1.8;
        context.beginPath();
        context.roundRect(x * step + inset, y * step + inset, step - inset * 2, step - inset * 2, state ? 4 : 2);
        context.fill();
        if (mode === 'life' && changed.get(index) === 'birth') {
          context.fillStyle = '#fff6df';
          context.beginPath();
          context.arc(x * step + step / 2, y * step + step / 2, 2.3, 0, Math.PI * 2);
          context.fill();
        }
        if (mode === 'reaction') {
          if (consumed.has(index)) {
            context.strokeStyle = '#c25a4d';
            context.lineWidth = 1.6;
            context.beginPath();
            context.arc(x * step + step / 2, y * step + step / 2, step / 2 - 3.4, 0, Math.PI * 2);
            context.stroke();
          }
          if (products.has(index)) {
            context.fillStyle = '#fff6df';
            context.beginPath();
            context.arc(x * step + step / 2, y * step + step / 2, 2.4, 0, Math.PI * 2);
            context.fill();
          }
          if (rejected.has(index)) {
            context.strokeStyle = '#8a4a44';
            context.lineWidth = 1.4;
            const cx = x * step + step / 2;
            const cyy = y * step + step / 2;
            context.beginPath();
            context.moveTo(cx - 3, cyy - 3); context.lineTo(cx + 3, cyy + 3);
            context.moveTo(cx + 3, cyy - 3); context.lineTo(cx - 3, cyy + 3);
            context.stroke();
          }
        }
      }
    }
    context.strokeStyle = '#bcc4ce';
    context.setLineDash([4, 6]);
    context.beginPath();
    context.moveTo(canvas.width / 2, 0); context.lineTo(canvas.width / 2, canvas.height);
    context.moveTo(0, canvas.height / 2); context.lineTo(canvas.width, canvas.height / 2);
    context.stroke();
  }, [grid, size, events, mode, marks]);
  function locate(event: React.PointerEvent<HTMLCanvasElement>): number {
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.min(size - 1, Math.max(0, Math.floor((event.clientX - box.left) / box.width * size)));
    const y = Math.min(size - 1, Math.max(0, Math.floor((event.clientY - box.top) / box.height * size)));
    return y * size + x;
  }
  function apply(index: number) {
    const current = stroke.current;
    if (!current) return;
    onPaint(current.last, index, current.value);
    current.last = index;
  }
  return <canvas ref={canvasRef} width={624} height={624} aria-label="24乘24演化网格，点击或拖动绘制细胞" role="img"
    onPointerDown={event => {
      if (disabled || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      const index = locate(event);
      const value = mode === 'reaction' ? (grid[index] === brush ? 0 : brush) : (grid[index] ? 0 : 1);
      stroke.current = { last: index, value };
      apply(index);
    }}
    onPointerMove={event => { if (!disabled && stroke.current) apply(locate(event)); }}
    onPointerUp={() => { stroke.current = null; }} onPointerCancel={() => { stroke.current = null; }} onLostPointerCapture={() => { stroke.current = null; }} />;
}
