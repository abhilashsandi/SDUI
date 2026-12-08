import { Action } from '../actions.js';
import type { ContractCase } from './adapter.js';
import { check, withScreen } from './harness.js';
import { screenOf, type Element } from './screens.js';

interface ActionFixture {
  action: Action;
  /** What the renderer must perform, in order. */
  performs: unknown[];
}

const done = { type: 'toast', message: 'Contract done' } as const;
const same = (action: Action): ActionFixture => ({ action, performs: [action] });

/** One example per action type. A type without one fails the suite. */
const fixtures: Record<Action['type'], ActionFixture> = {
  navigate: same({ type: 'navigate', route: 'offerDetail', params: { offerId: 'o1' } }),
  openUrl: same({ type: 'openUrl', url: 'https://www.example.com/help' }),
  track: same({ type: 'track', event: 'contract', properties: { count: 1 } }),
  reload: same({ type: 'reload' }),
  toast: same({ type: 'toast', message: 'Contract toast', color: 'success' }),
  dismiss: same({ type: 'dismiss' }),
  callApi: {
    action: {
      type: 'callApi',
      endpoint: 'offers.claim',
      payload: { offerId: 'o1' },
      onSuccess: [done],
    },
    performs: [{ type: 'callApi', endpoint: 'offers.claim', body: { offerId: 'o1' } }, done],
  },
  sequence: {
    action: { type: 'sequence', actions: [{ type: 'reload' }, done, { type: 'dismiss' }] },
    performs: [{ type: 'reload' }, done, { type: 'dismiss' }],
  },
};

const button = (press: unknown): Element => ({
  id: 'button',
  type: 'Button',
  props: { label: 'Contract run' },
  on: { press },
});

function actionCase(type: string): ContractCase {
  return {
    name: `performs the action ${type}`,
    async run(adapter) {
      const fixture = Object.hasOwn(fixtures, type)
        ? fixtures[type as Action['type']]
        : undefined;
      check(!!fixture, `action type "${type}" has no contract fixture`);
      check(Action.safeParse(fixture.action).success, `the "${type}" fixture is not valid`);
      await withScreen(adapter, screenOf([button(fixture.action)]), {}, async (run) => {
        run.shows('Contract run');
        run.performedExactly([]);
        await run.screen.press('Contract run');
        run.performedExactly(fixture.performs);
      });
    },
  };
}

function ignoredCase(name: string, action: unknown): ContractCase {
  return {
    name,
    run: (adapter) =>
      withScreen(adapter, screenOf([button(action)]), {}, async (run) => {
        await run.screen.press('Contract run');
        run.shows('Contract run');
        run.performedExactly([]);
        run.reported('action_invalid', 'button');
      }),
  };
}

const update = {
  type: 'callApi',
  endpoint: 'profile.update',
  formId: 'profile',
  onError: [{ type: 'toast', message: 'Contract not saved' }],
} as const;

const form = screenOf([
  {
    id: 'name',
    type: 'TextField',
    props: { formId: 'profile', name: 'displayName', label: 'Contract name', value: 'Asha' },
    on: { submit: update },
  },
  button(update),
]);

const sent = (displayName: string) => ({
  type: 'callApi',
  endpoint: 'profile.update',
  body: { displayName },
});

const formCases: ContractCase[] = [
  {
    name: 'sends what was typed, shows the field error and runs onError',
    run: (adapter) =>
      withScreen(
        adapter,
        form,
        { outcome: { ok: false, fieldErrors: { displayName: 'Contract name taken' } } },
        async (run) => {
          await run.screen.change('Contract name', 'Ravi');
          run.shows('Contract name', 'Ravi');
          run.hides('Contract name taken');
          await run.screen.press('Contract run');
          run.performedExactly([sent('Ravi'), ...update.onError]);
          run.shows('Ravi', 'Contract name taken');
        },
      ),
  },
  {
    name: 'submits a form from its field',
    run: (adapter) =>
      withScreen(adapter, form, {}, async (run) => {
        run.shows('Contract name', 'Asha');
        await run.screen.submit('Contract name');
        run.performedExactly([sent('Asha')]);
      }),
  },
];

/** The closed set, read from the contract itself. */
export const ACTION_TYPES: readonly string[] = Action.options.map(
  (option) => option.shape.type.value,
);

export const actionCases = (types: readonly string[]): ContractCase[] => [
  ...types.map(actionCase),
  ignoredCase('ignores an unknown action', { type: 'contractUnknown' }),
  ignoredCase('ignores an action outside the allowlist', {
    type: 'openUrl',
    url: 'https://elsewhere.test/',
  }),
  ...formCases,
];
