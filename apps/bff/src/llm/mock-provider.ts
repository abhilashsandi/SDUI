import { LlmError, type LlmInput, type LlmProvider } from './provider.js';
import type { Section } from './sections.js';

export const MOCK_MODES = ['success', 'timeout', 'invalid', 'error'] as const;
export type MockMode = (typeof MOCK_MODES)[number];

function arrange({ segment, offers }: LlmInput): Section[] {
  const [first, ...rest] = offers.map((offer) => offer.id);
  const offerSections: Section[] = [];
  if (first === undefined) {
    offerSections.push({ type: 'emptyState', title: 'No offers right now' });
  } else {
    offerSections.push({ type: 'featuredOffer', headline: 'Today’s pick', offerId: first });
    if (rest.length > 0) {
      offerSections.push({ type: 'offerList', title: 'More for you', offerIds: rest.slice(0, 6) });
    }
  }
  return [
    { type: 'greeting', salutation: segment === 'new' ? 'Welcome' : 'Good to see you again' },
    ...offerSections,
    { type: 'profilePrompt', message: 'Keep your details current.', buttonLabel: 'Your profile' },
    { type: 'ctaRow', buttons: [{ label: 'All offers', route: 'offers' }] },
  ];
}

/** Stands in for a model, without a key or a network. */
export function createMockProvider(mode: MockMode = 'success'): LlmProvider {
  return {
    id: 'mock',
    async generate(input, signal) {
      if (mode === 'error') throw new LlmError('provider_error', { status: 500 });
      if (mode === 'invalid') return { sections: [{ type: 'html', markup: '<script></script>' }] };
      if (mode === 'timeout') {
        return new Promise((_resolve, reject) => {
          const abort = () => reject(new LlmError('timeout'));
          if (signal.aborted) abort();
          else signal.addEventListener('abort', abort, { once: true });
        });
      }
      return { sections: arrange(input) };
    },
  };
}
