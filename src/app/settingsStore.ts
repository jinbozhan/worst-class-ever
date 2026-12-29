import { DEFAULT_SETTINGS, parseSettings, type Settings } from '../core/settings.ts';
import { isTouch } from './device.ts';

const KEY = 'worst-class-ever.settings';

export function loadSettings(): Settings {
  try {
    const saved = localStorage.getItem(KEY);
    // 手机首次打开默认低画质
    if (saved === null && isTouch()) return { ...DEFAULT_SETTINGS, quality: 'low' };
    return parseSettings(saved);
  } catch {
    // 隐私模式可能禁用存储
    return parseSettings(null);
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch (error) {
    console.warn('Settings were not saved', error);
  }
}
