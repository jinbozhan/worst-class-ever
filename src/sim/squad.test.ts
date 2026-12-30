import { describe, expect, it } from 'vitest';
import { Held, Pressed } from '../core/command.ts';
import { pitchTo, yawTo } from '../core/vec.ts';
import { poseOf } from './pose.ts';
import type { Student } from './state.ts';
import { snackLook } from './systems/desk.ts';
import { createScene, PRANKSTERS } from './testing.ts';

type Scene = ReturnType<typeof createScene>;

function detain({ map, find }: Scene, id: string, zone = 0): Student {
  const s = find(id);
  const spot = map.detentionZones[zone];
  if (!spot) throw new Error('No zone');
  s.status = { kind: 'detained', zone, rescue: 0 };
  s.pos = { x: spot.x, y: 0, z: spot.z };
  return s;
}

function standBeside(s: Student, target: Student) {
  s.status = { kind: 'free', stance: 'stand' };
  s.pos = { ...target.pos, z: target.pos.z + 0.8 };
}

describe('罚站与解救', () => {
  it('没人救就一直站着，自己按什么都没用', () => {
    const scene = createScene();
    detain(scene, 's13');
    scene.run(60, { s13: { held: Held.interact }, teacher: { yaw: 0, held: Held.write } });
    expect(poseOf(scene.player).body).toBe('detained');
  });

  it('同伙按住 1 秒救出，松手则重来', () => {
    const scene = createScene();
    const caught = detain(scene, 's16');
    standBeside(scene.player, caught);
    const rescue = { s13: { held: Held.interact } };
    scene.run(0.8, rescue);
    scene.run(0.5);
    scene.run(0.8, rescue);
    expect(poseOf(caught).body).toBe('detained');
    scene.run(0.3, rescue);
    expect(poseOf(caught).body).toBe('standing');
  });

  it('普通同学救不了人，否则身份会暴露', () => {
    const scene = createScene();
    const caught = detain(scene, 's16');
    standBeside(scene.classmate, caught);
    scene.run(1.5, { [scene.classmate.id]: { held: Held.interact } });
    expect(poseOf(caught).body).toBe('detained');
  });

  it('全队罚站满 3 秒老师获胜；还有一人自由就继续', () => {
    const almost = createScene();
    PRANKSTERS.slice(1).forEach((id, zone) => detain(almost, id, zone));
    almost.run(5);
    expect(almost.state.outcome).toBeNull();

    const all = createScene();
    PRANKSTERS.forEach((id, zone) => detain(all, id, zone));
    all.run(3.1);
    expect(all.state.outcome?.reason).toBe('allDetained');
  });

  it('趴在罚站的同伙旁按 E 只救人，不会同时玩手机', () => {
    const scene = createScene();
    const caught = detain(scene, 's16');
    standBeside(scene.player, caught);
    scene.player.status = { kind: 'free', stance: 'crawl' };
    scene.run(0.8, { s13: { held: Held.interact } });
    expect(scene.player.task.sec).toBe(0);
  });

  it('五人全被抓，各站各的位置，不会重叠', () => {
    const scene = createScene();
    const { teacher } = scene.state;
    for (const id of PRANKSTERS) {
      const s = scene.find(id);
      s.status = { kind: 'stunned', left: 2, resume: { kind: 'seated', seat: s.seat } };
      s.pos = { ...teacher.pos, x: teacher.pos.x + 0.5 };
      scene.run(0.01, { teacher: { pressed: Pressed.arrest } });
      const { status } = scene.find(id);
      const zone = status.kind === 'escorted' ? scene.map.detentionZones[status.zone] : undefined;
      if (!zone) throw new Error('Not escorted');
      teacher.pos = { x: zone.x, y: 0, z: zone.z };
      scene.run(0.01);
    }
    const spots = scene.state.students
      .filter((s) => s.status.kind === 'detained')
      .map((s) => `${s.pos.x},${s.pos.z}`);
    expect(new Set(spots).size).toBe(PRANKSTERS.length);
  });
});

const FIDGETS = ['drink', 'sip', 'raiseHand', 'bend', 'whisper', 'drawer'] as const;

describe('普通同学的无辜动作', () => {
  it.each(FIDGETS.flatMap((id) => [false, true].map((book) => [id, book] as const)))(
    '%s 单次不会引发追捕，书立着（%s）也一样',
    (id, book) => {
      const scene = createScene();
      const { classmate: s, state } = scene;
      // 老师站在身旁看得最清楚
      state.teacher.pos = { x: s.pos.x + 1.1, y: 0, z: s.pos.z };
      const watch = () => scene.run(0.1, { teacher: { yaw: Math.PI / 2 } });
      s.fidget.left = 60;
      s.bookUp = book;
      for (let i = 0; i < 40; i++) watch();
      s.fidget = { id, left: scene.rules.fidget.sec[id] };
      s.drawerOpen = id === 'drawer' || id === 'sip';
      let peak = 0;
      for (let i = 0; i < 35; i++) {
        watch();
        peak = Math.max(peak, s.suspicion);
      }
      expect(peak).toBeLessThan(scene.rules.teacherAi.chaseAt);
      if (id !== 'raiseHand' && id !== 'bend') expect(peak).toBeGreaterThan(30);
      expect(s.drawerOpen).toBe(false);
    },
  );

  it('从抽屉拿水喝和偷喝可乐姿态一样，要走近看手里的东西才分得清', () => {
    const scene = createScene();
    const { player, classmate, rules } = scene;
    player.drawerOpen = true;
    classmate.drawerOpen = true;
    classmate.fidget = { id: 'sip', left: 5 };
    scene.run(0.5, { s13: { ...snackLook(rules, player.pos, 'cola'), held: Held.interact } });
    expect(player.task.active).toBe(true);
    expect(poseOf(player)).toEqual(poseOf(classmate));
  });

  it('开着抽屉被打晕，醒来后面向前方，不留下痕迹', () => {
    const scene = createScene();
    const { classmate: s, state, rules } = scene;
    s.drawerOpen = true;
    s.fidget = { id: 'drawer', left: 5 };
    scene.run(0.5);
    expect(s.yaw).not.toBe(0);
    const from = { ...state.teacher.pos, y: state.teacher.pos.y + rules.heights.teacherEye };
    const to = { ...s.pos, y: 1.05 };
    scene.run(0.6, {
      teacher: { yaw: yawTo(from, to), pitch: pitchTo(from, to), pressed: Pressed.throwChalk },
    });
    expect(poseOf(s)).toMatchObject({ body: 'stunned', drawerOpen: false });
    expect(s.yaw).toBe(0);
  });
});
