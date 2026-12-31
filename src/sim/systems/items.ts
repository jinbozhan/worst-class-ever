import { has, Pressed, type Command } from '../../core/command.ts';
import type { ItemId, OfferId } from '../../core/observation.ts';
import { next } from '../../core/rng.ts';
import { aimVelocity, distance2d } from '../../core/vec.ts';
import { commandFor, isHittable, type StepContext } from '../context.ts';
import { bodyPoints, eyeHeight, poseOf } from '../pose.ts';
import type { GameState, Lingering, Student } from '../state.ts';
import { createSight } from './perception.ts';

const ITEMS: readonly ItemId[] = ['smoke', 'dart', 'banana'];
const MAX_FLIGHT_SEC = 10;

export function itemSystem(ctx: StepContext): void {
  const { state, dt } = ctx;
  state.smokes = age(state.smokes, dt);
  state.peels = age(state.peels, dt);
  slip(ctx);
  const player = state.students.find((s) => s.id === state.controlled);
  if (!player || !canUseItem(state, player)) return;
  const cmd = commandFor(ctx, player.id, player.yaw);
  if (has(cmd.pressed, Pressed.useItem)) throwItem(ctx, player, cmd);
}

/** 每次打开抽屉，零食补满，玩家还可能得到惊喜。没拿的惊喜会留着。 */
export function restock({ state, rules, events }: StepContext, s: Student): void {
  s.eaten = [];
  const { items } = state;
  // AI 同伙没有，否则玩家当老师时会被一直定住
  if (s.id !== state.controlled || items.offer) return;
  const { gumProb, dropProb } = rules.items;
  const roll = next(items.rng);
  const item = ITEMS[Math.floor(next(items.rng) * ITEMS.length)] ?? 'smoke';
  if (roll < gumProb) items.offer = 'gum';
  else if (roll < gumProb + dropProb && !items.hand) items.offer = item;
  if (items.offer) events.push({ type: 'offerFound', student: s.id, offer: items.offer });
}

/** 抽屉里等着这个人的道具或泡泡糖。 */
export function offerFor({ items, controlled }: GameState, s: Student): OfferId | null {
  return s.id === controlled ? items.offer : null;
}

export function heldItem({ items, controlled }: GameState, s: Student): ItemId | null {
  return s.id === controlled ? items.hand : null;
}

export function takeItem({ state, events }: StepContext, s: Student, item: ItemId): void {
  state.items.offer = null;
  state.items.hand = item;
  events.push({ type: 'itemTaken', student: s.id, item });
}

/** 抽屉开着时正低着头，扔出去只会落在脚边。 */
export function canUseItem(state: GameState, s: Student): boolean {
  return heldItem(state, s) !== null && isHittable(s.status) && !s.drawerOpen;
}

function throwItem(ctx: StepContext, s: Student, cmd: Command): void {
  const { state, map, rules, events } = ctx;
  const item = heldItem(state, s);
  if (!item) return;
  state.items.hand = null;
  const pose = poseOf(s);
  const pos = { ...s.pos, y: s.pos.y + eyeHeight(pose, rules.heights) };
  const vel = aimVelocity(cmd, rules.items.speed[item]);
  state.projectiles.push({ kind: item, pos, vel, left: MAX_FLIGHT_SEC });
  events.push({ type: 'itemUsed', student: s.id, item, pos: { ...pos } });
  if (bodyPoints(pose, s.pos, rules.heights).some(createSight(state, map, rules))) {
    s.suspicion = Math.min(rules.suspicion.max, s.suspicion + rules.items.seenSuspicion);
  }
}

function slip({ state, rules, events }: StepContext): void {
  const { teacher: t } = state;
  const { radius, stunSec } = rules.items.banana;
  const peel = state.peels.find((p) => distance2d(p.pos, t.pos) <= radius);
  if (!peel || t.stunSec > 0) return;
  state.peels = state.peels.filter((p) => p !== peel);
  t.stunSec = stunSec;
  events.push({ type: 'slipped', pos: { ...t.pos } });
}

function age(list: readonly Lingering[], dt: number): Lingering[] {
  return list.map((l) => ({ ...l, left: l.left - dt })).filter((l) => l.left > 0);
}
