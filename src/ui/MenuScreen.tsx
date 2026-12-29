import { useState } from 'react';
import { DIFFICULTIES, strings, type DifficultyId } from './strings.ts';

interface Props {
  onStart: (difficulty: DifficultyId) => void;
  onAbout: () => void;
}

export function MenuScreen({ onStart, onAbout }: Props) {
  const [difficulty, setDifficulty] = useState<DifficultyId>('homeroom');
  return (
    <main className="screen">
      <h1>{strings.brand}</h1>
      <p>{strings.tagline}</p>
      <fieldset className="choices">
        <legend>{strings.difficulty}</legend>
        {DIFFICULTIES.map(({ id, name }) => (
          <label key={id}>
            <input
              type="radio"
              name="difficulty"
              checked={id === difficulty}
              onChange={() => {
                setDifficulty(id);
              }}
            />
            {name}
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        className="primary"
        onClick={() => {
          onStart(difficulty);
        }}
      >
        {strings.start}
      </button>
      <ul className="help">
        {strings.help.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <button type="button" onClick={onAbout}>
        {strings.about}
      </button>
    </main>
  );
}
