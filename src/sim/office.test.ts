import { describe, expect, it } from 'vitest';
import { Held, Pressed } from '../core/command.ts';
import { poseOf } from './pose.ts';
import type { Spot } from './map/classroom.ts';
import type { Student } from './state.ts';
import { createSight } from './systems/perception.ts';
import { resolveInteraction } from './systems/interaction.ts';
import { createScene } from './testing.ts';

type Scene = ReturnType<typeof createScene>;

function placeAt({ map }: Scene, s: Student, spot: Spot) {
  const at = map.spots[spot];
  s.status = { kind: 'free', stance: 'stand' };
  s.pos = {
    x: at.x - (spot === 'pliers' ? 0.3 : 0),
    y: 0,
    z: at.z + (spot === 'chalkBox' ? 0.5 : -0.5),
  };
}

describe('特殊任务', () => {
  it.each([
    ['lunch', 'lunch', 350],
    ['chalkBox', 'chalkSwap', 220],
  ] as const)('%s 全队只能做一次', (spot, task, score) => {
    const scene = createScene();
    placeAt(scene, scene.player, spot);
    scene.run(5.1, { s13: { held: Held.interact } });
    expect(scene.state.score).toBe(score);
    expect(scene.state.tasksDone[task]).toBe(1);

    const mate = scene.find('s16');
    placeAt(scene, mate, spot);
    expect(resolveInteraction(scene.state, scene.map, scene.rules, mate)).toBeNull();
  });

  it('传纸条要有坐着的队友，全队限 3 次，两次之间有冷却', () => {
    const scene = createScene();
    const write = { s13: { held: Held.passNote }, teacher: { yaw: 0 } };
    scene.run(5, write);
    expect(scene.state.tasksDone.note).toBe(1);
    scene.run(60, write);
    expect(scene.state.tasksDone.note).toBe(3);

    const alone = createScene();
    for (const id of ['s16', 's22', 's25']) alone.find(id).status = { kind: 'expelled' };
    alone.run(5, write);
    expect(alone.state.tasksDone.note).toBe(0);
  });

  it('传纸条与交头接耳看起来一样', () => {
    const scene = createScene();
    scene.run(0.1, { s13: { held: Held.passNote } });
    scene.classmate.noting = false;
    scene.classmate.fidget.id = 'whisper';
    expect(poseOf(scene.player)).toEqual(poseOf(scene.classmate));
  });
});

describe('自动门', () => {
  it('关着时挡视线，有人走近就开，走后关上', () => {
    const scene = createScene();
    const { state, map, rules, player } = scene;
    const door = map.doors[1];
    if (!door) throw new Error('No door');
    const x = (door.min.x + door.max.x) / 2;
    state.teacher.pos = { x, y: 0, z: 9 };
    state.teacher.yaw = Math.PI;
    const inOffice = { x, y: 1, z: 13.5 };
    const visible = () => createSight(state, map, rules)(inOffice);
    expect(visible()).toBe(false);
    player.status = { kind: 'free', stance: 'stand' };
    player.pos = { x, y: 0, z: 11.2 };
    const events = scene.run(0.1, { teacher: { yaw: Math.PI } });
    expect(events.some((e) => e.type === 'sound' && e.tag === 'door')).toBe(true);
    expect(visible()).toBe(true);
    player.pos = { x: 5, y: 0, z: 11 };
    scene.run(2.2, { teacher: { yaw: Math.PI } });
    expect(visible()).toBe(false);
  });
});

describe('道具', () => {
  it('隐身时老师看不见也不起疑，时间到后恢复', () => {
    const scene = createScene();
    const eat = { s13: { held: Held.interact }, teacher: { yaw: Math.PI } };
    scene.run(0.01, { s13: { pressed: Pressed.useSpray } });
    scene.run(5.5, eat);
    expect(scene.player.suspicion).toBe(0);
    expect(scene.player.seen).toBe(false);
    scene.run(1.5, eat);
    expect(scene.player.suspicion).toBeGreaterThan(0);
  });

  it('麻醉针让老师 4 秒动弹不得', () => {
    const scene = createScene();
    const { teacher } = scene.state;
    scene.state.projectiles.push({
      kind: 'dart',
      pos: { x: teacher.pos.x, y: 1.5, z: teacher.pos.z + 2 },
      vel: { x: 0, y: 0, z: -16 },
      left: 5,
    });
    const { x } = teacher.pos;
    scene.run(3, { teacher: { moveX: 1, yaw: 0 } });
    expect(teacher.pos.x).toBeCloseTo(x, 0);
    expect(teacher.stunSec).toBeGreaterThan(0);
    scene.run(1.5);
    expect(teacher.stunSec).toBe(0);
  });

  it('钳子要先从办公室拿；夹人不分身份，叫声能打断写字的老师', () => {
    const scene = createScene();
    const { state, rules, player } = scene;
    const pinch = { s13: { pressed: Pressed.usePliers } };
    expect(scene.run(0.01, pinch)).toEqual([]);
    placeAt(scene, player, 'pliers');
    scene.run(0.6, { s13: { held: Held.interact } });
    expect(state.items.pliers).toBe(1);

    for (const id of ['s14', 's16']) {
      const victim = scene.find(id);
      player.pos = { ...victim.pos, z: victim.pos.z + 0.6 };
      scene.run(0.5);
      const events = scene.run(0.01, pinch);
      expect(poseOf(victim).body).toBe('stunned');
      const yelp = events.find((e) => e.type === 'sound');
      expect(yelp?.loudness).toBeGreaterThanOrEqual(rules.teacherAi.interruptBoardAt);
    }
  });
});
