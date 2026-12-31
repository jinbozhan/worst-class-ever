import type { Box } from '../../core/geometry.ts';
import type { SnackId } from '../../core/observation.ts';
import { angleDelta, pitchTo, yawTo, type Vec3 } from '../../core/vec.ts';
import type { StepContext } from '../context.ts';
import type { GameMap } from '../map/classroom.ts';
import type { Rules } from '../rules.ts';
import type { GameState, Student } from '../state.ts';

/** 抽屉里能对准的一处 */
export type DrawerSlot = SnackId | 'item';

export const SNACKS: readonly SnackId[] = ['chips', 'cola', 'burger'];

export function refillSystem({ state, dt }: StepContext): void {
  for (const s of state.students) {
    for (const id of SNACKS) s.refill[id] = Math.max(0, s.refill[id] - dt);
  }
}

export function slotPos(rules: Rules, seat: Vec3, id: DrawerSlot): Vec3 {
  const at = rules.desk.slotAt[id];
  return { x: seat.x + at.x, y: seat.y + at.y, z: seat.z + at.z };
}

/** 坐着的人看向抽屉里某处所需的视角。 */
export function slotLook(rules: Rules, seat: Vec3, id: DrawerSlot): { yaw: number; pitch: number } {
  const eye = { ...seat, y: seat.y + rules.heights.seatedHead };
  const at = slotPos(rules, seat, id);
  return { yaw: yawTo(eye, at), pitch: pitchTo(eye, at) };
}

/** 准星对着的零食或道具。规则、描边与提示共用。 */
export function aimedSlot(rules: Rules, s: Student, hasItem = false): DrawerSlot | null {
  if (s.status.kind !== 'seated' || !s.drawerOpen) return null;
  let best: DrawerSlot | null = null;
  let bestOff = rules.desk.aimTolerance;
  const snacks = SNACKS.filter((id) => s.refill[id] <= 0);
  for (const id of [...snacks, ...(hasItem ? (['item'] as const) : [])]) {
    const look = slotLook(rules, s.pos, id);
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
