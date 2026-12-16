---
"@nest-boot/tanstack-start": minor
---

Add the `nestBoot()` Vite plugin to run Nest alongside TanStack Start in development and build a single Node.js entry point for production. The plugin registers TanStack Start internally using the application’s `@tanstack/react-start` peer dependency. Pass Start options directly to `nestBoot()` to override the default `web/` source directory or select a custom server entry.

Replace the module's `dev` and `serverEntry` options with `TanStackStartModule.forRoot()` and the Vite plugin. Export `createApp` and `listen` from `src/main.ts`, run `vite build`, then start `node dist/server/server.js`.
