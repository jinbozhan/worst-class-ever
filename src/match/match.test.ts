import { expect, it } from 'vitest';
import { observeAsTeacher } from '../sim/observe.ts';
import { Match } from './match.ts';
import { hashState, replay } from './replay.ts';
import { simulate } from './simulate.ts';

const config = { seed: 7, difficulty: 'homeroom' } as const;

it('录制的命令重放后，终局状态完全一致', () => {
  const { match, commands } = simulate(config, 'greedy');
  expect(hashState(replay(config, commands))).toBe(hashState(match.state));
});

it('不同种子的老师节奏不同，否则玩家背下时间表就能赢', () => {
  const rhythm = (seed: number) =>
    hashState(simulate({ ...config, seed, durationSec: 60 }, 'idle').match.state);
  expect(new Set([1, 2, 3, 4].map(rhythm)).size).toBe(4);
});

it('互换身份后老师看到的完全相同，AI 无法知道谁是捣蛋学生', () => {
  const view = (swap: boolean) => {
    const match = new Match(config);
    const [a, b] = match.state.students;
    if (!a || !b) throw new Error('No students');
    if (swap) [a.role, b.role] = [b.role, a.role];
    for (const s of match.state.students) s.seen = true;
    return observeAsTeacher(match.state, match.map, match.rules, []);
  };
  expect(view(true)).toEqual(view(false));
  expect(JSON.stringify(view(false))).not.toMatch(/role|prankster|task/);
});

it('看不见的学生不泄露姿态', () => {
  const match = new Match(config);
  const seen = observeAsTeacher(match.state, match.map, match.rules, []);
  expect(seen.students.every((s) => s.pose === null)).toBe(true);
});
