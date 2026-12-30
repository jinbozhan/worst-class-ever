import type { Command } from '../../core/command.ts';
import { chance, next, range, type RngState } from '../../core/rng.ts';
import { angleDelta } from '../../core/vec.ts';
import type { StepContext } from '../context.ts';
import type { Rules } from '../rules.ts';
import type { FidgetId, Student } from '../state.ts';
import { snackLook } from './desk.ts';

const FIDGETS: readonly FidgetId[] = ['drink', 'sip', 'raiseHand', 'bend', 'whisper', 'drawer'];
/** 要开抽屉的动作，以及看向抽屉里的哪一处 */
const LOOK: Partial<Record<FidgetId, 'chips' | 'cola'>> = { sip: 'cola', drawer: 'chips' };
const TURN_RATE = 6;

/**
 * 没在忙的学生不时做些像作案的动作，让老师不能见动就抓。
 * AI 捣蛋学生也做同样的动作，否则谁喝水、举手，谁就是清白的。
 */
export function fidgetSystem({ state, rules, commands, dt }: StepContext): void {
  const rng = state.classRng;
  for (const s of state.students) {
    if (s.id === state.controlled || s.status.kind !== 'seated') continue;
    if (isBusy(s, commands.get(s.id))) {
      if (s.fidget.id) finish(s, rules, rng);
      continue;
    }
    s.fidget.left -= dt;
    if (s.fidget.left <= 0) {
      if (s.fidget.id) {
        finish(s, rules, rng);
        s.studious = chance(rng, rules.fidget.noteProb);
        s.bookUp = chance(rng, rules.fidget.bookProb);
      } else start(s, rules, rng);
    }
    const look = s.fidget.id && LOOK[s.fidget.id];
    if (look) {
      s.yaw += angleDelta(s.yaw, snackLook(rules, s.pos, look).yaw) * Math.min(1, TURN_RATE * dt);
    }
    s.noting = s.studious && !s.fidget.id;
  }
}

/** 正在按键，或自己开着抽屉挑零食。 */
function isBusy({ drawerOpen, fidget }: Student, command: Command | undefined): boolean {
  if (command && (command.held !== 0 || command.pressed !== 0)) return true;
  return drawerOpen && !(fidget.id && LOOK[fidget.id]);
}

function start(s: Student, rules: Rules, rng: RngState): void {
  const id = FIDGETS[Math.floor(next(rng) * FIDGETS.length)] ?? 'drink';
  s.fidget = { id, left: rules.fidget.sec[id] * range(rng, 0.7, 1) };
  if (LOOK[id]) s.drawerOpen = true;
}

function finish(s: Student, rules: Rules, rng: RngState): void {
  if (s.fidget.id && LOOK[s.fidget.id]) {
    s.drawerOpen = false;
    s.yaw = 0;
  }
  s.fidget = { id: null, left: range(rng, ...rules.fidget.everySec) };
}
