import { Screen } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { homeFixtures } from './home.fixtures.js';
import { buildTemplate } from './home.js';

describe('home template', () => {
  it.each(Object.entries(homeFixtures))('is a valid screen for %s', (_name, input) => {
    const screen = Screen.parse(buildTemplate(input));
    expect(screen).toMatchSnapshot();
  });

  it.each(Object.values(homeFixtures))('is pure', (input) => {
    const before = structuredClone(input);
    expect(buildTemplate(input)).toEqual(buildTemplate(input));
    expect(input).toEqual(before);
  });
});
