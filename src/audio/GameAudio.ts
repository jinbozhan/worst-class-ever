import { distance2d, forward, type Vec3 } from '../core/vec.ts';
import type { Cue, CueKind, WorldView } from '../view/project.ts';

const STRIDE = 0.75;
const NOISE_SEC = 1;

interface Tone {
  /** 有频率为音调，否则为噪声 */
  freq?: number;
  to?: number;
  filter?: number;
  sec: number;
  gain: number;
  delay?: number;
}

const STEP: Tone[] = [{ freq: 110, to: 60, sec: 0.09, gain: 0.9 }];
const WRITE_STROKE: Tone[] = [{ filter: 3800, sec: 0.1, gain: 0.5 }];

/** 最后阶段的背景旋律，每拍一个音 */
const MELODY = [523, 659, 784, 659, 587, 698, 880, 698];
const BEAT_SEC = 0.28;

const SOUNDS: Partial<Record<CueKind, Tone[]>> = {
  snack: [
    { filter: 1800, sec: 0.06, gain: 0.35 },
    { filter: 1400, sec: 0.06, gain: 0.3, delay: 0.12 },
  ],
  note: [{ filter: 4200, sec: 0.1, gain: 0.3 }],
  door: [{ filter: 420, sec: 0.35, gain: 0.45 }],
  yelp: [{ freq: 620, to: 980, sec: 0.25, gain: 0.45 }],
  sprayed: [{ filter: 5200, sec: 0.5, gain: 0.4 }],
  darted: [{ freq: 500, to: 90, sec: 0.6, gain: 0.4 }],
  cough: [
    { filter: 600, sec: 0.12, gain: 0.9 },
    { filter: 500, sec: 0.16, gain: 0.9, delay: 0.2 },
  ],
  eraserLanded: [{ filter: 350, sec: 0.35, gain: 1 }],
  rollCalled: [{ freq: 520, to: 390, sec: 0.35, gain: 0.25 }],
  radarOn: [{ freq: 800, to: 1600, sec: 0.3, gain: 0.15 }],
  misjudged: [{ freq: 160, to: 90, sec: 0.4, gain: 0.45 }],
  dutyMissed: [{ freq: 260, to: 130, sec: 0.5, gain: 0.35 }],
  plane: [{ filter: 3200, sec: 0.12, gain: 0.7 }],
  itemThrown: [{ filter: 700, sec: 0.15, gain: 0.5 }],
  smoked: [{ filter: 500, sec: 0.7, gain: 0.7 }],
  flashed: [{ freq: 2400, to: 300, sec: 0.4, gain: 0.35 }],
  rescued: [{ freq: 440, to: 880, sec: 0.25, gain: 0.25 }],
  phone: [{ freq: 900, sec: 0.03, gain: 0.12 }],
  chalkThrown: [{ filter: 900, sec: 0.18, gain: 0.8 }],
  chalkLanded: [{ filter: 2600, sec: 0.05, gain: 0.8 }],
  stunned: [{ freq: 700, to: 180, sec: 0.35, gain: 0.35 }],
  taskDone: [
    { freq: 660, sec: 0.1, gain: 0.18 },
    { freq: 990, sec: 0.16, gain: 0.18, delay: 0.09 },
  ],
  arrested: [
    { freq: 220, to: 110, sec: 0.5, gain: 0.4 },
    { freq: 233, to: 116, sec: 0.5, gain: 0.4 },
  ],
  escaped: [{ freq: 300, to: 900, sec: 0.25, gain: 0.25 }],
  standBlocked: [{ freq: 140, sec: 0.08, gain: 0.35 }],
  ended: [
    { freq: 1200, sec: 0.5, gain: 0.2 },
    { freq: 1200, sec: 0.7, gain: 0.2, delay: 0.55 },
  ],
};

