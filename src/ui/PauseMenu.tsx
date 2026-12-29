import type { Settings } from '../core/settings.ts';
import { SettingsPanel } from './SettingsPanel.tsx';
import { strings } from './strings.ts';

interface Props {
  settings: Settings;
  onSettings: (settings: Settings) => void;
  onResume: () => void;
  onQuit: () => void;
}

export function PauseMenu({ settings, onSettings, onResume, onQuit }: Props) {
  return (
    <div className="overlay" role="dialog" aria-label={strings.paused}>
      <h2>{strings.paused}</h2>
      <button type="button" className="primary" onClick={onResume}>
        {strings.resume}
      </button>
      <SettingsPanel settings={settings} onChange={onSettings} />
      <button type="button" onClick={onQuit}>
        {strings.quit}
      </button>
    </div>
  );
}
