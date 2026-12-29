import type {
  Cue,
  Interaction,
  ItemId,
  Outcome,
  Side,
  StudentHudView,
  TaskId,
  TeacherHudView,
} from '../view/project.ts';

/** 全部用户可见文字。名称集中在 brand，公开发布前可一处替换。 */
export const strings = {
  brand: '最差一届',
  tagline: '老师一转身就开干，老师一回头就装乖',
  about: '关于',
  loading: '正在准备教室…',
  settings: '设置',
  volume: '音量',
  sensitivity: '鼠标灵敏度',
  lowQuality: '低画质（卡顿时开启）',
  captions: '声音字幕（听不见或静音时开启）',
  tips: '新手提示',
  tip: '提示',
  back: '返回',
  creditPrefix: '玩法与数值参考自开源项目 ',
  creditSuffix: '（MIT 许可），代码重新实现。',
  artPrefix: '人物模型 ',
  artSuffix: '（CC0）。',
  noWebgl: '你的浏览器不支持 WebGL2，无法运行游戏。请更新浏览器或开启硬件加速。',
  crashed: '游戏出错了',
  reload: '重新加载',
  difficulty: '老师',
  start: '开始上课',
  side: '扮演',
  studentScore: '学生得分',
  arrests: '抓到',
  stamina: '体力',
  cctv: '监控',
  writing: '写板书，体力恢复中',
  boardDue: '写板书期限',
  secondsLeft: '秒',
  help: [
    '老师背对你时，按住 E 或左键作案；被看见会涨怀疑',
    '听声音：写字声停了，就是老师要回头了',
    '被抓后，趁老师写字按住 E 开溜；队友也能过来救',
    'Q 切换队友，1 纸飞机引开老师，2 烟雾弹挡视线，3 闪光弹致盲',
    '讲台上的粉笔盒、后门外办公室里的午饭值更多分；办公室柜子上有钳子',
    '最后 80 秒响起音乐，亲手得手 ×1.5 分',
  ],
  suspicion: '怀疑',
  music: '♪ 亲手得手 ×1.5',
  you: '你',
  detention: '罚站中，还剩',
  seconds: '秒，到时间就会被请出教室（右键装反省可拖延）',
  paused: '暂停',
  resume: '继续',
  quit: '回到首页',
  result: '结算',
  win: '你赢了',
  lose: '你输了',
  score: '得分',
  snacks: '偷吃',
  phones: '玩手机',
  specials: '特殊任务',
  note: 'G 传纸条',
  passing: '传纸条中',
  hidden: '隐身中',
  caught: '被抓',
  escapes: '开溜',
  seed: '种子',
  again: '再来一局',
  sameSeed: '重玩这一局',
} as const;

export const REFERENCE_PROJECT = {
  name: 'charlesnty612/worst-class-ever',
  url: 'https://github.com/charlesnty612/worst-class-ever',
} as const;

export const ART_SOURCE = {
  name: 'Kenney – Blocky Characters',
  url: 'https://opengameart.org/content/blocky-characters',
} as const;

export const DIFFICULTIES = [
  { id: 'intern', name: '实习老师' },
  { id: 'homeroom', name: '班主任' },
  { id: 'dean', name: '教导主任' },
] as const;

export type DifficultyId = (typeof DIFFICULTIES)[number]['id'];

const SEATS_PER_ROW = 6;

export const SIDES: readonly { id: Side; name: string }[] = [
  { id: 'prankster', name: '捣蛋学生' },
  { id: 'teacher', name: '老师' },
];

export const TEACHER_HELP = [
  '找出混在 24 名普通同学里的 4 名捣蛋学生，别让他们凑够分',
  '先用粉笔打晕，再走近按 E 抓人；抓错会罚体力并愣住',
  '嚼东西有声音；喝水的手里是白色水杯，偷吃的是橙色零食',
  '每 35 秒内要在讲台面向黑板按住 F 写满 4 秒，体力也靠它恢复',
  '老盯着讲台下没用，他们会钻到桌底，得走下去看',
];

export const OUTCOMES: Record<Outcome['reason'], string> = {
  targetReached: '捣蛋学生达成了目标分',
  timeUp: '下课了，捣蛋学生没凑够分',
  allExpelled: '捣蛋学生全被请出了教室',
  allDetained: '捣蛋学生全在罚站，没人能救了',
};

