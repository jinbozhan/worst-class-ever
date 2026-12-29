import { describe, expect, it } from 'vitest';
import { Held, Pressed } from '../core/command.ts';
import { observeAsTeacher } from './observe.ts';
import { poseOf } from './pose.ts';
import type { FidgetId, Student } from './state.ts';
import { createScene } from './testing.ts';

type Scene = ReturnType<typeof createScene>;

function detain({ map, find }: Scene, id: string, zone = 0): Student {
  const s = find(id);
  const spot = map.detentionZones[zone];
  if (!spot) throw new Error('No zone');
  s.status = { kind: 'detained', zone, left: 30, escape: 0, rescue: 0 };
  s.pos = { x: spot.x, y: 0, z: spot.z };
  return s;
}

function standBeside(s: Student, target: Student) {
  s.status = { kind: 'free', stance: 'stand' };
  s.pos = { ...target.pos, z: target.pos.z + 0.8 };
}

describe('小队', () => {
  it('切换后由新的人听从玩家；跳过已出局的人', () => {
    const scene = createScene();
    scene.find('s16').status = { kind: 'expelled' };
    scene.run(0.01, { s13: { pressed: Pressed.switchMate } });
    expect(scene.state.controlled).toBe('s22');
  });

  it('正在操作的人出局时自动换人，玩家不会失去控制', () => {
    const scene = createScene();
    scene.player.status = { kind: 'expelled' };
    scene.run(0.01);
    expect(scene.state.controlled).toBe('s16');
  });

  it('按住 1 秒救出队友且不扣分，比自己开溜划算', () => {
    const scene = createScene();
    scene.state.score = 500;
    const caught = detain(scene, 's16');
    standBeside(scene.player, caught);
    scene.run(1.1, { s13: { held: Held.interact }, teacher: { yaw: 0 } });
    expect(poseOf(caught).body).toBe('standing');
    expect(scene.state.score).toBe(500);
  });

  it('普通同学救不了人，否则身份会暴露', () => {
    const scene = createScene();
    const caught = detain(scene, 's16');
    standBeside(scene.classmate, caught);
    scene.run(1.5, { [scene.classmate.id]: { held: Held.interact } });
    expect(poseOf(caught).body).toBe('detained');
  });

  it('全队罚站 3 秒老师获胜；只剩一人时仍有机会自己开溜', () => {
    const all = createScene();
    ['s13', 's16', 's22', 's25'].forEach((id, zone) => detain(all, id, zone));
    all.run(3.1);
    expect(all.state.outcome?.reason).toBe('allDetained');

    const last = createScene();
    for (const id of ['s16', 's22', 's25']) last.find(id).status = { kind: 'expelled' };
    detain(last, 's13');
    last.run(5);
    expect(last.state.outcome).toBeNull();
  });
});

it('趴在罚站的队友旁按 E 只救人，不会同时玩手机', () => {
  const scene = createScene();
  const caught = detain(scene, 's16');
  standBeside(scene.player, caught);
  scene.player.status = { kind: 'free', stance: 'crawl' };
  scene.run(0.8, { s13: { held: Held.interact } });
  expect(caught.status).toMatchObject({ kind: 'detained' });
  expect(scene.player.task.sec).toBe(0);
});

