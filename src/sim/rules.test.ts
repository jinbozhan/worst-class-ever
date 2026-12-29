import { describe, expect, it } from 'vitest';
import { Held, Pressed } from '../core/command.ts';
import { fits } from '../core/geometry.ts';
import { pitchTo, yawTo } from '../core/vec.ts';
import { poseOf } from './pose.ts';
import type { Student } from './state.ts';
import { createSight, suspicionRate } from './systems/perception.ts';
import { createScene } from './testing.ts';

type Scene = ReturnType<typeof createScene>;

function throwAt({ state, rules }: Scene, s: Student) {
  const from = { ...state.teacher.pos, y: state.teacher.pos.y + rules.heights.teacherEye };
  const to = { ...s.pos, y: s.pos.y + 1.05 };
  return { yaw: yawTo(from, to), pitch: pitchTo(from, to), pressed: Pressed.throwChalk };
}

function stunNextToTeacher({ state }: Scene, s: Student) {
  s.status = { kind: 'stunned', left: 2, resume: { kind: 'seated', seat: s.seat } };
  s.pos = { ...state.teacher.pos, x: state.teacher.pos.x + 0.5 };
}

const types = (events: { type: string }[]) => events.map((e) => e.type);

describe('作案', () => {
  it('坐着按满时长得分；松手保留进度', () => {
    const scene = createScene();
    scene.state.teacher.yaw = 0;
    scene.run(2.5, { p0: { held: Held.interact } });
    scene.run(1);
    expect(scene.state.score).toBe(0);
    scene.run(1.6, { p0: { held: Held.interact } });
    expect(scene.state.score).toBe(scene.rules.tasks.snack.score);
  });

  it('普通同学按住同样的键不会得分', () => {
    const scene = createScene();
    scene.run(5, { [scene.classmate.id]: { held: Held.interact } });
    expect(scene.state.score).toBe(0);
  });

  it('趴下玩手机的分数高于坐着偷吃', () => {
    const scene = createScene();
    scene.run(0.02, { p0: { pressed: Pressed.crawl } });
    scene.run(6.1, { p0: { held: Held.interact } });
    expect(scene.state.tasksDone).toEqual({ snack: 0, phone: 1 });
  });

  it('作案时不能同时记笔记，否则一直按着记笔记没有代价', () => {
    const scene = createScene();
    scene.run(0.1, { p0: { held: Held.interact | Held.note } });
    expect(poseOf(scene.player).action).toBe('handToMouth');
    expect(scene.player.noting).toBe(false);
  });
});

describe('怀疑度', () => {
  it('同样的姿态和位置，涨幅与身份无关', () => {
    const { state, map, rules, player } = createScene();
    const see = createSight(state.teacher, map, rules);
    const pose = { body: 'seated', action: 'handToMouth' } as const;
    const rate = suspicionRate(pose, player.pos, state.teacher.pos, rules, see);
    player.role = 'classmate';
    expect(rate).toBeGreaterThan(0);
    expect(suspicionRate(poseOf(player), player.pos, state.teacher.pos, rules, see)).toBe(0);
  });

  it('老师面向黑板时偷吃不会被怀疑，转身后会', () => {
    const scene = createScene();
    scene.run(1, { p0: { held: Held.interact }, teacher: { yaw: 0 } });
    expect(scene.player.suspicion).toBe(0);
    scene.run(0.5, { p0: { held: Held.interact }, teacher: { yaw: Math.PI } });
    expect(scene.player.suspicion).toBeGreaterThan(0);
  });

  it('趴在课桌后面，讲台上的老师看不见', () => {
    const scene = createScene();
    scene.run(0.02, { p0: { pressed: Pressed.crawl } });
    scene.run(1, { teacher: { yaw: Math.PI } });
    expect(scene.player.suspicion).toBe(0);
    scene.run(1, { p0: { held: Held.peek }, teacher: { yaw: Math.PI } });
    expect(scene.player.suspicion).toBeGreaterThan(0);
  });

  it('记笔记让怀疑消退得更快', () => {
    const left = (held: number) => {
      const scene = createScene();
      scene.player.suspicion = 80;
      scene.run(2, { p0: { held } });
      return scene.player.suspicion;
    };
    expect(left(Held.note)).toBeLessThan(left(0));
  });
});

