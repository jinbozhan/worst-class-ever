import { has, Pressed } from '../../core/command.ts';
import { aimVelocity } from '../../core/vec.ts';
import { commandFor, type StepContext } from '../context.ts';
import { eyeHeight, poseOf } from '../pose.ts';
import { isResumable, type ItemId } from '../state.ts';

const MAX_FLIGHT_SEC = 10;
const BUTTONS: Record<ItemId, number> = {
  plane: Pressed.throwPlane,
  smoke: Pressed.throwSmoke,
  flash: Pressed.throwFlash,
};

/** 道具由全队共用。 */
export function itemSystem(ctx: StepContext): void {
  const { state, rules } = ctx;
  for (const s of state.students) {
    if (s.role !== 'prankster' || !isResumable(s.status)) continue;
    const cmd = commandFor(ctx, s.id, s.yaw);
    for (const item of Object.keys(BUTTONS) as ItemId[]) {
      if (!has(cmd.pressed, BUTTONS[item]) || state.items[item] <= 0) continue;
      state.items[item] -= 1;
      const pos = { ...s.pos, y: s.pos.y + eyeHeight(poseOf(s), rules.heights) };
      const vel = aimVelocity(cmd, rules.items.speed[item]);
      state.projectiles.push({ kind: item, pos, vel, left: MAX_FLIGHT_SEC });
      ctx.events.push({ type: 'itemThrown', student: s.id, item, pos: { ...pos } });
    }
  }
}
