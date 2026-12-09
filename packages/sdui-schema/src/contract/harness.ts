import type { ScreenEnvelope } from '../screen.js';
import type {
  CallOutcome,
  ContractEvent,
  ContractRenderOptions,
  RenderedScreen,
  RendererAdapter,
} from './adapter.js';

export class ContractFailure extends Error {
  override name = 'ContractFailure';
}

export function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new ContractFailure(message);
}

/** JSON with sorted keys; keys whose value is `undefined` do not count. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    typeof item === 'object' && item !== null && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
      : item,
  );
}

export interface Run {
  screen: RenderedScreen;
  /** Actions performed so far, backend calls included, in order. */
  performed: unknown[];
  events: ContractEvent[];
  /** Fails unless all of these are visible, in this order. */
  shows(...texts: string[]): void;
  hides(...texts: string[]): void;
  reported(type: string, nodeId?: string): void;
  performedExactly(expected: readonly unknown[]): void;
}

export interface Setup extends Omit<ContractRenderOptions, 'host'> {
  /** What every backend call resolves to. */
  outcome?: CallOutcome;
}

export async function withScreen(
  adapter: RendererAdapter,
  envelope: ScreenEnvelope,
  setup: Setup,
  body: (run: Run) => void | Promise<void>,
): Promise<void> {
  const performed: unknown[] = [];
  const events: ContractEvent[] = [];
  const { outcome = { ok: true }, ...options } = setup;
  const screen = await adapter.render(envelope, {
    ...options,
    host: {
      perform: (action) => void performed.push(action),
      callApi: async (endpoint, callBody) => {
        performed.push({ action: 'callApi', endpoint, body: callBody });
        return outcome;
      },
      report: (event) => void events.push(event),
    },
  });
  try {
    await body({
      screen,
      performed,
      events,
      shows(...texts) {
        const visible = screen.visibleText();
        let from = 0;
        for (const wanted of texts) {
          const at = visible.indexOf(wanted, from);
          check(at >= 0, `expected "${wanted}" to be visible, in order. Visible: "${visible}"`);
          from = at + wanted.length;
        }
      },
      hides(...texts) {
        const visible = screen.visibleText();
        for (const unwanted of texts) {
          check(!visible.includes(unwanted), `expected "${unwanted}" not to be visible`);
        }
      },
      reported(type, nodeId) {
        check(
          events.some((event) => event.type === type && (!nodeId || event.nodeId === nodeId)),
          `expected a "${type}" event for "${nodeId ?? 'any node'}". Got ${canonical(events)}`,
        );
      },
      performedExactly(expected) {
        check(
          canonical(performed) === canonical(expected),
          `expected actions ${canonical(expected)}, got ${canonical(performed)}`,
        );
      },
    });
  } finally {
    await screen.unmount();
  }
}
