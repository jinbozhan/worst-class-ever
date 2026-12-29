import { ART_SOURCE, REFERENCE_PROJECT, strings } from './strings.ts';

export function AboutScreen({ onBack }: { onBack: () => void }) {
  return (
    <main className="screen">
      <h1>{strings.about}</h1>
      <p>
        {strings.creditPrefix}
        <a href={REFERENCE_PROJECT.url} target="_blank" rel="noreferrer">
          {REFERENCE_PROJECT.name}
        </a>
        {strings.creditSuffix}
      </p>
      <p>
        {strings.artPrefix}
        <a href={ART_SOURCE.url} target="_blank" rel="noreferrer">
          {ART_SOURCE.name}
        </a>
        {strings.artSuffix}
      </p>
      <button type="button" onClick={onBack}>
        {strings.back}
      </button>
    </main>
  );
}
