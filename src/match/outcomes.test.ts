import { expect, it } from 'vitest';
import { simulate } from './simulate.ts';

const config = { difficulty: 'homeroom' } as const;

it.each([1, 2, 3])('挂机必输，且老师从不卡住（种子 %i）', (seed) => {
  const { match } = simulate({ ...config, seed }, 'idle');
  expect(match.state.outcome?.reason).toBe('timeUp');
  expect(match.teacher.stuckCount).toBe(0);
});

it.each([1, 2, 3])('莽撞玩家会被请出教室（种子 %i）', (seed) => {
  const { match } = simulate({ ...config, seed }, 'reckless');
  expect(match.state.outcome?.reason).toBe('allExpelled');
  expect(match.teacher.stuckCount).toBe(0);
});

it('熟练玩家能赢，说明目标分可达', () => {
  expect(simulate({ ...config, seed: 7 }, 'skilled').match.state.outcome?.winner).toBe('prankster');
});
