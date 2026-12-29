import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Settings } from '../core/settings.ts';
import type { MatchConfig } from '../match/match.ts';
import type { FigureAssets } from '../render/figureAssets.ts';
import { noticeFor } from '../ui/strings.ts';
import type { TouchPad } from '../ui/TouchControls.tsx';
import { advanceTip } from '../ui/tips.ts';
import type { Caption } from '../view/captions.ts';
import type { HudView, ResultView } from '../view/project.ts';
import { GameSession } from './GameSession.ts';

const NOTICE_MS = 2200;

/** 把一局的运行时接到 React 状态上。 */
export function useSession(
  canvas: RefObject<HTMLCanvasElement | null>,
  config: MatchConfig,
  assets: FigureAssets,
  settings: Settings,
) {
  const side = config.side ?? 'prankster';
  const session = useRef<GameSession | null>(null);
  const [hud, setHud] = useState<HudView | null>(null);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [tip, setTip] = useState(0);
  const [notice, setNotice] = useNotice();
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<ResultView | null>(null);
  const [error, setError] = useState<Error | null>(null);
  // 交给 ErrorBoundary 显示
  if (error) throw error;

  useEffect(() => {
    if (!canvas.current) return;
    let start: HudView | null = null;
    const current = new GameSession(canvas.current, config, assets, {
      onHud: (next, heard) => {
        const first = (start ??= next);
        setHud(next);
        setCaptions(heard);
        setTip((i) => advanceTip(i, next, first));
      },
      onCue: (cue) => {
        const text = noticeFor(cue, side);
        if (text) setNotice(text);
      },
      onPause: () => {
        setPaused(true);
      },
      onEnd: setResult,
      onError: setError,
    });
    session.current = current;
    return () => {
      current.dispose();
    };
  }, [canvas, config, assets, side, setNotice]);

  useEffect(() => {
    session.current?.applySettings(settings);
  }, [settings, config]);

  const resume = () => {
    setPaused(false);
    session.current?.resume();
  };
  const pause = () => {
    session.current?.pause();
  };
  const pad: TouchPad = {
    move: (x, z) => session.current?.input.move(x, z),
    hold: (flag, on) => session.current?.input.hold(flag, on),
    press: (flag) => session.current?.input.press(flag),
  };
  return { side, hud, captions, tip, notice, paused, result, resume, pause, pad };
}

/** 一段时间后自动消失的提示。 */
function useNotice() {
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => {
      setNotice(null);
    }, NOTICE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [notice]);
  return [notice, setNotice] as const;
}
