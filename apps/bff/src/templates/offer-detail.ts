import type { Screen } from '@sdui/schema';
import type { ScreenContent } from '../content/schema.js';
import type { SafeOffer } from '../loaders/offers.js';
import { assembleScreen, button, navigate, node, single, type Section } from './node.js';

export const OFFER_DETAIL_TEMPLATE_REV = 'offerDetail-1';

export interface OfferDetailInput {
  /** Undefined when the offers service could not be used. */
  offer: SafeOffer | 'not_found' | undefined;
}

function details(offer: SafeOffer, copy: ScreenContent<'offerDetail'>['copy']): Section {
  const nodes = [
    offer.imageUrl &&
      node('offer-image', 'Image', { url: offer.imageUrl, alt: offer.title, aspect: 'wide' }),
    node('offer-title', 'Text', { text: offer.title, typography: 'display' }),
    offer.description && node('offer-description', 'Text', { text: offer.description }),
    offer.expiresOn &&
      node('offer-expires', 'Text', {
        text: copy.offerExpires.replaceAll('{date}', () => offer.expiresOn ?? ''),
        typography: 'caption',
        color: 'muted',
      }),
  ].filter((item) => typeof item === 'object');
  return { children: nodes.map((item) => item.id), nodes };
}

export function buildOfferDetail(
  { offer }: OfferDetailInput,
  { sections, copy }: ScreenContent<'offerDetail'>,
): Screen {
  const found = typeof offer === 'object' ? offer : undefined;
  const missing = () =>
    single(
      node('offer-missing', 'EmptyState', {
        title: offer === 'not_found' ? copy.notFoundTitle : copy.unavailableTitle,
        message: offer === 'not_found' ? copy.notFoundMessage : copy.unavailableMessage,
      }),
    );
  const none: Section = { children: [], nodes: [] };

  const build: Record<(typeof sections)[number], () => Section> = {
    offer: () => (found ? details(found, copy) : none),
    claim: () =>
      found
        ? single(
            button(
              'offer-claim',
              copy.claimButton,
              {
                action: 'callApi',
                params: { endpoint: 'offers.claim', body: { offerId: found.id } },
                onSuccess: {
                  action: 'track',
                  params: { event: 'offer_claimed', properties: { offerId: found.id } },
                  onSuccess: {
                    action: 'toast',
                    params: { message: copy.claimedToast, color: 'success' },
                  },
                },
                onError: {
                  action: 'toast',
                  params: { message: copy.claimFailedToast, color: 'danger' },
                },
              },
              'primary',
            ),
          )
        : none,
    back: () =>
      single(button('back-button', copy.backButton, navigate('offers'))),
  };
  const body = sections.map((name) => build[name]());
  return assembleScreen(
    'offerDetail',
    OFFER_DETAIL_TEMPLATE_REV,
    found ? body : [missing(), ...body],
  );
}
