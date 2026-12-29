import type { ResultView } from '../view/project.ts';
import { OUTCOMES, strings } from './strings.ts';

interface Props {
  result: ResultView;
  seed: number;
  onRestart: (sameSeed: boolean) => void;
  onQuit: () => void;
}

export function ResultScreen({ result, seed, onRestart, onQuit }: Props) {
  const rows: [string, string | number][] = [
    [strings.score, `${result.score} / ${result.targetScore}`],
    [strings.snacks, result.snacks],
    [strings.phones, result.phones],
    [strings.specials, result.specials],
    [strings.caught, result.caught],
    [strings.escapes, result.escapes],
    [strings.seed, seed],
  ];
  return (
    <div className="overlay" role="dialog" aria-label={strings.result}>
      <h2>{result.won ? strings.win : strings.lose}</h2>
      <p>{OUTCOMES[result.outcome.reason]}</p>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        className="primary"
        onClick={() => {
          onRestart(false);
        }}
      >
        {strings.again}
      </button>
      <button
        type="button"
        onClick={() => {
          onRestart(true);
        }}
      >
        {strings.sameSeed}
      </button>
      <button type="button" onClick={onQuit}>
        {strings.quit}
      </button>
    </div>
  );
}
