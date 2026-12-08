/** Exists so the browser can ask `proxy.ts` for a new token cookie. */
export function GET() {
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
