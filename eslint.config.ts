import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import type { Linter } from 'eslint';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { ALLOWED_IMPORTS, LAYERS, PURE_LAYERS, type Layer } from './layers.config.ts';

const PURE_FORBIDDEN_PACKAGES = '^(three|react|react-dom|zustand)(/|$)';

function boundaryRule(layer: Layer): Linter.Config {
  const forbidden = LAYERS.filter((l) => l !== layer && !ALLOWED_IMPORTS[layer].includes(l));
  const patterns = forbidden.map((l) => ({
    regex: `^\\.\\.?/(.*/)?${l}/`,
    message: `${layer} must not import ${l}, see docs/adr/0001-layers.md`,
  }));
  if (PURE_LAYERS.includes(layer)) {
    patterns.push({
      regex: PURE_FORBIDDEN_PACKAGES,
      message: `${layer} is a pure layer and must not import UI or rendering packages`,
    });
  }
  return {
    files: [`src/${layer}/**/*.{ts,tsx}`],
    rules: { 'no-restricted-imports': ['error', { patterns }] },
  };
}

export default defineConfig(
  globalIgnores(['dist', 'coverage', 'playwright-report', 'test-results', '.trellis', '.claude']),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.pure.json', './tsconfig.app.json', './tsconfig.node.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.ts'],
    rules: {
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
    },
  },
  { files: ['scripts/**/*.mjs'], languageOptions: { globals: globals.node } },
  { files: ['src/ui/**/*.tsx', 'src/app/**/*.tsx'], ...reactHooks.configs.flat.recommended },
  ...LAYERS.map(boundaryRule),
  {
    files: PURE_LAYERS.map((l) => `src/${l}/**/*.ts`),
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use core/rng to stay reproducible' },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'Date', message: 'Use simulation time to stay reproducible' },
      ],
    },
  },
  prettier,
);
