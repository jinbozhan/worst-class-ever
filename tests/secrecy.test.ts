import { beforeAll, describe, expect, it } from 'vitest';
import { idleCommand } from '../src/core/command.ts';
import { Match } from '../src/match/match.ts';
import type { SimEvent } from '../src/sim/context.ts';
import { poseOf } from '../src/sim/pose.ts';
import { createClassroom } from '../src/sim/map/classroom.ts';
import { createRules } from '../src/sim/rules.ts';
import { createState, TEACHER_ID } from '../src/sim/state.ts';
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
    const done: SimEvent = { type: 'taskDone', student: 's13', task: 'chips', score: 2 };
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

describe('老师看得到的动作不能直接认人', () => {
  const seen = { prankster: new Map<string, number>(), classmate: new Map<string, number>() };
  const total = { prankster: 0, classmate: 0 };
  const SEEDS = 30;
  const booksAtStart = { prankster: 0, classmate: 0 };
  const count = (role: 'prankster' | 'classmate', what: string) =>
    seen[role].set(what, (seen[role].get(what) ?? 0) + 1);
  const share = (role: 'prankster' | 'classmate', what: string) =>
    (seen[role].get(what) ?? 0) / total[role];

  beforeAll(() => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const match = new Match({ seed, difficulty: 'homeroom', side: 'teacher' });
      for (let i = 0; i < 60 * 60; i++) {
        match.step(idleCommand(i % 1200 < 600 ? 0 : Math.PI));
        for (const s of match.state.students) {
          if (i === 0 && s.bookUp) booksAtStart[s.role]++;
          const { body, action, bookUp, drawerOpen } = poseOf(s);
          if (body !== 'seated') continue;
          total[s.role]++;
          count(s.role, drawerOpen ? `${action}+drawer` : action);
          if (bookUp) count(s.role, 'book');
        }
      }
    }
  }, 180_000);

  it('捣蛋学生和普通同学做得出同样的动作，没有哪个动作只属于一方', () => {
    const kinds = (role: 'prankster' | 'classmate') => [...seen[role].keys()].sort();
    expect(kinds('prankster')).toEqual(kinds('classmate'));
  });

  it('架书的比例从开局第一刻起就相近', () => {
    const [p, c] = [booksAtStart.prankster / (SEEDS * 5), booksAtStart.classmate / (SEEDS * 23)];
    expect(Math.abs(p - c)).toBeLessThan(0.15);
    expect(Math.abs(share('prankster', 'book') - share('classmate', 'book'))).toBeLessThan(0.1);
  });

  it('捣蛋学生没作案时，发呆、写字和举手的比例与同学相差不到一倍', () => {
    for (const what of ['none', 'write', 'raiseHand', 'bend', 'handToMouth']) {
      const ratio = share('prankster', what) / share('classmate', what);
      expect(ratio, what).toBeGreaterThan(0.5);
      expect(ratio, what).toBeLessThan(2);
    }
  });
});

it('个人得分、排名和抽屉里的东西都不给老师', () => {
  const { state, map, rules } = new Match({ seed: 3, difficulty: 'homeroom', side: 'teacher' });
  for (const s of state.students) s.points = s.role === 'prankster' ? 9 : 0;
  const seen = JSON.stringify([projectWorld(state, map, rules), projectHud(state, map, rules)]);
  expect(seen).not.toMatch(/points|ranking|prankster/);
  expect(projectWorld(state, map, rules).drawer).toBeNull();
});

it('捣蛋学生的座位每局不同，否则老师玩几局就能背下来', () => {
  const map = createClassroom();
  const seats = (seed: number) =>
    createState(map, createRules('homeroom'), seed, 'teacher')
      .students.filter((s) => s.role === 'prankster')
      .map((s) => s.id);
  const rounds = Array.from({ length: 30 }, (_, seed) => seats(seed));
  expect(rounds.every((ids) => ids.length === 5)).toBe(true);
  // 每个有人坐的位置都有可能，不留“肯定不是”的座位
  expect(new Set(rounds.flat()).size).toBe(28);
  expect(seats(3)).toEqual(seats(3));
});

it('学生方能看到同伙标记', () => {
  const { state, map, rules } = new Match({ seed: 3, difficulty: 'homeroom' });
  expect(projectWorld(state, map, rules).students.filter((s) => s.marked)).toHaveLength(5);
});

it('没收的零食被拿走、黑板被涂鸦后，画面随之变化', () => {
  const { state, map, rules } = new Match({ seed: 3, difficulty: 'homeroom' });
  expect(projectWorld(state, map, rules)).toMatchObject({ confiscated: true, graffiti: 0 });
  state.tasksDone.confiscated = 1;
  state.tasksDone.graffiti = 2;
  expect(projectWorld(state, map, rules)).toMatchObject({ confiscated: false, graffiti: 2 });
});
