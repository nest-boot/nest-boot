import tailwindcss from '@tailwindcss/vite';
import { devtools } from '@tanstack/devtools-vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  build: { outDir: 'dist/web' },
  publicDir: 'web/public',
  resolve: { tsconfigPaths: true },
  ssr: { external: ['@nest-boot/request-context'] },
  plugins: [
    mode === 'development' && devtools(),
    tailwindcss(),
    tanstackStart({
      srcDirectory: 'web',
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
}));
