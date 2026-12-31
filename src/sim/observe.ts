import type { Pose, PranksterObservation, TeacherObservation } from '../core/observation.ts';
import { distance2d } from '../core/vec.ts';
import type { SimEvent } from './context.ts';
import type { GameMap } from './map/classroom.ts';
import { poseOf } from './pose.ts';
import type { Rules } from './rules.ts';
import type { GameState, Student } from './state.ts';
import { SNACKS, slotLook } from './systems/desk.ts';
import { canPassNote, isTaskLeft } from './systems/interaction.ts';
import { heldItem, offerFor } from './systems/items.ts';
import { createSight, suspicionRate } from './systems/perception.ts';

/** 老师能感知到的一切。events 为上一步的事件，从中取出听得到的声音。 */
export function observeAsTeacher(
  state: GameState,
  map: GameMap,
  rules: Rules,
  events: readonly SimEvent[],
): TeacherObservation {
  const { teacher: t } = state;
  const escorted = state.students.find((s) => s.id === t.escorting);
  const zone =
    escorted?.status.kind === 'escorted' ? map.detentionZones[escorted.status.zone] : undefined;
  return {
    self: {
      pos: t.pos,
      yaw: t.yaw,
      stamina: t.stamina,
      chalkReady: t.chalkCooldown <= 0 && t.stamina >= rules.teacher.chalk.cost,
      writing: t.motion === 'write',
      stunned: t.stunSec > 0,
      escortTo: zone ?? null,
    },
    students: state.students.map((s) => ({
      id: s.id,
      pos: s.lastSeen,
      pose: s.seen ? poseOf(s) : null,
      suspicion: s.suspicion,
    })),
    heard: events.flatMap((e) =>
      e.type === 'sound' && distance2d(e.pos, t.pos) <= e.radius * rules.difficulty.hearingMult
        ? [{ pos: e.pos, loudness: e.loudness }]
        : [],
    ),
  };
}

export function observeAsPrankster(
  state: GameState,
  map: GameMap,
  rules: Rules,
  self: Student,
): PranksterObservation {
  const { teacher: t } = state;
  const pose = poseOf(self);
  // 偷吃时抽屉必然开着
  const guilty: Pose =
    pose.body === 'crawling'
      ? { ...pose, action: 'lookDown' }
      : { ...pose, action: 'handToMouth', drawerOpen: true };
  const seat = map.seats[self.seat];
  if (!seat) throw new Error(`Unknown seat ${self.seat}`);
  return {
    self: {
      id: self.id,
      pos: self.pos,
      pose,
      suspicion: self.suspicion,
      seat: seat.exit,
      snacks: SNACKS.map((id) => ({
        id,
        // 关着的抽屉一打开就补满
        ready: !self.drawerOpen || !self.eaten.includes(id),
        ...slotLook(rules, self.pos, id),
      })),
      offer: offerFor(state, self) ? slotLook(rules, self.pos, 'item') : null,
      item: heldItem(state, self),
      progress: self.task.sec / rules.tasks[self.task.id].sec,
    },
    mates: state.students
      .filter((s) => s.role === 'prankster' && s !== self)
      .map((s) => ({
        id: s.id,
        pos: s.pos,
        body: poseOf(s).body,
        playerControlled: s.id === state.controlled,
      })),
    canPassNote: canPassNote(state, rules, self),
    errands: [
      ...(isTaskLeft(state, rules, 'confiscated')
        ? [{ ...map.spots.confiscated, standing: false }]
        : []),
      ...(isTaskLeft(state, rules, 'graffiti') ? [{ ...map.spots.graffiti, standing: true }] : []),
    ],
    teacher: { pos: t.pos, yaw: t.yaw, motion: t.motion },
    exposed: suspicionRate(guilty, self.pos, t.pos, rules, createSight(state, map, rules)) > 0,
  };
}
