import type { Caption, Direction, SoundKind } from '../view/captions.ts';

const SOUNDS: Partial<Record<SoundKind, string>> = {
  writing: '写字声',
  writingStopped: '写字声停了！',
  steps: '老师的脚步声',
  chips: '咔嚓咔嚓的薯片声',
  cola: '喝饮料的声音',
  burger: '嚼东西的声音',
  graffiti: '有人在黑板上画画',
  confiscated: '翻零食袋的声音',
  note: '纸条声',
  phone: '手机按键声',
  door: '开门声',
  chalkThrown: '扔粉笔声',
  chalkLanded: '粉笔落地声',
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