const TASK_PROMPTS: Record<TaskId, string> = {
  snack: '按住 E 偷吃',
  phone: '按住 E 玩手机',
  note: '按住 G 传纸条',
  chalkSwap: '按住 E 调包粉笔',
  lunch: '按住 E 偷吃老师的午饭',
  pliers: '按住 E 拿走钳子',
};

export function promptFor(interaction: Interaction): string {
  if (interaction.kind === 'escape') {
    return interaction.ready ? '按住 E 开溜' : '等老师写字时再溜';
  }
  if (interaction.kind === 'rescue') return '按住 E 救队友';
  return TASK_PROMPTS[interaction.task];
}

export function controlsFor(hud: StudentHudView): string {
  switch (hud.body) {
    case 'seated':
      return 'C 趴下 · F 起身 · 右键 记笔记（怀疑消得更快）';
    case 'standing':
      return `WASD 走动 · C 趴下${hud.canSit ? ' · F 坐下' : ''}`;
    case 'crawling':
      return `WASD 爬行 · C 站起 · 右键 探头${hud.canSit ? ' · F 坐下' : ''}`;
    case 'stunned':
      return '被粉笔打晕了！';
    case 'escorted':
      return '正被押去罚站';
    default:
      return '';
  }
}

function teacherNotice(cue: Cue): string | null {
  switch (cue.kind) {
    case 'arrested':
      return '抓对了！押到发光的位置';
    case 'misjudged':
      return '抓错人了！';
    case 'escaped':
    case 'rescued':
      return '有人从罚站区跑了！';
    case 'expelled':
      return '一名捣蛋学生被请出教室';
    case 'dutyMissed':
      return '板书没写，体力下降';
    case 'rollCalled':
      return `点名：${(cue.seats ?? []).map(seatName).join('、')}`;
    default:
      return null;
  }
}

function seatName(seat: number): string {
  return `第 ${Math.floor(seat / SEATS_PER_ROW) + 1} 排第 ${(seat % SEATS_PER_ROW) + 1} 座`;
}

export function noticeFor(cue: Cue, side: Side): string | null {
  if (side === 'teacher') return teacherNotice(cue);
  if (cue.kind === 'arrested' && !cue.mine) return '有队友被抓了！';
  if (!cue.mine) return null;
  switch (cue.kind) {
    case 'taskDone':
      return '得手了！';
    case 'standBlocked':
      return '头顶有桌子，站不起来';
    case 'arrested':
      return '被抓住了！';
    case 'rescued':
      return '队友救了你，快回座位';
    case 'escaped':
      return '溜了！扣一点分，快回座位';
    default:
      return null;
  }
}

export const ITEMS: readonly { id: ItemId; key: string; name: string }[] = [
  { id: 'plane', key: '1', name: '纸飞机' },
  { id: 'smoke', key: '2', name: '烟雾弹' },
  { id: 'flash', key: '3', name: '闪光弹' },
  { id: 'spray', key: '4', name: '隐身喷雾' },
  { id: 'dart', key: '5', name: '麻醉针' },
  { id: 'pliers', key: '6', name: '钳子' },
];

const BODY_NAMES: Record<StudentHudView['body'], string> = {
  seated: '坐着',
  called: '被点名',
  standing: '站着',
  crawling: '趴着',
  stunned: '被打晕',
  escorted: '被押走',
  detained: '罚站',
  expelled: '已出局',
};

export function mateLabel(index: number, body: StudentHudView['body']): string {
  return `${index + 1} 号 ${BODY_NAMES[body]}`;
}

export function teacherTools(hud: TeacherHudView): { id: string; label: string; ready: boolean }[] {
  const wait = (sec: number) => (sec > 0 ? ` ${Math.ceil(sec)}` : '');
  return [
    { id: 'chalk', label: '左键 粉笔', ready: hud.chalkReady && !hud.escorting },
    { id: 'eraser', label: '右键 黑板擦', ready: hud.eraserReady && !hud.escorting },
    {
      id: 'rollCall',
      label: `Q 点名${wait(hud.rollCallCooldown)}`,
      ready: hud.rollCallCooldown <= 0,
    },
    { id: 'radar', label: `R 声源雷达${wait(hud.radarCooldown)}`, ready: hud.radarCooldown <= 0 },
  ];
}

export function teacherHint(hud: TeacherHudView): string {
  if (hud.stunned) return '动弹不得…';
  if (hud.blind) return '被闪光弹晃了眼！';
  if (hud.escorting) return '押到发光的位置';
  if (hud.canArrest) return '按 E 抓人';
  return 'WASD 走动 · Shift 跑 · 在讲台面向黑板按住 F 写板书';
}
