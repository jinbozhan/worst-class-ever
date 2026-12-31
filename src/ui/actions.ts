import { Held, Pressed } from '../core/command.ts';
import type { HudView, StudentHudView, TeacherHudView } from '../view/project.ts';
import type { IconName } from './icons.tsx';
import { ITEM_LABELS, strings, TASK_LABELS } from './strings.ts';

/** 屏幕上的一个操作按钮。桌面显示按键，触屏直接点。 */
export interface Action {
  id: string;
  icon: IconName;
  label: string;
  key: string;
  /** 按住生效的 Held，或按一下生效的 Pressed */
  hold?: number;
  press?: number;
  ready: boolean;
  main?: boolean;
}

export function actionsFor(hud: HudView): Action[] {
  return hud.side === 'teacher' ? teacherActions(hud) : studentActions(hud);
}

function studentActions(hud: StudentHudView): Action[] {
  if (hud.body === 'seated') return [...seatedActions(hud), ...itemAction(hud), mainAction(hud)];
  if (hud.body !== 'standing' && hud.body !== 'crawling') return [];
  const peek: Action = {
    id: 'peek',
    icon: 'eye',
    label: strings.peek,
    key: '右键',
    hold: Held.peek,
    ready: true,
  };
  return [
    ...(hud.body === 'crawling' ? [peek] : []),
    crawlAction(hud),
    {
      id: 'sit',
      icon: 'chair',
      label: strings.sit,
      key: 'F',
      press: Pressed.sit,
      ready: hud.canSit,
    },
    ...itemAction(hud),
    mainAction(hud),
  ];
}

function mainAction({ interaction, drawerOpen }: StudentHudView): Action {
  const idle = drawerOpen ? strings.eat : strings.act;
  return {
    id: 'main',
    icon: drawerOpen ? 'eat' : 'hand',
    label: interaction ? labelOf(interaction) : idle,
    key: 'E / 左键',
    hold: Held.interact,
    ready: interaction !== null,
    main: true,
  };
}

function itemAction({ item, canUseItem }: StudentHudView): Action[] {
  if (!item) return [];
  const label = ITEM_LABELS[item].use;
  return [{ id: 'item', icon: item, label, key: 'Q', press: Pressed.useItem, ready: canUseItem }];
}

function crawlAction({ body }: StudentHudView): Action {
  const label = body === 'crawling' ? strings.stand : strings.crawl;
  return { id: 'crawl', icon: 'crawl', label, key: 'C', press: Pressed.crawl, ready: true };
}

function seatedActions(hud: StudentHudView): Action[] {
  const always = { ready: true };
  return [
    {
      id: 'pass',
      icon: 'paper',
      label: `${strings.pass} ${hud.notesLeft}`,
      key: 'G',
      hold: Held.passNote,
      ready: hud.canPassNote,
    },
    crawlAction(hud),
    { ...always, id: 'sit', icon: 'walk', label: strings.leave, key: 'F', press: Pressed.sit },
    {
      ...always,
      id: 'drawer',
      icon: 'drawer',
      label: hud.drawerOpen ? strings.closeDrawer : strings.openDrawer,
      key: 'R',
      press: Pressed.drawer,
    },
    {
      ...always,
      id: 'book',
      icon: 'book',
      label: hud.bookUp ? strings.bookDown : strings.bookUp,
      key: 'B',
      press: Pressed.book,
    },
    { ...always, id: 'note', icon: 'pen', label: strings.write, key: '右键', hold: Held.note },
  ];
}

function labelOf(interaction: NonNullable<StudentHudView['interaction']>): string {
  switch (interaction.kind) {
    case 'rescue':
      return strings.rescue;
    case 'item':
      return ITEM_LABELS[interaction.item].take;
    case 'task':
      return TASK_LABELS[interaction.task];
  }
}

function teacherActions(hud: TeacherHudView): Action[] {
  const free = !hud.stunned;
  const main: Action = hud.canArrest
    ? {
        id: 'arrest',
        icon: 'hand',
        label: strings.arrest,
        key: 'E',
        press: Pressed.arrest,
        ready: free,
      }
    : {
        id: 'chalk',
        icon: 'chalk',
        label: strings.chalk,
        key: '左键',
        press: Pressed.throwChalk,
        ready: free && hud.chalkReady && !hud.escorting,
      };
  return [
    {
      id: 'sprint',
      icon: 'run',
      label: strings.sprint,
      key: 'Shift',
      hold: Held.sprint,
      ready: free,
    },
    { id: 'board', icon: 'board', label: strings.board, key: 'F', hold: Held.write, ready: free },
    { ...main, main: true },
  ];
}
