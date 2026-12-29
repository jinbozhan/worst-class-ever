import { expect, it } from 'vitest';
import { simulate } from './simulate.ts';

const config = { difficulty: 'homeroom' } as const;

it.each([1, 2, 3])('挂机必输，且老师从不卡住（种子 %i）', (seed) => {
  const { match } = simulate({ ...config, seed }, 'idle');
  expect(match.state.outcome?.reason).toBe('timeUp');
  expect(match.stuckCount).toBe(0);
});

it.each([1, 2, 3])('莽撞玩家赢不了，还会有人出局（种子 %i）', (seed) => {
  const { match, events } = simulate({ ...config, seed }, 'reckless');
  expect(match.state.outcome?.winner).toBe('teacher');
  expect(events.some((e) => e.type === 'expelled')).toBe(true);
  expect(match.stuckCount).toBe(0);
});

it('熟练玩家能赢，说明目标分可达', () => {
  expect(simulate({ ...config, seed: 7 }, 'skilled').match.state.outcome?.winner).toBe('prankster');
});
