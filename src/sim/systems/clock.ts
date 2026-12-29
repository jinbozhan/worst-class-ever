import type { StepContext } from '../context.ts';

export function clockSystem({ state, dt }: StepContext): void {
  state.step += 1;
  state.timeLeft = Math.max(0, state.timeLeft - dt);
  const t = state.teacher;
  t.chalkCooldown = Math.max(0, t.chalkCooldown - dt);
  t.boostSec = Math.max(0, t.boostSec - dt);
  t.stunSec = Math.max(0, t.stunSec - dt);
  t.eraserCooldown = Math.max(0, t.eraserCooldown - dt);
  t.rollCallCooldown = Math.max(0, t.rollCallCooldown - dt);
  t.radarCooldown = Math.max(0, t.radarCooldown - dt);
  t.radarSec = Math.max(0, t.radarSec - dt);
  for (const ping of state.pings) ping.left -= dt;
  state.pings = state.pings.filter((p) => p.left > 0);
  state.noteCooldown = Math.max(0, state.noteCooldown - dt);
  state.pliersCooldown = Math.max(0, state.pliersCooldown - dt);
  t.blindSec = Math.max(0, t.blindSec - dt);
  for (const smoke of state.smokes) smoke.left -= dt;
  state.smokes = state.smokes.filter((s) => s.left > 0);
  for (const s of state.students) {
    s.hiddenSec = Math.max(0, s.hiddenSec - dt);
    if (s.status.kind !== 'stunned' && s.status.kind !== 'called') continue;
    s.status.left -= dt;
    if (s.status.left <= 0) s.status = s.status.resume;
  }
}
