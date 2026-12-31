import { describe, expect, it } from 'vitest';
import { Held } from '../core/command.ts';
import type { SimEvent } from './context.ts';
import { slotLook } from './systems/desk.ts';
import { createScene } from './testing.ts';

const AWAY = { yaw: 0 };

function gumScene() {
  const scene = createScene();
  scene.state.items.offer = 'gum';
  scene.player.drawerOpen = true;
  const { rules, player } = scene;
  const blow = { ...slotLook(rules, player.pos, 'item'), held: Held.interact };
  const run = (sec: number, s13: object = blow) => scene.run(sec, { s13, teacher: AWAY });
  return { ...scene, blow, run };
}

const popped = (events: SimEvent[]) => events.some((e) => e.type === 'sound' && e.tag === 'gumPop');

describe('泡泡糖', () => {
  it('泡泡越大得分越快，比吃任何零食都划算', () => {
    const { state, rules, run } = gumScene();
    const gained = [1, 2, 3, 4].map(() => {
      const before = state.score;
      run(1);
      return state.score - before;
    });
    expect([...gained].sort((a, b) => a - b)).toEqual(gained);
    expect(gained[3]).toBeGreaterThan(gained[0] ?? 0);
    const { gum, burger } = rules.tasks;
    expect(gum.score / gum.sec).toBeGreaterThan((2 * burger.score) / burger.sec);
  });

  it('中途松手就收下已得的分，不出声，也不能接着吹', () => {
    const { state, player, run } = gumScene();
    const events = run(3);
    const { score } = state;
    expect(score).toBeGreaterThan(0);
    events.push(...run(0.1, {}));
    expect(popped(events)).toBe(false);
    expect(events.filter((e) => e.type === 'taskDone')).toHaveLength(1);
    run(2);
    expect(state.score).toBe(score);
    expect(player.points).toBe(score);
    expect(state.items.offer).toBeNull();
  });

  it('吹满得全分，但会爆响，老师离得远也听得到', () => {
    const { state, rules, run } = gumScene();
    const events = run(rules.tasks.gum.sec + 0.1);
    expect(state.score).toBe(rules.tasks.gum.score);
    expect(events.filter((e) => e.type === 'sound' && e.tag === 'gumPop')).toHaveLength(1);
    expect(rules.gum.pop.radius).toBeGreaterThan(rules.tasks.chips.radius);
  });

  it('误点一下不会浪费', () => {
    const { state, run } = gumScene();
    run(0.1);
    run(0.1, {});
    expect(state.items.offer).toBe('gum');
    expect(state.tasksDone.gum).toBe(0);
  });

  it('吹起来后可以抬头盯着老师，不必一直对准抽屉', () => {
    const { state, run } = gumScene();
    run(1);
    run(2, { yaw: 0, pitch: 0, held: Held.interact });
    expect(state.score).toBeGreaterThan(5);
  });

  it('被粉笔打晕就停下，已得的分还在', () => {
    const { state, player, run } = gumScene();
    run(3);
    const { score } = state;
    player.status = { kind: 'stunned', left: 2, resume: { kind: 'seated', seat: player.seat } };
    run(1);
    expect(state.score).toBe(score);
    expect(state.items.offer).toBeNull();
  });
});
