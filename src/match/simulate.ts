import type { Command } from '../core/command.ts';
import { deriveRng, type RngState } from '../core/rng.ts';
import type { SimEvent } from '../sim/context.ts';
import { observeAsPrankster } from '../sim/observe.ts';
import { STEP_SEC } from '../sim/rules.ts';
import { Match, type MatchConfig } from './match.ts';
import {
  createPolicy,
  createTeacherPolicy,
  type PolicyName,
  type TeacherPolicyName,
} from './policies.ts';

export interface SimulationResult {
  match: Match;
  commands: Command[];
  events: SimEvent[];
}

/** 用模拟玩家无界面跑完一局；扮演哪一方由策略决定。 */
export function simulate(
  config: Omit<MatchConfig, 'side'>,
  policyName: PolicyName | TeacherPolicyName,
): SimulationResult {
  const isTeacher = policyName === 'idleTeacher' || policyName === 'humanTeacher';
  const match = new Match({ ...config, side: isTeacher ? 'teacher' : 'prankster' });
  const rng = deriveRng(config.seed, 'policy');
  const decide = isTeacher
    ? playTeacher(match, policyName, rng)
    : playStudent(match, policyName, rng);
  const commands: Command[] = [];
  const events: SimEvent[] = [];
  while (!match.state.outcome) {
    const command = decide();
    commands.push(command);
    events.push(...match.step(command));
  }
  return { match, commands, events };
}

function playTeacher(match: Match, name: TeacherPolicyName, rng: RngState): () => Command {
  const policy = createTeacherPolicy(name, match, rng);
  return () => policy(match.observeTeacher(), STEP_SEC);
}

function playStudent(match: Match, name: PolicyName, rng: RngState): () => Command {
  const policy = createPolicy(name, match.nav, rng);
  const { state, map, rules } = match;
  return () => {
    const self = state.students.find((s) => s.id === state.controlled);
    if (!self) throw new Error('Match has no player');
    return policy(observeAsPrankster(state, map, rules, self), STEP_SEC);
  };
}
