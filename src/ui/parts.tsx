export function Bar({ label, value, tone }: { label: string; value: number; tone?: 'alert' }) {
  const percent = Math.round(Math.min(1, value) * 100);
  return (
    <div className={`bar ${tone ?? ''}`} role="meter" aria-label={label} aria-valuenow={percent}>
      <span>{label}</span>
      <i style={{ width: `${percent}%` }} />
    </div>
  );
}

export function Clock({ sec }: { sec: number }) {
  const s = Math.ceil(sec);
  return (
    <span data-testid="time">
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
    </span>
  );
}
