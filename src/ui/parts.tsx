import type { HudView } from '../view/project.ts';
import { strings } from './strings.ts';

export function Bar({ label, value, tone }: { label: string; value: number; tone?: 'alert' }) {
  const percent = Math.round(Math.min(1, value) * 100);
  return (
    <div className={`bar ${tone ?? ''}`} role="meter" aria-label={label} aria-valuenow={percent}>
      <span>{label}</span>
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}

/** 捣蛋值、倒计时、已抓捕，两方都看得到。 */
export function TopBar({ hud }: { hud: HudView }) {
  return (
    <div className="top">
      <div className="bar mischief">
        <span data-testid="score">
          {strings.mischief} {hud.score} / {hud.targetScore}
        </span>
        <i style={{ width: `${Math.min(100, (hud.score / hud.targetScore) * 100)}%` }} />
      </div>
      <Clock sec={hud.timeLeft} />
      <span>
        {strings.arrests} {hud.arrests}
      </span>
    </div>
  );
}

function Clock({ sec }: { sec: number }) {
  const s = Math.ceil(sec);
  return (
    <span data-testid="time">
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
    </span>
  );
}
