import type {
  ActionName,
  ActionParams,
  ComponentProps,
  ComponentType,
  Screen,
  ScreenElement,
  ScreenSpec,
} from '@sdui/schema';

/*
 * What each part of the JSON means. Names, allowed values and required fields come from the
 * contract itself (hints.ts). A new prop or type does not compile until it is explained here.
 */
type Docs<T> = { [K in keyof Required<T>]: string };
type ParamName<N extends ActionName> = N extends ActionName ? keyof NonNullable<ActionParams<N>> : never;

export const screenDocs: Docs<Screen> = {
  schemaVersion: 'Version of the JSON format. This app understands version 2.',
  screenId: 'Name of the screen, such as home or offers.',
  rev: 'Revision label. The server changes it when the content changes.',
  source: 'Who built the screen: a template, an AI model (llm) or the safe fallback.',
  presentation: 'How to open the screen. The web app shows every screen as a page.',
  maxAgeSec: 'How many seconds the app may reuse the screen before asking again.',
  spec: 'The screen itself, in json-render format: root, elements and state.',
};

export const specDocs: Docs<ScreenSpec> = {
  root: 'Name of the element to draw first. Everything else hangs below it.',
  elements: 'Every element on the screen, listed by name. Their order here does not matter.',
  state: 'Values the screen keeps, such as what is typed in a text field.',
};

export const elementDocs: Docs<ScreenElement> = {
  type: 'Which component to draw. Each type has its own props.',
  props: 'The settings of this component: its text, colours, spacing and so on.',
  children: 'Names of the elements inside this one, in the order they appear.',
  on: 'What happens when the person presses or submits.',
};

export const eventDocs: Docs<NonNullable<ScreenElement['on']>> = {
  press: 'Runs when the button, or the button on a card, is pressed. One action, or a list of up to four.',
  submit: 'Runs when Enter is pressed in a text field.',
};

/** The parts of one action, whatever it is. */
export const bindingDocs = {
  action: 'Which action to run.',
  params: 'The details of the action.',
  onSuccess: 'One more action to run after this one works.',
  onError: 'The action to run if the call fails. callApi needs one.',
};

/** Reading state: json-render puts in the value before the app sees it. */
export const expressionDocs = {
  $state: 'Reads a value from state, such as "/profile/displayName".',
  $bindState: 'Reads a value from state and writes back what the person types.',
};

export const componentDocs: Record<ComponentType, string> = {
  Stack: 'Arranges its children in a column or a row.',
  Text: 'A piece of text.',
  Image: 'A picture.',
  Button: 'A button. Its on.press says what it does.',
  TextField: 'A box to type in. Its value lives in state.',
  OfferCard: 'A simple offer card with a button.',
  OfferCardV2: 'An offer card that can also have a picture, a badge and an end date.',
  SectionHeader: 'A heading with an optional line below it.',
  EmptyState: 'A message for when there is nothing to show.',
};

const picture =
  'Picture address. Only https://cdn.example.com is allowed, and only sample pictures exist.';
const offerCard: Docs<ComponentProps<'OfferCard'>> = {
  offerId: 'Id of the offer. It is not shown.',
  title: 'Heading of the card.',
  description: 'Text below the heading.',
  ctaLabel: 'Text on the button.',
};

export const propDocs: { [T in ComponentType]: Docs<ComponentProps<T>> } = {
  Stack: {
    direction: 'Vertical is a column, horizontal is a row.',
    gap: 'Space between the children.',
    padding: 'Space around the edge.',
    align: 'Where the children sit across the column or row.',
    background: 'Background colour.',
  },
  Text: {
    text: 'The words to show.',
    typography: 'Size and weight of the text.',
    color: 'Colour of the text.',
  },
  Image: {
    url: picture,
    alt: 'Describes the picture for people who cannot see it.',
    aspect: 'Shape of the picture.',
  },
  Button: {
    label: 'Text on the button.',
    emphasis: 'How strongly the button stands out.',
    disabled: 'If true, the button cannot be pressed.',
  },
  TextField: {
    formId: 'Name of the form. Errors from the server show from state under /formErrors/<formId>.',
    name: 'Name of the field, for its error message.',
    label: 'Text above the box.',
    value: 'Use { "$bindState": "/form/field" } so that typing changes state. Plain text cannot be edited.',
    placeholder: 'Grey example text in an empty box.',
    required: 'Marks the field as one that must be filled in.',
    maxLength: 'Most characters allowed, up to 1000.',
    pattern: 'Regular expression that the value should match.',
  },
  OfferCard: offerCard,
  OfferCardV2: {
    ...offerCard,
    imageUrl: picture,
    badge: 'Short label on the picture, such as New.',
    expiresLabel: 'Small text that says when the offer ends.',
  },
  SectionHeader: { title: 'The heading.', subtitle: 'Line below the heading.' },
  EmptyState: { title: 'The main message.', message: 'More detail below it.' },
};

export const actionDocs: Record<ActionName, string> = {
  navigate: 'Opens another screen of the app.',
  openUrl: 'Opens a web page in a new tab.',
  track: 'Records an analytics event.',
  reload: 'Loads the screen again.',
  toast: 'Shows a short message at the bottom.',
  dismiss: 'Goes back.',
  callApi: 'Sends data to the server, then runs onSuccess or onError.',
};

export const paramDocs: Record<ParamName<ActionName>, string> = {
  route: 'Which screen to open.',
  params: 'Extra details for that screen, such as an offerId.',
  url: 'Page to open. Only https://www.example.com is allowed.',
  event: 'Name of the event.',
  properties: 'Details recorded with the event.',
  message: 'The words to show.',
  color: 'Colour of the border around the message.',
  endpoint: 'Which server operation to call. Only the listed ones exist.',
  formId: 'Where field errors from the server go: /formErrors/<formId> in state.',
  body: 'What to send. A value can be fixed, or read from state with { "$state": "/form/field" }.',
};
