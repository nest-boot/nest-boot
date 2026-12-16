# @nest-boot/tanstack-start

## 8.3.0

### Minor Changes

- d8cfb6e: Automatically build `src/cli.ts` and TypeScript files under `src/database/` when present during `vite build`. The CLI and database entries preserve their paths under the Vite output directory and load external packages at runtime.
- 265806a: Host TanStack Start on the Nest Express server after registered backend routes with Vite development middleware, built assets, streaming SSR and access to Nest Boot's HTTP request context from server functions.
  
  The host mounts the web handler internally after controller and GraphQL registration and before Nest's default 404. It obtains the HTTP request context through `@nest-boot/request-context`.
- 35740db: Import the `nestBoot()` Vite plugin from `@nest-boot/tanstack-start` to run Nest alongside TanStack Start in development and build a single Node.js entry point for production. The generated server uses `@nest-boot/tanstack-start/runtime` so Vite is only needed at build and development time. The plugin registers TanStack Start internally using the application’s `@tanstack/react-start` peer dependency. Pass Start options directly to `nestBoot()` to override the default `web/` source directory or select a custom server entry.
  
  Replace `TanStackStartModule` with `RequestContextModule` for request-scoped service resolution. Configure `clientDirectory` on `nestBoot()` and move custom context creation to `web/server.ts`. Static files now take priority over matching backend routes and bypass managed middleware. Export `createApp` and `listen` from `src/main.ts`, run `vite build`, then start `node dist/server/server.js`.
  
  Vite waits for Nest shutdown hooks to finish when the development server restarts or closes. A failed Nest startup returns an error to the waiting requests. The next request can start Nest again without editing a file or restarting Vite.

### Patch Changes

- Updated dependencies [93c4e7d]
- Updated dependencies [3edd3ee]
  - @nest-boot/request-context@8.3.0
