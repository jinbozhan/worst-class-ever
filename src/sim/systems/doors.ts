import type { Box } from '../../core/geometry.ts';
import { distance2d } from '../../core/vec.ts';
import type { StepContext } from '../context.ts';
import type { GameMap } from '../map/classroom.ts';
import type { GameState } from '../state.ts';

export function doorSystem({ state, map, rules, events, dt }: StepContext): void {
  const people = [state.teacher, ...state.students.filter((s) => s.status.kind !== 'expelled')];
  state.doors.forEach((door, i) => {
    const box = map.doors[i];
    if (!box) return;
    const pos = { x: (box.min.x + box.max.x) / 2, y: 1, z: (box.min.z + box.max.z) / 2 };
    if (people.some((p) => distance2d(p.pos, pos) <= rules.door.range)) {
      door.idleSec = 0;
      if (door.open) return;
      door.open = true;
      events.push({ type: 'sound', tag: 'door', pos, ...rules.door.sound });
    } else if (door.open) {
      door.idleSec += dt;
      if (door.idleSec >= rules.door.closeSec) door.open = false;
    }
  });
}

export function closedDoors(state: GameState, map: GameMap): Box[] {
  return map.doors.filter((_, i) => !state.doors[i]?.open);
}
