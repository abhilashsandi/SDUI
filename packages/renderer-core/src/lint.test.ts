import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint({ cwd: fileURLToPath(new URL('..', import.meta.url)) });

async function rules(code: string): Promise<(string | null)[]> {
  const [result] = await eslint.lintText(code, { filePath: 'src/probe.ts' });
  return result?.messages.map((message) => message.ruleId) ?? [];
}

describe('renderer-core is DOM-free (INV-16)', () => {
  it.each([
    "import 'react-dom';",
    "import { createRoot } from 'react-dom/client';\ncreateRoot;",
    "import 'next/navigation';",
    "import 'jsdom';",
    "import '@sdui/renderer-web';",
  ])(
    'lint rejects %s',
    async (code) => {
      expect(await rules(code)).toContain('no-restricted-imports');
    },
    30_000,
  );

  it('lint rejects a dynamic import and a DOM global', async () => {
    expect(await rules("export const load = () => import('react-dom');")).toContain(
      'no-restricted-syntax',
    );
    expect(await rules('export const title = () => document.title;')).toContain(
      'no-restricted-globals',
    );
  }, 30_000);
});
