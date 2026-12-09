import { sanitizeSpec } from '@sdui/renderer-core';
import { COMPONENT_TYPES, Screen } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { galleryScreens } from './gallery';

describe('gallery', () => {
  it('has one screen per catalog type', () => {
    expect(galleryScreens.map((item) => item.type)).toEqual(COMPONENT_TYPES);
  });

  it.each(galleryScreens)('$type is a valid screen that renders in full', ({ type, screen }) => {
    expect(Screen.parse(screen)).toBeTruthy();
    const safe = sanitizeSpec(screen.spec, () => true);
    expect(safe.issues).toEqual([]);
    expect(Object.values(safe.elements).some((element) => element.type === type)).toBe(true);
  });
});
