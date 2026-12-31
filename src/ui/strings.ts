import type {
  Cue,
  ItemId,
  Outcome,
  Rank,
  Side,
  StudentHudView,
  TaskId,
  TeacherHudView,
} from '../view/project.ts';

/** 全部用户可见文字。名称集中在 brand，公开发布前可一处替换。 */
export const strings = {
  brand: '最差一届',
  tagline: '老师一转身就开干，老师一回头就装乖',
  loading: '正在准备教室…',
  settings: '设置',
  volume: '音量',
  sensitivity: '鼠标灵敏度',
  lowQuality: '低画质（卡顿时开启）',
  captions: '声音字幕（听不见或静音时开启）',
  tips: '新手提示',
  tip: '提示',
  openDrawer: '打开抽屉',
  closeDrawer: '关闭抽屉',
  bookUp: '架起书',
  bookDown: '放下书',
  write: '写字',
  pass: '传纸条',
  leave: '离开座位',
  sit: '坐下',
  crawl: '趴下',
  stand: '站起',
  peek: '探头',
  eat: '偷吃',
  act: '动手',
  rescue: '救同学',
  chalk: '扔粉笔',
  arrest: '抓人',
  sprint: '跑',
  board: '写板书',
  rotate: '请把手机横过来玩',
  noWebgl: '你的浏览器不支持 WebGL2，无法运行游戏。请更新浏览器或开启硬件加速。',
  crashed: '游戏出错了',
  reload: '重新加载',
  difficulty: '老师',
  start: '开始上课',
  side: '扮演',
  mischief: '捣蛋值',
  ranking: '捣蛋排名',
  arrests: '已抓捕',
  stamina: '体力',
  writing: '写板书，体力恢复中',
  boardDue: '写板书期限',
  suspicion: '怀疑',
  you: '你',
  seconds: '秒',
  progress: '长按进行中',
  paused: '暂停',
  resume: '继续',
  quit: '回到首页',
  result: '结算',
  win: '你赢了',
  lose: '你输了',
  score: '捣蛋值',
  passing: '传纸条中',
  seed: '种子',
  again: '再来一局',
  sameSeed: '重玩这一局',
} as const;

export const DIFFICULTIES = [
  { id: 'intern', name: '实习老师' },
  { id: 'homeroom', name: '班主任' },
  { id: 'dean', name: '教导主任' },
] as const;

export type DifficultyId = (typeof DIFFICULTIES)[number]['id'];

export const SIDES: readonly { id: Side; name: string }[] = [
  { id: 'prankster', name: '捣蛋学生' },
  { id: 'teacher', name: '老师' },
];

export const OUTCOMES: Record<Outcome['reason'], string> = {
  targetReached: '捣蛋值满了，老师气晕了',
  timeUp: '下课了，捣蛋值没攒满',
  allDetained: '捣蛋学生全在罚站，没人能救了',
};

export const TASK_LABELS: Record<TaskId, string> = {
  chips: '偷吃薯片',
  cola: '偷喝可乐',
  burger: '偷吃汉堡',
  gum: '吹泡泡糖',
  phone: '玩手机',
  note: '传纸条',
  graffiti: '偷画黑板',
  confiscated: '拿回零食',
};

export const ITEM_LABELS: Record<ItemId, { take: string; use: string }> = {
  smoke: { take: '拿走烟雾弹', use: '扔烟雾弹' },
  dart: { take: '拿走麻醉针', use: '射麻醉针' },
  banana: { take: '拿走香蕉皮', use: '扔香蕉皮' },
};

/** 按钮说明不了的处境，才用文字提示。 */
export function statusFor(hud: StudentHudView): string | null {
  switch (hud.body) {
    case 'seated':
      return hud.drawerOpen && !hud.interaction ? '把准星对准零食' : null;
    case 'stunned':
      return '被粉笔打晕了！';
    case 'escorted':
      return '正被押去罚站';
    case 'detained':
      return '罚站中，等同学来救你';
    default:
      return null;
  }
}

function teacherNotice(cue: Cue): string | null {
  switch (cue.kind) {
    case 'arrested':
      return '抓对了！押到发光的位置';
    case 'misjudged':
      return '抓错人了！';
    case 'rescued':
      return '有人从罚站区跑了！';
    case 'dutyMissed':
      return '板书没写，体力下降';
    default:
      return null;
  }
}

export function noticeFor(cue: Cue, side: Side): string | null {
  if (side === 'teacher') return teacherNotice(cue);
  if (cue.kind === 'arrested' && !cue.mine) return '有同学被抓了，去罚站区救人！';
  if (cue.kind === 'darted') return '射中了，老师动不了！';
  if (cue.kind === 'gumPop') return '啪！泡泡爆了，小心老师听到';
  if (cue.kind === 'slipped') return '老师踩到香蕉皮，滑倒了！';
  if (!cue.mine) return null;
  switch (cue.kind) {
    case 'offerFound':
      return '抽屉里有好东西！对准看看';
    case 'taskDone':
      return '得手了！';
    case 'standBlocked':
      return '头顶有桌子，站不起来';
    case 'arrested':
      return '被抓住了！';
    case 'rescued':
      return '同学救了你，快回座位';
    default:
      return null;
  }
}

const BODY_NAMES: Record<StudentHudView['body'], string> = {
  seated: '',
  standing: '离座',
  crawling: '趴着',
  stunned: '被打晕',
  escorted: '被押走',
  detained: '罚站',
};

export function rankLabel({ number, body, isSelf }: Rank): string {
  const name = isSelf ? strings.you : `${number} 号`;
  return BODY_NAMES[body] ? `${name}（${BODY_NAMES[body]}）` : name;
}

export function teacherHint(hud: TeacherHudView, touch: boolean): string {
  if (hud.stunned) return '动弹不得…';
  if (hud.escorting) return '押到发光的位置';
  if (touch) return '';
  return hud.canArrest ? '按 E 抓人' : 'WASD 走动 · 在讲台面向黑板按住 F 写板书';
}
