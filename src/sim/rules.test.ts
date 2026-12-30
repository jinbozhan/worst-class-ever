import { describe, expect, it } from 'vitest';
import { Held, Pressed } from '../core/command.ts';
import { fits } from '../core/geometry.ts';
import { pitchTo, yawTo } from '../core/vec.ts';
import { poseOf } from './pose.ts';
import type { Student } from './state.ts';
import { snackLook } from './systems/desk.ts';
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

/** 对准可乐的视角 */
const eating = ({ rules, player }: Scene) => snackLook(rules, player.pos, 'cola');

const types = (events: { type: string }[]) => events.map((e) => e.type);

describe('作案', () => {
  it('普通同学按住同样的键不会得分', () => {
    const scene = createScene();
    scene.classmate.drawerOpen = true;
    scene.run(6, { [scene.classmate.id]: { ...eating(scene), held: Held.interact } });
    expect(scene.state.score).toBe(0);
  });

  it('趴在桌底可以玩手机', () => {
    const scene = createScene();
    scene.run(0.02, { s13: { pressed: Pressed.crawl } });
    scene.run(5.1, { s13: { held: Held.interact } });
    expect(scene.state.tasksDone.phone).toBe(1);
  });

  it('作案时不能同时记笔记，否则一直按着记笔记没有代价', () => {
    const scene = createScene();
    scene.player.drawerOpen = true;
    scene.run(0.1, { s13: { ...eating(scene), held: Held.interact | Held.note } });
    expect(poseOf(scene.player).action).toBe('handToMouth');
    expect(scene.player.noting).toBe(false);
  });
});

describe('怀疑度', () => {
  it('同样的姿态和位置，涨幅与身份无关', () => {
    const grown = (role: Student['role']) => {
      const { state, map, rules, player } = createScene();
      player.role = role;
      player.drawerOpen = true;
      player.fidget.id = 'sip';
      const see = createSight(state, map, rules);
      return suspicionRate(poseOf(player), player.pos, state.teacher.pos, rules, see);
    };
    expect(grown('prankster')).toBeGreaterThan(0);
    expect(grown('classmate')).toBe(grown('prankster'));
  });

  it('老师面向黑板时偷吃不会被怀疑，转身后会', () => {
    const scene = createScene();
    scene.player.drawerOpen = true;
    const s13 = { ...eating(scene), held: Held.interact };
    scene.run(1, { s13, teacher: { yaw: 0 } });
    expect(scene.player.suspicion).toBe(0);
    scene.run(0.5, { s13, teacher: { yaw: Math.PI } });
    expect(scene.player.suspicion).toBeGreaterThan(0);
  });

  it('趴在课桌后面，讲台上的老师看不见', () => {
    const scene = createScene();
    scene.run(0.02, { s13: { pressed: Pressed.crawl } });
    scene.run(1, { teacher: { yaw: Math.PI } });
    expect(scene.player.suspicion).toBe(0);
    scene.run(1, { s13: { held: Held.peek }, teacher: { yaw: Math.PI } });
    expect(scene.player.suspicion).toBeGreaterThan(0);
  });

  it('记笔记让怀疑消退得更快', () => {
    const left = (held: number) => {
      const scene = createScene();
      scene.player.suspicion = 80;
      scene.run(2, { s13: { held } });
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
    expect(types(scene.run(0.02, { s13: { pressed: Pressed.crawl } }))).toContain('standBlocked');
    expect(poseOf(scene.player).body).toBe('crawling');
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7])('朝任意方向一直走都不会穿进障碍（方向 %i）', (n) => {
    const scene = createScene();
    scene.run(0.02, { s13: { pressed: Pressed.sit } });
    scene.run(6, { s13: { moveZ: 1, yaw: (n * Math.PI) / 4 } });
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
    scene.run(0.02, { s13: { pressed: Pressed.sit } });
    expect(poseOf(player).body).toBe('standing');
  });
});

describe('老师', () => {
  it('粉笔对普通同学与捣蛋学生效果相同，否则可以借此验明身份', () => {
    for (const id of ['s13', 's14']) {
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

it('时间耗尽而分数不够，老师获胜；结束后状态不再变化', () => {
  const scene = createScene();
  scene.state.timeLeft = 0.01;
  scene.run(0.02);
  expect(scene.state.outcome).toEqual({ winner: 'teacher', reason: 'timeUp' });
  const { step } = scene.state;
  scene.run(1);
  expect(scene.state.step).toBe(step);
});