/** 合成音效。写字声与脚步声带方位：它们是判断老师动向的主要线索。 */
export class GameAudio {
  private readonly ctx = new AudioContext();
  private readonly master: GainNode;
  private readonly noise: AudioBuffer;
  private paused = false;
  private readonly unlock = () => {
    // 手机浏览器只允许在触摸时启动声音
    if (!this.paused && this.ctx.state === 'suspended') void this.ctx.resume();
  };
  private walked = 0;
  private untilStroke = 0;
  private untilBeat = 0;
  private beat = 0;

  constructor() {
    window.addEventListener('pointerdown', this.unlock);
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * NOISE_SEC, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  setVolume(volume: number): void {
    this.master.gain.value = volume;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    void (paused ? this.ctx.suspend() : this.ctx.resume());
  }

  /** 每个仿真步调用一次。 */
  update(prev: WorldView, next: WorldView, yaw: number, dt: number): void {
    this.placeListener(next.self, yaw);
    if (next.music) this.playMelody(dt);
    const { teacher } = next;
    this.walked += distance2d(prev.teacher.pos, teacher.pos);
    if (this.walked >= STRIDE) {
      this.walked = 0;
      this.play(STEP, teacher.pos);
    }
    if (teacher.motion !== 'write') return;
    this.untilStroke -= dt;
    if (this.untilStroke <= 0) {
      this.untilStroke = 0.14 + Math.random() * 0.16;
      this.play(WRITE_STROKE, teacher.pos);
    }
  }

  cue(cue: Cue): void {
    const tones = SOUNDS[cue.kind];
    if (tones) this.play(tones, cue.pos);
  }

  dispose(): void {
    window.removeEventListener('pointerdown', this.unlock);
    void this.ctx.close();
  }

  private playMelody(dt: number): void {
    this.untilBeat -= dt;
    if (this.untilBeat > 0) return;
    this.untilBeat += BEAT_SEC;
    const freq = MELODY[this.beat++ % MELODY.length] ?? 0;
    this.play([{ freq, sec: 0.22, gain: 0.05 }], null);
  }

  private play(tones: readonly Tone[], pos: Vec3 | null): void {
    const out = pos ? this.pannerAt(pos) : this.master;
    for (const tone of tones) this.playTone(tone, out);
  }

  private playTone(tone: Tone, out: AudioNode): void {
    const { ctx } = this;
    const at = ctx.currentTime + (tone.delay ?? 0);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(tone.gain, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + tone.sec);
    gain.connect(out);
    if (tone.freq !== undefined) {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(tone.freq, at);
      osc.frequency.exponentialRampToValueAtTime(tone.to ?? tone.freq, at + tone.sec);
      osc.connect(gain);
      osc.start(at);
      osc.stop(at + tone.sec);
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = tone.filter ?? 1000;
    source.connect(filter).connect(gain);
    source.start(at, Math.random() * (NOISE_SEC - tone.sec), tone.sec);
  }

  private pannerAt(pos: Vec3): PannerNode {
    const panner = new PannerNode(this.ctx, {
      panningModel: 'HRTF',
      distanceModel: 'inverse',
      refDistance: 2,
      rolloffFactor: 0.9,
      positionX: pos.x,
      positionY: pos.y + 1,
      positionZ: pos.z,
    });
    panner.connect(this.master);
    return panner;
  }

  private placeListener(self: WorldView['self'], yaw: number): void {
    const { listener } = this.ctx;
    const f = forward(yaw);
    if ('positionX' in listener) {
      listener.positionX.value = self.pos.x;
      listener.positionY.value = self.pos.y + self.eyeHeight;
      listener.positionZ.value = self.pos.z;
      listener.forwardX.value = f.x;
      listener.forwardZ.value = f.z;
    } else {
      const old = listener as AudioListener;
      /* eslint-disable @typescript-eslint/no-deprecated -- Firefox 只有旧接口 */
      old.setPosition(self.pos.x, self.pos.y + self.eyeHeight, self.pos.z);
      old.setOrientation(f.x, 0, f.z, 0, 1, 0);
      /* eslint-enable @typescript-eslint/no-deprecated */
    }
  }
}
