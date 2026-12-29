import { describe, expect, it } from 'vitest';
import { Match } from '../src/match/match.ts';
import type { SimEvent } from '../src/sim/context.ts';
import { TEACHER_ID } from '../src/sim/state.ts';
import { projectCues, projectHud, projectWorld } from '../src/view/project.ts';

/** 老师玩家能得到的一切信息 */
function teacherSees(swap: boolean) {
  const match = new Match({ seed: 3, difficulty: 'homeroom', side: 'teacher' });
  const { state, map, rules } = match;
  const prankster = state.students.find((s) => s.role === 'prankster');
  const classmate = state.students.find((s) => s.role === 'classmate');
  if (!prankster || !classmate) throw new Error('No students');
  if (swap) [prankster.role, classmate.role] = [classmate.role, prankster.role];
  const events: SimEvent[] = [prankster, classmate].map((s) => ({
    type: 'stunned',
    student: s.id,
  }));
  return {
    world: projectWorld(state, map, rules),
    hud: projectHud(state, map, rules),
    cues: projectCues(events, TEACHER_ID),
  };
}

describe('老师方保密', () => {
  it('互换两人身份，老师得到的信息完全相同', () => {
    expect(teacherSees(true)).toEqual(teacherSees(false));
  });

  it('开局没有任何人被标记；抓到过的人才标记', () => {
    expect(teacherSees(false).world.students.some((s) => s.marked)).toBe(false);
  });

  it('不提示谁得手了，否则等于替老师抓人', () => {
    const done: SimEvent = { type: 'taskDone', student: 's13', task: 'snack', score: 120 };
    expect(projectCues([done], TEACHER_ID)).toEqual([]);
    expect(projectCues([done], 's13')).toHaveLength(1);
  });

  it('不能靠“谁在记笔记”认人：普通同学大多也在记', () => {
    const match = new Match({ seed: 3, difficulty: 'homeroom', side: 'teacher' });
    for (let i = 0; i < 300; i++) {
      match.step({ moveX: 0, moveZ: 0, yaw: Math.PI, pitch: 0, held: 0, pressed: 0 });
    }
    const classmates = match.state.students.filter((s) => s.role === 'classmate');
    expect(classmates.filter((s) => s.noting).length / classmates.length).toBeGreaterThan(0.4);
  });
});

it('学生方能看到队友标记，看不到雷达结果', () => {
  const { state, map, rules } = new Match({ seed: 3, difficulty: 'homeroom' });
  state.pings.push({ pos: { x: 0, y: 0, z: 0 }, left: 1 });
  const world = projectWorld(state, map, rules);
  expect(world.students.filter((s) => s.marked)).toHaveLength(4);
  expect(world.pings).toEqual([]);
});

it('午饭被吃、钳子被拿走后，画面里的物品随之消失', () => {
  const { state, map, rules } = new Match({ seed: 3, difficulty: 'homeroom' });
  expect(projectWorld(state, map, rules).spots).toMatchObject({ lunch: true, pliers: true });
  state.tasksDone.lunch = 1;
  state.tasksDone.pliers = 1;
  expect(projectWorld(state, map, rules).spots).toMatchObject({ lunch: false, pliers: false });
});

it('隐身的学生不出现在老师的画面里，队友仍看得见', () => {
  for (const side of ['teacher', 'prankster'] as const) {
    const { state, map, rules } = new Match({ seed: 3, difficulty: 'homeroom', side });
    const s = state.students.find((o) => o.id === 's16');
    if (!s) throw new Error('No student');
    s.hiddenSec = 3;
    const view = projectWorld(state, map, rules).students.find((o) => o.id === 's16');
    expect(view?.hidden).toBe(side === 'teacher');
  }
});
