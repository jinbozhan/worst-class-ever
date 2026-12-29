import { has, Pressed, type Command } from '../../core/command.ts';
import { aimVelocity, distance2d } from '../../core/vec.ts';
import { commandFor, isHittable, stun, type StepContext } from '../context.ts';
import { eyeHeight, poseOf } from '../pose.ts';
import { isResumable, type Student, type ThrownItem } from '../state.ts';

const MAX_FLIGHT_SEC = 10;
const THROW_BUTTONS: Record<ThrownItem, number> = {
  plane: Pressed.throwPlane,
  smoke: Pressed.throwSmoke,
  flash: Pressed.throwFlash,
  dart: Pressed.throwDart,
};

/** 道具由全队共用。 */
export function itemSystem(ctx: StepContext): void {
  for (const s of ctx.state.students) {
    if (s.role !== 'prankster' || !isResumable(s.status)) continue;
    const cmd = commandFor(ctx, s.id, s.yaw);
    if (cmd.pressed === 0) continue;
    for (const item of Object.keys(THROW_BUTTONS) as ThrownItem[]) {
      if (has(cmd.pressed, THROW_BUTTONS[item])) throwItem(ctx, s, item, cmd);
    }
    if (has(cmd.pressed, Pressed.useSpray)) spray(ctx, s);
    if (has(cmd.pressed, Pressed.usePliers)) pinch(ctx, s);
  }
}

function throwItem(ctx: StepContext, s: Student, item: ThrownItem, cmd: Command): void {
  const { state, rules } = ctx;
  if (state.items[item] <= 0) return;
  state.items[item] -= 1;
  const pos = { ...s.pos, y: s.pos.y + eyeHeight(poseOf(s), rules.heights) };
  const vel = aimVelocity(cmd, rules.items.speed[item]);
  state.projectiles.push({ kind: item, pos, vel, left: MAX_FLIGHT_SEC });
  ctx.events.push({ type: 'itemThrown', student: s.id, item, pos: { ...pos } });
}

function spray({ state, rules, events }: StepContext, s: Student): void {
  if (state.items.spray <= 0) return;
  state.items.spray -= 1;
  s.hiddenSec = rules.items.spray.sec;
  events.push({ type: 'sprayed', student: s.id, pos: { ...s.pos } });
}

/** 夹身边最近的人，叫声会引来老师。钳子不消耗。 */
function pinch(ctx: StepContext, s: Student): void {
  const { state, rules, events } = ctx;
  const { range, stunSec, cooldownSec, yelp } = rules.items.pliers;
  if (state.items.pliers <= 0 || state.pliersCooldown > 0) return;
  const [victim] = state.students
    .filter((o) => o !== s && isHittable(o.status) && distance2d(o.pos, s.pos) <= range)
    .sort((a, b) => distance2d(a.pos, s.pos) - distance2d(b.pos, s.pos));
  if (!victim) return;
  state.pliersCooldown = cooldownSec;
  stun(ctx, victim, stunSec);
  events.push({ type: 'sound', tag: 'yelp', pos: { ...victim.pos }, ...yelp });
}
