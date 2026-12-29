import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../ui/App.tsx';
import { ErrorBoundary } from '../ui/ErrorBoundary.tsx';
import { FatalScreen } from '../ui/FatalScreen.tsx';
import { strings } from '../ui/strings.ts';
import { supportsWebgl2 } from './webgl.ts';
import './styles.css';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root container');

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      {supportsWebgl2() ? <App /> : <FatalScreen title={strings.noWebgl} />}
    </ErrorBoundary>
  </StrictMode>,
);
