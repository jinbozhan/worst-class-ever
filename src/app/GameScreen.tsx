import { useEffect, useRef, useState } from 'react';
import type { MatchConfig } from '../match/match.ts';
import { Hud } from '../ui/Hud.tsx';
import { PauseMenu } from '../ui/PauseMenu.tsx';
import { ResultScreen } from '../ui/ResultScreen.tsx';
import { noticeFor } from '../ui/strings.ts';
import type { HudView, ResultView } from '../view/project.ts';
import { GameSession } from './GameSession.ts';

const NOTICE_MS = 2200;

interface Props {
  config: MatchConfig;
  onRestart: (sameSeed: boolean) => void;
  onQuit: () => void;
}

export default function GameScreen({ config, onRestart, onQuit }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const session = useRef<GameSession | null>(null);
  const [hud, setHud] = useState<HudView | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<ResultView | null>(null);

  useEffect(() => {
    if (!canvas.current) return;
    const current = new GameSession(canvas.current, config, {
      onHud: setHud,
      onCue: (cue) => {
        const text = noticeFor(cue, config.side ?? 'prankster');
        if (text) setNotice(text);
      },
      onPause: () => {
        setPaused(true);
      },
      onEnd: setResult,
    });
    session.current = current;
    return () => {
      current.dispose();
    };
  }, [config]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => {
      setNotice(null);
    }, NOTICE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [notice]);

  return (
    <div className="game">
      <canvas ref={canvas} />
      {hud && !result && <Hud hud={hud} notice={notice} />}
      {paused && !result && (
        <PauseMenu
          onResume={() => {
            setPaused(false);
            session.current?.resume();
          }}
          onQuit={onQuit}
        />
      )}
      {result && (
        <ResultScreen result={result} seed={config.seed} onRestart={onRestart} onQuit={onQuit} />
      )}
    </div>
  );
}
