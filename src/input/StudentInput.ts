import { Held, Pressed, type Command } from '../core/command.ts';
import { clamp } from '../core/vec.ts';

const SENSITIVITY = 0.0022;
const MAX_PITCH = 1.35;

const HOLD_KEYS: Record<string, number> = { KeyE: Held.interact };
const PRESS_KEYS: Record<string, number> = {
  KeyC: Pressed.crawl,
  KeyF: Pressed.sit,
  KeyQ: Pressed.switchMate,
  Digit1: Pressed.throwPlane,
  Digit2: Pressed.throwSmoke,
  Digit3: Pressed.throwFlash,
};
/** 右键：坐着记笔记，趴着探头，由规则按姿态取用 */
const RIGHT_BUTTON = Held.peek | Held.note;

/** 键鼠 → 命令。视角在这里实时累积，画面转动不必等仿真步。 */
export class StudentInput {
  yaw = 0;
  pitch = 0;
  private readonly keys = new Set<string>();
  private pressed = 0;
  private leftDown = false;
  private rightDown = false;
  private readonly abort = new AbortController();
  private readonly element: HTMLElement;

  constructor(element: HTMLElement, onUnlock: () => void) {
    this.element = element;
    const { signal } = this.abort;
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.repeat) return;
        this.keys.add(e.code);
        this.pressed |= PRESS_KEYS[e.code] ?? 0;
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
        if (!this.isLocked()) return;
        this.yaw -= e.movementX * SENSITIVITY;
        this.pitch = clamp(this.pitch - e.movementY * SENSITIVITY, -MAX_PITCH, MAX_PITCH);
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
    let held = (this.leftDown ? Held.interact : 0) | (this.rightDown ? RIGHT_BUTTON : 0);
    for (const key of this.keys) held |= HOLD_KEYS[key] ?? 0;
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
    this.leftDown = false;
    this.rightDown = false;
  }

  dispose(): void {
    this.abort.abort();
    if (this.isLocked()) document.exitPointerLock();
  }

  private isLocked(): boolean {
    return document.pointerLockElement === this.element;
  }

  private setButton(button: number, down: boolean): void {
    if (button === 0) this.leftDown = down;
    if (button === 2) this.rightDown = down;
  }
}
