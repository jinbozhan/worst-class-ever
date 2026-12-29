import { has, Pressed } from '../../core/command.ts';
import { commandFor, type StepContext } from '../context.ts';

/** 切换玩家操作的人；当前这名退场时自动换到下一名。 */
export function controlSystem(ctx: StepContext): void {
  const { state } = ctx;
  const squad = state.students.filter((s) => s.role === 'prankster');
  const index = squad.findIndex((s) => s.id === state.controlled);
  const current = squad[index];
  if (!current) return;
  const wantsSwitch = has(commandFor(ctx, current.id, current.yaw).pressed, Pressed.switchMate);
  if (!wantsSwitch && current.status.kind !== 'expelled') return;
  const order = [...squad.slice(index + 1), ...squad.slice(0, index)];
  state.controlled = order.find((s) => s.status.kind !== 'expelled')?.id ?? state.controlled;
}
