import type { Reaction } from '../../../shared/types';

export const STATE_NAMES = ['空', '燃料', '激发', '灰烬'] as const;
export const STATE_COUNT = 4;
export const MAX_REACTIONS = 12;
export const MAX_NEIGHBORS = 8;
export const MAX_PRIORITY = 5;

export function createReaction(index: number): Reaction {
  return {
    id: crypto.randomUUID(),
    name: `反应${index + 1}`,
    center: 1,
    consumeCenter: true,
    centerProduct: 2,
    neighbors: [{ state: 2, consume: false, product: 0 }],
    instrument: 'bell',
    priority: 3,
  };
}

export function defaultReactions(): Reaction[] {
  return [
    { id: 'ignite', name: '点燃', center: 1, consumeCenter: true, centerProduct: 2,
      neighbors: [{ state: 2, consume: false, product: 0 }], instrument: 'drum', priority: 4 },
    { id: 'seed', name: '播撒', center: 2, consumeCenter: false, centerProduct: 0,
      neighbors: [{ state: 0, consume: false, product: 1 }], instrument: 'bell', priority: 3 },
    { id: 'burnout', name: '燃尽', center: 2, consumeCenter: true, centerProduct: 3,
      neighbors: [], instrument: 'pluck', priority: 2 },
    { id: 'regrow', name: '腐殖', center: 3, consumeCenter: true, centerProduct: 1,
      neighbors: [{ state: 1, consume: false, product: 0 }, { state: 1, consume: false, product: 0 }], instrument: 'bass', priority: 2 },
    { id: 'decay', name: '归尘', center: 3, consumeCenter: true, centerProduct: 0,
      neighbors: [], instrument: 'bass', priority: 1 },
  ];
}

/**
 * 守恒校验：反应消耗的每一格都必须有对应原料，产物必须落在空格，
 * 物质不能凭空产生，也不能不经声明就消失。未通过校验的反应不能投入演奏。
 */
export function validateReaction(reaction: Reaction): string[] {
  const errors: string[] = [];
  if (!Number.isInteger(reaction.center) || reaction.center < 1 || reaction.center >= STATE_COUNT) {
    errors.push('中心必须是燃料、激发或灰烬');
  }
  if (reaction.centerProduct !== 0 && !reaction.consumeCenter) {
    errors.push('中心有产物时必须消耗中心，物质不能凭空叠加');
  }
  if (reaction.neighbors.length > MAX_NEIGHBORS) {
    errors.push(`邻格需求最多 ${MAX_NEIGHBORS} 条`);
  }
  reaction.neighbors.forEach((need, index) => {
    if (need.consume && need.state === 0) errors.push(`第 ${index + 1} 条邻格是空格，无物可耗`);
    if (need.product !== 0 && need.state !== 0) errors.push(`第 ${index + 1} 条邻格的产物只能落在空格`);
  });
  const hasWrite = reaction.consumeCenter || reaction.neighbors.some(need => need.consume || need.product !== 0);
  if (!hasWrite) errors.push('反应没有任何消耗或产物，物质去向不明');
  return errors;
}
