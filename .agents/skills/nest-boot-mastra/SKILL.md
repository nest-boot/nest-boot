---
name: nest-boot-mastra
description: Build NestJS-native AI agents, tools, workflows, streaming chat endpoints, and RLS-protected MikroORM conversation memory with @nest-boot/mastra in Nest Boot v8. Use when configuring MastraModule, creating BaseAgent / BaseTool / BaseStep / BaseWorkflow providers under @nest-boot/eslint/app, filtering capabilities by CASL permissions with @MastraAuthorize, delegating tool execution to domain Services, streaming AI SDK v7 UI messages (handleChatStream), or persisting working memory and dynamic skills in PostgreSQL.
---

# Nest Boot v8 AI Agents, Tools, Workflows & Memory (`@nest-boot/mastra`)

`@nest-boot/mastra` (`^8.2.0`) embeds Mastra agents and workflows natively inside NestJS DI, `@nest-boot/request-context`, and `@nest-boot/auth` CASL authorization.

## Core Principles

1. **Headless-first `MastraModule` owned by NestJS HTTP & Auth.**
   - Register `MastraModule.forRoot()` or `MastraModule.forRootAsync(options)` in `AppModule`. Import `MastraModule` directly in feature modules. By default it runs headless, defaults `idGenerator` to `() => uuidv7()`, auto-discovering singleton `BaseTool`, `BaseAgent`, and `BaseWorkflow` providers and configuring Mastra observability (`MASTRA_DATABASE_URL ?? DATABASE_URL` with `schemaName: "mastra"`, plus optional `MASTRA_CLICKHOUSE_URL`) with `SensitiveDataFilter`.
   - Never pass standalone Hono server options (`port`, `host`, `cors`, `middleware`, `apiRoutes`, `auth`): NestJS owns HTTP transport and authentication. Register `MastraServerModule.forRoot()` in the app to mount the guarded API and Studio. Set `path`, `decorators`, or `studio: false` at registration. Keep adapter settings in the options factory when using `forRootAsync()`.

2. **Use `BaseAgent(def)`, `BaseTool(def)`, `BaseStep(def)`, and `BaseWorkflow(def)` in their `@nest-boot/eslint/app` directories.**
   - `agents/<stem>.agent.ts` (`*Agent extends BaseAgent({ name, id?, description? })`)
   - `tools/<stem>.tool.ts` (`*Tool extends BaseTool({ id, description, inputSchema, outputSchema })`)
   - `steps/<stem>.step.ts` (`*Step extends BaseStep({ id, inputSchema, outputSchema })`)
   - `workflows/<stem>.workflow.ts` (`*Workflow extends BaseWorkflow({ id, inputSchema, outputSchema })`)
   - `BaseTool`, `BaseStep`, and `BaseWorkflow` are **class factories** so static Zod schemas preserve full TypeScript inference on `execute(...)` while constructors receive normal Nest DI providers. Always call `this.commit()` at the end of a `BaseWorkflow` constructor (`BaseWorkflow.commit()` also neutralizes `.then` so Nest's async DI container never mistakes the workflow instance for a Promise `Thenable`).

3. **Gate capabilities with `@MastraAuthorize` and delegate every tool to domain Services.**
   - Register each tool once in its owning module. Export it when an agent in another module needs to inject it, and import the owning module there. Pass the injected instance in `tools: [createIssueTool]`. For `BaseAgent`, supply instance arrays or callbacks returning arrays for `tools`, `agents` and `workflows`. Each array is indexed by ID. Use `@MastraAuthorize` to filter access per request.
   - Studio uses the shared Mastra registry. With the API enabled, Studio can list and run a discovered tool even when no agent declares it. The API guard controls route access and the domain Service enforces permissions on the affected records.
   - Decorate tools, sub-agents, or workflows with `@MastraAuthorize("create", Issue)` (or a predicate; stackable with `AND` semantics). `BaseAgent` automatically filters `listTools`, `listAgents`, and `listWorkflows` per request against the caller's live `AuthAbility`—so read-only sessions or API keys never even see write tools in the model prompt!
   - Reuse GraphQL input schemas via `toZodSchema(CreateIssueInput).strict()` from `@nest-boot/validator`, and delegate all database reads/writes to domain Services (`IssueService`, `ProjectService`) so tools enforce identical CASL instance checks and PostgreSQL RLS policies as GraphQL mutations.

4. **Stream AI SDK v7 UI responses with bounded steps and disconnect cancellation.**
   Use `handleChatStream({ mastra, agentId, version: "v7", params: { messages, abortSignal, maxSteps, memory } })` from `@mastra/ai-sdk` piped through `createUIMessageStream` + `pipeUIMessageStreamToResponse` (`ai`), wiring `res.once("close")` to an `AbortController` combined with `AbortSignal.timeout(...)` and setting `X-Accel-Buffering: no`.

5. **Persist conversation history and working memory in RLS-protected MikroORM tables when multi-tenant.**
   Plug a MikroORM `MemoryStorage` subclass (`MastraCompositeStore({ domains: { memory } })`) backed by workspace-RLS entities (`AgentConversation`, `AgentMessage`, `AgentMemory` keyed by `(workspace, ownerKey)`). The example shares `user:<userId>` memory across sessions, user API keys and OAuth grants in the same workspace. It rejects workspace and system API keys before opening or querying conversations.

6. **Publish only selected tools over MCP.**
   Install `@nest-boot/mastra-mcp`. Pass `MastraMcpModuleOptions` to `MastraMcpModule.forRoot()` or use `forRootAsync({ imports, inject, useFactory })` to inject exported providers. Supply `name`, `version` and `tools`. The `tools`, `agents` and `workflows` fields take instance arrays or sync/async callbacks returning arrays. Set dynamic controller options `path` and `decorators` alongside `useFactory`. Import `MastraMcpModule` directly in feature modules to inject the singleton `MastraMcpServerFactory`. The controller resolves callbacks and creates one native `MCPServer` after authentication and workspace checks, then closes it in `finally`. Each published tool, agent, or workflow needs `@MastraAuthorize`. Services must still enforce authorization. With OAuth enabled, root registration adds the MCP controller path to Auth automatically. The public resource URL follows `APP_URL`, the Nest global prefix and `path`. Register each MCP endpoint only once.

## References

- [Agents, `@MastraAuthorize` Tools, Streaming Chat & MikroORM Memory](references/agents-tools-and-memory.md) — Complete examples for `BaseTool`, `BaseAgent`, `BaseWorkflow`, `AgentController` streaming, single-turn creation caps, and dynamic workspace `AgentSkill`s.
