import { expect, it } from 'vitest';
import { Held, idleCommand, Pressed } from '../core/command.ts';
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

it('中途开抽屉、架书、转视角后，重放仍一致', () => {
  const match = new Match({ ...config, durationSec: 30 });
  const commands = [];
  while (!match.state.outcome) {
    const n = match.state.step;
    const pressed = n % 400 === 200 ? Pressed.drawer : n === 300 ? Pressed.book : 0;
    const held = n % 300 < 200 ? Held.interact : Held.note;
    const command = { ...idleCommand(-1), pitch: -0.65, pressed, held };
    commands.push(command);
    match.step(command);
  }
  expect(match.state.students.find((s) => s.id === match.state.controlled)?.points).toBeGreaterThan(
    0,
  );
  expect(hashState(replay({ ...config, durationSec: 30 }, commands))).toBe(hashState(match.state));
});

it('老师模式的录像重放一致', () => {
  const { match, commands } = simulate({ ...config, durationSec: 60 }, 'humanTeacher');
  const replayed = replay({ ...config, side: 'teacher', durationSec: 60 }, commands);
  expect(hashState(replayed)).toBe(hashState(match.state));
});
