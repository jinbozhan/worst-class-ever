import { use, useEffect, useRef } from 'react';
import type { Settings } from '../core/settings.ts';
import type { MatchConfig } from '../match/match.ts';
import { loadFigureAssets } from '../render/figureAssets.ts';
import { Hud } from '../ui/Hud.tsx';
import { PauseMenu } from '../ui/PauseMenu.tsx';
import { ResultScreen } from '../ui/ResultScreen.tsx';
import { TouchControls } from '../ui/TouchControls.tsx';
import { strings } from '../ui/strings.ts';
import { tipText } from '../ui/tips.ts';
import { isTouch } from './device.ts';
import { useSession } from './useSession.ts';

interface Props {
  config: MatchConfig;
  settings: Settings;
  onSettings: (settings: Settings) => void;
  onRestart: (sameSeed: boolean) => void;
  onQuit: () => void;
}

export default function GameScreen({ config, settings, onSettings, onRestart, onQuit }: Props) {
  const assets = use(loadFigureAssets());
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useSession(canvas, config, assets, settings);
  const { side, hud, result } = game;

  const touch = isTouch();
  const wantsTips = settings.tips[side];
  const tip = wantsTips ? tipText(side, game.tip, touch) : null;
  const learned = wantsTips && tip === null;
  useEffect(() => {
    if (learned) onSettings({ ...settings, tips: { ...settings.tips, [side]: false } });
  }, [learned, onSettings, settings, side]);

  return (
    <div className="game">
      <canvas ref={canvas} />
      {hud && !result && (
        <Hud
          hud={hud}
          notice={game.notice}
          tip={tip}
          captions={settings.captions ? game.captions : []}
          touch={touch}
        />
      )}
      {hud && touch && !result && !game.paused && (
        <TouchControls hud={hud} pad={game.pad} onPause={game.pause} />
      )}
      {touch && <p className="rotate">{strings.rotate}</p>}
      {game.paused && !result && (
        <PauseMenu
          settings={settings}
          onSettings={onSettings}
          onResume={game.resume}
          onQuit={onQuit}
        />
      )}
      {result && (
        <ResultScreen result={result} seed={config.seed} onRestart={onRestart} onQuit={onQuit} />
      )}
    </div>
  );
}
