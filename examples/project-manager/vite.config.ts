import { tanstackStart } from '@nest-boot/tanstack-start';
import { nestBoot } from '@nest-boot/vite';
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
      tailwindcss(),
      nestBoot(),
      tanstackStart({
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
