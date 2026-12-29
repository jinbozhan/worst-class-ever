import { expect, it } from 'vitest';
import { NavGrid } from './nav.ts';
import { MinHeap } from './heap.ts';
import type { Box } from './geometry.ts';

const bodies = { stand: { radius: 0.28, height: 1.6 }, crawl: { radius: 0.18, height: 0.5 } };
const bounds = { minX: 0, minZ: 0, maxX: 6, maxZ: 6 };
const table: Box = {
  kind: 'deskTop',
  min: { x: 0, y: 0.62, z: 2.5 },
  max: { x: 6, y: 0.75, z: 3.5 },
};
const wall: Box = { ...table, kind: 'wall', min: { ...table.min, y: 0 } };
const from = { x: 3, y: 0, z: 1 };
const to = { x: 3, y: 0, z: 5 };

it('桌底可以爬过去，但不能站着走过去', () => {
  const nav = new NavGrid(bounds, 0.125, [table], bodies);
  expect(nav.findPath(from, to, 'crawl')).not.toBeNull();
  expect(nav.findPath(from, to, 'stand')).toBeNull();
});

it('整面墙挡住时不可达，留出缺口后绕行', () => {
  expect(new NavGrid(bounds, 0.125, [wall], bodies).findPath(from, to, 'crawl')).toBeNull();
  const gap = { ...wall, max: { ...wall.max, x: 4.5 } };
  const path = new NavGrid(bounds, 0.125, [gap], bodies).findPath(from, to, 'stand');
  expect(Math.max(...(path ?? []).map((p) => p.x))).toBeGreaterThan(4.5);
});

it('堆按优先级从小到大弹出', () => {
  const heap = new MinHeap<number>();
  for (const n of [5, 3, 8, 1, 9, 2, 7]) heap.push(n, n);
  const out = Array.from({ length: 8 }, () => heap.pop());
  expect(out).toEqual([1, 2, 3, 5, 7, 8, 9, undefined]);
});
