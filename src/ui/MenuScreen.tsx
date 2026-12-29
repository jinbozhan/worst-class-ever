import { strings } from './strings.ts';

export function MenuScreen({ onAbout }: { onAbout: () => void }) {
  return (
    <main className="screen">
      <h1>{strings.brand}</h1>
      <p>{strings.tagline}</p>
      <button type="button" onClick={onAbout}>
        {strings.about}
      </button>
    </main>
  );
}
