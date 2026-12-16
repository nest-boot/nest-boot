import { matchesGlob, resolve } from 'node:path';

import { generate } from '@graphql-codegen/cli';
import { nestBoot } from '@nest-boot/tanstack-start';
import tailwindcss from '@tailwindcss/vite';
import { devtools } from '@tanstack/devtools-vite';
import viteReact from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import codegen from 'vite-plugin-graphql-codegen';

import codegenConfig from './codegen.js';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), ['HOST', 'PORT']);
  return {
    server: {
      host: env.HOST ?? '127.0.0.1',
      port: Number(env.PORT ?? 3000),
      strictPort: true,
    },
    ssr: { external: true },
    environments: {
      ssr: { build: { sourcemap: true } },
    },
    publicDir: 'web/public',
    plugins: [
      mode === 'development' && devtools(),
      command === 'serve' &&
        codegen({ config: codegenConfig, matchOnSchemas: true }),
      {
        // vite-plugin-graphql-codegen watches additions and edits only.
        name: 'project-manager:codegen-on-delete',
        configureServer({ watcher, config }) {
          const documents = resolve(config.root, codegenConfig.documents);
          watcher.on('unlink', (file) => {
            if (matchesGlob(file, documents)) {
              void generate(codegenConfig).catch((error: unknown) => {
                config.logger.error(String(error));
              });
            }
          });
        },
      },
      tailwindcss(),
      nestBoot({
        router: {
          routesDirectory: './app',
          indexToken: 'page',
          routeToken: 'layout',
          routeFileIgnorePattern:
            '^(?=.*\\.)((?!.*(?:^|\\/)(?:page|layout|__root)\\.(?:t|j)sx?$).)*$',
        },
      }),
      viteReact(),
    ],
  };
});
