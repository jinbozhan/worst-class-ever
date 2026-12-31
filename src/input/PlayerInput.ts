import { has, Held, Pressed, type Command } from '../core/command.ts';
import { angleDelta, clamp } from '../core/vec.ts';

const RADIANS_PER_PIXEL = 0.0022;
const TOUCH_RADIANS_PER_PIXEL = 0.006;
const MAX_PITCH = 1.35;
/** 自动转头时每步走完剩余角度的比例 */
const GLIDE = 0.2;
const GLIDE_DONE = 0.005;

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
      KeyR: { pressed: Pressed.drawer },
      KeyB: { pressed: Pressed.book },
      KeyG: { held: Held.passNote },
      KeyQ: { pressed: Pressed.useItem },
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
    },
    left: { pressed: Pressed.throwChalk },
    right: {},
  },
};

/** 键鼠、触屏 → 命令。视角在这里实时累积，画面转动不必等仿真步。 */
export class PlayerInput {
  yaw = 0;
  pitch = 0;
  sensitivity = 1;
  private readonly keys = new Set<string>();
  private pressed = 0;
  private readonly buttons = new Set<Buttons>();
  /** 触屏摇杆与按键 */
  private readonly touch = { x: 0, z: 0, held: 0 };
  /** 正在拖动视角的手指或鼠标 */
  private drag: { id: number; x: number; y: number } | null = null;
  /** 锁定失败后改为按住拖动转视角 */
  private lockFailed = false;
  /** 正在自动转向的目标 */
  private goal: { yaw: number; pitch: number } | null = null;
  private readonly abort = new AbortController();
  private readonly element: HTMLElement;
  private readonly bindings: Bindings;

  constructor(element: HTMLElement, side: keyof typeof BINDINGS, onPause: () => void) {
    this.bindings = BINDINGS[side];
    this.element = element;
    this.listenKeyboard(onPause);
    this.listenMouse(onPause);
    this.listenDrag();
  }

  /** 浏览器可能拒绝（例如刚按过 Esc）或不支持（iPhone），此时改用拖动。 */
  lock(): void {
    if (!('requestPointerLock' in this.element)) {
      this.lockFailed = true;
      return;
    }
    // 旧版 Safari 不返回 Promise
    Promise.resolve(this.element.requestPointerLock()).then(
      () => {
        this.lockFailed = false;
      },
      () => {
        this.lockFailed = true;
      },
    );
  }

  move(x: number, z: number): void {
    this.touch.x = x;
    this.touch.z = z;
  }

  hold(flag: number, on: boolean): void {
    if (on) this.touch.held |= flag;
    else this.touch.held &= ~flag;
  }

  press(flag: number): void {
    this.pressed |= flag;
  }

  /** 取出这一步的命令；“按下”只生效一次。 */
  take(): Command {
    this.glide();
    if (has(this.pressed, Pressed.drawer)) this.freeHands();
    const axis = (plus: string, minus: string) =>
      Number(this.keys.has(plus)) - Number(this.keys.has(minus));
    let { held } = this.touch;
    for (const button of this.buttons) held |= button.held ?? 0;
    for (const key of this.keys) held |= this.bindings.keys[key]?.held ?? 0;
    const command = {
      moveX: axis('KeyD', 'KeyA') + this.touch.x,
      moveZ: axis('KeyW', 'KeyS') + this.touch.z,
      yaw: this.yaw,
      pitch: this.pitch,
      held,
      pressed: this.pressed,
    };
    this.pressed = 0;
    return command;
  }

  /** 自动转头结束后会看向哪里；没在转就是当前视角。 */
  settled(): { yaw: number; pitch: number } {
    return this.goal ?? { yaw: this.yaw, pitch: this.pitch };
  }

  /** 平滑转向某处；途中玩家移动视角会叠加上去。 */
  glideTo(goal: { yaw: number; pitch: number }): void {
    this.goal = goal;
  }

  release(): void {
    this.keys.clear();
    this.pressed = 0;
    this.buttons.clear();
    this.move(0, 0);
    this.touch.held = 0;
    this.drag = null;
  }

  dispose(): void {
    this.abort.abort();
    if (this.isLocked()) document.exitPointerLock();
  }

  private listenKeyboard(onPause: () => void): void {
    const { signal } = this.abort;
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.repeat) return;
        // 鼠标锁定时浏览器自己处理 Esc；没锁定时由这里暂停
        if (e.code === 'Escape') onPause();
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
  }

  private listenMouse(onUnlock: () => void): void {
    const { signal } = this.abort;
    const { element } = this;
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
        // 失去锁定后的第一次点击只用来重新锁定；锁不上就直接当操作用
        if (this.isLocked() || this.lockFailed) this.setButton(e.button, true);
        if (!this.isLocked()) this.lock();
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
        if (this.isLocked()) this.turn(e.movementX, e.movementY, RADIANS_PER_PIXEL);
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

  private listenDrag(): void {
    const { signal } = this.abort;
    this.element.addEventListener(
      'pointerdown',
      (e) => {
        if (this.isLocked() || this.drag) return;
        this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
        // 触摸不再产生后续的鼠标事件，以免触发左键操作
        if (e.pointerType === 'touch') e.preventDefault();
      },
      { signal },
    );
    window.addEventListener(
      'pointermove',
      ({ pointerId, pointerType, clientX, clientY }) => {
        const { drag } = this;
        if (drag?.id !== pointerId || this.isLocked()) return;
        const rate = pointerType === 'touch' ? TOUCH_RADIANS_PER_PIXEL : RADIANS_PER_PIXEL;
        this.turn(clientX - drag.x, clientY - drag.y, rate);
        this.drag = { id: pointerId, x: clientX, y: clientY };
      },
      { signal },
    );
    const end = (e: PointerEvent) => {
      if (this.drag?.id === e.pointerId) this.drag = null;
    };
    window.addEventListener('pointerup', end, { signal });
    window.addEventListener('pointercancel', end, { signal });
  }

  /** 写字和传纸条会关抽屉，还按着就要松开重按，否则抽屉一开就被关上。 */
  private freeHands(): void {
    this.buttons.delete(this.bindings.right);
    this.keys.delete('KeyG');
    this.touch.held &= ~(Held.note | Held.passNote);
  }

  private glide(): void {
    const { goal } = this;
    if (!goal) return;
    const yaw = angleDelta(this.yaw, goal.yaw);
    const pitch = goal.pitch - this.pitch;
    this.yaw += yaw * GLIDE;
    this.pitch += pitch * GLIDE;
    if (Math.hypot(yaw, pitch) < GLIDE_DONE) this.goal = null;
  }

  private turn(dx: number, dy: number, radiansPerPixel: number): void {
    const rate = radiansPerPixel * this.sensitivity;
    const turned = ({ yaw, pitch }: { yaw: number; pitch: number }) => ({
      yaw: yaw - dx * rate,
      pitch: clamp(pitch - dy * rate, -MAX_PITCH, MAX_PITCH),
    });
    Object.assign(this, turned(this));
    // 不取消自动转头：手轻微一动就停，会看不到刚打开的抽屉
    if (this.goal) this.goal = turned(this.goal);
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
