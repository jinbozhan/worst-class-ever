import { describe, expect, it } from 'vitest';
import { Held, Pressed } from '../core/command.ts';
import type { ItemId } from '../core/observation.ts';
import { distance2d, pitchTo, yawTo } from '../core/vec.ts';
import { aimedSlot, SNACKS, slotLook } from './systems/desk.ts';
import { createSight } from './systems/perception.ts';
import { createScene } from './testing.ts';

type Scene = ReturnType<typeof createScene>;
const AWAY = { yaw: 0 };
const WATCHING = { yaw: Math.PI };
const USE = { pressed: Pressed.useItem };

function give({ state }: Scene, item: ItemId) {
  state.items.hand = item;
}

/** 反复打开抽屉，数每种惊喜出现几次；出现就清空，以便再抽。 */
function openTimes(scene: Scene, times: number, id = 's13'): Map<string, number> {
  const found = new Map<string, number>();
  for (let i = 0; i < times; i++) {
    for (const e of scene.run(1 / 60, { [id]: { pressed: Pressed.drawer }, teacher: AWAY })) {
      if (e.type === 'offerFound') found.set(e.offer, (found.get(e.offer) ?? 0) + 1);
    }
    scene.state.items.offer = null;
    scene.find(id).drawerOpen = false;
  }
  return found;
}

describe('抽屉里出现惊喜', () => {
  it('每次打开都可能出泡泡糖或道具，三种道具都有机会', () => {
    const scene = createScene();
    const { gumProb, dropProb } = scene.rules.items;
    const found = openTimes(scene, 600);
    expect([...found.keys()].sort()).toEqual(['banana', 'dart', 'gum', 'smoke']);
    const gum = found.get('gum') ?? 0;
    const all = [...found.values()].reduce((a, b) => a + b, 0);
    expect(Math.abs(gum / 600 - gumProb)).toBeLessThan(0.07);
    expect(Math.abs((all - gum) / 600 - dropProb)).toBeLessThan(0.07);
  });

  it('手里已有道具时只出泡泡糖，否则拿不走的道具会占着位置', () => {
    const scene = createScene();
    give(scene, 'dart');
    expect([...openTimes(scene, 200).keys()]).toEqual(['gum']);
  });

  it('AI 同伙和当老师时都没有，否则老师会被一直定住', () => {
    expect(openTimes(createScene(), 200, 's16').size).toBe(0);
    expect(openTimes(createScene('teacher'), 200).size).toBe(0);
  });

  it('没拿走的关上抽屉后还在，不会因为躲老师而丢掉', () => {
    const scene = createScene();
    scene.state.items.offer = 'dart';
    scene.player.drawerOpen = true;
    scene.run(1, { s13: { held: Held.note } });
    expect(scene.player.drawerOpen).toBe(false);
    scene.run(1 / 60, { s13: { pressed: Pressed.drawer } });
    expect(scene.state.items.offer).toBe('dart');
  });

  it('对准道具才拿得到，且不会和零食混淆', () => {
    const scene = createScene();
    const { player, rules, state } = scene;
    state.items.offer = 'smoke';
    player.drawerOpen = true;
    for (const id of [...SNACKS, 'item'] as const) {
      Object.assign(player, slotLook(rules, player.pos, id));
      expect(aimedSlot(rules, player, true)).toBe(id);
    }
    scene.run(0.1, { s13: { ...slotLook(rules, player.pos, 'chips'), held: Held.interact } });
    expect(state.items.hand).toBeNull();
    scene.run(0.1, { s13: { ...slotLook(rules, player.pos, 'item'), held: Held.interact } });
    expect(state.items).toMatchObject({ offer: null, hand: 'smoke' });
  });
});

