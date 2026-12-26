import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

const browserChannel = process.env.PLAYWRIGHT_BROWSER_CHANNEL;

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    hookTimeout: 60_000,
    passWithNoTests: true,
    coverage: {
      reportsDirectory: 'coverage/web',
      include: [
        'web/{app,components,contexts,graphql,hooks,lib,schemas,utils}/**/*.{ts,tsx}',
      ],
      exclude: [
        '**/*.spec.{ts,tsx}',
        '**/*.spec-d.{ts,tsx}',
        'web/components/ui/**',
        'web/components/thread-ui/**',
        'web/gql/**',
        'web/routeTree.gen.ts',
      ],
      reporter: ['text', 'html', 'json', 'json-summary'],
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'web-unit',
          include: [
            'web/{app,components,contexts,graphql,hooks,lib,schemas,utils}/**/*.spec.{ts,tsx}',
            'eslint/**/*.spec.mjs',
          ],
          exclude: [
            '**/node_modules/**',
            'web/components/ui/**',
            'web/components/thread-ui/**',
          ],
        },
      },
      {
        extends: true,
        plugins: [tailwindcss()],
        optimizeDeps: {
          include: ['vitest-browser-react', '@apollo/client'],
        },
        test: {
          name: 'web-integration',
          include: ['web/test/integration/**/*.spec.{ts,tsx}'],
          setupFiles: ['./web/test/integration/setup.ts'],
          fileParallelism: false,
          testTimeout: 30_000,
          browser: {
            enabled: true,
            headless: true,
            ui: false,
            screenshotFailures: false,
            dependencySourcemaps: false,
            viewport: {
              width: 1280,
              height: 800,
            },
            provider: playwright({
              ...(browserChannel
                ? { launchOptions: { channel: browserChannel } }
                : {}),
              contextOptions: {
                locale: 'en-US',
                timezoneId: 'UTC',
              },
            }),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});
