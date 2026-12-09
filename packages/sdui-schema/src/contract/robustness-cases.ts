import type { ComponentType } from '../catalog.js';
import type { ContractCase } from './adapter.js';
import { withScreen, type Run } from './harness.js';
import { screenOf, text, type Element, type Elements } from './screens.js';

interface Broken {
  name: string;
  /** The element under test, named `subject`. */
  subject: Element;
  /** Elements only the subject refers to. */
  others?: Elements;
  failingType?: ComponentType;
  hidden: string[];
  event: string;
}

const broken: Broken[] = [
  {
    name: 'skips an unknown type and its children',
    subject: { type: 'ContractUnknown', props: {}, children: ['inner'] },
    others: { inner: text('Contract inner') },
    hidden: ['Contract inner'],
    event: 'node_unsupported',
  },
  {
    name: 'skips an element with invalid props',
    subject: { type: 'Text', props: { text: 'Contract broken', typography: 'enormous' } },
    hidden: ['Contract broken'],
    event: 'node_invalid',
  },
  {
    name: 'contains a throwing component',
    subject: { type: 'EmptyState', props: { title: 'Contract failing' } },
    failingType: 'EmptyState',
    hidden: ['Contract failing'],
    event: 'node_error',
  },
  {
    name: 'skips a child that loops back to its parent',
    subject: { type: 'Stack', props: {}, children: ['loop'] },
    others: { loop: { type: 'Stack', props: {}, children: ['subject'] } },
    hidden: [],
    event: 'node_dropped',
  },
];

function brokenCase(spec: Broken): ContractCase {
  const envelope = screenOf(['before', 'subject', 'after'], {
    before: text('Contract before'),
    subject: spec.subject,
    after: text('Contract after'),
    ...spec.others,
  });
  return {
    name: spec.name,
    run: (adapter) =>
      withScreen(adapter, envelope, { failingType: spec.failingType }, (run: Run) => {
        run.shows('Contract before', 'Contract after');
        run.hides(...spec.hidden);
        run.reported(spec.event);
      }),
  };
}

/** A newer server may add props within a schema version (INV-13). */
const additive: ContractCase = {
  name: 'ignores a prop it does not know',
  run: (adapter) =>
    withScreen(
      adapter,
      screenOf(['subject'], { subject: text('', { props: { text: 'Contract newer', sparkle: true } }) }),
      {},
      (run) => run.shows('Contract newer'),
    ),
};

/** Elements are a flat list: one that no element names as a child is not shown. */
const unreferenced: ContractCase = {
  name: 'shows only elements reachable from the root',
  run: (adapter) =>
    withScreen(
      adapter,
      screenOf(['shown'], { shown: text('Contract shown'), loose: text('Contract loose') }),
      {},
      (run) => {
        run.shows('Contract shown');
        run.hides('Contract loose');
      },
    ),
};

export const robustnessCases = (): ContractCase[] => [
  ...broken.map(brokenCase),
  additive,
  unreferenced,
];
