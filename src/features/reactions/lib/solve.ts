import type { Boundary, Grid, Reaction, ReactionInstance } from '../../../shared/types';
import { validateReaction, STATE_COUNT } from '../model/reaction';

/** 每个中心最多枚举的邻居分配方案数（超出按确定顺序截断） */
const MAX_VARIANTS = 32;
/** 每个冲突连通块最多保留的局部最优解数 */
const MAX_COMPONENT_SOLUTIONS = 24;
/** 全局最多列出的等价最优组合数 */
const MAX_COMBINATIONS = 24;
/** 精确搜索的递归步数预算，耗尽后确定性贪心兜底 */
const SEARCH_BUDGET = 120_000;
/** 超过该规模的冲突块直接贪心兜底，避免过深递归 */
const MAX_EXACT_COMPONENT = 64;

export interface ReactionSolve {
  candidates: ReactionInstance[];       // 本代全部申请
  combinations: ReactionInstance[][];   // 等价最优组合（受上限截断）
  totalCombinations: number;            // 等价最优组合的真实总数（封顶 9999）
  capped: boolean;                      // 组合列表被截断
  bounded: boolean;                     // 搜索预算耗尽，含贪心兜底
}

function writeCells(instance: ReactionInstance): number[] {
  // 同一实例消耗后又原地产出的格子（中心转化）只算一次写入
  return [...new Set([...instance.consumes, ...instance.products.map(p => p.index)])];
}

function keyOf(instance: ReactionInstance): string {
  const consumes = [...instance.consumes].sort((a, b) => a - b).join(',');
  const products = [...instance.products].sort((a, b) => a.index - b.index).map(p => `${p.index}:${p.state}`).join(',');
  return `${instance.reaction}@${instance.center}|${consumes}|${products}`;
}

/** pool 中按字典序取 k 个的全部组合，确定性顺序，受 cap 截断 */
function combinations(pool: number[], k: number, cap: { left: number }): number[][] {
  const out: number[][] = [];
  const chosen: number[] = [];
  function walk(start: number) {
    if (cap.left <= 0) return;
    if (chosen.length === k) { out.push([...chosen]); cap.left--; return; }
    for (let i = start; i <= pool.length - (k - chosen.length); i++) {
      chosen.push(pool[i]);
      walk(i + 1);
      chosen.pop();
      if (cap.left <= 0) return;
    }
  }
  walk(0);
  return out;
}

/**
 * 枚举反应在某个中心格的全部可用邻居分配（申请变体）。
 * 只读需求不影响写入足迹；消耗与产物落点的每种选择构成一个变体。
 */
