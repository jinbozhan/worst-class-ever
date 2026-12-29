import { lazy, Suspense, useCallback, useState } from 'react';
import type { Settings } from '../core/settings.ts';
import type { MatchConfig } from '../match/match.ts';
import { AboutScreen } from '../ui/AboutScreen.tsx';
import { MenuScreen } from '../ui/MenuScreen.tsx';
import { strings } from '../ui/strings.ts';
import { isTouch } from './device.ts';
import { matchOptionsFromUrl, randomSeed } from './options.ts';
import { loadSettings, saveSettings } from './settingsStore.ts';

// Three.js 只在开局时加载，首页保持轻量
const GameScreen = lazy(() => import('./GameScreen.tsx'));

type Screen =
  { kind: 'menu' } | { kind: 'about' } | { kind: 'game'; config: MatchConfig; round: number };

export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' });
  const [settings, setSettings] = useState(loadSettings);
  const changeSettings = useCallback((next: Settings) => {
    setSettings(next);
    saveSettings(next);
  }, []);
  const toMenu = () => {
    setScreen({ kind: 'menu' });
  };

  switch (screen.kind) {
    case 'about':
      return <AboutScreen onBack={toMenu} />;
    case 'menu':
      return (
        <MenuScreen
          settings={settings}
          onSettings={changeSettings}
          touch={isTouch()}
          onStart={(side, difficulty) => {
            const config = { seed: randomSeed(), side, difficulty, ...matchOptionsFromUrl() };
            setScreen({ kind: 'game', config, round: 0 });
          }}
          onAbout={() => {
            setScreen({ kind: 'about' });
          }}
        />
      );
    case 'game': {
      const { config, round } = screen;
      return (
        <Suspense fallback={<p className="screen">{strings.loading}</p>}>
          <GameScreen
            key={round}
            config={config}
            settings={settings}
            onSettings={changeSettings}
            onQuit={toMenu}
            onRestart={(sameSeed) => {
              const seed = sameSeed ? config.seed : randomSeed();
              setScreen({ kind: 'game', config: { ...config, seed }, round: round + 1 });
            }}
          />
        </Suspense>
      );
    }
  }
}
