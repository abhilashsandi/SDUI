import type { Segment } from '../auth/jwt.js';

/** All a model is told. Segment-level on purpose: nothing here identifies a user (INV-12). */
export interface LlmInput {
  screenId: 'home' | 'offers';
  segment: Segment;
  locale: string;
  offers: { id: string; title: string; description?: string; badge?: string }[];
}

/** The model behind generated screens (INV-9). */
export interface LlmProvider {
  /** Names the provider and model; part of the prompt revision. */
  id: string;
  /** The model's raw answer, still unvalidated. Must stop when `signal` aborts. */
  generate(input: LlmInput, signal: AbortSignal): Promise<unknown>;
}

export type LlmFailure =
  | 'timeout'
  | 'rate_limited'
  | 'provider_error'
  | 'missing_api_key'
  | 'invalid_output'
  | 'empty_output';

export class LlmError extends Error {
  constructor(
    readonly reason: LlmFailure,
    /** Safe to log: never a request, a header or a key. */
    readonly detail?: Record<string, unknown>,
  ) {
    super(reason);
    this.name = 'LlmError';
  }
}
