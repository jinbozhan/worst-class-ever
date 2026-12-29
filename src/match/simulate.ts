import { createStudentPolicy, type StudentPolicyName } from '../bots/policies/student.ts';
import type { Command } from '../core/command.ts';
import { deriveRng } from '../core/rng.ts';
import type { SimEvent } from '../sim/context.ts';
import { observeAsPrankster } from '../sim/observe.ts';
import { STEP_SEC } from '../sim/rules.ts';
import { PLAYER_ID } from '../sim/state.ts';
import { Match, type MatchConfig } from './match.ts';

export interface SimulationResult {
  match: Match;
  commands: Command[];
  events: SimEvent[];
}

/** 用模拟玩家无界面跑完一局。 */
export function simulate(config: MatchConfig, policyName: StudentPolicyName): SimulationResult {
  const match = new Match(config);
  const policy = createStudentPolicy(policyName, match.nav, deriveRng(config.seed, 'policy'));
  const player = match.state.students.find((s) => s.id === PLAYER_ID);
  if (!player) throw new Error('Match has no player');
  const commands: Command[] = [];
  const events: SimEvent[] = [];
  while (!match.state.outcome) {
    const command = policy(
      observeAsPrankster(match.state, match.map, match.rules, player),
      STEP_SEC,
    );
    commands.push(command);
    events.push(...match.step(command));
  }
  return { match, commands, events };
}
