import { describe, expect, it } from 'vitest';
import { COMPONENT_TYPES } from '../catalog.js';
import * as main from '../index.js';
import type { ScreenEnvelope } from '../screen.js';
import { ContractFailure, rendererContractCases, type RendererAdapter } from './index.js';

const nothing = async () => {};

/** An adapter that does nothing but report `visible`. */
const adapter = (visible: (screen: ScreenEnvelope) => string): RendererAdapter => ({
  render: async (screen) => ({
    visibleText: () => visible(screen),
    press: nothing,
    change: nothing,
    submit: nothing,
    unmount: () => {},
  }),
});

async function passing(renderer: RendererAdapter): Promise<string[]> {
  const passed: string[] = [];
  for (const { name, run } of rendererContractCases()) {
    await run(renderer).then(
      () => passed.push(name),
      (error: unknown) => expect(error).toBeInstanceOf(ContractFailure),
    );
  }
  return passed;
}

describe('renderer contract suite', () => {
  const names = rendererContractCases().map((item) => item.name);

  it('has a case for every catalog type and all seven actions', () => {
    for (const type of COMPONENT_TYPES) expect(names).toContain(`renders the catalog type ${type}`);
    expect(names.filter((name) => name.startsWith('performs the action '))).toHaveLength(7);
    expect(new Set(names).size).toBe(names.length);
  });

  it.each([
    ['componentTypes', 'renders the catalog type Carousel', 'has no contract fixture'],
    ['actionNames', 'performs the action share', 'has no contract fixture'],
  ])('fails for a type without a fixture (%s)', async (option, name, message) => {
    const type = name.split(' ').at(-1) as string;
    const added = rendererContractCases({ [option]: [type] }).find((item) => item.name === name);
    await expect(added?.run(adapter(() => ''))).rejects.toThrow(message);
  });

  it('fails every case for a renderer that renders nothing', async () => {
    expect(await passing(adapter(() => ''))).toEqual([]);
  });

  it('fails the robustness cases for a renderer that shows every string it is given', async () => {
    const passed = await passing(adapter((screen) => JSON.stringify(screen.spec.elements)));
    expect(passed.filter((name) => /skips|throwing|reachable/.test(name))).toEqual([]);
  });

  it('is not part of the main entry point', () => {
    expect(Object.keys(main)).not.toContain('rendererContractCases');
  });
});