describe('使用道具', () => {
  it('用一次就没了；抽屉开着时低着头，用不了', () => {
    const scene = createScene();
    give(scene, 'smoke');
    scene.player.drawerOpen = true;
    scene.run(1 / 60, { s13: USE });
    expect(scene.state.items.hand).toBe('smoke');
    scene.player.drawerOpen = false;
    scene.run(1 / 60, { s13: USE });
    expect(scene.state.items.hand).toBeNull();
    expect(scene.run(1, { s13: USE }).some((e) => e.type === 'itemUsed')).toBe(false);
  });

  it('被老师看见才会惹怀疑，所以要挑时机', () => {
    const after = (teacher: { yaw: number }) => {
      const scene = createScene();
      give(scene, 'smoke');
      Object.assign(scene.state.teacher, teacher);
      scene.run(1 / 60, { s13: USE, teacher });
      return scene.player.suspicion;
    };
    expect(after(AWAY)).toBe(0);
    expect(after(WATCHING)).toBeGreaterThan(35);
  });

  it('麻醉针要瞄准：射中定身 4 秒且期间不察觉动作，射偏无效', () => {
    const shoot = (offset: number) => {
      const scene = createScene();
      const { player, state } = scene;
      give(scene, 'dart');
      state.teacher.yaw = Math.PI;
      const eye = { ...player.pos, y: 1.2 };
      const chest = { ...state.teacher.pos, y: state.teacher.pos.y + 1.2 };
      const aim = { yaw: yawTo(eye, chest) + offset, pitch: pitchTo(eye, chest) };
      scene.run(1 / 60, { s13: { ...aim, ...USE }, teacher: WATCHING });
      scene.run(0.6, { teacher: WATCHING });
      return scene;
    };
    expect(shoot(0.5).state.teacher.stunSec).toBe(0);
    const hit = shoot(0);
    expect(hit.state.teacher.stunSec).toBeGreaterThan(3);
    const { state, map, rules, player } = hit;
    const point = { ...player.pos, y: 1.2 };
    expect(createSight(state, map, rules)(point)).toBe(false);
    const before = { ...state.teacher.pos };
    hit.run(1, { teacher: { yaw: Math.PI, moveZ: 1 } });
    expect(distance2d(state.teacher.pos, before)).toBe(0);
    hit.run(3, { teacher: WATCHING });
    expect(createSight(state, map, rules)(point)).toBe(true);
  });

  it('烟雾挡住老师视线，散去后恢复', () => {
    const scene = createScene();
    const { state, map, rules, player } = scene;
    give(scene, 'smoke');
    state.teacher.yaw = Math.PI;
    const point = { ...player.pos, y: 1.2 };
    expect(createSight(state, map, rules)(point)).toBe(true);
    const yaw = yawTo(player.pos, state.teacher.pos);
    scene.run(1 / 60, { s13: { yaw, ...USE }, teacher: WATCHING });
    scene.run(1, { teacher: WATCHING });
    expect(state.smokes).toHaveLength(1);
    expect(createSight(state, map, rules)(point)).toBe(false);
    scene.run(rules.items.smoke.sec, { teacher: WATCHING });
    expect(createSight(state, map, rules)(point)).toBe(true);
  });

  it('香蕉皮总会落在踩得到的地面上，老师踩到滑倒一次', () => {
    for (const yaw of [-0.6, -0.3, 0, 0.3, 0.6]) {
      const scene = createScene();
      const { state, rules } = scene;
      give(scene, 'banana');
      scene.run(1 / 60, { s13: { yaw, ...USE }, teacher: AWAY });
      scene.run(2, { teacher: AWAY });
      const [peel] = state.peels;
      if (!peel) throw new Error(`No peel at yaw ${yaw}`);
      expect(peel.pos.y, `yaw ${yaw}`).toBeLessThan(0.3);
      const inside = scene.map.boxes.some(
        ({ min, max }) =>
          min.y < 0.05 &&
          peel.pos.x > min.x &&
          peel.pos.x < max.x &&
          peel.pos.z > min.z &&
          peel.pos.z < max.z,
      );
      expect(inside, `yaw ${yaw}`).toBe(false);
      state.teacher.pos = { ...peel.pos };
      const events = scene.run(0.1, { teacher: AWAY });
      expect(events.filter((e) => e.type === 'slipped')).toHaveLength(1);
      expect(state.teacher.stunSec).toBeGreaterThan(rules.items.banana.stunSec - 0.2);
      expect(state.peels).toHaveLength(0);
    }
  });

  it('香蕉皮放久了会消失，不能一直堵着过道', () => {
    const scene = createScene();
    scene.state.peels = [{ pos: { x: 0.5, y: 0, z: 10 }, left: scene.rules.items.banana.sec }];
    scene.run(scene.rules.items.banana.sec + 0.1, { teacher: AWAY });
    expect(scene.state.peels).toHaveLength(0);
  });
});
