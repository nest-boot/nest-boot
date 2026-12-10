# @nest-boot/mastra

NestJS-native [Mastra](https://mastra.ai/) integration for Nest Boot with dependency-injected `BaseAgent`, `BaseTool`, `BaseStep`, and `BaseWorkflow` base classes, automatic provider discovery, `@MastraAuthorize`-based agent capability filtering, embedded Mastra Studio, `@nest-boot/auth` route protection, and environment-driven PostgreSQL / ClickHouse storage.

## Installation

```bash
pnpm add @nest-boot/mastra @mastra/core @nest-boot/auth zod
# Optional: install `mastra` to enable embedded Mastra Studio at `/api/mastra/studio`
pnpm add mastra
```

## Quick Start

Import `MastraModule` directly for zero-config headless mode (DI auto-discovery, UUIDv7 `idGenerator`, storage, and observability without HTTP routes or Studio), or pass synchronous top-level `server` (`boolean | MastraServerOptions`) and optional `studio` (`boolean | MastraStudioOptions`, with no `enabled` field — omitted `studio` follows `server`) to `MastraModule.forRoot(...)` / `MastraModule.forRootAsync(...)` to expose the Mastra HTTP API and Studio:

```typescript
import { MastraModule } from "@nest-boot/mastra";
import { Module } from "@nestjs/common";

@Module({
  imports: [
    MastraModule.forRoot({
      server: true, // or { prefix: "/api/mastra", decorators: [...] }
      studio: { hideCloudCta: true, telemetryDisabled: true }, // or true / false
    }),
  ],
})
export class AppModule {}
```

NestJS owns the HTTP listener. Standalone Hono `server` fields (`port`, `host`, `cors`, `middleware`, `apiRoutes`, `auth`, `customRouteAuthConfig`, `apiPrefix`) are forbidden in both TypeScript and at startup. Configure `@mastra/nestjs` adapter options (`prefix`, `decorators`, `bodyLimitOptions`, `rateLimitOptions`, `streamOptions`, `mcpOptions`, `shutdownOptions`) under synchronous top-level `server` (on both `forRoot` and `forRootAsync`), define custom endpoints with NestJS controllers, and use `@nest-boot/auth` for authorization.

API and Studio paths include the application's global prefix. For example, `app.setGlobalPrefix("v1")` serves the API at `/v1/api/mastra` and Studio at `/v1/api/mastra/studio`.

Register permission mapping in your `AuthModule` `buildAbility` callback to grant access to `/api/mastra/*`:

```typescript
import { Mastra } from "@mastra/core/mastra";

buildAbility: ({ builder, permissions }) => {
  if (permissions.includes("mastra:manage")) {
    builder.can("manage", Mastra);
  }
};
```

## Base Classes

- `BaseAgent(definition)` — injectable Mastra `Agent` class factory with static identity metadata (`id?`, `name`, `description?`), automatic kebab-case `id` derivation (stripping a trailing `Agent` suffix, validated via `KebabCaseIdentifier`), `tools` / `agents` / `workflows` array normalization keyed by `id`, and `@MastraAuthorize`-based discovery filtering across `listTools()`, `listAgents()`, and `listWorkflows()`.
- `BaseTool(definition)` — injectable Mastra `Tool` class factory deriving snake_case `id` without the trailing `Tool` suffix (validated via `SnakeCaseIdentifier`), preserving native input/output validation and `super(options)` runtime configuration.
- `BaseStep(schemas)` — injectable workflow `Step` class factory deriving kebab-case `id` without the trailing `Step` suffix (validated via `KebabCaseIdentifier`), with full static schema typing.
- `BaseWorkflow(schemas)` — injectable Mastra `Workflow` class factory deriving kebab-case `id` without the trailing `Workflow` suffix (validated via `KebabCaseIdentifier`), with lifecycle hooks (`onStart`, `onFinish`, `onError`) and NestJS DI-safe `commit()`.

## Agent Discovery Authorization (`@MastraAuthorize`)

Singleton `BaseTool`, `BaseAgent`, and `BaseWorkflow` providers are automatically discovered by `MastraModule` and registered in `Mastra`. Studio can list and run a registered tool even when no agent declares it. To give an agent access to a tool from another domain module, export the tool from its owning module, import that module, and inject the tool into the agent. Pass it in `tools: [tool]` or return it from a runtime factory. Both forms use the agent discovery checks below.

To prevent an `Agent` from discovering and invoking unauthorized tools, sub-agents, or workflows on behalf of the current caller, decorate the `BaseTool`, `BaseAgent`, or `BaseWorkflow` class with `@MastraAuthorize(...)` from `@nest-boot/mastra`:

- **Unrestricted by default**: Tools, sub-agents, and workflows without `@MastraAuthorize(...)` remain visible to any agent that configures them (including anonymous chat endpoints and background `@Cron` / `@Processor` jobs), and direct programmatic calls inside NestJS services are never blocked.
- **Filtered at agent discovery**: When an agent resolves `listTools()`, `listAgents()`, or `listWorkflows()` (used across `generate()`, `stream()`, and `network()`), any entry whose `@MastraAuthorize(...)` check fails against the current `RequestContext` ability is omitted before schemas or execution dispatch tables are built.

## Environment Variables

| Variable                | Description                                                                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `MASTRA_DATABASE_URL`   | Dedicated PostgreSQL URL for Mastra `PostgresStore` (`schemaName: "mastra"`). Takes precedence over `DATABASE_URL`.           |
| `DATABASE_URL`          | Fallback PostgreSQL URL when `MASTRA_DATABASE_URL` is unset. Non-PostgreSQL URLs (e.g. PGlite) do not enable `PostgresStore`. |
| `MASTRA_CLICKHOUSE_URL` | Optional ClickHouse URL (`http:`, `https:`, `clickhouse:`, `clickhouses:`) enabling `ObservabilityStorageClickhouseVNext`.    |

## Routes

- **Mastra HTTP API**: `/api/mastra/*` (mounted via `configureController` on `MastraController` when top-level `server` is enabled; protected by `@GuardAuthorize("manage", Mastra)` by default and customizable via `server.decorators`).
- **Mastra Studio**: `/api/mastra/studio` (served via Express middleware; static shell is unauthenticated while API calls go through `server.decorators`).