export function candidatesAt(input: Grid, size: number, boundary: Boundary, reaction: Reaction, center: number): ReactionInstance[] {
  if (input[center] !== reaction.center) return [];
  const cx = center % size;
  const cy = Math.floor(center / size);
  const poolByState: number[][] = Array.from({ length: STATE_COUNT }, () => []);
  let outsideEmpty = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      let nx = cx + dx;
      let ny = cy + dy;
      if (boundary === 'wrap') {
        nx = (nx + size) % size;
        ny = (ny + size) % size;
      }
      if (nx < 0 || nx >= size || ny < 0 || ny >= size) { outsideEmpty++; continue; }
      poolByState[input[ny * size + nx]].push(ny * size + nx);
    }
  }
  const consumeNeeds = reaction.neighbors.filter(n => n.consume);
  const productNeeds = reaction.neighbors.filter(n => !n.consume && n.product !== 0);
  const readNeeds = reaction.neighbors.filter(n => !n.consume && n.product === 0);
  // 逐状态可行性：需要的格子不能超过现有格子
  for (let state = 1; state < STATE_COUNT; state++) {
    const need = consumeNeeds.filter(n => n.state === state).length + readNeeds.filter(n => n.state === state).length;
    if (need > poolByState[state].length) return [];
  }
  const emptyInGrid = poolByState[0].length;
  const readEmpty = readNeeds.filter(n => n.state === 0).length;
  if (productNeeds.length > emptyInGrid) return [];
  if (productNeeds.length + readEmpty > emptyInGrid + outsideEmpty) return [];
  const cap = { left: MAX_VARIANTS };
  // 消耗选择：按状态分组，组内无序组合，组间笛卡尔积
  let consumeVariants: number[][] = [[]];
  for (let state = 1; state < STATE_COUNT; state++) {
    const count = consumeNeeds.filter(n => n.state === state).length;
    if (count === 0) continue;
    const choices = combinations(poolByState[state], count, cap);
    const next: number[][] = [];
    for (const partial of consumeVariants) {
      for (const choice of choices) {
        next.push([...partial, ...choice]);
        if (next.length >= MAX_VARIANTS) break;
      }
      if (next.length >= MAX_VARIANTS) break;
    }
    consumeVariants = next;
  }
  // 产物落点：按产物状态分组，依次从剩余空格中选取
  const productGroups: { state: number; count: number }[] = [];
  for (let state = 1; state < STATE_COUNT; state++) {
    const count = productNeeds.filter(n => n.product === state).length;
    if (count > 0) productGroups.push({ state, count });
  }
  const productVariants: { index: number; state: number }[][] = [];
  function placeProducts(group: number, pool: number[], acc: { index: number; state: number }[]) {
    if (productVariants.length >= MAX_VARIANTS) return;
    if (group === productGroups.length) { productVariants.push(acc); return; }
    const { state, count } = productGroups[group];
    for (const choice of combinations(pool, count, cap)) {
      const rest = pool.filter(cell => !choice.includes(cell));
      placeProducts(group + 1, rest, [...acc, ...choice.map(index => ({ index, state }))]);
    }
  }
  placeProducts(0, poolByState[0], []);
  // 组装变体
  const instances: ReactionInstance[] = [];
  outer: for (const consumes of consumeVariants) {
    for (const products of productVariants) {
      const allConsumes = reaction.consumeCenter ? [center, ...consumes] : [...consumes];
      allConsumes.sort((a, b) => a - b);
      const allProducts = reaction.centerProduct !== 0 ? [{ index: center, state: reaction.centerProduct }, ...products] : [...products];
      allProducts.sort((a, b) => a.index - b.index);
      instances.push({ reaction: reaction.id, center, consumes: allConsumes, products: allProducts });
      if (instances.length >= MAX_VARIANTS) break outer;
    }
  }
  return instances;
}

interface ComponentResult {
  combos: number[][]; // 候选下标列表
  count: number;      // 局部最优解真实个数（可能超过 combos 长度）
  bounded: boolean;
}

function greedyComponent(order: number[], adj: Set<number>[]): number[] {
  const used = new Set<number>();
  const picked: number[] = [];
  for (const node of order) {
    let free = true;
    for (const other of adj[node]) if (used.has(other)) { free = false; break; }
    if (free) { picked.push(node); used.add(node); }
  }
  return picked;
}

/**
 * 在一个冲突连通块内枚举全部字典序最优独立集。
 * 目标向量：各优先级实例数从高到低逐级比较，先满足高优先级，末级即总反应数。
 */
