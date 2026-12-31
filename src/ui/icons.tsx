import type { ReactNode } from 'react';

const PATHS = {
  drawer: <path d="M3 5h18v6H3zM3 11l2 8h14l2-8M10 15h4" />,
  book: <path d="M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v13" />,
  pen: <path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4" />,
  paper: <path d="M5 4h10l4 4v12H5zM15 4v4h4M8 12h8M8 16h5" />,
  walk: <path d="M13 4a1.5 1.5 0 1 0 .1 0M12 8l-1 6 4 3 1 5M11 14l-3 7M12 8l-4 3M12 8l5 4" />,
  run: (
    <path d="M15 4a1.5 1.5 0 1 0 .1 0M13 8l-3 5 4 3-1 5M10 13l-2 4H4M13 8L8 8 6 11M13 8l3 4h3" />
  ),
  chair: <path d="M7 3v10h10M7 13v8M17 13v8M17 13v0" />,
  crawl: <path d="M19 9a1.5 1.5 0 1 0 .1 0M17 13H8l-4 5M15 13v5M10 13l-1 5" />,
  eye: <path d="M2 12c5-7 15-7 20 0-5 7-15 7-20 0zM12 9a3 3 0 1 0 .1 0" />,
  hand: <path d="M7 12V6M10 11V4M13 11V4M16 12V6M7 12l-2-2c-2 0-1 2 0 3l4 7h7l2-6V8" />,
  eat: <path d="M4 11c0-8 16-8 16 0zM3 14h18M4 17h16c0 3-2 4-4 4H8c-2 0-4-1-4-4z" />,
  chalk: <path d="M5 16L15 6l3 3L8 19zM4 21h6M17 4l3 3" />,
  smoke: <path d="M8 9h8v11H8zM10 9V6h4v3M14 6l3-2M4 7c-2-2 0-4 2-3M18 9c3 0 3 3 1 4" />,
  dart: <path d="M3 21l5-5M7 13l4 4 7-7-4-4zM13 5l6 6M16 8l5-5" />,
  banana: <path d="M12 4v6M12 10c-1 5-4 8-9 9 4 2 8 0 9-4 1 4 5 6 9 4-5-1-8-4-9-9z" />,
  board: <path d="M3 4h18v12H3zM7 8l3 4 2-2 4 3M8 16l-2 5M16 16l2 5" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
