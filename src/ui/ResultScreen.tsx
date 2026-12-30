import type { ResultView, TaskId } from '../view/project.ts';
import { OUTCOMES, rankLabel, strings, TASK_LABELS } from './strings.ts';

interface Props {
  result: ResultView;
  seed: number;
  onRestart: (sameSeed: boolean) => void;
  onQuit: () => void;
}

export function ResultScreen({ result, seed, onRestart, onQuit }: Props) {
  const tasks = Object.entries(TASK_LABELS).map(([id, label]): [string, number] => [
    label,
    result.tasks[id as TaskId],
  ]);
  const rows: [string, string | number][] = [
    [strings.score, `${result.score} / ${result.targetScore}`],
    ...tasks,
    [strings.arrests, result.caught],
    [strings.seed, seed],
  ];
  return (
    <div className="overlay" role="dialog" aria-label={strings.result}>
      <h2>{result.won ? strings.win : strings.lose}</h2>
      <p>{OUTCOMES[result.outcome.reason]}</p>
      <ol className="podium" aria-label={strings.ranking}>
        {result.ranking.map((r) => (
          <li key={r.id} className={r.isSelf ? 'me' : ''}>
            {rankLabel(r)} {r.points}
          </li>
        ))}
      </ol>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="buttons">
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
    </div>
  );
}