it('连续抓到四人，各站各的位置，不会重叠', () => {
  const scene = createScene();
  const { teacher } = scene.state;
  for (const id of ['s13', 's16', 's22', 's25']) {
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
  expect(new Set(spots).size).toBe(4);
});

describe('音乐阶段', () => {
  it('只有玩家亲手完成的任务加成，挂机靠队友没有好处', () => {
    const scoreBy = (id: string) => {
      const scene = createScene();
      scene.state.timeLeft = 60;
      scene.run(4.05, { [id]: { held: Held.interact }, teacher: { yaw: 0 } });
      return scene.state.score;
    };
    expect(scoreBy('s13')).toBe(180);
    expect(scoreBy('s16')).toBe(120);
  });
});

describe('道具', () => {
  it('纸飞机落地发声，足以打断写字的老师；用完为止', () => {
    const scene = createScene();
    const events = scene.run(1, { s13: { pressed: Pressed.throwPlane, pitch: -0.5 } });
    const sounds = events.filter((e) => e.type === 'sound');
    expect(sounds).toHaveLength(scene.rules.items.stock.plane);
    expect(sounds[0]?.loudness).toBeGreaterThanOrEqual(scene.rules.teacherAi.interruptBoardAt);
    expect(scene.state.items.plane).toBe(0);
  });

  it('烟雾挡住视线，散去后恢复', () => {
    const suspicionAfter = (smoke: boolean) => {
      const scene = createScene();
      if (smoke) scene.state.smokes.push({ pos: { ...scene.player.pos, y: 0.9 }, left: 1 });
      const eat = { s13: { held: Held.interact }, teacher: { yaw: Math.PI } };
      scene.run(0.9, eat);
      const during = scene.player.suspicion;
      scene.run(1, eat);
      return { during, after: scene.player.suspicion };
    };
    expect(suspicionAfter(true).during).toBe(0);
    expect(suspicionAfter(true).after).toBeGreaterThan(0);
    expect(suspicionAfter(false).during).toBeGreaterThan(0);
  });

  it('闪光弹让附近的老师看不见；隔墙无效', () => {
    const blindFrom = (x: number) => {
      const scene = createScene();
      scene.state.projectiles.push({
        kind: 'flash',
        pos: { x, y: 0.1, z: 3.5 },
        vel: { x: 0, y: -1, z: 0 },
        left: 5,
      });
      scene.state.teacher.pos = { x: 1, y: 0, z: 4 };
      scene.run(0.3);
      return scene.state.teacher.blindSec > 0;
    };
    expect(blindFrom(2)).toBe(true);
    expect(blindFrom(-1)).toBe(false);
  });

  it('普通同学不能用道具', () => {
    const scene = createScene();
    scene.run(0.1, { [scene.classmate.id]: { pressed: Pressed.throwSmoke } });
    expect(scene.state.items.smoke).toBe(scene.rules.items.stock.smoke);
  });
});

describe('普通同学的无辜动作', () => {
  function watch(id: FidgetId) {
    const scene = createScene();
    // 最靠近讲台的座位，怀疑涨得最快
    const front = scene.find('s2');
    front.fidget = { id, left: scene.rules.fidget.sec[id] };
    scene.run(3.5, { teacher: { yaw: Math.PI } });
    return scene;
  }

  it.each(['drink', 'raiseHand', 'bend', 'whisper'] as const)('%s 单次不会引发追捕', (id) => {
    const scene = createScene();
    const front = scene.find('s2');
    front.fidget = { id, left: scene.rules.fidget.sec[id] };
    let peak = 0;
    for (let i = 0; i < 35; i++) {
      scene.run(0.1, { teacher: { yaw: Math.PI } });
      peak = Math.max(peak, front.suspicion);
    }
    expect(peak).toBeLessThan(scene.rules.teacherAi.chaseAt);
    if (id === 'drink') expect(peak).toBeGreaterThan(0);
  });

  it('做完会停下，并安排下一次', () => {
    expect(watch('drink').find('s2').fidget.id).toBeNull();
  });

  it('老师看到的喝水与偷吃完全一样', () => {
    const poseSeen = (act: (scene: Scene) => void) => {
      const scene = createScene();
      act(scene);
      scene.player.seen = true;
      const seen = observeAsTeacher(scene.state, scene.map, scene.rules, []);
      return seen.students.find((s) => s.id === 's13');
    };
    expect(poseSeen((s) => (s.player.fidget.id = 'drink'))).toEqual(
      poseSeen((s) => (s.player.task.active = true)),
    );
  });
});
