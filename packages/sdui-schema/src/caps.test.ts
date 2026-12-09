import { describe, expect, it } from 'vitest';
import { createCapsManifest } from './caps.js';

describe('caps manifest', () => {
  const base = createCapsManifest(['Text', 'Stack', 'Button']);

  it('gives the same hash for the same list in any order', () => {
    expect(createCapsManifest(['Button', 'Text', 'Stack', 'Text'])).toEqual(base);
  });

  it('changes the hash when the list or schema version changes', () => {
    expect(createCapsManifest(['Text', 'Stack']).hash).not.toBe(base.hash);
    expect(createCapsManifest(['Text', 'Stack', 'Button', 'Image']).hash).not.toBe(base.hash);
    expect(createCapsManifest(base.components, base.schemaVersion + 1).hash).not.toBe(base.hash);
  });
});
