import { useRef, useState, type PointerEvent } from 'react';
import { Held, Pressed } from '../core/command.ts';
import type { HudView, StudentHudView, TeacherHudView } from '../view/project.ts';
import { ITEMS, strings, verbFor } from './strings.ts';

const STICK_RADIUS = 48;
const DEAD_ZONE = 0.15;

export interface TouchPad {
  move: (x: number, z: number) => void;
  hold: (flag: number, on: boolean) => void;
  press: (flag: number) => void;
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
      {hud.side === 'teacher' ? (
        <TeacherPad hud={hud} pad={pad} />
      ) : (
        <StudentPad hud={hud} pad={pad} />
      )}
    </div>
  );
}

const THROWS = {
  plane: Pressed.throwPlane,
  smoke: Pressed.throwSmoke,
  flash: Pressed.throwFlash,
  spray: Pressed.useSpray,
  dart: Pressed.throwDart,
  pliers: Pressed.usePliers,
};

function StudentPad({ hud, pad }: { hud: StudentHudView; pad: TouchPad }) {
  const { interaction, body } = hud;
  const quiet = body === 'crawling' ? strings.touchPeek : strings.touchNote;
  return (
    <>
      <div className="strip">
        {ITEMS.map(({ id, name }) => (
          <Key key={id} dim={hud.items[id] === 0} press={THROWS[id]} pad={pad}>
            {name} {hud.items[id]}
          </Key>
        ))}
      </div>
      <div className="keys">
        <Key press={Pressed.switchMate} pad={pad}>
          {strings.touchSwitch}
        </Key>
        <Key hold={Held.passNote} dim={!hud.canPassNote} pad={pad}>
          {strings.touchPass}
        </Key>
        <Key hold={Held.peek | Held.note} pad={pad}>
          {quiet}
        </Key>
        <Key press={Pressed.sit} dim={body !== 'seated' && !hud.canSit} pad={pad}>
          {body === 'seated' ? strings.touchRise : strings.touchSit}
        </Key>
        <Key press={Pressed.crawl} pad={pad}>
          {body === 'crawling' ? strings.touchStand : strings.touchCrawl}
        </Key>
        <Key main hold={Held.interact} dim={!interaction} pad={pad}>
          {interaction ? verbFor(interaction) : strings.touchAct}
        </Key>
      </div>
    </>
  );
}

function TeacherPad({ hud, pad }: { hud: TeacherHudView; pad: TouchPad }) {
  return (
    <div className="keys">
      <Key press={Pressed.radar} dim={hud.radarCooldown > 0} pad={pad}>
        {strings.touchRadar}
      </Key>
      <Key press={Pressed.rollCall} dim={hud.rollCallCooldown > 0} pad={pad}>
        {strings.touchRollCall}
      </Key>
      <Key hold={Held.sprint} pad={pad}>
        {strings.touchSprint}
      </Key>
      <Key hold={Held.write} pad={pad}>
        {strings.touchWrite}
      </Key>
      <Key press={Pressed.throwEraser} dim={!hud.eraserReady} pad={pad}>
        {strings.touchEraser}
      </Key>
      <Key
        main
        press={hud.canArrest ? Pressed.arrest : Pressed.throwChalk}
        dim={!hud.canArrest && !hud.chalkReady}
        pad={pad}
      >
        {hud.canArrest ? strings.touchArrest : strings.touchChalk}
      </Key>
    </div>
  );
}

interface KeyProps {
  children: React.ReactNode;
  pad: TouchPad;
  hold?: number;
  press?: number;
  main?: boolean;
  dim?: boolean;
}

function Key({ children, pad, hold = 0, press = 0, main = false, dim = false }: KeyProps) {
  const up = () => {
    if (hold) pad.hold(hold, false);
  };
  return (
    <button
      type="button"
      className={`${main ? 'main' : ''} ${dim ? 'empty' : ''}`}
      onPointerDown={(e) => {
        // 手指滑出按钮也算按住
        e.currentTarget.setPointerCapture(e.pointerId);
        if (hold) pad.hold(hold, true);
        if (press) pad.press(press);
      }}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {children}
    </button>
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
