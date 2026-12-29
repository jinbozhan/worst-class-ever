import { strings } from './strings.ts';

export function PauseMenu({ onResume, onQuit }: { onResume: () => void; onQuit: () => void }) {
  return (
    <div className="overlay" role="dialog" aria-label={strings.paused}>
      <h2>{strings.paused}</h2>
      <button type="button" className="primary" onClick={onResume}>
        {strings.resume}
      </button>
      <button type="button" onClick={onQuit}>
        {strings.quit}
      </button>
    </div>
  );
}
