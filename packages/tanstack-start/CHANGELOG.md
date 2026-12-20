# @nest-boot/tanstack-start

## 8.6.0

### Minor Changes

- 66f9323: Run Nest APIs with Vite using `nestBoot()` from `@nest-boot/vite`. The plugin reloads Nest during development and builds the production server and optional CLI.
  
  Full-stack apps must move the `nestBoot` import to `@nest-boot/vite` and use `plugins: [nestBoot(), tanstackStart(), react()]`. Import `tanstackStart` from `@nest-boot/tanstack-start` and move all options except the Nest `entry` to that plugin. Existing full-stack output paths stay the same.

## 8.5.0

### Minor Changes

- 341e185: Raise the minimum supported NestJS version to 12.6.0. Applications using NestJS 12.0 through 12.5 should upgrade `@nestjs/common` and `@nestjs/core` together within the NestJS 12 release line.

### Patch Changes

- Updated dependencies [341e185]
  - @nest-boot/request-context@8.5.0

## 8.4.0

### Minor Changes

- 04b412d: Register entities through repository providers or feature modules. Default entity and migration directory scans are removed.
  
  Built-in Seeder support, the `nb database seeder` commands and both `fresh --seed` options are removed.
  
  The Vite plugin builds `src/cli.ts` without creating a separate database directory. Import the generated migration index in the CLI entry. The command runner no longer installs a process-wide MikroORM import hook.
- 34a85e5: Allow Nest entries to export only `createApp()`. The production server listens on `HOST` and `PORT` (default `127.0.0.1:3000`) unless the entry exports a custom `listen(app)`.

### Patch Changes

- Updated dependencies [127266b]
  - @nest-boot/request-context@8.4.0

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
