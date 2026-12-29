import { expect, it } from 'vitest';
import { jointsFor } from '../src/render/joints.ts';

/** 老师靠姿态认人：任意两种动作至少有一处关节差得够大，隔几排也能分辨。 */
it('坐着时各动作彼此可辨', () => {
  const actions = [
    'none',
    'handToMouth',
    'lookDown',
    'write',
    'raiseHand',
    'whisper',
    'bend',
  ] as const;
  for (const a of actions) {
    for (const b of actions) {
      if (a >= b) continue;
      const [ja, jb] = [jointsFor('seated', a), jointsFor('seated', b)];
      const gap = Math.max(
        ...(Object.keys(ja) as (keyof typeof ja)[]).map((k) => Math.abs(ja[k] - jb[k])),
      );
      expect(gap, `${a} vs ${b}`).toBeGreaterThan(0.2);
    }
  }
});
