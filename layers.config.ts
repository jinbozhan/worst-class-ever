/** 分层与允许的依赖方向。ESLint 与架构测试共用这一份。 */
export const LAYERS = [
  'core',
  'sim',
  'bots',
  'match',
  'view',
  'render',
  'audio',
  'input',
  'ui',
  'app',
] as const;

export type Layer = (typeof LAYERS)[number];

/** 不含 DOM、可无头运行的层。 */
export const PURE_LAYERS: readonly Layer[] = ['core', 'sim', 'bots', 'match', 'view'];

export const ALLOWED_IMPORTS: Readonly<Record<Layer, readonly Layer[]>> = {
  core: [],
  sim: ['core'],
  bots: ['core'],
  match: ['core', 'sim', 'bots'],
  view: ['core', 'sim'],
  render: ['core', 'view'],
  audio: ['core', 'view'],
  input: ['core'],
  ui: ['core', 'view'],
  app: ['core', 'sim', 'bots', 'match', 'view', 'render', 'audio', 'input', 'ui'],
};
