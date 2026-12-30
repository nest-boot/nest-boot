import app from '@nest-boot/eslint/app';
import maxLines from '@nest-boot/eslint/max-lines';
import { plugin as shadcn } from '@shadcn/lint';
import { tanstackConfig } from '@tanstack/eslint-config';
import { defineConfig } from 'eslint/config';

import cardStructure from './eslint/card-structure.mjs';
import testLayout from './eslint/test-layout.mjs';

export default defineConfig([
  {
    ignores: [
      'dist/**',
      'coverage/**',
      '.tanstack/**',
      'playwright-report/**',
      'test-results/**',
      'web/gql/**',
      'web/routeTree.gen.ts',
      'src/database/migrations/**',
    ],
  },
  {
    files: ['src/**', 'test/**', '*.ts', '*.mjs', '*.js'],
    extends: app,
  },
  {
    files: ['web/**/*.{ts,tsx}', 'e2e/**/*.ts'],
    extends: [
      ...tanstackConfig,
      {
        languageOptions: {
          parserOptions: {
            project: './tsconfig.web.json',
            tsconfigRootDir: import.meta.dirname,
          },
        },
        rules: {
          '@typescript-eslint/no-explicit-any': 'off',
          '@typescript-eslint/no-unnecessary-condition': 'off',
          '@typescript-eslint/naming-convention': 'off',
          'no-shadow': 'off',
        },
      },
    ],
  },
  {
    files: [
      '{web,e2e}/**/*.{js,jsx,cjs,mjs,ts,tsx,cts,mts}',
      'eslint/**/*.mjs',
    ],
    extends: maxLines,
    plugins: { client: { rules: { 'test-layout': testLayout } } },
    rules: { 'client/test-layout': 'error' },
  },
  {
    basePath: 'web',
    extends: [
      {
        files: ['**/*.{ts,tsx}'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  group: ['**/components/ui/**', './ui/**', '../ui/**'],
                  message:
                    'Install the matching Thread UI component and import it from @/components/thread-ui.',
                },
              ],
            },
          ],
        },
      },
      {
        files: [
          '{app,components,contexts,graphql,hooks,lib,schemas,utils}/**/*.{ts,tsx}',
        ],
        plugins: { shadcn },
        settings: {
          shadcn: {
            // Cover existing imports and the alias used by the shadcn CLI.
            componentImports: ['^@(?:web)?/components/thread-ui(/|$)'],
          },
        },
        rules: {
          'shadcn/no-unknown-classes': 'error',
          'shadcn/no-raw-colors': 'error',
          'shadcn/no-arbitrary-values': ['error', { allow: ['layout'] }],
          'shadcn/no-inline-styles': 'error',
          'shadcn/require-static-classes': 'error',
          'shadcn/no-restyle': ['error', { allow: ['layout'] }],
        },
      },
      {
        files: [
          '{app,components,contexts,graphql,hooks,lib,schemas,utils}/**/*.{ts,tsx}',
        ],
        ignores: ['components/thread-ui/**'],
        plugins: {
          'client-ui': { rules: { 'card-structure': cardStructure } },
        },
        rules: {
          'client-ui/card-structure': 'error',
          'no-restricted-syntax': [
            'error',
            {
              selector:
                "JSXOpeningElement[name.type='JSXIdentifier'][name.name=/^(input|button|select|textarea|label|fieldset|table)$/]",
              message:
                'Use the existing Thread UI control, Field, or DataTable instead of a native UI control. Use FormLayout for custom form layout.',
            },
          ],
        },
      },
      {
        files: ['components/thread-ui/**'],
        rules: {
          // Component implementations define their own appearance and variants.
          'shadcn/no-restyle': 'off',
          'shadcn/no-arbitrary-values': 'off',
          'shadcn/require-static-classes': 'off',
        },
      },
      {
        files: ['components/thread-ui/progress-ring/index.tsx'],
        rules: {
          'shadcn/no-raw-colors': [
            'error',
            { allow: ['text-*-600', 'text-*-400'] },
          ],
        },
      },
      {
        files: ['components/thread-ui/badge/index.tsx'],
        rules: {
          // Badge's color variants intentionally use these light/dark palette shades.
          'shadcn/no-raw-colors': [
            'error',
            {
              allow: [
                'border-*-200',
                'border-*-800',
                'bg-*-100',
                'bg-*-950',
                'text-*-800',
                'text-*-200',
              ],
            },
          ],
        },
      },
    ],
  },
]);