function solveComponent(members: number[], adj: Set<number>[], priorities: number[], budget: { left: number }): ComponentResult {
  const order = [...members].sort((a, b) => priorities[b] - priorities[a] || a - b);
  if (members.length > MAX_EXACT_COMPONENT) {
    return { combos: [greedyComponent(order, adj)], count: 1, bounded: true };
  }
  const levels = [...new Set(members.map(i => priorities[i]))].sort((a, b) => b - a);
  const levelOf = new Map(levels.map((p, i) => [p, i]));
  const depth = levels.length;
  const suffix: number[][] = Array.from({ length: order.length + 1 }, () => new Array<number>(depth).fill(0));
  for (let i = order.length - 1; i >= 0; i--) {
    suffix[i] = [...suffix[i + 1]];
    suffix[i][levelOf.get(priorities[order[i]])!]++;
  }
  let best: number[] | null = null;
  let combos: number[][] = [];
  let count = 0;
  let bounded = false;
  const counts = new Array<number>(depth).fill(0);
  const chosen: number[] = [];
  const blocked = new Map<number, number>();
  function lexCompare(a: number[], b: number[]): number {
    for (let i = 0; i < depth; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    return 0;
  }
  function search(i: number): void {
    if (bounded) return;
    if (budget.left-- <= 0) { bounded = true; return; }
    if (best) {
      const upper = counts.map((c, k) => c + suffix[i][k]);
      if (lexCompare(upper, best) < 0) return;
    }
    if (i === order.length) {
      if (!best || lexCompare(counts, best) > 0) { best = [...counts]; combos = [chosen.slice()]; count = 1; }
      else if (lexCompare(counts, best) === 0) { count++; if (combos.length < MAX_COMPONENT_SOLUTIONS) combos.push(chosen.slice()); }
      return;
    }
    const node = order[i];
    if ((blocked.get(node) ?? 0) === 0) {
      chosen.push(node);
      counts[levelOf.get(priorities[node])!]++;
      for (const other of adj[node]) blocked.set(other, (blocked.get(other) ?? 0) + 1);
      search(i + 1);
      for (const other of adj[node]) blocked.set(other, (blocked.get(other) ?? 0) - 1);
      counts[levelOf.get(priorities[node])!]--;
      chosen.pop();
    }
    search(i + 1);
  }
  search(0);
  if (combos.length === 0) {
    bounded = true;
    combos = [greedyComponent(order, adj)];
    count = 1;
  }
  return { combos, count, bounded };
}

/**
 * 同代求解：所有反应从同一代输入提出申请，全局联合分配，
 * 同一格不被两次消耗、产物不占同格，逐级优先级字典序最优。
 */
export function solveReactions(input: Grid, size: number, reactions: Reaction[], boundary: Boundary): ReactionSolve {
  const valid = reactions.filter(reaction => validateReaction(reaction).length === 0);
  const candidates: ReactionInstance[] = [];
  const priorities: number[] = [];
  for (const reaction of valid) {
    for (let center = 0; center < input.length; center++) {
      if (input[center] !== reaction.center) continue;
      for (const instance of candidatesAt(input, size, boundary, reaction, center)) {
        candidates.push(instance);
        priorities.push(reaction.priority);
      }
    }
  }
  const n = candidates.length;
  const adj = Array.from({ length: n }, () => new Set<number>());
  const byCenter = new Map<number, number[]>();
  const byCell = new Map<number, number[]>();
  const push = (map: Map<number, number[]>, key: number, id: number) => {
    const list = map.get(key);
    if (list) list.push(id);
    else map.set(key, [id]);
  };
  candidates.forEach((instance, id) => {
    push(byCenter, instance.center, id);
    for (const cell of writeCells(instance)) push(byCell, cell, id);
  });
  const link = (ids: number[]) => {
    for (const a of ids) for (const b of ids) if (a !== b) { adj[a].add(b); adj[b].add(a); }
  };
  byCenter.forEach(link);
  byCell.forEach(link);
  const seen = new Array<boolean>(n).fill(false);
  const components: number[][] = [];
  for (let i = 0; i < n; i++) {
    if (seen[i]) continue;
    const stack = [i];
    seen[i] = true;
    const members: number[] = [];
    while (stack.length) {
      const node = stack.pop()!;
      members.push(node);
      for (const other of adj[node]) {
        if (!seen[other]) { seen[other] = true; stack.push(other); }
      }
    }
    components.push(members);
  }
  const budget = { left: SEARCH_BUDGET };
  let bounded = false;
  const results = components.map(members => {
    const result = solveComponent(members, adj, priorities, budget);
    if (result.bounded) bounded = true;
    return result;
  });
  let combinations: ReactionInstance[][] = [[]];
  let totalCombinations = 1;
  let capped = false;
  for (const result of results) {
    totalCombinations = Math.min(totalCombinations * result.count, 9999);
    if (result.count > result.combos.length) capped = true;
    const next: ReactionInstance[][] = [];
    outer: for (const partial of combinations) {
      for (const local of result.combos) {
        next.push([...partial, ...local.map(id => candidates[id])]);
        if (next.length >= MAX_COMBINATIONS) { capped = true; break outer; }
      }
    }
    combinations = next;
  }
  if (totalCombinations > combinations.length) capped = true;
  for (const combo of combinations) {
    combo.sort((a, b) => a.center - b.center || a.reaction.localeCompare(b.reaction));
  }
  return { candidates, combinations, totalCombinations, capped, bounded };
}

/** 应用选中的组合：先消耗后落产物，跨实例写入互不重叠 */
export function applyCombo(input: Grid, combo: ReactionInstance[]): Grid {
  const output = [...input];
  for (const instance of combo) {
    for (const cell of instance.consumes) output[cell] = 0;
    for (const product of instance.products) output[product.index] = product.state;
  }
  return output;
}

/** 重放校验：录制的组合必须能从原料合法提出且互不冲突 */
export function legalCombo(input: Grid, size: number, reactions: Reaction[], boundary: Boundary, combo: ReactionInstance[]): boolean {
  const valid = new Map(reactions.filter(reaction => validateReaction(reaction).length === 0).map(reaction => [reaction.id, reaction]));
  const seen = new Set<string>();
  for (const instance of combo) {
    const reaction = valid.get(instance.reaction);
    if (!reaction) return false;
    const key = keyOf(instance);
    if (seen.has(key)) return false;
    seen.add(key);
    if (!candidatesAt(input, size, boundary, reaction, instance.center).some(variant => keyOf(variant) === key)) return false;
  }
  const cells = new Set<number>();
  const centers = new Set<number>();
  for (const instance of combo) {
    if (centers.has(instance.center)) return false;
    centers.add(instance.center);
    for (const cell of writeCells(instance)) {
      if (cells.has(cell)) return false;
      cells.add(cell);
    }
  }
  return true;
}

export interface ConflictEntry {
  proposal: ReactionInstance;
  blockedBy: ReactionInstance[];
}

/** 落选申请及其冲突来源（与所选组合中哪些实例争格） */
export function conflictReport(candidates: ReactionInstance[], combo: ReactionInstance[]): ConflictEntry[] {
  const chosenKeys = new Set(combo.map(keyOf));
  const byCenter = new Map<number, ReactionInstance[]>();
  const byCell = new Map<number, ReactionInstance[]>();
  const push = (map: Map<number, ReactionInstance[]>, key: number, instance: ReactionInstance) => {
    const list = map.get(key);
    if (list) list.push(instance);
    else map.set(key, [instance]);
  };
  for (const instance of combo) {
    push(byCenter, instance.center, instance);
    for (const cell of writeCells(instance)) push(byCell, cell, instance);
  }
  const report: ConflictEntry[] = [];
  for (const proposal of candidates) {
    if (chosenKeys.has(keyOf(proposal))) continue;
    const blockers = new Map<string, ReactionInstance>();
    for (const instance of byCenter.get(proposal.center) ?? []) blockers.set(keyOf(instance), instance);
    for (const cell of writeCells(proposal)) {
      for (const instance of byCell.get(cell) ?? []) blockers.set(keyOf(instance), instance);
    }
    report.push({ proposal, blockedBy: [...blockers.values()] });
  }
  return report;
}

/** 两个实例争夺的格子（同中心或写入重叠） */
export function contestedCells(a: ReactionInstance, b: ReactionInstance): number[] {
  const mine = new Set(writeCells(a));
  const cells: number[] = [];
  if (a.center === b.center) cells.push(a.center);
  for (const cell of writeCells(b)) {
    if (mine.has(cell) && !cells.includes(cell)) cells.push(cell);
  }
  return cells;
}
