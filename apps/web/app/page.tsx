import { getBffHealth } from '../lib/health';

// Check on every request, never at build time.
export const dynamic = 'force-dynamic';

export default async function Page() {
  const health = await getBffHealth(process.env.BFF_URL);

  return (
    <main>
      <h1>Server-driven UI PoC</h1>
      <p>Phase 0 placeholder. Screens render here from Phase 1.</p>
      <p role="status">{health.up ? 'BFF: healthy' : `BFF: down (${health.reason})`}</p>
    </main>
  );
}
