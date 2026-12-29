import type { MatchConfig } from '../match/match.ts';

export function randomSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}

/** 地址栏参数 ?seed=数字&duration=秒，用于复现某一局和自动测试。 */
export function matchOptionsFromUrl(): Partial<MatchConfig> {
  const query = new URLSearchParams(window.location.search);
  const seed = positiveInt(query.get('seed'));
  const durationSec = positiveInt(query.get('duration'));
  return {
    ...(seed !== null && { seed }),
    ...(durationSec !== null && { durationSec }),
  };
}

function positiveInt(text: string | null): number | null {
  return text !== null && /^\d{1,9}$/.test(text) && Number(text) > 0 ? Number(text) : null;
}
