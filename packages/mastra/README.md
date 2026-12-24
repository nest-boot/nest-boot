# @nest-boot/mastra

NestJS-native [Mastra](https://mastra.ai/) integration for Nest Boot with dependency-injected `BaseAgent`, `BaseTool`, `BaseStep`, and `BaseWorkflow` base classes, automatic provider discovery, `@MastraAuthorize`-based agent capability filtering, embedded Mastra Studio, `@nest-boot/auth` route protection, and environment-driven PostgreSQL / ClickHouse storage.

## Installation

```bash
pnpm add @nest-boot/mastra @mastra/core @mastra/nestjs @mastra/observability @nest-boot/auth express zod
```

For default storage, add `@mastra/pg` when `MASTRA_DATABASE_URL` or the fallback `DATABASE_URL` selects PostgreSQL. Add `@mastra/clickhouse` for `MASTRA_CLICKHOUSE_URL`. Passing custom `storage` skips both adapters. For embedded Studio, install the CLI assets and HTML helpers together.

```bash
pnpm add mastra @mastra/deployer
```

## Quick Start

For headless operation, register `MastraModule.forRoot()` in `AppModule` and import `MastraModule` in feature modules. To serve the API and Studio, register `MastraServerModule.forRoot()` in the root module.

```ts title="src/app/app.module.ts"
import { MastraServerModule } from "@nest-boot/mastra";
import { Module } from "@nestjs/common";

@Module({ imports: [MastraServerModule.forRoot()] })
export class AppModule {}
```

Pass `path`, `decorators`, and `studio` at registration time. Use `studio: false` for API-only deployments. Both registration methods accept HTTP adapter settings such as body limits and rate limits. With `forRootAsync`, return those settings from the factory.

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

## Workspace MCP

Install [`@nest-boot/mastra-mcp`](https://github.com/nest-boot/nest-boot/tree/main/packages/mastra-mcp) and its peer `@mastra/mcp` to expose workspace tools over Streamable HTTP. Pass `MastraMcpModuleOptions` to `MastraMcpModule.forRoot()` or use `forRootAsync()` to inject selected instances. Both the module and `BaseAgent` accept instance arrays or synchronous or asynchronous callbacks returning arrays for `tools`, `agents` and `workflows`. They share the same ID indexing and duplicate checks. The adapter uses `createAuthorizedMastraResolver` to require explicit authorization on every request.

## Base Classes

- `BaseAgent(definition)` — injectable Mastra `Agent` class factory with static identity metadata (`id?`, `name`, `description?`), automatic kebab-case `id` derivation (stripping a trailing `Agent` suffix, validated via `KebabCaseIdentifier`), `tools` / `agents` / `workflows` array normalization keyed by `id`, and `@MastraAuthorize`-based discovery filtering across `listTools()`, `listAgents()`, and `listWorkflows()`.
- `BaseTool(definition)` — injectable Mastra `Tool` class factory deriving snake_case `id` without the trailing `Tool` suffix (validated via `SnakeCaseIdentifier`), preserving native input/output validation and `super(options)` runtime configuration.
- `BaseStep(schemas)` — injectable workflow `Step` class factory deriving kebab-case `id` without the trailing `Step` suffix (validated via `KebabCaseIdentifier`), with full static schema typing.
- `BaseWorkflow(schemas)` — injectable Mastra `Workflow` class factory deriving kebab-case `id` without the trailing `Workflow` suffix (validated via `KebabCaseIdentifier`), with lifecycle hooks (`onStart`, `onFinish`, `onError`) and NestJS DI-safe `commit()`.

## Agent Discovery Authorization (`@MastraAuthorize`)

Singleton `BaseTool`, `BaseAgent`, and `BaseWorkflow` providers are automatically discovered by `MastraModule` and registered in `Mastra`. Studio can list and run a registered tool even when no agent declares it. To give an agent access to a tool from another domain module, export the tool from its owning module, import that module, and inject the tool into the agent. Pass it in `tools: [tool]`. To select tools dynamically, use a callback such as `tools: () => [tool]`. When upgrading from keyed objects, return arrays and update references to aliases to use the instance IDs.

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

- **Mastra HTTP API**: `/api/mastra/*` (protected by `@GuardAuthorize("manage", Mastra)` by default and customizable via `decorators`).
- **Mastra Studio**: `/api/mastra/studio` (served by the same Nest controller and protected by the same decorators).
