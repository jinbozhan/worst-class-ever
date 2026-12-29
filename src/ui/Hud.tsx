import type { HudView } from '../view/project.ts';
import { controlsFor, ITEMS, mateLabel, promptFor, strings } from './strings.ts';

export function Hud({ hud, notice }: { hud: HudView; notice: string | null }) {
  const { interaction } = hud;
  return (
    <div className="hud">
      <div className="danger" style={{ opacity: hud.suspicion }} />
      <div className="top">
        <span data-testid="time">{clock(hud.timeLeft)}</span>
        <span data-testid="score">
          {hud.score} / {hud.targetScore}
        </span>
        <span>
          {strings.caught} {hud.caught} / {hud.maxCaught}
        </span>
        {hud.music && <span>{strings.music}</span>}
      </div>
      <Bar label={strings.suspicion} value={hud.suspicion} tone="alert" />
      <ul className="squad">
        {hud.squad.map((m, i) => (
          <li key={m.id} className={m.controlled ? 'me' : ''}>
            {mateLabel(i, m.body)} {m.controlled && `（${strings.you}）`}
            <i style={{ width: `${m.suspicion * 100}%` }} />
          </li>
        ))}
      </ul>
      <ul className="items">
        {ITEMS.map(({ id, key, name }) => (
          <li key={id} className={hud.items[id] === 0 ? 'empty' : ''}>
            {key} {name} × <span data-testid={id}>{hud.items[id]}</span>
          </li>
        ))}
      </ul>
      <div className="dot" />
      <div className="bottom">
        {notice && <p className="notice">{notice}</p>}
        {hud.detentionLeft !== null && (
          <p>
            {strings.detention} {Math.ceil(hud.detentionLeft)} {strings.seconds}
          </p>
        )}
        {interaction && <Bar label={promptFor(interaction)} value={interaction.progress} />}
        <p className="controls">{controlsFor(hud)}</p>
      </div>
    </div>
  );
}

function Bar({ label, value, tone }: { label: string; value: number; tone?: 'alert' }) {
  const percent = Math.round(Math.min(1, value) * 100);
  return (
    <div className={`bar ${tone ?? ''}`} role="meter" aria-label={label} aria-valuenow={percent}>
      <span>{label}</span>
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}

function clock(sec: number): string {
  const s = Math.ceil(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
