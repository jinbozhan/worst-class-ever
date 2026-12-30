import type { Settings } from '../core/settings.ts';
import { GameAudio } from '../audio/GameAudio.ts';
import { PlayerInput } from '../input/PlayerInput.ts';
import { Match, type MatchConfig } from '../match/match.ts';
import { SceneRenderer } from '../render/SceneRenderer.ts';
import { STEP_SEC } from '../sim/rules.ts';
import { Captions, type Caption } from '../view/captions.ts';
import {
  projectCues,
  projectHud,
  projectResult,
  projectWorld,
  type Cue,
  type HudView,
  type ResultView,
  type WorldView,
} from '../view/project.ts';
import { isTouch } from './device.ts';

/** 卡顿时最多补算这么多，避免越补越慢 */
const MAX_FRAME_SEC = 0.25;
const HUD_INTERVAL_SEC = 0.05;

export interface SessionEvents {
  onHud: (hud: HudView, captions: Caption[]) => void;
  onCue: (cue: Cue) => void;
  onPause: () => void;
  onEnd: (result: ResultView) => void;
  onError: (error: Error) => void;
}

/** 一局游戏的运行时：固定步长推进规则，画面在两步之间插值。 */
export class GameSession {
  private readonly match: Match;
  private readonly renderer: SceneRenderer;
  readonly input: PlayerInput;
  private readonly audio = new GameAudio();
  private readonly captions = new Captions();
  private readonly canvas: HTMLCanvasElement;
  private readonly observer: ResizeObserver;
  private readonly events: SessionEvents;
  private readonly onVisibility = () => {
    if (document.hidden) this.pause();
  };
  private prev: WorldView;
  private next: WorldView;
  private frame = 0;
  private lastTime: number | null = null;
  private accumulator = 0;
  private sinceHud = 0;
  private paused = false;
  private lookBefore = { yaw: 0, pitch: 0 };

  private readonly onContextLost = () => {
    this.fail(new Error('WebGL context lost'));
  };

  constructor(canvas: HTMLCanvasElement, config: MatchConfig, events: SessionEvents) {
    this.canvas = canvas;
    this.events = events;
    this.match = new Match(config);
    this.renderer = new SceneRenderer(canvas, this.match.map);
    this.input = new PlayerInput(canvas, config.side ?? 'prankster', () => {
      this.pause();
    });
    this.prev = this.next = this.snapshot();
    this.input.yaw = this.next.self.yaw;
    this.observer = new ResizeObserver(() => {
      this.renderer.resize(canvas.clientWidth, canvas.clientHeight);
    });
    this.observer.observe(canvas);
    document.addEventListener('visibilitychange', this.onVisibility);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.publishHud();
    this.lockMouse();
    this.frame = requestAnimationFrame(this.tick);
  }

  applySettings({ volume, sensitivity, quality }: Settings): void {
    this.audio.setVolume(volume);
    this.input.sensitivity = sensitivity;
    this.renderer.setQuality(quality);
  }

  pause(): void {
    if (this.paused || this.match.state.outcome) return;
    this.paused = true;
    this.input.release();
    this.audio.setPaused(true);
    // 锁定期间点击都会落到画布上，不释放就点不到暂停菜单
    if (document.pointerLockElement) document.exitPointerLock();
    this.events.onPause();
  }

  resume(): void {
    this.paused = false;
    this.lastTime = null;
    this.audio.setPaused(false);
    this.lockMouse();
  }

  private lockMouse(): void {
    if (!isTouch()) this.input.lock();
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.observer.disconnect();
    this.input.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }

  private readonly tick = (time: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    const dt = this.lastTime === null ? 0 : Math.min(MAX_FRAME_SEC, (time - this.lastTime) / 1000);
    this.lastTime = time;
    try {
      if (!this.paused) this.advance(dt);
      this.renderer.draw(
        this.prev,
        this.next,
        this.accumulator / STEP_SEC,
        this.input,
        this.match.state.step * STEP_SEC,
        dt,
      );
    } catch (error) {
      this.fail(error instanceof Error ? error : new Error(String(error)));
    }
  };

  /** 帧循环里的异常 React 捕获不到，须主动上报。 */
  private fail(error: Error): void {
    cancelAnimationFrame(this.frame);
    console.error(error);
    if (document.pointerLockElement) document.exitPointerLock();
    this.events.onError(error);
  }

  private advance(dt: number): void {
    this.accumulator += dt;
    while (this.accumulator >= STEP_SEC && !this.match.state.outcome) {
      this.accumulator -= STEP_SEC;
      this.step();
    }
    if (this.match.state.outcome) this.accumulator = 0;
    this.sinceHud += dt;
    if (this.sinceHud >= HUD_INTERVAL_SEC) this.publishHud();
  }

  private step(): void {
    const { state } = this.match;
    const self = state.controlled;
    const events = this.match.step(this.input.take());
    this.prev = this.next;
    this.next = this.snapshot();
    this.followDrawer();
    this.audio.update(this.prev, this.next, this.input.yaw, STEP_SEC);
    const cues = projectCues(events, self);
    this.captions.update(this.prev, this.next, cues, this.input.yaw, STEP_SEC);
    for (const cue of cues) {
      this.audio.cue(cue);
      this.events.onCue(cue);
    }
    const result = projectResult(state, this.match.rules);
    if (!result) return;
    this.publishHud();
    this.events.onEnd(result);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** 打开抽屉时低头去看，关上后抬头看回原处。 */
  private followDrawer(): void {
    const [before, now] = [this.prev.drawer, this.next.drawer];
    if (!before && now) {
      this.lookBefore = { yaw: this.input.yaw, pitch: this.input.pitch };
      this.input.glideTo(now.look);
    } else if (before && !now) this.input.glideTo(this.lookBefore);
  }

  private snapshot(): WorldView {
    const { state, map, rules } = this.match;
    return projectWorld(state, map, rules);
  }

  private publishHud(): void {
    this.sinceHud = 0;
    const { state, map, rules } = this.match;
    this.events.onHud(projectHud(state, map, rules), this.captions.list());
  }
}
