import { describe, expect, it } from 'vitest';
import { Held, Pressed } from '../core/command.ts';
import type { SnackId } from '../core/observation.ts';
import { pitchTo, yawTo } from '../core/vec.ts';
import { poseOf } from './pose.ts';
import { aimedSlot, SNACKS, slotLook } from './systems/desk.ts';
import { createSight } from './systems/perception.ts';
import { createScene } from './testing.ts';

type Scene = ReturnType<typeof createScene>;
const AWAY = { yaw: 0 };
const WATCHING = { yaw: Math.PI };

function eat({ rules, player }: Scene, id: SnackId) {
  return { ...slotLook(rules, player.pos, id), held: Held.interact };
}

describe('抽屉与零食', () => {
  it.each(SNACKS)('打开抽屉、对准 %s 按满时长才得分，并记到个人名下', (id) => {
    const scene = createScene();
    const { player, state, rules } = scene;
    scene.run(rules.tasks[id].sec + 0.1, { s13: eat(scene, id), teacher: AWAY });
    expect(state.score, '抽屉关着不能吃').toBe(0);
    player.drawerOpen = true;
    scene.run(rules.tasks[id].sec + 0.1, { s13: eat(scene, id), teacher: AWAY });
    expect(state.score).toBe(rules.tasks[id].score);
    expect(player.points).toBe(rules.tasks[id].score);
  });

  it('三种零食互不混淆；没对准就不能吃，否则准星没有意义', () => {
    const { player, rules } = createScene();
    player.drawerOpen = true;
    for (const id of SNACKS) {
      Object.assign(player, slotLook(rules, player.pos, id));
      expect(aimedSlot(rules, player)).toBe(id);
    }
    Object.assign(player, { yaw: 0, pitch: 0 });
    expect(aimedSlot(rules, player)).toBeNull();
  });

  it('吃掉的零食要重新打开抽屉才补满，每次打开都不会是空的', () => {
    const scene = createScene();
    const { player, state } = scene;
    player.drawerOpen = true;
    scene.run(20, { s13: eat(scene, 'chips'), teacher: AWAY });
    expect(state.tasksDone.chips).toBe(1);
    for (const id of SNACKS) {
      player.eaten = [...SNACKS];
      player.drawerOpen = false;
      scene.run(1 / 60, { s13: { pressed: Pressed.drawer }, teacher: AWAY });
      Object.assign(player, slotLook(scene.rules, player.pos, id));
      expect(aimedSlot(scene.rules, player)).toBe(id);
    }
  });

  it('松手保留进度，换一种零食从头开始', () => {
    const scene = createScene();
    const { player, state } = scene;
    player.drawerOpen = true;
    scene.run(3, { s13: eat(scene, 'burger'), teacher: AWAY });
    scene.run(1, { teacher: AWAY });
    scene.run(2.1, { s13: eat(scene, 'burger'), teacher: AWAY });
    expect(state.tasksDone.burger).toBe(1);

    scene.run(2, { s13: eat(scene, 'cola'), teacher: AWAY });
    scene.run(0.1, { s13: eat(scene, 'chips'), teacher: AWAY });
    scene.run(2, { s13: eat(scene, 'cola'), teacher: AWAY });
    expect(state.tasksDone.cola).toBe(0);
  });

  it('按住写字会关上抽屉，一个键就能掩饰过去', () => {
    const scene = createScene();
    scene.run(0.01, { s13: { pressed: Pressed.drawer } });
    expect(scene.player.drawerOpen).toBe(true);
    scene.run(0.1, { s13: { held: Held.note } });
    expect(scene.player.drawerOpen).toBe(false);
    expect(poseOf(scene.player).action).toBe('write');
  });

  it('离座和被打晕都会关上抽屉', () => {
    const scene = createScene();
    scene.player.drawerOpen = true;
    scene.run(0.01, { s13: { pressed: Pressed.sit } });
    expect(scene.player.drawerOpen).toBe(false);

    const hit = createScene();
    const { state, player, rules } = hit;
    player.drawerOpen = true;
    const from = { ...state.teacher.pos, y: state.teacher.pos.y + rules.heights.teacherEye };
    const to = { ...player.pos, y: 1.05 };
    hit.run(0.6, {
      teacher: { yaw: yawTo(from, to), pitch: pitchTo(from, to), pressed: Pressed.throwChalk },
    });
    expect(poseOf(player)).toMatchObject({ body: 'stunned', drawerOpen: false });
  });
});

describe('架书', () => {
  it('挡住讲台方向的视线，老师绕到侧面就能看到', () => {
    const scene = createScene();
    const { state, map, rules, player } = scene;
    const mouth = { ...player.pos, y: rules.heights.handToMouth };
    const sees = () => createSight(state, map, rules)(mouth);
    state.teacher.yaw = Math.PI;
    state.teacher.pos = { x: player.pos.x, y: 0.25, z: 1 };
    expect(sees()).toBe(true);
    player.bookUp = true;
    expect(sees()).toBe(false);
    state.teacher.pos = { x: player.pos.x + 1.1, y: 0, z: player.pos.z };
    state.teacher.yaw = Math.PI / 2;
    expect(sees()).toBe(true);
  });

  it('书立着会让老师略微起疑，但单凭这点不会来查看', () => {
    const scene = createScene();
    scene.player.bookUp = true;
    scene.run(20, { teacher: WATCHING });
    expect(scene.player.suspicion).toBeGreaterThan(0);
    expect(scene.player.suspicion).toBeLessThan(scene.rules.teacherAi.stareAt);
  });

  it('离座后书还立着，换到别的座位则不跟过去', () => {
    const scene = createScene();
    const { player, map } = scene;
    scene.run(0.01, { s13: { pressed: Pressed.book } });
    scene.run(0.01, { s13: { pressed: Pressed.sit } });
    expect(player.bookUp).toBe(true);
    const empty = map.seats[11];
    if (!empty) throw new Error('No seat');
    player.pos = { ...empty.exit, y: 0 };
    scene.run(0.01, { s13: { pressed: Pressed.sit } });
    expect(player.seat).toBe(11);
    expect(player.bookUp).toBe(false);
  });
});

it('讲台上的老师看得到走道边拉开的抽屉', () => {
  const scene = createScene();
  scene.player.drawerOpen = true;
  scene.state.teacher.pos = { x: scene.player.pos.x + 0.6, y: 0, z: 2 };
  scene.run(0.5, { teacher: WATCHING });
  expect(scene.player.suspicion).toBeGreaterThan(0);
});
