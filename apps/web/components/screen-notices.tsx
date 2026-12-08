/** What the screen area shows besides, or instead of, a screen. */
export function StaleNotice({ retry }: { retry: () => void }) {
  return (
    <div role="status" className="stale-notice">
      <p>You are seeing a saved copy of this screen.</p>
      <button type="button" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

export function Unavailable({ retry }: { retry: () => void }) {
  return (
    <div role="alert">
      <p>This screen is unavailable right now.</p>
      <button type="button" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

export function UpdatePrompt() {
  return (
    <div role="alert">
      <p>Update the app to see this screen.</p>
      <button type="button" onClick={() => window.location.reload()}>
        Reload
      </button>
    </div>
  );
}
