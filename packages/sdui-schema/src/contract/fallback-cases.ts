import type { ComponentType } from '../catalog.js';
import type { ContractCase } from './adapter.js';
import { withScreen, type Run } from './harness.js';
import { screenOf, text, type Element } from './screens.js';

const before = text('before', 'Contract before');
const after = text('after', 'Contract after');
const spare = text('spare', 'Contract spare');

interface Broken {
  name: string;
  /** The node under test, with id `subject`. */
  subject: Omit<Element, 'id'>;
  /** Elements only the subject refers to. */
  others?: Element[];
  failingType?: ComponentType;
  /** Shown between the subject's siblings; nothing if the node is skipped. */
  inPlace: string[];
  hidden: string[];
  event: string;
}

const unknown = {
  type: 'ContractUnknown',
  props: {},
  children: ['inner'],
};
const inner = text('inner', 'Contract inner');
const invalid = { type: 'Text', props: { text: 'Contract broken', typography: 'enormous' } };
const throwing = { type: 'EmptyState', props: { title: 'Contract failing' } };

const broken: Broken[] = [
  {
    name: 'renders the fallback of an unknown type',
    subject: { ...unknown, fallback: 'spare' },
    others: [spare, inner],
    inPlace: ['Contract spare'],
    hidden: ['Contract inner'],
    event: 'node_unsupported',
  },
  {
    name: 'skips an unknown type that has no fallback',
    subject: unknown,
    others: [inner],
    inPlace: [],
    hidden: ['Contract inner'],
    event: 'node_unsupported',
  },
  {
    name: 'follows the fallback of an unusable fallback',
    subject: { type: 'ContractUnknown', props: {}, fallback: 'older' },
    others: [{ id: 'older', type: 'ContractOlder', props: {}, fallback: 'spare' }, spare],
    inPlace: ['Contract spare'],
    hidden: [],
    event: 'node_unsupported',
  },
  {
    name: 'renders the fallback of a node with invalid props',
    subject: { ...invalid, fallback: 'spare' },
    others: [spare],
    inPlace: ['Contract spare'],
    hidden: ['Contract broken'],
    event: 'node_invalid',
  },
  {
    name: 'skips a node with invalid props and no fallback',
    subject: invalid,
    inPlace: [],
    hidden: ['Contract broken'],
    event: 'node_invalid',
  },
  {
    name: 'replaces a throwing component with its fallback',
    subject: { ...throwing, fallback: 'spare' },
    others: [spare],
    failingType: 'EmptyState',
    inPlace: ['Contract spare'],
    hidden: ['Contract failing'],
    event: 'node_error',
  },
  {
    name: 'contains a throwing component that has no fallback',
    subject: throwing,
    failingType: 'EmptyState',
    inPlace: [],
    hidden: ['Contract failing'],
    event: 'node_error',
  },
];

function brokenCase(spec: Broken): ContractCase {
  const envelope = screenOf([before, { id: 'subject', ...spec.subject }, after], spec.others);
  return {
    name: spec.name,
    run: (adapter) =>
      withScreen(adapter, envelope, { failingType: spec.failingType }, (run: Run) => {
        run.shows('Contract before', ...spec.inPlace, 'Contract after');
        run.hides(...spec.hidden);
        run.reported(spec.event, 'subject');
      }),
  };
}

/** A newer server may add props within a schema version (INV-13). */
const additive: ContractCase = {
  name: 'ignores a prop it does not know',
  run: (adapter) =>
    withScreen(
      adapter,
      screenOf([text('subject', '', { props: { text: 'Contract newer', sparkle: true } })]),
      {},
      (run) => run.shows('Contract newer'),
    ),
};

export const fallbackCases = (): ContractCase[] => [...broken.map(brokenCase), additive];
