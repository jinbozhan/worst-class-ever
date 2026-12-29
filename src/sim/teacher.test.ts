import { describe, expect, it } from 'vitest';
import { Held, Pressed } from '../core/command.ts';
import { poseOf } from './pose.ts';
import { TEACHER_ID } from './state.ts';
import { createScene } from './testing.ts';

const scene = () => createScene('teacher');
const bodyOf = (s: ReturnType<typeof scene>, id: string) => poseOf(s.find(id)).body;

describe('黑板擦', () => {
  function eraserAt(x: number, z: number) {
    const s = scene();
    s.state.projectiles.push({
      kind: 'eraser',
      pos: { x, y: 0.3, z },
      vel: { x: 0, y: -1, z: 0 },
      left: 5,
    });
    s.run(0.5);
    return s;
  }

  it('打晕范围内所有人，不分身份', () => {
    const s = scene();
    const { pos } = s.player;
    const hit = eraserAt(pos.x + 0.7, pos.z);
    expect(bodyOf(hit, 's13')).toBe('stunned');
    expect(bodyOf(hit, 's14')).toBe('stunned');
    expect(bodyOf(hit, 's2')).toBe('seated');
  });

  it('隔着墙打不到教室里的人', () => {
    const outside = scene();
    outside.player.pos = { x: 0.5, y: 0, z: 5 };
    outside.player.status = { kind: 'free', stance: 'stand' };
    outside.state.projectiles.push({
      kind: 'eraser',
      pos: { x: -0.6, y: 0.3, z: 5 },
      vel: { x: 0, y: -1, z: 0 },
      left: 5,
    });
    outside.run(0.5);
    expect(poseOf(outside.player).body).toBe('standing');
  });
});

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

describe('点名册', () => {
  /** 让全班都处于同一情形，保证随机点到的人也是 */
  function callAll(setup: (s: ReturnType<typeof scene>) => void) {
    const s = scene();
    setup(s);
    const events = s.run(0.01, { [TEACHER_ID]: { pressed: Pressed.rollCall } });
    return { s, events, coughs: events.filter((e) => e.type === 'sound' && e.tag === 'cough') };
  }

  it('两人起立，2 秒后坐回去；老实坐着的不会呛咳', () => {
    const { s, coughs } = callAll(() => undefined);
    const standing = () => s.state.students.filter((o) => o.status.kind === 'called').length;
    expect(standing()).toBe(2);
    expect(coughs).toHaveLength(0);
    s.run(2.1);
    expect(standing()).toBe(0);
  });

  it('不在座位上的人会应声暴露', () => {
    const { coughs } = callAll((s) => {
      for (const o of s.state.students) o.status = { kind: 'free', stance: 'crawl' };
    });
    expect(coughs).toHaveLength(2);
  });

  it('按着作案键被点到会呛咳并中断', () => {
    const s = scene();
    const eat = Object.fromEntries(
      s.state.students.filter((o) => o.role === 'prankster').map((o) => [o.id, { held: 1 }]),
    );
    for (const o of s.state.students) {
      if (o.role === 'classmate') o.status = { kind: 'expelled' };
    }
    const events = s.run(0.01, { ...eat, [TEACHER_ID]: { pressed: Pressed.rollCall } });
    expect(events.filter((e) => e.type === 'sound' && e.tag === 'cough')).toHaveLength(2);
  });

  it('冷却期内不能再点', () => {
    const s = scene();
    const events = s.run(5, { [TEACHER_ID]: { pressed: Pressed.rollCall } });
    expect(events.filter((e) => e.type === 'rollCalled')).toHaveLength(1);
  });

  it('起立时被粉笔打中，醒来后仍回到座位', () => {
    const { s } = callAll(() => undefined);
    const called = s.state.students.find((o) => o.status.kind === 'called');
    if (!called) throw new Error('Nobody called');
    s.state.projectiles.push({
      kind: 'chalk',
      pos: { x: called.pos.x, y: 2, z: called.pos.z - 0.6 },
      vel: { x: 0, y: -12, z: 8 },
      left: 1,
    });
    s.run(0.2);
    expect(poseOf(called).body).toBe('stunned');
    s.run(2.6);
    expect(poseOf(called).body).toBe('seated');
  });
});

it('雷达只在开启期间标出声源', () => {
  const s = scene();
  const eat = { s13: { held: Held.interact } };
  s.run(1.5, eat);
  expect(s.state.pings).toHaveLength(0);
  s.run(0.01, { ...eat, [TEACHER_ID]: { pressed: Pressed.radar } });
  s.run(1.2, eat);
  expect(s.state.pings.length).toBeGreaterThan(0);
  s.run(6, eat);
  expect(s.state.pings).toHaveLength(0);
});
