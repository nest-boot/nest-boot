---
"@nest-boot/tanstack-start": minor
---

Import the `nestBoot()` Vite plugin from `@nest-boot/tanstack-start` to run Nest alongside TanStack Start in development and build a single Node.js entry point for production. The generated server uses `@nest-boot/tanstack-start/runtime` so Vite is only needed at build and development time. The plugin registers TanStack Start internally using the application’s `@tanstack/react-start` peer dependency. Pass Start options directly to `nestBoot()` to override the default `web/` source directory or select a custom server entry.

Replace `TanStackStartModule` with `RequestContextModule` for request-scoped service resolution. Configure `clientDirectory` on `nestBoot()` and move custom context creation to `web/server.ts`. Static files now take priority over matching backend routes and bypass managed middleware. Export `createApp` and `listen` from `src/main.ts`, run `vite build`, then start `node dist/server/server.js`.

Vite waits for Nest shutdown hooks to finish when the development server restarts or closes. A failed Nest startup returns an error to the waiting requests. The next request can start Nest again without editing a file or restarting Vite.
