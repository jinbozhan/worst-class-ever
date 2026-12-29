import type { Command } from '../core/command.ts';
import type { GameState } from '../sim/state.ts';
import { Match, type MatchConfig } from './match.ts';

/** AI 由种子重算，因此只需要玩家命令。 */
export function replay(config: MatchConfig, commands: readonly Command[]): GameState {
  const match = new Match(config);
  for (const command of commands) match.step(command);
  return match.state;
}

/** 状态指纹（FNV-1a），用于比较两局是否逐帧一致。 */
export function hashState(state: GameState): string {
  let h = 0x811c9dc5;
  const text = JSON.stringify(state);
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}
