import { useRef, useState, type PointerEvent } from 'react';
import type { HudView } from '../view/project.ts';
import { ActionBar, type ActionPad } from './ActionBar.tsx';
import { strings } from './strings.ts';

const STICK_RADIUS = 48;
const DEAD_ZONE = 0.15;

export interface TouchPad extends ActionPad {
  move: (x: number, z: number) => void;
}

interface Props {
  hud: HudView;
  pad: TouchPad;
  onPause: () => void;
}

/** 左手摇杆，右手按键；在画面空白处拖动转视角。 */
export function TouchControls({ hud, pad, onPause }: Props) {
  return (
    <div className="touch">
      <button type="button" className="pause" aria-label={strings.paused} onClick={onPause}>
        Ⅱ
      </button>
      <Stick onMove={pad.move} />
      <ActionBar hud={hud} pad={pad} />
    </div>
  );
}

function Stick({ onMove }: { onMove: TouchPad['move'] }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const drag = (e: PointerEvent) => {
    const rect = base.current?.getBoundingClientRect();
    if (!rect || !base.current?.hasPointerCapture(e.pointerId)) return;
    const x = (e.clientX - rect.left - rect.width / 2) / STICK_RADIUS;
    const y = (e.clientY - rect.top - rect.height / 2) / STICK_RADIUS;
    const length = Math.hypot(x, y);
    const scale = length < DEAD_ZONE ? 0 : 1 / Math.max(1, length);
    setKnob({ x: x * scale, y: y * scale });
    onMove(x * scale, -y * scale);
  };
  const release = () => {
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };
  return (
    <div
      ref={base}
      className="stick"
      data-testid="stick"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag(e);
      }}
      onPointerMove={drag}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <i
        style={{ transform: `translate(${knob.x * STICK_RADIUS}px, ${knob.y * STICK_RADIUS}px)` }}
      />
    </div>
  );
}
