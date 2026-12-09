import type { ScreenEnvelope } from '@sdui/schema';
import { galleryScreens } from '../gallery';

const meta = {
  schemaVersion: 2,
  rev: '1',
  source: 'template',
  presentation: 'screen',
  maxAgeSec: 60,
};

const offer: ScreenEnvelope = {
  ...meta,
  screenId: 'offers',
  spec: {
    root: 'page',
    elements: {
      page: { type: 'Stack', props: { gap: 'lg' }, children: ['heading', 'coffee', 'note'] },
      heading: { type: 'SectionHeader', props: { title: 'This week', subtitle: 'Picked for you' } },
      coffee: {
        type: 'OfferCardV2',
        props: {
          offerId: 'coffee',
          title: 'Free coffee on Fridays',
          description: 'One cup per visit',
          badge: 'New',
          imageUrl: 'https://cdn.example.com/offers/coffee.png',
          ctaLabel: 'Claim offer',
        },
        on: { press: { action: 'toast', params: { message: 'Offer claimed', color: 'success' } } },
      },
      note: { type: 'Text', props: { text: 'Offers change every Monday.', color: 'muted' } },
    },
  },
};

const form: ScreenEnvelope = {
  ...meta,
  screenId: 'profile',
  spec: {
    root: 'page',
    elements: {
      page: { type: 'Stack', props: { gap: 'md' }, children: ['title', 'name', 'buttons'] },
      title: { type: 'Text', props: { text: 'Your profile', typography: 'title' } },
      name: {
        type: 'TextField',
        props: {
          formId: 'profile',
          name: 'displayName',
          label: 'Display name',
          value: { $bindState: '/profile/displayName' },
          required: true,
          maxLength: 40,
        },
      },
      buttons: {
        type: 'Stack',
        props: { direction: 'horizontal', gap: 'sm' },
        children: ['save', 'cancel'],
      },
      save: {
        type: 'Button',
        props: { label: 'Save' },
        on: {
          press: {
            action: 'callApi',
            params: {
              endpoint: 'profile.update',
              formId: 'profile',
              body: { displayName: { $state: '/profile/displayName' } },
            },
            onSuccess: { action: 'toast', params: { message: 'Profile saved', color: 'success' } },
            onError: { action: 'toast', params: { message: 'Not saved', color: 'danger' } },
          },
        },
      },
      cancel: {
        type: 'Button',
        props: { label: 'Cancel', emphasis: 'tertiary' },
        on: { press: { action: 'dismiss' } },
      },
    },
    state: { profile: { displayName: 'Sam' } },
  },
};

/** Breaks the contract on purpose: this app has no PromoBanner, so it leaves it out. */
const unknown: ScreenEnvelope = {
  ...meta,
  screenId: 'home',
  spec: {
    root: 'page',
    elements: {
      page: { type: 'Stack', props: { gap: 'md' }, children: ['title', 'promo', 'note'] },
      title: { type: 'Text', props: { text: 'Summer sale', typography: 'title' } },
      promo: { type: 'PromoBanner', props: { video: 'sale' } },
      note: {
        type: 'Text',
        props: { text: 'The PromoBanner above is missing, because this app does not have one.' },
      },
    },
  },
};

const LINE_LENGTH = 44;

/** Like `JSON.stringify`, but short objects and lists stay on one line, so more fits in view. */
function print(value: unknown, indent = ''): string {
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  const list = Array.isArray(value);
  const [open, close] = list ? '[]' : '{}';
  const write = (inner: string) =>
    list
      ? value.map((item) => print(item, inner))
      : Object.entries(value).map(([key, item]) => `${JSON.stringify(key)}: ${print(item, inner)}`);

  const short = write('').join(', ');
  if (short.length <= LINE_LENGTH && !short.includes('\n')) {
    return list || short === '' ? `${open}${short}${close}` : `{ ${short} }`;
  }
  const inner = `${indent}  `;
  return `${open}\n${inner}${write(inner).join(`,\n${inner}`)}\n${indent}${close}`;
}

/** The root goes first, so that the JSON reads from the top down. */
function format({ spec, ...screen }: ScreenEnvelope): string {
  const root = spec.elements[spec.root];
  const elements = { ...(root && { [spec.root]: root }), ...spec.elements };
  return print({ ...screen, spec: { ...spec, elements } });
}

export interface Example {
  name: string;
  text: string;
}

export const screenExamples: [Example, ...Example[]] = [
  { name: 'Offer screen', text: format(offer) },
  { name: 'Form', text: format(form) },
  { name: 'Unknown component', text: format(unknown) },
];

export const componentExamples: Example[] = galleryScreens.map(({ type, screen }) => ({
  name: type,
  text: format(screen),
}));
