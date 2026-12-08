import { planScreen } from '@sdui/renderer-core';
import { COMPONENT_TYPES, Screen } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { galleryScreens } from './gallery';

describe('gallery', () => {
  it('has one screen per catalog type', () => {
    expect(galleryScreens.map((item) => item.type)).toEqual(COMPONENT_TYPES);
  });

  it.each(galleryScreens)('$type is a valid screen that renders in full', ({ type, screen }) => {
    expect(Screen.parse(screen)).toBeTruthy();
    const plan = planScreen(screen, () => true);
    expect(plan.issues).toEqual([]);
    expect([...plan.nodes.values()].some((node) => node.type === type)).toBe(true);
  });
});
