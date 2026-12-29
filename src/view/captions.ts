import { distance2d, forward, type Vec3 } from '../core/vec.ts';
import type { Cue, CueKind, WorldView } from './project.ts';

export type SoundKind = CueKind | 'writing' | 'writingStopped' | 'steps';
export type Direction = 'front' | 'back' | 'left' | 'right' | 'here';

export interface Caption {
  kind: SoundKind;
  direction: Direction;
}

const HERE = 0.8;
const STEPS_RANGE = 6;
const SHOWN_SEC = 1.4;

/** 声源相对视线的方位。 */
export function directionOf(from: Vec3, yaw: number, to: Vec3): Direction {
  if (distance2d(from, to) < HERE) return 'here';
  const f = forward(yaw);
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const ahead = dx * f.x + dz * f.z;
  const right = dz * f.x - dx * f.z;
  if (Math.abs(ahead) >= Math.abs(right)) return ahead > 0 ? 'front' : 'back';
  return right > 0 ? 'right' : 'left';
}

/** 听得到什么就写什么，不提供耳朵得不到的信息。 */
export class Captions {
  private readonly shown = new Map<SoundKind, { direction: Direction; left: number }>();

  update(prev: WorldView, next: WorldView, cues: readonly Cue[], yaw: number, dt: number): void {
    for (const [kind, c] of this.shown) {
      c.left -= dt;
      if (c.left <= 0) this.shown.delete(kind);
    }
    const { self, teacher } = next;
    const show = (kind: SoundKind, pos: Vec3) => {
      this.shown.set(kind, { direction: directionOf(self.pos, yaw, pos), left: SHOWN_SEC });
    };
    for (const cue of cues) if (cue.pos) show(cue.kind, cue.pos);

    const writing = teacher.motion === 'write';
    if (writing) show('writing', teacher.pos);
    else if (prev.teacher.motion === 'write') {
      this.shown.delete('writing');
      show('writingStopped', teacher.pos);
    }
    const moved = distance2d(prev.teacher.pos, teacher.pos) > 0;
    if (moved && distance2d(self.pos, teacher.pos) < STEPS_RANGE) show('steps', teacher.pos);
  }

  list(): Caption[] {
    return [...this.shown].map(([kind, { direction }]) => ({ kind, direction }));
  }
}
