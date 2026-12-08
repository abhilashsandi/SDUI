import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Browser names that platform-neutral packages must not use, Node's own named ones included. */
const namedDomGlobals = [
  'window',
  'document',
  'navigator',
  'location',
  'history',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'self',
  'alert',
  'requestAnimationFrame',
  'getComputedStyle',
  'matchMedia',
  'MutationObserver',
  'ResizeObserver',
  'IntersectionObserver',
  'CustomEvent',
  'DOMParser',
  'Element',
  'HTMLElement',
  'HTMLInputElement',
  'Node',
];

// Every other browser global too (`addEventListener`, `top`, `Image`, `HTMLButtonElement`...),
// except those Node and the language also have (`URL`, `fetch`, `EventTarget`).
const shared = new Set([...Object.keys(globals.node), ...Object.keys(globals.builtin)]);
const domGlobals = [
  ...new Set([
    ...namedDomGlobals,
    ...Object.keys(globals.browser).filter((name) => !shared.has(name)),
  ]),
];
/** Also catches `global.document`, beside `globalThis.document`. */
const noDomGlobals = [
  'error',
  { globals: domGlobals, checkGlobalObject: true, globalObjects: ['global'] },
];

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
    // The contract is platform-neutral (INV-2), its renderer suite included. Only the caps
    // generator and tests may use Node, and only tests may use a test runner.
    basePath: 'packages/sdui-schema',
    files: ['src/**/*.ts'],
    ignores: ['**/*.test.ts', '**/caps.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'node:*',
            'react',
            'react/*',
            'react-dom',
            'react-dom/*',
            'react-native',
            'next',
            'next/*',
            'jsdom',
            '@testing-library/*',
            'vitest',
          ],
        },
      ],
      'no-restricted-globals': noDomGlobals,
    },
  },
  {
    // The core is shared with future native renderers, so it never touches the DOM (INV-16).
    basePath: 'packages/renderer-core',
    files: ['src/**/*.{ts,tsx,mts,cts,js,mjs,cjs}'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'react-dom',
            'react-dom/*',
            'react-native-web',
            'next',
            'next/*',
            'jsdom',
            'happy-dom',
            '@testing-library/*',
            '@sdui/renderer-web',
            '**/renderer-web',
            '**/renderer-web/**',
            'node:*',
          ],
        },
      ],
      'no-restricted-globals': noDomGlobals,
      // `/// <reference lib="dom" />` would bring the DOM types back.
      '@typescript-eslint/triple-slash-reference': [
        'error',
        { lib: 'never', path: 'never', types: 'never' },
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
