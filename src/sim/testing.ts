import { idleCommand, type Command } from '../core/command.ts';
import type { SimEvent } from './context.ts';
import { createClassroom } from './map/classroom.ts';
import { createRules, STEP_SEC, type Side } from './rules.ts';
import { createState, TEACHER_ID, type Student } from './state.ts';
import { step } from './step.ts';

/** 正式对局的座位随机；测试固定下来，才能断言具体位置 */
export const PRANKSTERS = ['s13', 's16', 's22', 's25', 's28'];

/** 测试用的一局：可直接摆放人物并推进若干秒。 */
export function createScene(side: Side = 'prankster') {
  const map = createClassroom();
  const rules = createRules('homeroom');
  const state = createState(map, rules, 1, side);
  for (const s of state.students) {
    s.role = PRANKSTERS.includes(s.id) ? 'prankster' : 'classmate';
    s.bookUp = false;
  }
  if (side === 'prankster') state.controlled = 's13';
  const find = (id: string): Student => {
    const s = state.students.find((o) => o.id === id);
    if (!s) throw new Error(`No student ${id}`);
    return s;
  };
  const run = (sec: number, commands: Record<string, Partial<Command>> = {}): SimEvent[] => {
    const all = new Map(
      Object.entries(commands).map(([id, c]) => [
        id,
        { ...idleCommand(id === TEACHER_ID ? state.teacher.yaw : 0), ...c },
      ]),
    );
    const events: SimEvent[] = [];
    for (let i = 0; i < Math.max(1, Math.round(sec / STEP_SEC)); i++) {
      events.push(...step(state, map, rules, all));
    }
    return events;
  };
  return { map, rules, state, find, run, player: find('s13'), classmate: find('s14') };
}
