import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCapsManifest } from '@sdui/schema/caps';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../logger.js';
import { CAPS_DIR, FULL_CAPS } from '../test-app.fixtures.js';
import { BASELINE, createFileManifestRegistry } from './registry.js';

const logger = createLogger('silent');

describe('manifest registry', () => {
  it('has the manifest of the current catalog published (run `caps:publish` if not)', async () => {
    const registry = createFileManifestRegistry(CAPS_DIR, logger);
    expect((await registry.find(FULL_CAPS))?.components).toContain('OfferCardV2');
  });

  it('knows the baseline without a file', async () => {
    const registry = createFileManifestRegistry(join(tmpdir(), 'nowhere'), logger);
    expect(await registry.find(BASELINE.hash)).toEqual(BASELINE);
    expect(BASELINE.components).not.toContain('OfferCardV2');
  });

  it('picks up a manifest published later, and refuses tampered or odd ones', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'sdui-caps-'));
    const registry = createFileManifestRegistry(directory, logger);
    const later = createCapsManifest(['Stack', 'Text']);
    expect(await registry.find(later.hash)).toBeUndefined();
    writeFileSync(join(directory, `${later.hash}.json`), JSON.stringify(later));
    expect(await registry.find(later.hash)).toEqual(later);

    const forged = createCapsManifest(['Stack']);
    const body = JSON.stringify({ ...forged, components: ['Stack', 'Text'] });
    writeFileSync(join(directory, `${forged.hash}.json`), body);
    expect(await registry.find(forged.hash)).toBeUndefined();
    expect(await registry.find('../package')).toBeUndefined();
  });
});
