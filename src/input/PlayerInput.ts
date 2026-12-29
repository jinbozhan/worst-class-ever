import { Held, Pressed, type Command } from '../core/command.ts';
import { clamp } from '../core/vec.ts';

const RADIANS_PER_PIXEL = 0.0022;
const MAX_PITCH = 1.35;

interface Buttons {
  held?: number;
  pressed?: number;
}

interface Bindings {
  keys: Record<string, Buttons>;
  left: Buttons;
  right: Buttons;
}

const BINDINGS: Record<'prankster' | 'teacher', Bindings> = {
  prankster: {
    keys: {
      KeyE: { held: Held.interact },
      KeyC: { pressed: Pressed.crawl },
      KeyF: { pressed: Pressed.sit },
      KeyQ: { pressed: Pressed.switchMate },
      Digit1: { pressed: Pressed.throwPlane },
      Digit2: { pressed: Pressed.throwSmoke },
      Digit3: { pressed: Pressed.throwFlash },
      Digit4: { pressed: Pressed.useSpray },
      Digit5: { pressed: Pressed.throwDart },
      Digit6: { pressed: Pressed.usePliers },
      KeyG: { held: Held.passNote },
    },
    left: { held: Held.interact },
    // 坐着记笔记，趴着探头，由规则按姿态取用
    right: { held: Held.peek | Held.note },
  },
  teacher: {
    keys: {
      KeyE: { pressed: Pressed.arrest },
      KeyF: { held: Held.write },
      ShiftLeft: { held: Held.sprint },
      KeyQ: { pressed: Pressed.rollCall },
      KeyR: { pressed: Pressed.radar },
    },
    left: { pressed: Pressed.throwChalk },
    right: { pressed: Pressed.throwEraser },
  },
};

/** 键鼠 → 命令。视角在这里实时累积，画面转动不必等仿真步。 */
export class PlayerInput {
  yaw = 0;
  pitch = 0;
  sensitivity = 1;
  private readonly keys = new Set<string>();
  private pressed = 0;
  private readonly buttons = new Set<Buttons>();
  private readonly abort = new AbortController();
  private readonly element: HTMLElement;
  private readonly bindings: Bindings;

  constructor(element: HTMLElement, side: keyof typeof BINDINGS, onUnlock: () => void) {
    this.bindings = BINDINGS[side];
    this.element = element;
    const { signal } = this.abort;
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.repeat) return;
        this.keys.add(e.code);
        this.pressed |= this.bindings.keys[e.code]?.pressed ?? 0;
      },
      { signal },
    );
    window.addEventListener('keyup', (e) => this.keys.delete(e.code), { signal });
    window.addEventListener(
      'blur',
      () => {
        this.release();
      },
      { signal },
    );
    window.addEventListener(
      'mouseup',
      (e) => {
        this.setButton(e.button, false);
      },
      { signal },
    );
    element.addEventListener(
      'mousedown',
      (e) => {
        // 失去锁定后的第一次点击只用来重新锁定
        if (this.isLocked()) this.setButton(e.button, true);
        else this.lock();
      },
      { signal },
    );
    element.addEventListener(
      'contextmenu',
      (e) => {
        e.preventDefault();
      },
      { signal },
    );
    document.addEventListener(
      'mousemove',
      (e) => {
        this.turn(e);
      },
      { signal },
    );
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (!this.isLocked()) onUnlock();
      },
      { signal },
    );
  }

  /** 浏览器可能拒绝（例如刚按过 Esc），此时玩家点一下画面即可再次锁定。 */
  lock(): void {
    this.element.requestPointerLock().catch(() => undefined);
  }

  /** 取出这一步的命令；“按下”只生效一次。 */
  take(): Command {
    const axis = (plus: string, minus: string) =>
      Number(this.keys.has(plus)) - Number(this.keys.has(minus));
    let held = 0;
    for (const button of this.buttons) held |= button.held ?? 0;
    for (const key of this.keys) held |= this.bindings.keys[key]?.held ?? 0;
    const command = {
      moveX: axis('KeyD', 'KeyA'),
      moveZ: axis('KeyW', 'KeyS'),
      yaw: this.yaw,
      pitch: this.pitch,
      held,
      pressed: this.pressed,
    };
    this.pressed = 0;
    return command;
  }

  /** 切换到另一个人时，视角转到那个人的朝向。 */
  lookAlong(yaw: number): void {
    this.yaw = yaw;
    this.pitch = 0;
  }

  release(): void {
    this.keys.clear();
    this.pressed = 0;
    this.buttons.clear();
  }

  dispose(): void {
    this.abort.abort();
    if (this.isLocked()) document.exitPointerLock();
  }

  private turn({ movementX, movementY }: MouseEvent): void {
    if (!this.isLocked()) return;
    const rate = RADIANS_PER_PIXEL * this.sensitivity;
    this.yaw -= movementX * rate;
    this.pitch = clamp(this.pitch - movementY * rate, -MAX_PITCH, MAX_PITCH);
  }

  private isLocked(): boolean {
    return document.pointerLockElement === this.element;
  }

  private setButton(button: number, down: boolean): void {
    const { left, right } = this.bindings;
    const target = button === 0 ? left : button === 2 ? right : null;
    if (!target) return;
    if (down) {
      this.buttons.add(target);
      this.pressed |= target.pressed ?? 0;
    } else this.buttons.delete(target);
  }
}
