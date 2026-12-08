import { Component, type ReactNode } from 'react';

interface Props {
  /** A new value (a new screen) gives the node another try. */
  resetKey: unknown;
  replacement: ReactNode;
  onError(error: unknown): void;
  children: ReactNode;
}

interface State {
  failed: boolean;
  resetKey: unknown;
}

/** Catches what `<Node>`'s own `try` cannot: errors in elements a node returned. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false, resetKey: this.props.resetKey };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): State | null {
    return props.resetKey === state.resetKey ? null : { failed: false, resetKey: props.resetKey };
  }

  override componentDidCatch(error: unknown) {
    this.props.onError(error);
  }

  override render() {
    return this.state.failed ? this.props.replacement : this.props.children;
  }
}
