import { Component, type ReactNode } from 'react';
import { FatalScreen } from './FatalScreen.tsx';
import { strings } from './strings.ts';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override render() {
    const { error } = this.state;
    return error ? (
      <FatalScreen title={strings.crashed} detail={error.message} />
    ) : (
      this.props.children
    );
  }
}
