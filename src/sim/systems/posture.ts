import { has, Pressed } from '../../core/command.ts';
import { fits } from '../../core/geometry.ts';
import { distance2d } from '../../core/vec.ts';
import { commandFor, interrupt, type StepContext } from '../context.ts';
import type { Seat } from '../map/classroom.ts';
import type { Student } from '../state.ts';
import { rollItem } from './items.ts';

export function postureSystem(ctx: StepContext): void {
  for (const s of ctx.state.students) {
    const { pressed } = commandFor(ctx, s.id, s.yaw);
    if (has(pressed, Pressed.sit)) toggleSit(ctx, s);
    else if (has(pressed, Pressed.crawl)) toggleCrawl(ctx, s);
    if (s.status.kind !== 'seated') continue;
    if (has(pressed, Pressed.drawer)) {
      s.drawerOpen = !s.drawerOpen;
      if (s.drawerOpen) rollItem(ctx, s);
    }
    if (has(pressed, Pressed.book)) s.bookUp = !s.bookUp;
  }
}

function toggleSit(ctx: StepContext, s: Student): void {
  if (s.status.kind === 'seated') {
    const seat = ctx.map.seats[s.status.seat];
    if (!seat) return;
    s.pos = { x: seat.exit.x, y: 0, z: seat.exit.z };
    s.status = { kind: 'free', stance: 'stand' };
    interrupt(s);
  } else if (s.status.kind === 'free') {
    const seat = nearestFreeSeat(ctx, s);
    if (!seat) return;
    s.pos = { x: seat.x, y: 0, z: seat.z };
    if (seat.index !== s.seat) s.bookUp = false;
    s.seat = seat.index;
    s.status = { kind: 'seated', seat: seat.index };
    interrupt(s);
  }
}

function toggleCrawl(ctx: StepContext, s: Student): void {
  if (s.status.kind === 'seated' || (s.status.kind === 'free' && s.status.stance === 'stand')) {
    s.status = { kind: 'free', stance: 'crawl' };
    interrupt(s);
  } else if (s.status.kind === 'free') {
    if (fits(s.pos, ctx.rules.bodies.stand, ctx.map.boxes)) {
      s.status = { kind: 'free', stance: 'stand' };
      interrupt(s);
    } else {
      ctx.events.push({ type: 'standBlocked', student: s.id });
    }
  }
}

/** 座位归属按 seat 字段判断：同学离座时位置仍为其保留。 */
export function nearestFreeSeat(
  ctx: Pick<StepContext, 'state' | 'map' | 'rules'>,
  s: Student,
): Seat | null {
  const taken = new Set(ctx.state.students.filter((o) => o !== s).map((o) => o.seat));
  let best: Seat | null = null;
  let bestDist = ctx.rules.student.sitRange;
  for (const seat of ctx.map.seats) {
    const d = distance2d(seat.exit, s.pos);
    if (d < bestDist && !taken.has(seat.index)) {
      best = seat;
      bestDist = d;
    }
  }
  return best;
}