describe('姿态与移动', () => {
  it('在桌底不能站起来', () => {
    const scene = createScene();
    const desk = scene.map.boxes.find((b) => b.kind === 'deskTop');
    if (!desk) throw new Error('No desk');
    scene.player.status = { kind: 'free', stance: 'crawl' };
    scene.player.pos = {
      x: (desk.min.x + desk.max.x) / 2,
      y: 0,
      z: (desk.min.z + desk.max.z) / 2 + 0.05,
    };
    expect(types(scene.run(0.02, { p0: { pressed: Pressed.crawl } }))).toContain('standBlocked');
    expect(poseOf(scene.player).body).toBe('crawling');
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7])('朝任意方向一直走都不会穿进障碍（方向 %i）', (n) => {
    const scene = createScene();
    scene.run(0.02, { p0: { pressed: Pressed.sit } });
    scene.run(6, { p0: { moveZ: 1, yaw: (n * Math.PI) / 4 } });
    expect(fits(scene.player.pos, scene.rules.bodies.stand, scene.map.boxes)).toBe(true);
  });

  it('不能坐同学暂时离开的座位', () => {
    const scene = createScene();
    const { classmate, player, map } = scene;
    const seat = map.seats[classmate.seat];
    if (!seat) throw new Error('No seat');
    classmate.status = { kind: 'free', stance: 'stand' };
    classmate.pos = { x: 0.5, y: 0, z: 11 };
    player.status = { kind: 'free', stance: 'stand' };
    player.pos = { x: seat.exit.x, y: 0, z: seat.exit.z };
    scene.run(0.02, { p0: { pressed: Pressed.sit } });
    expect(poseOf(player).body).toBe('standing');
  });
});

describe('老师', () => {
  it('粉笔对普通同学与捣蛋学生效果相同，否则可以借此验明身份', () => {
    for (const id of ['p0', 'c14']) {
      const scene = createScene();
      const events = scene.run(0.6, { teacher: throwAt(scene, scene.find(id)) });
      expect(events.filter((e) => e.type === 'stunned')).toEqual([
        { type: 'stunned', student: id },
      ]);
    }
  });

  it('没用粉笔定住就动手，或抓了普通同学，都算误抓并受罚', () => {
    const early = createScene();
    early.player.pos = { ...early.state.teacher.pos };
    expect(types(early.run(0.02, { teacher: { pressed: Pressed.arrest } }))).toContain('misjudged');

    const wrong = createScene();
    stunNextToTeacher(wrong, wrong.classmate);
    expect(types(wrong.run(0.02, { teacher: { pressed: Pressed.arrest } }))).toContain('misjudged');
    expect(wrong.state.teacher.stamina).toBeLessThan(wrong.rules.teacher.maxStamina);
    expect(wrong.state.teacher.stunSec).toBeGreaterThan(0);
  });

  it('只有站在讲台面向黑板才能写字；写字恢复体力', () => {
    const scene = createScene();
    scene.state.teacher.stamina = 10;
    scene.run(1, { teacher: { held: Held.write, yaw: Math.PI } });
    expect(scene.state.teacher.stamina).toBe(10);
    scene.run(1, { teacher: { held: Held.write, yaw: 0 } });
    expect(scene.state.teacher.stamina).toBeGreaterThan(30);
  });

  it('体力耗尽后跑不动', () => {
    const scene = createScene();
    scene.state.teacher.stamina = 0;
    scene.run(0.1, { teacher: { moveZ: 1, yaw: Math.PI, held: Held.sprint } });
    expect(scene.state.teacher.motion).toBe('walk');
  });
});

describe('罚站', () => {
  function detain() {
    const scene = createScene();
    const zone = scene.map.detentionZones[0];
    if (!zone) throw new Error('No zone');
    scene.player.status = { kind: 'detained', zone: 0, left: 30, escape: 0 };
    scene.player.pos = { x: zone.x, y: 0, z: zone.z };
    scene.state.score = 500;
    return scene;
  }

  it('只有老师在写字时才能开溜，并扣分', () => {
    const scene = detain();
    const p0 = { held: Held.interact };
    scene.run(4, { p0, teacher: { yaw: Math.PI } });
    expect(poseOf(scene.player).body).toBe('detained');
    scene.run(4.2, { p0, teacher: { yaw: 0, held: Held.write } });
    expect(poseOf(scene.player).body).toBe('standing');
    expect(scene.state.score).toBe(500 - scene.rules.detention.escapePenalty);
  });

  it('罚站到时间就被请出教室，老师获胜', () => {
    const scene = detain();
    scene.run(30.1);
    expect(scene.state.outcome).toEqual({ winner: 'teacher', reason: 'allExpelled' });
  });

  it('前两次被抓押去罚站，第三次直接出局', () => {
    const scene = createScene();
    stunNextToTeacher(scene, scene.player);
    scene.run(0.02, { teacher: { pressed: Pressed.arrest } });
    expect(poseOf(scene.player).body).toBe('escorted');

    const last = createScene();
    last.player.caught = 2;
    stunNextToTeacher(last, last.player);
    last.run(0.02, { teacher: { pressed: Pressed.arrest } });
    expect(poseOf(last.player).body).toBe('expelled');
  });
});

it('时间耗尽而分数不够，老师获胜；结束后状态不再变化', () => {
  const scene = createScene();
  scene.state.timeLeft = 0.01;
  scene.run(0.02);
  expect(scene.state.outcome).toEqual({ winner: 'teacher', reason: 'timeUp' });
  const { step } = scene.state;
  scene.run(1);
  expect(scene.state.step).toBe(step);
});
