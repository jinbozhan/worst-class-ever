import { strings } from './strings.ts';

export function FatalScreen({ title, detail }: { title: string; detail?: string }) {
  return (
    <main className="screen" role="alert">
      <h1>{title}</h1>
      {detail && <p>{detail}</p>}
      <button
        type="button"
        onClick={() => {
          window.location.reload();
        }}
      >
        {strings.reload}
      </button>
    </main>
  );
}
