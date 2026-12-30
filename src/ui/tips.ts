import type { HudView, Side, StudentHudView, TeacherHudView } from '../view/project.ts';

/** 分数由全队共享，不能用来判断玩家自己做没做。 */
interface Tip<H> {
  text: string;
  /** 触屏上的说法 */
  touch: string;
  done: (hud: H) => boolean;
}

const STUDENT_TIPS: readonly Tip<StudentHudView>[] = [
  {
    text: '按 R 打开抽屉，里面有零食',
    touch: '点“打开抽屉”，里面有零食',
    done: (h) => h.drawerOpen,
  },
  {
    text: '趁老师背对你，准星对准零食，按住 E 或左键偷吃',
    touch: '趁老师背对你，拖动画面对准零食，按住大按钮偷吃',
    done: (h) => h.drawerOpen && (h.interaction?.progress ?? 0) > 0.5,
  },
  {
    text: '老师看过来了？按住右键写字，抽屉会自动关上',
    touch: '老师看过来了？按住“写字”，抽屉会自动关上',
    done: (h) => h.writing,
  },
  {
    text: '按 B 架起书，挡住老师从前面看过来的视线',
    touch: '点“架起书”，挡住老师从前面看过来的视线',
    done: (h) => h.bookUp,
  },
];

const TEACHER_TIPS: readonly Tip<TeacherHudView>[] = [
  {
    text: '对准可疑的人按左键扔粉笔，打晕后走近按 E 抓',
    touch: '对准可疑的人点“扔粉笔”，打晕后走近点“抓人”',
    done: (h) => !h.chalkReady,
  },
  {
    text: '回讲台面向黑板，按住 F 写板书恢复体力',
    touch: '回讲台面向黑板，按住“写板书”恢复体力',
    done: (h) => h.writing,
  },
];

/** 从第 index 条起跳过已做到的，返回新的序号。 */
export function advanceTip(index: number, hud: HudView): number {
  let i = index;
  while (isDone(i, hud)) i++;
  return i;
}

function isDone(i: number, hud: HudView): boolean {
  const done = hud.side === 'teacher' ? TEACHER_TIPS[i]?.done(hud) : STUDENT_TIPS[i]?.done(hud);
  return done ?? false;
}

/** 全部做完后为 null */
export function tipText(side: Side, index: number, touch: boolean): string | null {
  const tip = (side === 'teacher' ? TEACHER_TIPS : STUDENT_TIPS)[index];
  return (touch ? tip?.touch : tip?.text) ?? null;
}
