import { createMemoryCacheStore, type CacheStore } from '../adapters/cache-store.js';
import type { LlmInput, LlmProvider } from './provider.js';

export const FAKE_KEY = 'fake-key-for-tests-only';

/** A provider that answers with `reply` and records what it was asked. */
export function recording(reply: (input: LlmInput, signal: AbortSignal) => unknown) {
  const calls: { input: LlmInput; signal: AbortSignal }[] = [];
  const provider: LlmProvider = {
    id: 'recording',
    async generate(input, signal) {
      calls.push({ input, signal });
      return reply(input, signal);
    },
  };
  return { calls, provider };
}

export const llm = (provider: LlmProvider, cache: CacheStore = createMemoryCacheStore()) => ({
  llm: { provider, cache, cacheTtlSec: 60, timeoutMs: 2500 },
});

/** The Gemini API's answer holding `text`. */
export const geminiReply = (text: string) =>
  Response.json({
    candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }],
    usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
  });

export const geminiError = (status: number) =>
  Response.json({ error: { code: status, message: 'refused', status: 'X' } }, { status });
