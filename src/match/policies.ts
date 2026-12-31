import { CAUTIOUS, GREEDY, SKILLED } from '../bots/student/config.ts';
import { StudentBot } from '../bots/student/StudentBot.ts';
import { TeacherBot } from '../bots/teacher/TeacherBot.ts';
import { Held, idleCommand, Pressed, type Command } from '../core/command.ts';
import type { NavGrid } from '../core/nav.ts';
import type { PranksterObservation, TeacherObservation } from '../core/observation.ts';
import type { RngState } from '../core/rng.ts';
import type { Match } from './match.ts';

/** 平衡测试用的模拟玩家。 */
export type PolicyName = 'idle' | 'reckless' | 'cautious' | 'skilled' | 'greedy';
export type TeacherPolicyName = 'idleTeacher' | 'humanTeacher';
export type Policy = (obs: PranksterObservation, dt: number) => Command;

const BOTS = { cautious: CAUTIOUS, skilled: SKILLED, greedy: GREEDY };

export function createPolicy(name: PolicyName, nav: NavGrid, rng: RngState): Policy {
  if (name === 'idle') return () => idleCommand();
  if (name === 'reckless') return eatNonstop;
  const bot = new StudentBot(BOTS[name], rng, nav);
  return (obs, dt) => bot.decide(obs, dt);
}

/** 不看老师，抽屉里有什么就吃什么。 */
function eatNonstop({ self }: PranksterObservation): Command {
  const snack = self.snacks.find((s) => s.ready);
  // 吃光了就关上再开
  if (self.pose.body === 'seated' && (!self.pose.drawerOpen || !snack)) {
    return { ...idleCommand(), pressed: Pressed.drawer };
  }
  const { yaw, pitch } = snack ?? idleCommand();
  return { ...idleCommand(yaw), pitch, held: Held.interact };
}

/** 拟人老师：与 AI 老师同样思路，但反应更慢、瞄不准。 */
export function createTeacherPolicy(
  name: TeacherPolicyName,
  match: Match,
  rng: RngState,
): (obs: TeacherObservation, dt: number) => Command {
  if (name === 'idleTeacher') return (obs) => idleCommand(obs.self.yaw);
  const config = { ...match.teacherConfig(), reactionSec: 0.6, aimError: 0.06 };
  const bot = new TeacherBot(config, rng, match.nav);
  return (obs, dt) => bot.decide(obs, dt);
}
