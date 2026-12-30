import { expect, it } from 'vitest';
import { Held, idleCommand, Pressed, type Command } from '../src/core/command.ts';
import { Match } from '../src/match/match.ts';
import { snackLook } from '../src/sim/systems/desk.ts';
import { advanceTip, tipText } from '../src/ui/tips.ts';
import { projectHud } from '../src/view/project.ts';

it('新手照着提示做，每条都能完成', () => {
  const match = new Match({ seed: 5, difficulty: 'intern', side: 'prankster' });
  // 只验证提示，不让老师打断
  match.state.teacher.stunSec = 60;
  const hud = () => projectHud(match.state, match.map, match.rules);
  let tip = 0;
  const { rules, state } = match;
  const self = state.students.find((s) => s.id === state.controlled);
  if (!self) throw new Error('No player');
  const act = (command: Partial<Command>, sec: number) => {
    for (let i = 0; i < sec * 60; i++) {
      match.step({ ...idleCommand(0), ...command, pressed: i === 0 ? (command.pressed ?? 0) : 0 });
      tip = advanceTip(tip, hud());
    }
  };
  act({}, 1);
  expect(tip).toBe(0);
  act({ pressed: Pressed.drawer }, 0.5);
  expect(tip).toBe(1);
  state.score = 50;
  act({}, 0.1);
  expect(tip, '同伙得分不算自己学会').toBe(1);
  act({ ...snackLook(rules, self.pos, 'burger'), held: Held.interact }, 3);
  expect(tip).toBe(2);
  act({ held: Held.note }, 0.5);
  expect(tip).toBe(3);
  act({ pressed: Pressed.book }, 0.5);
  expect(tipText('prankster', tip, false)).toBeNull();
});
