import { describe, expect, it } from 'vitest';
import { Held, Pressed } from '../core/command.ts';
import type { ItemId } from '../core/observation.ts';
import { distance2d, pitchTo, yawTo } from '../core/vec.ts';
import { deriveRng } from '../core/rng.ts';
import { aimedSlot, SNACKS, slotLook } from './systems/desk.ts';
import { createSight } from './systems/perception.ts';
import { createScene } from './testing.ts';

type Scene = ReturnType<typeof createScene>;
const AWAY = { yaw: 0 };
const WATCHING = { yaw: Math.PI };
const USE = { pressed: Pressed.useItem };

function give({ state }: Scene, item: ItemId, kind: 'drawer' | 'hand' = 'hand') {
  state.items.slot = { kind, item };
}

/** 反复开关抽屉，返回出现道具的次数；出现就清空，以便再抽。 */
function openTimes(scene: Scene, times: number, gapSec: number, id = 's13'): number {
  let found = 0;
  for (let i = 0; i < times; i++) {
    const events = scene.run(1 / 60, { [id]: { pressed: Pressed.drawer }, teacher: AWAY });
    found += events.filter((e) => e.type === 'itemFound').length;
    scene.state.items.slot = { kind: 'empty' };
    scene.find(id).drawerOpen = false;
    scene.state.timeLeft = 300;
    scene.state.items.waitSec = Math.max(0, scene.state.items.waitSec - gapSec);
  }
  return found;
}

describe('抽屉里出现道具', () => {
  it('大约四次出一件，三种都有机会', () => {
    const scene = createScene();
    const { dropProb, rollEverySec } = scene.rules.items;
    const share = openTimes(scene, 400, rollEverySec) / 400;
    expect(Math.abs(share - dropProb)).toBeLessThan(0.07);
    const kinds = new Set<string>();
    for (let seed = 0; seed < 60; seed++) {
      const s = createScene();
      s.state.items.rng = deriveRng(seed, 'items');
      s.run(1 / 60, { s13: { pressed: Pressed.drawer } });
      if (s.state.items.slot.kind !== 'empty') kinds.add(s.state.items.slot.item);
    }
    expect([...kinds].sort()).toEqual(['banana', 'dart', 'smoke']);
  });

  it('反复开关不能刷道具', () => {
    expect(openTimes(createScene(), 400, 0)).toBeLessThanOrEqual(1);
  });

  it('AI 同伙和当老师时都抽不到，否则老师会被一直定住', () => {
    expect(openTimes(createScene(), 200, 30, 's16')).toBe(0);
    expect(openTimes(createScene('teacher'), 200, 30)).toBe(0);
  });

  it('没拿走的道具关上抽屉后还在，不会因为躲老师而丢掉', () => {
    const scene = createScene();
    give(scene, 'dart', 'drawer');
    scene.player.drawerOpen = true;
    scene.run(1, { s13: { held: Held.note } });
    expect(scene.player.drawerOpen).toBe(false);
    expect(scene.state.items.slot).toEqual({ kind: 'drawer', item: 'dart' });
  });

  it('对准道具才拿得到，且不会和零食混淆', () => {
    const scene = createScene();
    const { player, rules, state } = scene;
    give(scene, 'smoke', 'drawer');
    player.drawerOpen = true;
    for (const id of [...SNACKS, 'item'] as const) {
      Object.assign(player, slotLook(rules, player.pos, id));
      expect(aimedSlot(rules, player, true)).toBe(id);
    }
    scene.run(0.1, { s13: { ...slotLook(rules, player.pos, 'chips'), held: Held.interact } });
    expect(state.items.slot.kind).toBe('drawer');
    scene.run(0.1, { s13: { ...slotLook(rules, player.pos, 'item'), held: Held.interact } });
    expect(state.items.slot).toEqual({ kind: 'hand', item: 'smoke' });
  });
});

describe('使用道具', () => {
  it('用一次就没了；抽屉开着时低着头，用不了', () => {
    const scene = createScene();
    give(scene, 'smoke');
    scene.player.drawerOpen = true;
    scene.run(1 / 60, { s13: USE });
    expect(scene.state.items.slot.kind).toBe('hand');
    scene.player.drawerOpen = false;
    scene.run(1 / 60, { s13: USE });
    expect(scene.state.items.slot.kind).toBe('empty');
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
