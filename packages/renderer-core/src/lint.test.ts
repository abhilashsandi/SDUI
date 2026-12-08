import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint({ cwd: fileURLToPath(new URL('..', import.meta.url)) });

async function rules(code: string): Promise<(string | null)[]> {
  const [result] = await eslint.lintText(code, { filePath: 'src/probe.ts' });
  return result?.messages.map((message) => message.ruleId) ?? [];
}

describe('renderer-core is DOM-free (INV-16)', { timeout: 30_000 }, () => {
  it.each([
    "import 'react-dom';",
    "import { createRoot } from 'react-dom/client';\ncreateRoot;",
    "export * from 'react-dom/server';",
    "import 'next/navigation';",
    "import 'jsdom';",
    "import '@testing-library/dom';",
    "import '@sdui/renderer-web';",
    "import '@sdui/renderer-web/registry';",
    "import '../../renderer-web/src/index.js';",
    "import '../../renderer-web';",
  ])('lint rejects %s', async (code) => {
    expect(await rules(code)).toContain('no-restricted-imports');
  });

  it.each([
    'window',
    'document',
    'navigator',
    'localStorage',
    'indexedDB',
    'HTMLElement',
    'globalThis.window',
    'globalThis.document',
    'global.document',
    // Browser globals outside the hand-written list.
    "addEventListener('resize', () => {})",
    'top',
    'innerWidth',
    'new Image()',
    'HTMLButtonElement',
    'customElements',
  ])('lint rejects the global %s', async (name) => {
    expect(await rules(`export const read = () => ${name};`)).toContain('no-restricted-globals');
  });

  it('lint rejects a dynamic import and a reference to the DOM types', async () => {
    expect(await rules("export const load = () => import('react-dom');")).toContain(
      'no-restricted-syntax',
    );
    expect(await rules('/// <reference lib="dom" />\nexport const a = 1;')).toContain(
      '@typescript-eslint/triple-slash-reference',
    );
  });

  it('lint accepts the contract import it does use', async () => {
    expect(await rules("export { Node } from '@sdui/schema';")).toEqual([]);
  });

  it('has no lint errors in its own source', async () => {
    const results = await eslint.lintFiles(['src']);
    expect(results.flatMap((result) => result.messages)).toEqual([]);
  });
});
