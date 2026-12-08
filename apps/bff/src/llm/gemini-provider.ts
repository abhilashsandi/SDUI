import { createGoogle } from '@ai-sdk/google';
import {
  APICallError,
  generateText,
  jsonSchema,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
} from 'ai';
import { OUTPUT_JSON_SCHEMA, SYSTEM_PROMPT, userPrompt } from './prompt.js';
import { LlmError, type LlmProvider } from './provider.js';

export interface GeminiOptions {
  apiKey: string | undefined;
  model: string;
  /** For tests. */
  fetch?: typeof fetch;
}

/** Only what is safe to log. The SDK's errors carry the whole request, so none is passed on. */
function toLlmError(error: unknown, apiKey: string, signal: AbortSignal): LlmError {
  if (signal.aborted) return new LlmError('timeout');
  if (NoObjectGeneratedError.isInstance(error) || NoOutputGeneratedError.isInstance(error)) {
    return new LlmError('invalid_output', { errorName: error.name });
  }
  const status = APICallError.isInstance(error) ? error.statusCode : undefined;
  const message = error instanceof Error ? error.message : String(error);
  return new LlmError(status === 429 ? 'rate_limited' : 'provider_error', {
    status,
    errorMessage: message.replaceAll(apiKey, '[redacted]').slice(0, 300),
  });
}

export function createGeminiProvider({ apiKey, model, fetch }: GeminiOptions): LlmProvider {
  const id = `gemini:${model}`;
  if (!apiKey) {
    return {
      id,
      async generate() {
        throw new LlmError('missing_api_key');
      },
    };
  }
  const google = createGoogle({ apiKey, ...(fetch && { fetch }) });
  return {
    id,
    async generate(input, signal) {
      try {
        const { output } = await generateText({
          model: google(model),
          // No `validate`: the answer is checked in one place, with the cached ones.
          output: Output.object({ schema: jsonSchema(OUTPUT_JSON_SCHEMA) }),
          instructions: SYSTEM_PROMPT,
          prompt: userPrompt(input),
          abortSignal: signal,
          // A retry cannot fit in the time budget and spends quota.
          maxRetries: 0,
          // A full answer is under 600 tokens; a lower cap bounds a runaway answer's time.
          maxOutputTokens: 1000,
          // Thinking costs seconds. Older models do not take a level.
          ...(model.startsWith('gemini-3') && {
            providerOptions: { google: { thinkingConfig: { thinkingLevel: 'minimal' } } },
          }),
        });
        return output;
      } catch (error) {
        throw toLlmError(error, apiKey, signal);
      }
    },
  };
}
