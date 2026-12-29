import { parseSettings, type Settings } from '../core/settings.ts';

const KEY = 'worst-class-ever.settings';

export function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(KEY));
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
