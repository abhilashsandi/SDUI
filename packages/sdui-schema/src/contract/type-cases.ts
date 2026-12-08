import type { BasicAction } from '../actions.js';
import type { ComponentProps, ComponentType } from '../catalog.js';
import { validateProps } from '../validate-props.js';
import type { ContractCase } from './adapter.js';
import { check, withScreen } from './harness.js';
import { screenOf, text, type Element } from './screens.js';

interface TypeFixture<T extends ComponentType> {
  props: ComponentProps<T>;
  /** What the user must be able to perceive, in order. */
  shows: string[];
  children?: Element[];
  /** For pressable types: the name of the control that runs `on.press`. */
  pressLabel?: string;
}

const offer = {
  offerId: 'o1',
  title: 'Contract offer title',
  description: 'Contract offer description',
  ctaLabel: 'Contract offer button',
};

/** One valid example per catalog type. A type without one fails the suite. */
const fixtures: { [T in ComponentType]: TypeFixture<T> } = {
  Stack: {
    props: { direction: 'horizontal', gap: 'sm' },
    children: [text('inner', 'Contract stacked text')],
    shows: ['Contract stacked text'],
  },
  Text: { props: { text: 'Contract plain text' }, shows: ['Contract plain text'] },
  Image: {
    props: { url: 'https://cdn.example.com/a.png', alt: 'Contract picture' },
    shows: ['Contract picture'],
  },
  Button: {
    props: { label: 'Contract button' },
    shows: ['Contract button'],
    pressLabel: 'Contract button',
  },
  TextField: {
    props: { formId: 'f', name: 'n', label: 'Contract field', value: 'Contract value' },
    shows: ['Contract field', 'Contract value'],
  },
  OfferCard: {
    props: offer,
    shows: [offer.title, offer.description, offer.ctaLabel],
    pressLabel: offer.ctaLabel,
  },
  OfferCardV2: {
    props: { ...offer, badge: 'Contract badge', expiresLabel: 'Contract expiry' },
    shows: ['Contract badge', offer.title, offer.description, 'Contract expiry', offer.ctaLabel],
    pressLabel: offer.ctaLabel,
  },
  SectionHeader: {
    props: { title: 'Contract heading', subtitle: 'Contract subheading' },
    shows: ['Contract heading', 'Contract subheading'],
  },
  EmptyState: {
    props: { title: 'Contract empty title', message: 'Contract empty message' },
    shows: ['Contract empty title', 'Contract empty message'],
  },
};

const FAILURES = ['node_unsupported', 'node_invalid', 'node_dropped', 'node_error'];
const press: BasicAction = { type: 'toast', message: 'Contract pressed' };

function typeCase(type: string): ContractCase {
  return {
    name: `renders the catalog type ${type}`,
    async run(adapter) {
      const fixture = Object.hasOwn(fixtures, type)
        ? (fixtures as Record<string, TypeFixture<ComponentType>>)[type]
        : undefined;
      check(!!fixture, `catalog type "${type}" has no contract fixture`);
      check(validateProps(type, fixture.props).success, `the "${type}" fixture is not valid`);

      const subject: Element = {
        id: 'subject',
        type,
        props: fixture.props as Record<string, unknown>,
        fallback: 'spare',
        ...(fixture.children && { children: fixture.children.map((child) => child.id) }),
        ...(fixture.pressLabel && { on: { press } }),
      };
      const envelope = screenOf(
        [text('before', 'Contract before'), subject, text('after', 'Contract after')],
        [text('spare', 'Contract spare'), ...(fixture.children ?? [])],
      );
      await withScreen(adapter, envelope, {}, async (run) => {
        run.shows('Contract before', ...fixture.shows, 'Contract after');
        run.hides('Contract spare');
        check(
          !run.events.some((event) => FAILURES.includes(event.type)),
          `"${type}" was not rendered cleanly: ${JSON.stringify(run.events)}`,
        );
        if (fixture.pressLabel) {
          await run.screen.press(fixture.pressLabel);
          run.performedExactly([press]);
        }
      });
    },
  };
}

export const typeCases = (types: readonly string[]): ContractCase[] => types.map(typeCase);
