import type { Caption, Direction, SoundKind } from '../view/captions.ts';

const SOUNDS: Partial<Record<SoundKind, string>> = {
  writing: '写字声',
  writingStopped: '写字声停了！',
  steps: '老师的脚步声',
  snack: '嚼东西的声音',
  note: '纸条声',
  phone: '手机按键声',
  door: '开门声',
  yelp: '一声惨叫',
  cough: '咳嗽声',
  chalkThrown: '扔粉笔声',
  chalkLanded: '粉笔落地声',
  eraserLanded: '黑板擦砸地声',
  plane: '纸飞机声',
};

const ARROWS: Record<Direction, string> = {
  front: '↑',
  back: '↓',
  left: '←',
  right: '→',
  here: '●',
};

export function captionText({ kind, direction }: Caption): string | null {
  const sound = SOUNDS[kind];
  return sound ? `${ARROWS[direction]} ${sound}` : null;
}
