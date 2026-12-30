import { useEffect, useRef, type PointerEvent } from 'react';
import type { HudView } from '../view/project.ts';
import { actionsFor, type Action } from './actions.ts';
import { Icon } from './icons.tsx';

export interface ActionPad {
  hold: (flag: number, on: boolean) => void;
  press: (flag: number) => void;
}

/** pad 为空时只作按键提示：桌面上鼠标被锁定，点不到按钮。 */
export function ActionBar({ hud, pad }: { hud: HudView; pad: ActionPad | null }) {
  return (
    <div className={`keys ${pad ? '' : 'hints'}`}>
      {actionsFor(hud).map((a) =>
        // 换了含义就换新按钮，否则按住时变了会漏掉松手
        pad ? <TouchKey key={a.id} action={a} pad={pad} /> : <Hint key={a.id} action={a} />,
      )}
    </div>
  );
}

function classOf({ main, ready }: Action): string {
  return `key ${main ? 'main' : ''} ${ready ? '' : 'empty'}`;
}

function Hint({ action }: { action: Action }) {
  return (
    <div className={classOf(action)} data-testid={`action-${action.id}`}>
      <Icon name={action.icon} />
      <span>{action.label}</span>
      <kbd>{action.key}</kbd>
    </div>
  );
}

function TouchKey({ action, pad }: { action: Action; pad: ActionPad }) {
  const { hold = 0, press = 0 } = action;
  const isDown = useRef(false);
  const down = (e: PointerEvent) => {
    // 手指滑出按钮也算按住
    e.currentTarget.setPointerCapture(e.pointerId);
    isDown.current = true;
    if (hold) pad.hold(hold, true);
    if (press) pad.press(press);
  };
  const up = () => {
    if (isDown.current && hold) pad.hold(hold, false);
    isDown.current = false;
  };
  const release = useRef(up);
  useEffect(() => {
    release.current = up;
  });
  // 按住时按钮可能消失（例如被抓），此时收不到松手事件
  useEffect(() => {
    const last = release;
    return () => {
      last.current();
    };
  }, []);
  return (
    <button
      type="button"
      className={classOf(action)}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <Icon name={action.icon} />
      <span>{action.label}</span>
    </button>
  );
}
