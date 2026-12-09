import { Action, ActionList, type ActionName } from '../actions.js';
import type { ContractCase } from './adapter.js';
import { check, withScreen } from './harness.js';
import { screenOf, type Element } from './screens.js';

interface ActionFixture {
  action: Action;
  /** What the renderer must perform, in order. */
  performs: unknown[];
}

const done = { action: 'toast', params: { message: 'Contract done' } } as const;
const failed = { action: 'toast', params: { message: 'Contract failed' } } as const;
const same = (action: Action): ActionFixture => ({ action, performs: [action] });

/** One example per action. One without a fixture fails the suite. */
const fixtures: Record<ActionName, ActionFixture> = {
  navigate: same({ action: 'navigate', params: { route: 'offerDetail', params: { offerId: 'o1' } } }),
  openUrl: same({ action: 'openUrl', params: { url: 'https://www.example.com/help' } }),
  track: same({ action: 'track', params: { event: 'contract', properties: { count: 1 } } }),
  reload: same({ action: 'reload' }),
  toast: same({ action: 'toast', params: { message: 'Contract toast', color: 'success' } }),
  dismiss: same({ action: 'dismiss' }),
  callApi: {
    action: {
      action: 'callApi',
      params: { endpoint: 'offers.claim', body: { offerId: 'o1' } },
      onSuccess: done,
      onError: failed,
    },
    performs: [{ action: 'callApi', endpoint: 'offers.claim', body: { offerId: 'o1' } }, done],
  },
};

const button = (press: unknown): Element => ({
  type: 'Button',
  props: { label: 'Contract run' },
  on: { press },
});

function actionCase(name: string): ContractCase {
  return {
    name: `performs the action ${name}`,
    async run(adapter) {
      const fixture = Object.hasOwn(fixtures, name) ? fixtures[name as ActionName] : undefined;
      check(!!fixture, `action "${name}" has no contract fixture`);
      check(Action.safeParse(fixture.action).success, `the "${name}" fixture is not valid`);
      await withScreen(adapter, screenOf(['button'], { button: button(fixture.action) }), {}, async (run) => {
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
      withScreen(adapter, screenOf(['button'], { button: button(action) }), {}, async (run) => {
        await run.screen.press('Contract run');
        run.shows('Contract run');
        run.performedExactly([]);
        run.reported('action_invalid', 'button');
      }),
  };
}

const reload = { action: 'reload' } as const;
const chained = { ...done, onSuccess: reload };

const sequenceCases: ContractCase[] = [
  {
    name: 'runs a list of actions in order',
    run: (adapter) => {
      const list = [reload, done, { action: 'dismiss' }];
      check(ActionList.safeParse(list).success, 'the list fixture is not valid');
      return withScreen(adapter, screenOf(['button'], { button: button(list) }), {}, async (run) => {
        await run.screen.press('Contract run');
        run.performedExactly(list);
      });
    },
  },
  {
    name: 'runs onSuccess after an action',
    run: (adapter) =>
      withScreen(adapter, screenOf(['button'], { button: button(chained) }), {}, async (run) => {
        await run.screen.press('Contract run');
        run.performedExactly([done, reload]);
      }),
  },
];

const update = {
  action: 'callApi',
  params: {
    endpoint: 'profile.update',
    formId: 'profile',
    body: { displayName: { $state: '/profile/displayName' } },
  },
  onError: { action: 'toast', params: { message: 'Contract not saved' } },
} as const;

const form = screenOf(
  ['name', 'button'],
  {
    name: {
      type: 'TextField',
      props: {
        formId: 'profile',
        name: 'displayName',
        label: 'Contract name',
        value: { $bindState: '/profile/displayName' },
      },
      on: { submit: update },
    },
    button: button(update),
  },
  { profile: { displayName: 'Asha' } },
);

const sent = (displayName: string) => ({
  action: 'callApi',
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
          run.performedExactly([sent('Ravi'), update.onError]);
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

export const actionCases = (names: readonly string[]): ContractCase[] => [
  ...names.map(actionCase),
  ignoredCase('ignores an unknown action', { action: 'contractUnknown' }),
  ignoredCase('ignores a json-render built-in action', { action: 'setState', params: { statePath: '/a', value: 1 } }),
  ignoredCase('ignores an action outside the allowlist', {
    action: 'openUrl',
    params: { url: 'https://elsewhere.test/' },
  }),
  ...sequenceCases,
  ...formCases,
];
