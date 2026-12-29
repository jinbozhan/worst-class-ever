import { lazy, Suspense, useState } from 'react';
import type { MatchConfig } from '../match/match.ts';
import { AboutScreen } from '../ui/AboutScreen.tsx';
import { MenuScreen } from '../ui/MenuScreen.tsx';
import { matchOptionsFromUrl, randomSeed } from './options.ts';

// Three.js 只在开局时加载，首页保持轻量
const GameScreen = lazy(() => import('./GameScreen.tsx'));

type Screen =
  { kind: 'menu' } | { kind: 'about' } | { kind: 'game'; config: MatchConfig; round: number };

export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' });
  const toMenu = () => {
    setScreen({ kind: 'menu' });
  };

  switch (screen.kind) {
    case 'about':
      return <AboutScreen onBack={toMenu} />;
    case 'menu':
      return (
        <MenuScreen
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
        <Suspense fallback={null}>
          <GameScreen
            key={round}
            config={config}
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
