import { CAUTIOUS, GREEDY, SKILLED } from '../bots/student/config.ts';
import { StudentBot } from '../bots/student/StudentBot.ts';
import { Held, idleCommand, type Command } from '../core/command.ts';
import type { NavGrid } from '../core/nav.ts';
import type { PranksterObservation } from '../core/observation.ts';
import type { RngState } from '../core/rng.ts';

/** 平衡测试用的模拟玩家。 */
export type PolicyName = 'idle' | 'reckless' | 'cautious' | 'skilled' | 'greedy';
export type Policy = (obs: PranksterObservation, dt: number) => Command;

const BOTS = { cautious: CAUTIOUS, skilled: SKILLED, greedy: GREEDY };

export function createPolicy(name: PolicyName, nav: NavGrid, rng: RngState): Policy {
  if (name === 'idle') return () => idleCommand();
  if (name === 'reckless') return () => ({ ...idleCommand(), held: Held.interact });
  const bot = new StudentBot(BOTS[name], rng, nav);
  return (obs, dt) => bot.decide(obs, dt);
}
