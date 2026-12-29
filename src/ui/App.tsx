import { useState } from 'react';
import { AboutScreen } from './AboutScreen.tsx';
import { MenuScreen } from './MenuScreen.tsx';

type Screen = 'menu' | 'about';

export function App() {
  const [screen, setScreen] = useState<Screen>('menu');
  if (screen === 'about') {
    return (
      <AboutScreen
        onBack={() => {
          setScreen('menu');
        }}
      />
    );
  }
  return (
    <MenuScreen
      onAbout={() => {
        setScreen('about');
      }}
    />
  );
}
