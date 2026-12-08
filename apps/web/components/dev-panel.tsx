import type { ScreenEnvelope } from '@sdui/schema';

/**
 * What the screen on display was built from. It is given the screen only, never the request or
 * the token, so it cannot show either.
 */
export function DevPanel({ screen }: { screen: ScreenEnvelope }) {
  return (
    <details className="dev-panel">
      <summary>
        Developer panel: rev <code data-testid="dev-rev">{screen.rev}</code>, source{' '}
        <code data-testid="dev-source">{screen.source}</code>
      </summary>
      {/* Focusable, so that the keyboard can scroll it. */}
      <pre tabIndex={0} aria-label="Raw screen JSON">
        {JSON.stringify(screen, null, 2)}
      </pre>
    </details>
  );
}
