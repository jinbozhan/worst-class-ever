import type { Command } from '../core/command.ts';
import type { SimEvent, StepContext } from './context.ts';
import type { GameMap } from './map/classroom.ts';
import { STEP_SEC, type Rules } from './rules.ts';
import type { GameState } from './state.ts';
import { clockSystem } from './systems/clock.ts';
import { controlSystem } from './systems/control.ts';
import { detentionSystem } from './systems/detention.ts';
import { doorSystem } from './systems/doors.ts';
import { fidgetSystem } from './systems/fidget.ts';
import { interactionSystem } from './systems/interaction.ts';
import { itemSystem } from './systems/items.ts';
import { movementSystem } from './systems/movement.ts';
import { outcomeSystem } from './systems/outcome.ts';
import { perceptionSystem } from './systems/perception.ts';
import { postureSystem } from './systems/posture.ts';
import { projectileSystem } from './systems/projectiles.ts';
import { radarSystem } from './systems/radar.ts';
import { teacherActionsSystem } from './systems/teacherActions.ts';

/** 顺序即规则：先结算上一步的倒计时，再处理操作，最后感知与判胜负。 */
const SYSTEMS: readonly ((ctx: StepContext) => void)[] = [
  clockSystem,
  postureSystem,
  movementSystem,
  interactionSystem,
  teacherActionsSystem,
  itemSystem,
  projectileSystem,
  fidgetSystem,
  doorSystem,
  detentionSystem,
  radarSystem,
  perceptionSystem,
  controlSystem,
  outcomeSystem,
];

/** 推进一步，原地修改 state，返回本步发生的事件。 */
export function step(
  state: GameState,
  map: GameMap,
  rules: Rules,
  commands: ReadonlyMap<string, Command>,
): SimEvent[] {
  if (state.outcome) return [];
  const ctx: StepContext = { state, map, rules, commands, events: [], dt: STEP_SEC };
  for (const run of SYSTEMS) run(ctx);
  return ctx.events;
}
