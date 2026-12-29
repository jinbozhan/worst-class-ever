import type { HudView, Side, StudentHudView, TeacherHudView } from '../view/project.ts';

/** 分数由全队共享，不能用来判断玩家自己做没做。 */
interface Tip<H> {
  text: string;
  /** 触屏上的说法 */
  touch: string;
  /** start 为开局时的状态 */
  done: (hud: H, start: H) => boolean;
}

const STUDENT_TIPS: readonly Tip<StudentHudView>[] = [
  {
    text: '趁老师背对你，按住 E 偷吃；老师回头前松手',
    touch: '趁老师背对你，按住右下角“偷吃”；老师回头前松手',
    done: (h) => (h.interaction?.progress ?? 0) > 0.5,
  },
  {
    text: '按 C 趴到桌下，老师更难看见你',
    touch: '点“趴下”躲到桌下，老师更难看见你',
    done: (h) => h.body === 'crawling',
  },
  {
    text: '按 F 坐回空位，装作没事',
    touch: '点“坐下”回到空位，装作没事',
    done: (h) => h.body === 'seated',
  },
  {
    text: '按 Q 换成另一名队友',
    touch: '点“换人”，换成另一名队友',
    done: (h) => h.squad[0]?.controlled === false,
  },
  {
    text: '看向远处按 1，扔纸飞机引开老师',
    touch: '看向远处点“纸飞机”，引开老师',
    done: (h, start) => h.items.plane < start.items.plane,
  },
];

const TEACHER_TIPS: readonly Tip<TeacherHudView>[] = [
  {
    text: '按 Q 点名：被点到的人要起立，不在座位上的就露馅',
    touch: '点“点名”：被点到的人要起立，不在座位上的就露馅',
    done: (h) => h.rollCallCooldown > 0,
  },
  {
    text: '对准可疑的人按左键扔粉笔，打晕后走近按 E 抓',
    touch: '对准可疑的人点“粉笔”，打晕后走近点“抓人”',
    done: (h) => !h.chalkReady,
  },
  {
    text: '回讲台面向黑板，按住 F 写板书恢复体力',
    touch: '回讲台面向黑板，按住“写板书”恢复体力',
    done: (h) => h.writing,
  },
];

/** 从第 index 条起跳过已做到的，返回新的序号。 */
export function advanceTip(index: number, hud: HudView, start: HudView): number {
  let i = index;
  while (isDone(i, hud, start)) i++;
  return i;
}

function isDone(i: number, hud: HudView, start: HudView): boolean {
  if (hud.side === 'teacher') {
    return start.side === 'teacher' && (TEACHER_TIPS[i]?.done(hud, start) ?? false);
  }
  return start.side === 'prankster' && (STUDENT_TIPS[i]?.done(hud, start) ?? false);
}

/** 全部做完后为 null */
export function tipText(side: Side, index: number, touch: boolean): string | null {
  const tip = (side === 'teacher' ? TEACHER_TIPS : STUDENT_TIPS)[index];
  return (touch ? tip?.touch : tip?.text) ?? null;
}
