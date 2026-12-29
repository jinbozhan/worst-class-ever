import { describe, expect, it } from 'vitest';
import { chance, createRng, deriveRng, next, range } from './rng.ts';

const take = (seed: number, stream: string, n = 5) => {
  const rng = deriveRng(seed, stream);
  return Array.from({ length: n }, () => next(rng));
};

describe('rng', () => {
  it('同种子同名称得到相同序列', () => {
    expect(take(42, 'teacher')).toEqual(take(42, 'teacher'));
  });

  it('种子或名称不同则序列不同', () => {
    expect(take(42, 'teacher')).not.toEqual(take(43, 'teacher'));
    expect(take(42, 'teacher')).not.toEqual(take(42, 'npc'));
  });

  it('序列化后可从中断处继续', () => {
    const a = createRng(7);
    next(a);
    const b = JSON.parse(JSON.stringify(a)) as typeof a;
    expect(next(b)).toBe(next(a));
  });

  it('range 不越界，chance 频率接近给定概率', () => {
    const rng = createRng(1);
    let hits = 0;
    for (let i = 0; i < 10_000; i++) {
      const v = range(rng, 8, 14);
      expect(v).toBeGreaterThanOrEqual(8);
      expect(v).toBeLessThan(14);
      if (chance(rng, 0.25)) hits++;
    }
    expect(hits / 10_000).toBeCloseTo(0.25, 1);
  });
});
