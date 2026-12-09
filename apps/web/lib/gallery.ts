import {
  COMPONENT_TYPES,
  SCHEMA_VERSION,
  type Action,
  type ComponentProps,
  type ComponentType,
  type Screen,
} from '@sdui/schema';

interface Example<T extends ComponentType> {
  props: ComponentProps<T>;
  press?: Action;
}

const image = 'https://cdn.example.com/gallery.png';
const offer = {
  offerId: 'gallery',
  title: 'Free coffee on Fridays',
  description: 'One cup per visit',
  ctaLabel: 'View offer',
};
const view: Action = {
  action: 'navigate',
  params: { route: 'offerDetail', params: { offerId: offer.offerId } },
};

/** Sample props per catalog type. A new type does not compile until it has some. */
const examples: { [T in ComponentType]: Example<T>[] } = {
  Stack: [
    { props: { direction: 'horizontal', gap: 'md', align: 'center' } },
    { props: { gap: 'xs', padding: 'md', background: 'inverse' } },
  ],
  Text: [
    { props: { text: 'Display text', typography: 'display' } },
    { props: { text: 'Title text', typography: 'title' } },
    { props: { text: 'Body text' } },
    { props: { text: 'Label text', typography: 'label', color: 'primary' } },
    { props: { text: 'Caption text', typography: 'caption' } },
  ],
  Image: [{ props: { url: image, alt: 'A sample picture', aspect: 'banner' } }],
  Button: [
    { props: { label: 'Primary' }, press: { action: 'toast', params: { message: 'Primary pressed' } } },
    { props: { label: 'Secondary', emphasis: 'secondary' }, press: { action: 'reload' } },
    { props: { label: 'Tertiary', emphasis: 'tertiary' }, press: { action: 'dismiss' } },
    { props: { label: 'Disabled', disabled: true } },
  ],
  TextField: [
    {
      props: {
        formId: 'gallery',
        name: 'displayName',
        label: 'Display name',
        value: { $bindState: '/gallery/displayName' },
        placeholder: 'Your name',
        required: true,
        maxLength: 40,
      },
    },
  ],
  OfferCard: [{ props: offer, press: view }],
  OfferCardV2: [
    {
      props: { ...offer, imageUrl: image, badge: 'New', expiresLabel: 'Ends on Sunday' },
      press: view,
    },
  ],
  SectionHeader: [{ props: { title: 'Section title', subtitle: 'And its subtitle' } }],
  EmptyState: [{ props: { title: 'Nothing here yet', message: 'Come back later.' } }],
};

type Elements = Screen['spec']['elements'];

/** A small valid screen showing every example of one type. */
function screenFor(type: ComponentType): Screen {
  const elements: Elements = {};
  const ids = examples[type].map(({ props, press }, index) => {
    const id = `${type}-${index}`;
    elements[id] = { type, props, ...(press && { on: { press } }) } as Elements[string];
    // A stack needs something to arrange.
    if (type === 'Stack') {
      const children = ['First', 'Second'].map((text) => {
        const child = `${id}-${text}`;
        elements[child] = { type: 'Text', props: { text } };
        return child;
      });
      (elements[id] as Elements[string]).children = children;
    }
    return id;
  });
  elements.root = { type: 'Stack', props: { gap: 'md' }, children: ids };
  return {
    schemaVersion: SCHEMA_VERSION,
    screenId: `gallery-${type}`,
    rev: '1',
    source: 'template',
    presentation: 'screen',
    maxAgeSec: 0,
    spec: {
      root: 'root',
      elements,
      ...(type === 'TextField' && { state: { gallery: { displayName: '' } } }),
    },
  };
}

/** One screen per catalog type, built here: the gallery needs no BFF. */
export const galleryScreens = COMPONENT_TYPES.map((type) => ({ type, screen: screenFor(type) }));
