import { clamp } from './vec.ts';

export interface Settings {
  /** 0–1 */
  volume: number;
  /** 鼠标灵敏度倍率 */
  sensitivity: number;
  quality: 'high' | 'low';
  /** 把关键声音写在屏幕上 */
  captions: boolean;
  /** 是否还要显示新手提示，做完一遍自动关闭 */
  tips: { prankster: boolean; teacher: boolean };
}

export const SENSITIVITY_RANGE = { min: 0.2, max: 3 };

export const DEFAULT_SETTINGS: Settings = {
  volume: 0.8,
  sensitivity: 1,
  quality: 'high',
  captions: false,
  tips: { prankster: true, teacher: true },
};

/** 存储内容可能被改动或来自旧版本，逐项检查，不合格的用默认值。 */
export function parseSettings(text: string | null): Settings {
  const saved = toRecord(parseJson(text));
  const tips = toRecord(saved.tips);
  const d = DEFAULT_SETTINGS;
  return {
    volume: number(saved.volume, d.volume, 0, 1),
    sensitivity: number(
      saved.sensitivity,
      d.sensitivity,
      SENSITIVITY_RANGE.min,
      SENSITIVITY_RANGE.max,
    ),
    quality: saved.quality === 'low' ? 'low' : 'high',
    captions: boolean(saved.captions, d.captions),
    tips: {
      prankster: boolean(tips.prankster, d.tips.prankster),
      teacher: boolean(tips.teacher, d.tips.teacher),
    },
  };
}

function parseJson(text: string | null): unknown {
  try {
    return JSON.parse(text ?? 'null');
  } catch {
    return null;
  }
}

function toRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? { ...value } : {};
}

function number(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback;
}

function boolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}
