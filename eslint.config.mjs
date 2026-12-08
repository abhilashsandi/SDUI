import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.next/**',
      '**/.turbo/**',
      '**/node_modules/**',
      '**/next-env.d.ts',
      '**/src/generated/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: { globals: globals.node },
    rules: {
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // The contract is platform-neutral (INV-2). Only the caps generator and tests may use Node.
    basePath: 'packages/sdui-schema',
    files: ['src/**/*.ts'],
    ignores: ['**/*.test.ts', '**/caps.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['node:*', 'react', 'react-dom', 'react-native', 'next', 'next/*'] },
      ],
    },
  },
  {
    // The core is shared with future native renderers, so it never touches the DOM (INV-16).
    basePath: 'packages/renderer-core',
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'react-dom',
            'react-dom/*',
            'next',
            'next/*',
            'jsdom',
            '@sdui/renderer-web',
            'node:*',
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'navigator',
        'location',
        'history',
        'localStorage',
        'sessionStorage',
        'HTMLElement',
      ],
      'no-restricted-syntax': [
        'error',
        { selector: 'ImportExpression', message: 'renderer-core uses static imports only.' },
        {
          selector: "CallExpression[callee.name='require']",
          message: 'renderer-core uses static imports only.',
        },
      ],
    },
  },
  {
    basePath: 'apps/web',
    files: ['**/*.{ts,tsx}'],
    plugins: { '@next/next': nextPlugin },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      '@next/next/no-html-link-for-pages': 'off',
    },
  },
);
