import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { has, Held, Pressed } from '../core/command.ts';
import { PlayerInput } from './PlayerInput.ts';

const DRAWER = { yaw: -0.6, pitch: -0.7 };

describe('开抽屉时的操作', () => {
  let input: PlayerInput;
  let canvas: EventTarget;
  const lock: { pointerLockElement: EventTarget | null } = { pointerLockElement: null };
  const page = Object.assign(new EventTarget(), lock);
  const keyboard = new EventTarget();
  const send = (to: EventTarget, type: string, data: object) =>
    to.dispatchEvent(Object.assign(new Event(type), data));
  const steps = (n: number) => {
    for (let i = 0; i < n; i++) input.take();
  };

  beforeEach(() => {
    vi.stubGlobal('window', keyboard);
    vi.stubGlobal('document', page);
    canvas = new EventTarget();
    page.pointerLockElement = canvas;
    input = new PlayerInput(canvas as HTMLElement, 'prankster', () => undefined);
  });
  afterEach(() => {
    page.pointerLockElement = null;
    input.dispose();
    vi.unstubAllGlobals();
  });

  it('手搭在鼠标上难免微动，仍要低头看到抽屉，否则像是没打开', () => {
    input.glideTo(DRAWER);
    for (let i = 0; i < 60; i++) {
      send(page, 'mousemove', { movementX: i % 2 ? 1 : -1, movementY: 0 });
      steps(1);
    }
    expect(input.pitch).toBeCloseTo(DRAWER.pitch, 1);
    expect(input.yaw).toBeCloseTo(DRAWER.yaw, 1);
  });

  it('没抬完头又打开抽屉，关上后仍看回最初的方向，不会越看越低', () => {
    for (let i = 0; i < 10; i++) {
      const before = input.settled();
      input.glideTo(DRAWER);
      steps(8);
      input.glideTo(before);
      steps(8);
    }
    steps(60);
    expect(input.pitch).toBeCloseTo(0, 1);
  });

  it.each([
    ['写字', () => send(canvas, 'mousedown', { button: 2 }), Held.note],
    ['传纸条', () => send(keyboard, 'keydown', { code: 'KeyG' }), Held.passNote],
    [
      '触屏写字',
      () => {
        input.hold(Held.note, true);
      },
      Held.note,
    ],
  ])('还按着%s就开抽屉，以开抽屉为准，否则刚打开就被关上', (_, hold, flag) => {
    hold();
    expect(has(input.take().held, flag)).toBe(true);
    send(keyboard, 'keydown', { code: 'KeyR' });
    const command = input.take();
    expect(has(command.pressed, Pressed.drawer)).toBe(true);
    expect(has(command.held, flag)).toBe(false);
    expect(has(input.take().held, flag)).toBe(false);
  });
});
