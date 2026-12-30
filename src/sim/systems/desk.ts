import type { Box } from '../../core/geometry.ts';
import type { SnackId } from '../../core/observation.ts';
import { angleDelta, pitchTo, yawTo, type Vec3 } from '../../core/vec.ts';
import type { StepContext } from '../context.ts';
import type { GameMap } from '../map/classroom.ts';
import type { Rules } from '../rules.ts';
import type { GameState, Student } from '../state.ts';

export const SNACKS: readonly SnackId[] = ['chips', 'cola', 'burger'];

export function refillSystem({ state, dt }: StepContext): void {
  for (const s of state.students) {
    for (const id of SNACKS) s.refill[id] = Math.max(0, s.refill[id] - dt);
  }
}

export function snackPos(rules: Rules, seat: Vec3, id: SnackId): Vec3 {
  const at = rules.desk.snackAt[id];
  return { x: seat.x + at.x, y: seat.y + at.y, z: seat.z + at.z };
}

/** 坐着的人看向某种零食所需的视角。 */
export function snackLook(rules: Rules, seat: Vec3, id: SnackId): { yaw: number; pitch: number } {
  const eye = { ...seat, y: seat.y + rules.heights.seatedHead };
  const at = snackPos(rules, seat, id);
  return { yaw: yawTo(eye, at), pitch: pitchTo(eye, at) };
}

/** 准星对着的零食。规则、描边与提示共用。 */
export function aimedSnack(rules: Rules, s: Student): SnackId | null {
  if (s.status.kind !== 'seated' || !s.drawerOpen) return null;
  let best: SnackId | null = null;
  let bestOff = rules.desk.aimTolerance;
  for (const id of SNACKS) {
    if (s.refill[id] > 0) continue;
    const look = snackLook(rules, s.pos, id);
    const across = angleDelta(s.yaw, look.yaw) * Math.cos(look.pitch);
    const off = Math.hypot(across, s.pitch - look.pitch);
    if (off <= bestOff) [best, bestOff] = [id, off];
  }
  return best;
}

/** 所有立着的书，挡视线但不挡人。 */
export function standingBooks(state: GameState, map: GameMap, rules: Rules): Box[] {
  const { halfWidth, nearZ, farZ, bottom, top } = rules.desk.book;
  return state.students.flatMap((s) => {
    const seat = map.seats[s.seat];
    if (!s.bookUp || !seat) return [];
    return [
      {
        kind: 'books' as const,
        min: { x: seat.x - halfWidth, y: bottom, z: seat.z + farZ },
        max: { x: seat.x + halfWidth, y: top, z: seat.z + nearZ },
      },
    ];
  });
}
