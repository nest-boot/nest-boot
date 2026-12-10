---
name: nest-boot-mastra
description: Build NestJS-native AI agents, tools, workflows, streaming chat endpoints, and RLS-protected MikroORM conversation memory with @nest-boot/mastra in Nest Boot v8. Use when configuring MastraModule, creating BaseAgent / BaseTool / BaseStep / BaseWorkflow providers under @nest-boot/eslint/app, filtering capabilities by CASL permissions with @MastraAuthorize, delegating tool execution to domain Services, streaming AI SDK v7 UI messages (handleChatStream), or persisting working memory and dynamic skills in PostgreSQL.
---

# Nest Boot v8 AI Agents, Tools, Workflows & Memory (`@nest-boot/mastra`)

`@nest-boot/mastra` (`^8.2.0`) embeds Mastra agents and workflows natively inside NestJS DI, `@nest-boot/request-context`, and `@nest-boot/auth` CASL authorization.

## Core Principles

1. **Headless-first `MastraModule` owned by NestJS HTTP & Auth.**
   - Import `MastraModule` (or `MastraModule.forRoot(options)` / `forRootAsync(options)`) in `AppModule`. By default it runs headless, defaults `idGenerator` to `() => uuidv7()`, auto-discovering singleton `BaseTool`, `BaseAgent`, and `BaseWorkflow` providers and configuring Mastra observability (`MASTRA_DATABASE_URL ?? DATABASE_URL` with `schemaName: "mastra"`, plus optional `MASTRA_CLICKHOUSE_URL`) with `SensitiveDataFilter`.
   - Never pass standalone Hono server options (`port`, `host`, `cors`, `middleware`, `apiRoutes`, `auth`): NestJS owns HTTP transport and authentication. Pass `server?: boolean | MastraServerOptions` and `studio?: boolean | MastraStudioOptions` (no `enabled` property) synchronously at the top level of `MastraModule.forRoot` / `forRootAsync` (not inside `useFactory`): set `server: true` (or `{ prefix, decorators }`) to mount the API with the default `GuardAuthorize("manage", Mastra)`, and use top-level `studio` to configure or disable embedded Studio.

2. **Use `BaseAgent(def)`, `BaseTool(def)`, `BaseStep(def)`, and `BaseWorkflow(def)` in their `@nest-boot/eslint/app` directories.**
   - `agents/<stem>.agent.ts` (`*Agent extends BaseAgent({ name, id?, description? })`)
   - `tools/<stem>.tool.ts` (`*Tool extends BaseTool({ id, description, inputSchema, outputSchema })`)
   - `steps/<stem>.step.ts` (`*Step extends BaseStep({ id, inputSchema, outputSchema })`)
   - `workflows/<stem>.workflow.ts` (`*Workflow extends BaseWorkflow({ id, inputSchema, outputSchema })`)
   - `BaseTool`, `BaseStep`, and `BaseWorkflow` are **class factories** so static Zod schemas preserve full TypeScript inference on `execute(...)` while constructors receive normal Nest DI providers. Always call `this.commit()` at the end of a `BaseWorkflow` constructor (`BaseWorkflow.commit()` also neutralizes `.then` so Nest's async DI container never mistakes the workflow instance for a Promise `Thenable`).

3. **Gate capabilities with `@MastraAuthorize` and delegate every tool to domain Services.**
   - Register each tool once in its owning module. Export it when an agent in another module needs to inject it, and import the owning module there. Pass the injected instance in `tools: [createIssueTool]`. Use a factory when selection varies at runtime. Both forms apply the same per-request authorization filter.
   - Studio uses the shared Mastra registry. With the API enabled, Studio can list and run a discovered tool even when no agent declares it. The API guard controls route access and the domain Service enforces permissions on the affected records.
   - Decorate tools, sub-agents, or workflows with `@MastraAuthorize("create", Issue)` (or a predicate; stackable with `AND` semantics). `BaseAgent` automatically filters `listTools`, `listAgents`, and `listWorkflows` per request against the caller's live `AuthAbility`—so read-only sessions or API keys never even see write tools in the model prompt!
   - Reuse GraphQL input schemas via `toZodSchema(CreateIssueInput).strict()` from `@nest-boot/validator`, and delegate all database reads/writes to domain Services (`IssueService`, `ProjectService`) so tools enforce identical CASL instance checks and PostgreSQL RLS policies as GraphQL mutations.

4. **Stream AI SDK v7 UI responses with bounded steps and disconnect cancellation.**
   Use `handleChatStream({ mastra, agentId, version: "v7", params: { messages, abortSignal, maxSteps, memory } })` from `@mastra/ai-sdk` piped through `createUIMessageStream` + `pipeUIMessageStreamToResponse` (`ai`), wiring `res.once("close")` to an `AbortController` combined with `AbortSignal.timeout(...)` and setting `X-Accel-Buffering: no`.

5. **Persist conversation history and working memory in RLS-protected MikroORM tables when multi-tenant.**
   Plug a MikroORM `MemoryStorage` subclass (`MastraCompositeStore({ domains: { memory } })`) backed by workspace-RLS entities (`AgentConversation`, `AgentMessage`, `AgentMemory` keyed by `(workspace, ownerKey)`) so thread recall and working memory obey the same tenant and user/API-key isolation as the rest of the application.

## References

- [Agents, `@MastraAuthorize` Tools, Streaming Chat & MikroORM Memory](references/agents-tools-and-memory.md) — Complete examples for `BaseTool`, `BaseAgent`, `BaseWorkflow`, `AgentController` streaming, single-turn creation caps, and dynamic workspace `AgentSkill`s.
