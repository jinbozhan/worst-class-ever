import { describe, expect, it } from 'vitest';
import { Held } from '../core/command.ts';
import type { Spot } from './map/classroom.ts';
import { poseOf } from './pose.ts';
import type { Student } from './state.ts';
import { resolveInteraction } from './systems/interaction.ts';
import { createSight } from './systems/perception.ts';
import { createScene } from './testing.ts';

type Scene = ReturnType<typeof createScene>;

function placeAt({ map }: Scene, s: Student, spot: Spot) {
  const at = map.spots[spot];
  s.status = { kind: 'free', stance: 'stand' };
  s.pos = { x: at.x, y: 0, z: at.z + (spot === 'graffiti' ? 0.5 : -0.5) };
}

describe('离座任务', () => {
  it.each(['graffiti', 'confiscated'] as const)('%s 全队共享次数，用完就没了', (spot) => {
    const scene = createScene();
    const { rules, state, player } = scene;
    const limit = rules.taskLimit[spot] ?? 0;
    placeAt(scene, player, spot);
    scene.run((rules.tasks[spot].sec + 0.1) * (limit + 1), {
      s13: { held: Held.interact },
      teacher: { yaw: 0 },
    });
    expect(state.tasksDone[spot]).toBe(limit);
    expect(state.score).toBe(limit * rules.tasks[spot].score);

    const mate = scene.find('s16');
    placeAt(scene, mate, spot);
    expect(resolveInteraction(state, scene.map, rules, mate)).toBeNull();
  });

  it('办公室的零食是单次最高分，否则没人愿意冒险离开教室', () => {
    const { confiscated, ...others } = createScene().rules.tasks;
    for (const t of Object.values(others)) expect(confiscated.score).toBeGreaterThan(t.score);
  });

  it('传纸条要有坐着的同伙，全队限 3 次，两次之间有冷却', () => {
    const scene = createScene();
    const write = { s13: { held: Held.passNote }, teacher: { yaw: 0 } };
    scene.run(5, write);
    expect(scene.state.tasksDone.note).toBe(1);
    scene.run(60, write);
    expect(scene.state.tasksDone.note).toBe(3);

    const alone = createScene();
    for (const s of alone.state.students) {
      if (s.role === 'prankster' && s.id !== 's13') s.status = { kind: 'free', stance: 'crawl' };
    }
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

it('自动门关着时挡视线，有人走近就开，走后关上', () => {
  const scene = createScene();
  const { state, map, rules, player } = scene;
  const door = map.doors[1];
  if (!door) throw new Error('No door');
  const x = (door.min.x + door.max.x) / 2;
  state.teacher.pos = { x, y: 0, z: 9 };
  state.teacher.yaw = Math.PI;
  const visible = () => createSight(state, map, rules)({ x, y: 1, z: 13.5 });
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
