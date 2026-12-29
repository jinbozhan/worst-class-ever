import { expect, it } from 'vitest';
import { forward } from '../src/core/vec.ts';
import { Match } from '../src/match/match.ts';
import { Captions, directionOf } from '../src/view/captions.ts';
import { projectWorld, type WorldView } from '../src/view/project.ts';

const origin = { x: 0, y: 0, z: 0 };

it('方位随视线转动：转身后，前方的声音变成后方', () => {
  const ahead = forward(0.4);
  const at = { x: ahead.x * 3, y: 0, z: ahead.z * 3 };
  expect(directionOf(origin, 0.4, at)).toBe('front');
  expect(directionOf(origin, 0.4 + Math.PI, at)).toBe('back');
  // 面向 -z 时，+x 在右手边
  expect(directionOf(origin, 0, { x: 3, y: 0, z: 0 })).toBe('right');
  expect(directionOf(origin, 0, { x: -3, y: 0, z: 0 })).toBe('left');
});

it('写字声一停立刻提示：这是老师要回头的信号', () => {
  const match = new Match({ seed: 1, difficulty: 'homeroom', side: 'prankster' });
  const idle = projectWorld(match.state, match.map, match.rules);
  const withMotion = (motion: WorldView['teacher']['motion']): WorldView => ({
    ...idle,
    teacher: { ...idle.teacher, motion },
  });
  const captions = new Captions();
  const kinds = () => captions.list().map((c) => c.kind);

  captions.update(withMotion('idle'), withMotion('write'), [], 0, 0.1);
  expect(kinds()).toEqual(['writing']);
  captions.update(withMotion('write'), withMotion('idle'), [], 0, 0.1);
  expect(kinds()).toEqual(['writingStopped']);
  captions.update(withMotion('idle'), withMotion('idle'), [], 0, 2);
  expect(kinds()).toEqual([]);
});
