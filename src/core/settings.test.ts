import { expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings } from './settings.ts';

it('存储内容损坏时仍能进入游戏', () => {
  for (const bad of [null, '', '{', '[]', '3', '{"volume":"x","tips":7}']) {
    expect(parseSettings(bad)).toEqual(DEFAULT_SETTINGS);
  }
});

it('越界的数值收回到可用范围，避免鼠标失控', () => {
  const s = parseSettings('{"volume":9,"sensitivity":0}');
  expect(s.volume).toBe(1);
  expect(s.sensitivity).toBe(0.2);
});

it('保存后读回不变', () => {
  const s = { ...DEFAULT_SETTINGS, captions: true, tips: { prankster: false, teacher: true } };
  expect(parseSettings(JSON.stringify(s))).toEqual(s);
});
