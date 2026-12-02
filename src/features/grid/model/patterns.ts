import { emptyGrid } from '../../../shared/grid';
import type { Grid } from '../../../shared/types';
export type PatternName = 'garden' | 'gliders' | 'pulse' | 'random' | 'empty' | 'forest' | 'sparks' | 'embers';
export const lifePatterns: [PatternName, string][] = [['garden', '花园'], ['gliders', '滑翔'], ['pulse', '脉冲'], ['random', '随机'], ['empty', '清空']];
export const reactionPatterns: [PatternName, string][] = [['forest', '森林'], ['sparks', '星火'], ['embers', '余烬'], ['empty', '清空']];
function lcg(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export function makePattern(name: PatternName, size: number, seed = 47): Grid {
  const grid = emptyGrid(size);
  const put = (x: number, y: number, points: number[][]) => {
    for (const [dx, dy] of points) grid[((y + dy) % size) * size + (x + dx) % size] = 1;
  };
  const glider = [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]];
  if (name === 'garden') {
    for (const [x, y] of [[3, 3], [15, 3], [3, 15], [15, 15]]) put(x, y, [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]]);
    put(9, 9, glider);
  }
  if (name === 'gliders') {
    put(2, 2, glider);
    put(15, 3, glider);
    put(4, 15, glider);
    put(16, 16, glider);
  }
  if (name === 'pulse') {
    for (const [x, y] of [[5, 5], [17, 5], [5, 17], [17, 17]]) put(x, y, [[0, 0], [1, 0], [2, 0]]);
  }
  if (name === 'random') {
    const next = lcg(seed);
    for (let i = 0; i < grid.length; i++) grid[i] = next() < 0.24 ? 1 : 0;
  }
  if (name === 'forest') {
    const next = lcg(seed);
    for (let i = 0; i < grid.length; i++) grid[i] = next() < 0.52 ? 1 : 0;
    for (let k = 0; k < 6; k++) grid[Math.floor(next() * grid.length)] = 2;
  }
  if (name === 'sparks') {
    const next = lcg(seed);
    const middle = size / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const distance = Math.hypot(x - middle + 0.5, y - middle + 0.5);
        if (distance < size * 0.42 && next() < 0.72) grid[y * size + x] = 1;
      }
    }
    grid[Math.floor(middle) * size + Math.floor(middle)] = 2;
  }
  if (name === 'embers') {
    const next = lcg(seed);
    for (let i = 0; i < grid.length; i++) {
      const roll = next();
      grid[i] = roll < 0.22 ? 3 : roll < 0.5 ? 1 : 0;
    }
    for (let k = 0; k < 3; k++) grid[Math.floor(next() * grid.length)] = 2;
  }
  return grid;
}
