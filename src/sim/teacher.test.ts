import { describe, expect, it } from 'vitest';
import { Held } from '../core/command.ts';
import { createScene } from './testing.ts';

const scene = () => createScene('teacher');

describe('板书义务', () => {
  it('逾期不写会掉体力，否则可以一直盯着学生', () => {
    const s = scene();
    const events = s.run(35.1);
    expect(events.some((e) => e.type === 'dutyMissed')).toBe(true);
    expect(s.state.teacher.stamina).toBe(100 - s.rules.teacher.boardDuty.penalty);
  });

  it('连续写满才算数，中途停笔不算', () => {
    const s = scene();
    const write = { teacher: { yaw: 0, held: Held.write } };
    s.run(3, write);
    s.run(0.1);
    s.run(3, write);
    expect(s.state.teacher.boardDue).toBeLessThan(30);
    s.run(1.1, write);
    expect(s.state.teacher.boardDue).toBeGreaterThan(34);
  });

  it('AI 老师没有这项惩罚，它有自己的板书节奏', () => {
    expect(
      createScene()
        .run(36)
        .some((e) => e.type === 'dutyMissed'),
    ).toBe(false);
  });
});
