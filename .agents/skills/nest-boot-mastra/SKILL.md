---
name: nest-boot-mastra
description: Build NestJS-native AI agents, tools, workflows, streaming chat endpoints, and RLS-protected MikroORM conversation memory with @nest-boot/mastra in Nest Boot v8. Use when configuring MastraModule, creating BaseAgent / BaseTool / BaseStep / BaseWorkflow providers under @nest-boot/eslint/app, filtering capabilities by CASL permissions with @MastraAuthorize, delegating tool execution to domain Services, streaming AI SDK v7 UI messages (handleChatStream), or persisting working memory and dynamic skills in PostgreSQL.
---

# Nest Boot Mastra

## Register providers

Install `@mastra/core`, `@mastra/nestjs` and `@mastra/observability` even for headless use. For automatic storage, add `@mastra/pg` when either database URL selects PostgreSQL and `@mastra/clickhouse` for ClickHouse. Custom `storage` bypasses both loaders. Install `mastra` and `@mastra/deployer` together for Studio. Pair `@nest-boot/mastra-mcp` with `@mastra/mcp`.

`MastraModule.forRoot()` runs headless. It discovers singleton tools, agents and workflows. Use `MASTRA_DATABASE_URL` or `DATABASE_URL` for PostgreSQL storage and optional `MASTRA_CLICKHOUSE_URL` for observability. Nest owns HTTP routing and authentication. The module options exclude `server` and `studio`. Register `MastraServerModule` for the API or Studio. Its types reject standalone Hono options such as `port`, `host`, `cors` and `auth`.

Register each tool in its owning module. Export the singleton to other modules and inject it into agents. Pass arrays of instances or callbacks returning arrays for `tools`, `agents` and `workflows`. Mastra indexes them by ID.

Build workflows from injected steps and finish the constructor with `this.commit()`. This shadows the workflow builder's `then` method so Nest can complete dependency resolution.

## Authorize each entry point

- Apply `@MastraAuthorize` to tools, sub-agents and workflows. Stacked conditions all have to pass. Agent capability lists reflect the current caller's ability.
- Studio discovers registered tools independently of an agent's list. The API defaults to `GuardAuthorize("manage", Mastra)`. Enforce record-level authorization in domain services even for callers who pass that guard. Reuse input validation with `toZodSchema(IssueCreateInput).strict()`.
- For MCP, configure `MastraMcpModule.forRootAsync` with the exported providers to publish. Set `path` and `decorators` alongside `useFactory`. Each published capability needs `@MastraAuthorize`. The controller builds a server after workspace authentication and closes it per request. Root registration contributes the MCP path to Auth. Use its public URL as the OAuth audience and register it only once.

## Require structured agent results

Whenever application code consumes generated fields, **use Mastra `structuredOutput`** on that call. Pass the domain Zod schema with `errorStrategy: "strict"` and read `result.object`. Keep schema dumps out of prompts. Never parse `result.text` or validate the same object twice. A tool's `outputSchema` covers only its own result.

Keep free-form chat textual. On generation failure, skip writes. Test invalid output separately from a valid empty result. Check workspace scope, permissions and current records in the domain service before publishing. See the [triage example](references/agents-tools-and-memory.md#structured-reviews).

## Stream and persist

Use `handleChatStream` with `version: "v7"` and bounded `maxSteps`. Combine premature response closure with a timeout and pass the signal through to generation and tools. Pipe UI messages with proxy buffering disabled.

Scope conversation history and working memory by workspace and verified owner. The project manager example shares `user:<userId>` memory across a user's sessions, keys and OAuth grants within one workspace. It rejects workspace and system keys before querying conversations. Preserve this boundary in the RLS-backed `MemoryStorage`.

## References

- [Agents, `@MastraAuthorize` Tools, Streaming Chat & MikroORM Memory](references/agents-tools-and-memory.md)
