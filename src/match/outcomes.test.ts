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

// 单局有输有赢，具体胜率由平衡工具衡量
it('熟练玩家在几局内至少赢一次，说明目标分够得着', () => {
  const wins = (seed: number) =>
    simulate({ ...config, seed }, 'skilled').match.state.outcome?.winner === 'prankster';
  expect([1, 2, 3, 4, 5].some(wins)).toBe(true);
});

it('只会站着盯人的老师会输，否则老师模式没有游戏性', () => {
  const { match } = simulate({ ...config, seed: 1 }, 'idleTeacher');
  expect(match.state.outcome?.winner).toBe('prankster');
  expect(match.stuckCount).toBe(0);
});
