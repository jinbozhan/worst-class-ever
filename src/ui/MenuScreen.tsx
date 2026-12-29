import { useState } from 'react';
import type { Settings } from '../core/settings.ts';
import type { Side } from '../view/project.ts';
import { helpFor } from './help.ts';
import { SettingsPanel } from './SettingsPanel.tsx';
import { DIFFICULTIES, SIDES, strings, type DifficultyId } from './strings.ts';

interface Props {
  settings: Settings;
  onSettings: (settings: Settings) => void;
  touch: boolean;
  onStart: (side: Side, difficulty: DifficultyId) => void;
  onAbout: () => void;
}

export function MenuScreen({ settings, onSettings, touch, onStart, onAbout }: Props) {
  const [side, setSide] = useState<Side>('prankster');
  const [difficulty, setDifficulty] = useState<DifficultyId>('homeroom');
  return (
    <main className="screen">
      <h1>{strings.brand}</h1>
      <p>{strings.tagline}</p>
      <Choices legend={strings.side} options={SIDES} value={side} onChange={setSide} />
      {side === 'prankster' && (
        <Choices
          legend={strings.difficulty}
          options={DIFFICULTIES}
          value={difficulty}
          onChange={setDifficulty}
        />
      )}
      <button
        type="button"
        className="primary"
        onClick={() => {
          // 难度描述的是 AI 老师，自己当老师时固定用默认档
          onStart(side, side === 'teacher' ? 'homeroom' : difficulty);
        }}
      >
        {strings.start}
      </button>
      <ul className="help">
        {helpFor(side, touch).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <SettingsPanel settings={settings} onChange={onSettings} />
      <button type="button" onClick={onAbout}>
        {strings.about}
      </button>
    </main>
  );
}

interface ChoicesProps<T extends string> {
  legend: string;
  options: readonly { id: T; name: string }[];
  value: T;
  onChange: (value: T) => void;
}

function Choices<T extends string>({ legend, options, value, onChange }: ChoicesProps<T>) {
  return (
    <fieldset className="choices">
      <legend>{legend}</legend>
      {options.map(({ id, name }) => (
        <label key={id}>
          <input
            type="radio"
            name={legend}
            checked={id === value}
            onChange={() => {
              onChange(id);
            }}
          />
          {name}
        </label>
      ))}
    </fieldset>
  );
}
