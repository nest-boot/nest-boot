import { defineConfig } from 'vitest/config';

export default defineConfig({
  ssr: { resolve: { conditions: ['node', 'module-sync'] } },
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    hookTimeout: 60_000,
    globals: true,
    root: './',
    passWithNoTests: true,
    coverage: {
      include: ['src/**/*.ts', 'dist/cli.js', 'dist/server/assets/main-*.js'],
      reportsDirectory: 'coverage/server',
      excludeAfterRemap: true,
      exclude: ['**/*.spec.ts', '**/*.spec-d.ts', 'src/database/**', 'test/**'],
      autoAttachSubprocess: true,
      reporter: ['text', 'html', 'json', 'json-summary'],
    },
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.spec.ts'],
          exclude: ['src/database/**'],
          testTimeout: 15000,
        },
      },
      {
        test: {
          name: 'integration',
          include: ['test/integration/**/*.spec.ts'],
          testTimeout: 30000,
        },
      },
      {
        test: {
          name: 'e2e',
          sequence: { groupOrder: 1 },
          include: ['test/e2e/**/*.spec.ts'],
          testTimeout: 60000,
          fileParallelism: false,
          isolate: false,
          globalSetup: ['./test/e2e-build.setup.ts'],
        },
      },
    ],
  },
});
