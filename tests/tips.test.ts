import { expect, it } from 'vitest';
import { Held, idleCommand, Pressed, type Command } from '../src/core/command.ts';
import { Match } from '../src/match/match.ts';
import { advanceTip, tipText } from '../src/ui/tips.ts';
import { projectHud } from '../src/view/project.ts';

it('新手照着提示做，每条都能完成', () => {
  const match = new Match({ seed: 5, difficulty: 'intern', side: 'prankster' });
  // 只验证提示，不让老师打断
  match.state.teacher.stunSec = 60;
  const hud = () => projectHud(match.state, match.map, match.rules);
  const start = hud();
  let tip = 0;
  const act = (command: Partial<Command>, sec: number) => {
    for (let i = 0; i < sec * 60; i++) {
      match.step({ ...idleCommand(0), ...command, pressed: i === 0 ? (command.pressed ?? 0) : 0 });
      tip = advanceTip(tip, hud(), start);
    }
  };
  act({}, 1);
  match.state.score = 500;
  act({}, 0.1);
  expect(tip, '队友得分不算自己学会').toBe(0);
  act({ held: Held.interact }, 2.5);
  expect(tip).toBe(1);
  act({ pressed: Pressed.crawl }, 0.5);
  expect(tip).toBe(2);
  act({ pressed: Pressed.sit }, 0.5);
  expect(tip).toBe(3);
  act({ pressed: Pressed.switchMate }, 0.5);
  expect(tip).toBe(4);
  act({ pressed: Pressed.throwPlane }, 0.5);
  expect(tipText('prankster', tip, false)).toBeNull();
});
