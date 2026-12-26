# @nest-boot/mastra

## 8.6.1

### Patch Changes

- Updated dependencies [a3e2638]
  - @nest-boot/auth@9.0.0

## 8.6.0

### Minor Changes

- ba4aa7e: Upgrade to Mastra Core 1.91 and share the application's Mastra packages. Install `@mastra/core`, `@mastra/nestjs` and `@mastra/observability` for the runtime and `@mastra/mcp` for the MCP adapter.
  
  Install `@mastra/pg` for automatic PostgreSQL storage (including the `DATABASE_URL` fallback), `@mastra/clickhouse` for ClickHouse, and both `mastra` and `@mastra/deployer` for Studio. Custom storage skips automatic storage imports.

## 8.5.0

### Minor Changes

- 341e185: Align minimum peer versions across Nest Boot packages. Where declared, the new minimums are MikroORM 7.2.13 (core, decorators and SQL), Express 5.3.0, GraphQL.js 17.1.0, ioredis 5.3.2 and Zod 4.2.0. The NestJS adapter for MikroORM keeps its own version range.

### Patch Changes

- Updated dependencies [341e185]
- Updated dependencies [dd003ce]
- Updated dependencies [efdfd52]
- Updated dependencies [ab4628f]
- Updated dependencies [62f5fd1]
- Updated dependencies [250a3c1]
- Updated dependencies [dd003ce]
- Updated dependencies [d06d67c]
- Updated dependencies [dd003ce]
- Updated dependencies [341e185]
- Updated dependencies [6d5162f]
  - @nest-boot/auth@8.12.0
  - @nest-boot/config@8.4.0

## 8.4.0

### Minor Changes

- 4839e6c: **Breaking TypeScript change in v8.** Configure `BaseAgent` with instance arrays or synchronous or asynchronous callbacks returning arrays for `tools`, `agents` and `workflows`. Replace keyed inputs such as `tools: { list: listIssuesTool }` with `tools: [listIssuesTool]` and update references to use each instance's ID. Already compiled agents retain their existing keyed records at runtime.
- 6b630e6: Install `@nest-boot/mastra-mcp` to expose tools over Streamable HTTP. Pass `MastraMcpModuleOptions` to `MastraMcpModule.forRoot()` or inject selected instances with `forRootAsync()`. The dynamic controller injects a singleton `MastraMcpServerFactory`, which resolves callbacks and checks explicit `@MastraAuthorize` rules on each authorized request. The controller closes each native `MCPServer` after use. Tasks and continuations stay bound to the OAuth client and workspace member across access token refreshes. Install `@nest-boot/request-context` as a peer dependency.
  
  MCP tools receive only the caller’s subject identifier in `authInfo.extra.sub`. Trusted tools can read the current OAuth access token from `authInfo.token`. API key secrets stay private and Mastra omits the token from persisted task context.
  
  With OAuth enabled, the root module automatically registers the controller path as a protected resource with the provider's permissions and token lifetimes.
  
  Use instance arrays or callbacks returning arrays for `tools`, `agents` and `workflows` in `MastraMcpModule`.

### Patch Changes

- Updated dependencies [93c4e7d]
- Updated dependencies [fe4bd3f]
- Updated dependencies [265806a]
- Updated dependencies [35740db]
- Updated dependencies [6bc948c]
- Updated dependencies [764007c]
- Updated dependencies [93e3992]
  - @nest-boot/auth@8.11.0
  - @nest-boot/common@8.3.0

## 8.3.1

### Patch Changes

- f79ac3f: **Breaking change in v8.** Calls such as `get<string>("APP_URL")` now fail to compile. Remove the type argument when reading environment variables. `ConfigService.get(key)` returns `string | undefined` and `ConfigService.getOrThrow(key)` returns `string`. Convert values such as ports in the caller. Pass defaults as strings, for example `Number(ConfigService.get("PORT", "4000"))`.
- Updated dependencies [6e37f38]
- Updated dependencies [f79ac3f]
- Updated dependencies [9573a7d]
- Updated dependencies [0501dfe]
  - @nest-boot/auth@8.10.0
  - @nest-boot/config@8.3.0
  - @nest-boot/common@8.2.1

## 8.3.0

### Minor Changes

- facfa9d: Register HTTP endpoints with `createDynamicController(Base, decorators?, name?)` and Nest's `Controller` decorator. Controller decorators cannot replace the class. `MastraController` is now abstract. Register the HTTP endpoints through `MastraServerModule.forRoot()` or `forRootAsync()`.
  
  Use the `*ModuleExtrasOptions` types for synchronous registration options in Auth, File, Health Check, JWT, Mastra Server, Metrics, and Job History.
  
  Reuse the configured JWKS path in global prefix exclusions. `JwtService.jwksPath` has been removed.
  
  The `setExtras()` transform can access the options host as its third argument. File shares its download path through this host.
- 30b2522: Default `MastraModule` `idGenerator` to `() => uuidv7()` when omitted, while preserving explicit `idGenerator` overrides via `MastraModule.forRoot` / `forRootAsync`.
- ba6f090: Keep the HTTP adapter private to `MastraServerModule.forRoot()` and `forRootAsync()`. Feature modules can import `MastraModule` to inject the shared `Mastra` runtime.
- d44e412: Remove the public `MastraManager` provider and its query methods. Import the owning feature modules and inject the tools, agents, or workflows an agent uses through its Nest constructor. Pass these instances in the `tools`, `agents`, or `workflows` array in the agent configuration. For runtime registry access, inject `Mastra` from `@mastra/core/mastra` and use its native lookup methods. Provider registration and shutdown are handled internally by `MastraModule`.
  
  Startup now reports a conflicting provider ID when a different workflow already occupies its registration key. Give the provider or configured workflow a unique key.
- c93bb72: Import `MastraServerModule.forRoot()` to expose the Mastra API and embedded Studio on the same guarded controller. `MastraModule` provides the shared runtime and discovery without HTTP routes. Configure the API prefix, controller decorators, and Studio on the server registration.
- 9f57986: Unify `BaseAgent(definition)` as a class factory alongside `BaseTool`, `BaseStep`, and `BaseWorkflow` (taking static `id?`, `name`, `description?` with `super(config)` owning runtime DI options), enforce `@nest-boot/common` compile-time identifier contracts on custom `id` values (`SnakeCaseIdentifier` for `BaseTool`; `KebabCaseIdentifier` for `BaseAgent`, `BaseWorkflow`, and `BaseStep`), strip trailing role suffixes (`Tool`, `Agent`, `Step`, `Workflow`) when deriving default IDs (`snake_case` for tools, `kebab-case` for agents/steps/workflows, falling back to the full formatted name when the class name equals the suffix), and allow `BaseAgent` `config.tools`, `config.agents`, and `config.workflows` to accept static or dynamic arrays automatically keyed by `id`.
- 3f71adf: Allow calling `forRoot()` without options on the GraphQL, GraphQL logger, GraphQL rate limit, Mastra, and validator modules. Omitting the argument uses the same defaults as `forRoot({})`.

### Patch Changes

- af39c37: Use module extras defaults when an application omits a structural option or explicitly passes `undefined`.
- Updated dependencies [7a43577]
- Updated dependencies [a6cc986]
- Updated dependencies [6c94bda]
- Updated dependencies [211fa43]
- Updated dependencies [f486f9d]
- Updated dependencies [facfa9d]
- Updated dependencies [5fb3e30]
- Updated dependencies [b44809d]
- Updated dependencies [b047351]
- Updated dependencies [af39c37]
- Updated dependencies [bc9a1c9]
- Updated dependencies [445bc32]
- Updated dependencies [0d798eb]
- Updated dependencies [07b2bc2]
- Updated dependencies [fbd73f0]
- Updated dependencies [a4bfb22]
- Updated dependencies [8b6fe74]
- Updated dependencies [e69f217]
- Updated dependencies [5045088]
  - @nest-boot/auth@8.9.0
  - @nest-boot/common@8.2.0
  - @nest-boot/config@8.2.0

## 8.2.0

### Minor Changes

- ccbf924: Replace `@Can` and `AuthGuard` route permission checking with `@PreAuthorize` / `@PostAuthorize` / `@GuardAuthorize` decorators and automatic global `AuthGuard` registration:
  
  - Add method-only `@PreAuthorize` (shorthand and sync/async `({ ability, instance }, ...args)` predicate overloads) with synchronous fast-path execution to preserve DataLoader batching, Promise rejection semantics on denial for `async` and Promise-returning methods, fail-closed `ForbiddenException` enforcement, full own Reflect metadata preservation, and strict `TypedPropertyDescriptor` compile-time checking.
  - Add `@PostAuthorize` (single-action entity shorthand `@PostAuthorize(action)` with compile-time object return checking, runtime array/plain-object fail-closed rejection, and `null`/`undefined` passthrough, plus sync/async `({ ability, instance }, result, ...args)` predicate overloads and ordered RxJS `Observable` support).
  - Add self-contained NestJS Guard-level `@GuardAuthorize` decorator (shorthand `(action, subject, field?)` and sync/async `({ ability }, executionContext)` predicate overloads) attaching pre-built `CanActivate` guard instances to `GUARDS_METADATA` in top-to-bottom AND short-circuit order for class-level and route-level guard enforcement.
  - Remove `@Can`, `CAN_METADATA`, `CanSubject`, `CanSubjectCallback`, and `AuthGuard` route-argument/permission checking and `AuthContext` coupling; keep `AuthGuard` synchronous and focused solely on authentication (401) and `@Public()`, and automatically register `AuthGuard` globally as `APP_GUARD` in `AuthCoreModule`.
  - Always register `AuthMiddleware` (removing `middleware.register`), ensuring `AuthMiddleware` / internal `AuthContextService` consistently initialize `AuthAbility` for both authenticated and anonymous HTTP requests.
  - Remove `AuthContext` and `AuthContextPatch` from the public API (moving request-context and RLS synchronization to internal `AuthContextService`), store detached `ApiKey` entities (without the `key` hash) directly in `RequestContext`, and synchronize validated `Workspace` / `WorkspaceMember` / `AuthAbility` directly into `RequestContext` so application services read them via `RequestContext.get` / `RequestContext.getOrThrow`.
  - Adopt `@PreAuthorize` / `@PostAuthorize` across `@nest-boot/auth` services (`UserService`, `SessionService`, `WorkspaceService`, `WorkspaceMemberService`, `WorkspaceInvitationService`, `SystemAccountService`) and `@nest-boot/file` (`FileService`).
  - Protect dynamic `MastraController` by default with `@GuardAuthorize("manage", Mastra)` and add `@MastraAuthorize` (class-level discovery authorization for Mastra tools, agents, and workflows) in `@nest-boot/mastra`.
- 97fad07: Migrate `@nest-boot/health-check`, `@nest-boot/metrics`, and `@nest-boot/mastra` HTTP endpoints to dynamic controllers powered by `@nest-boot/common`, and support zero-config module imports across global infrastructure modules:
  
  - `@nest-boot/health-check`: Replace `HealthCheckMiddleware` and the `@nest-boot/middleware` dependency with a `VERSION_NEUTRAL` dynamic `HealthCheckController` defaulting to `path: "/health"` and `decorators: [Public()]`, and add `HealthCheckModule.forRoot` / `forRootAsync` while preserving direct `HealthCheckModule` imports.
  - `@nest-boot/metrics`: Switch `MetricsModule` to `forRoot` / `forRootAsync` (preserving direct `MetricsModule` imports) and convert `MetricsController` to a `VERSION_NEUTRAL` dynamic controller supporting `path` (default `"/metrics"`) and `decorators` (default `[]`, without `@Public()`).
  - `@nest-boot/mastra`: Default `MastraModule` to headless mode (`server` disabled unless `server: true` or `server: { ... }` is configured), replace the `RouterModule` metadata binding with `createDynamicController`, rename the top-level `api` option (`MastraApiOptions` / `normalizeMastraApiOptions` / `resolveMastraApiPrefix` / `DEFAULT_MASTRA_API_PREFIX`) to `server` (`MastraServerOptions` / `normalizeMastraServerOptions` / `resolveMastraServerPrefix` / `DEFAULT_MASTRA_SERVER_PREFIX`), add `server.decorators` defaulting to `[Can("manage", Mastra)]`, and mark `MastraController` `VERSION_NEUTRAL`.
  - `@nest-boot/jwt`: Support zero-config direct `JwtModule` imports using `APP_URL` as the default issuer, `CryptService` signing key encryption, and the default public `/.well-known/jwks.json` controller. Deployments that previously used a different `AUTH_URL` as the issuer can set `JwtModule.forRoot({ issuer })` to that value before upgrading to keep existing tokens valid.
  - `@nest-boot/common`: Support `enabled?: boolean` on `DynamicControllerOptions` to skip mounting disabled dynamic controllers, generate a per-container runtime controller subclass during module initialization so base/caller metadata and concurrent applications remain isolated, and raise minimum `@nestjs/common` / `@nestjs/core` peer dependencies across the updated packages to `^12.6.0`.
- d902914: Import the module class directly for its default configuration. The TypeScript signature of `forRoot(options)` now requires an options object. To request a dynamic registration with default options explicitly, pass `{}`.
- 82fbb6c: Add `@Can`-based agent capability discovery filtering and `Tool` provider auto-discovery in `@nest-boot/mastra`:
  
  - Automatically discover singleton `BaseTool` and Mastra `Tool` providers in `MastraManager` (`getTools`, `getTool`) and conceal constructor-injected DI properties from Mastra object serializers.
  - Automatically filter `@Can(...)`-protected tools, sub-agents, and workflows in `BaseAgent` (and `MastraManager`-registered `Agent` instances) across `listTools()`, `listAgents()`, and `listWorkflows()` (including `__fork()` clones and recursive sub-agents), while leaving unannotated primitives and direct NestJS internal invocations unrestricted.
- ddc2b95: Resolve runtime environment configuration via `@nest-boot/config` (`ConfigModule` and required `ConfigService` injection) and normalize pure module option defaults centrally in each package's `MODULE_OPTIONS_TOKEN` provider (keeping runtime ORM/SDK driver and store initialization in `MIKRO_ORM_MODULE_OPTIONS` and `Mastra` factories) so services only inject resolved `ModuleOptions`, and remove `API_KEY_PREFIX` (`@nest-boot/auth`) along with the legacy `getDatabaseConfig` (`@nest-boot/database`), `loadConfigFromEnv` (`@nest-boot/redis`), and `GRAPHQL_COMPLEXITY_MODULE_OPTIONS_TOKEN` (`@nest-boot/graphql-rate-limit`) public exports.
- a246b76: Unify Nest Boot modules around non-global singleton core modules, explicit per-module imports, and a new `@nest-boot/config` package:
  
  - Add `ConfigurableModuleBuilder` and `ConditionalModule` to `@nest-boot/common` so `XxxModule.forRoot(options)` / `XxxModule.forRootAsync(options)` configures options at most once per application, direct `XxxModule` imports share the same singleton `XxxCoreModule` providers, and `ConditionalModule.registerWhen()` conditionally mounts self-contained modules via Nest DI without deadlocking asynchronous configuration.
  - Remove `@Global()` across all `@nest-boot/*` modules. Framework modules now import their `@nest-boot/*` dependencies internally, `forFeature` / `forFeatureAsync` methods self-import their host module, and application feature modules explicitly import the modules whose providers they inject.
  - Add `@nest-boot/config` (`ConfigModule`, `ConfigService`, `registerAs`, and re-exported `@nestjs/config` utilities) with preset `.env` / `.testing.env` loading, variable expansion, caching, `forRoot` / `forRootAsync` overrides, and `forFeature` namespaced configuration factories.
  - Add `QueueModule.forRoot` / `QueueModule.forRootAsync` (`QueueModuleOptions`) to `@nest-boot/queue` and resolve `REDIS_URL`, `QUEUE_PREFIX`, and `SCHEDULE_QUEUE_PREFIX` through `ConfigService` in `@nest-boot/queue` and `@nest-boot/schedule`.
  - Unify `DatabaseModule.forRootAsync` top-level `driverHint` option to `driver` (matching `DatabaseModule.forRoot` and `@mikro-orm/nestjs`) and preserve it as the runtime driver fallback.
  - Move `zod` (`^4.0.0`) from `dependencies` to `peerDependencies` in `@nest-boot/graphql-connection`.
  - Update `@nest-boot/eslint` library and application structure rules to enforce `@nest-boot/common`'s `ConfigurableModuleBuilder` and allow root dynamic module definitions under `src/app/modules/*.module.ts`.

### Patch Changes

- f47d828: Reorganize internal implementations and type declarations under their library role directories while preserving the package entry points.
- fb157be: Reorganize internal source/test layout (`agents/`, `steps/`, `tools/`, `workflows/`, `interfaces/`, `types/`, `utils/`, and `*.spec-d.ts`) and fix `StepExecuteParams` / `StepInput` schema inference on concrete `BaseStep` subclasses.
- 6c8703e: Align library implementations with the shared ESLint preset while preserving package exports. Declare MikroORM reference options explicitly on auth entity relations.
- Updated dependencies [043a007]
- Updated dependencies [ccbf924]
- Updated dependencies [423d19b]
- Updated dependencies [ce0a4d3]
- Updated dependencies [5c2a6bf]
- Updated dependencies [d9520e8]
- Updated dependencies [06d04d6]
- Updated dependencies [97fad07]
- Updated dependencies [0b617f2]
- Updated dependencies [361f26f]
- Updated dependencies [f47d828]
- Updated dependencies [6c8703e]
- Updated dependencies [ddc2b95]
- Updated dependencies [c79c470]
- Updated dependencies [90b8a84]
- Updated dependencies [495015d]
- Updated dependencies [d0fab4e]
- Updated dependencies [a246b76]
- Updated dependencies [8f3375a]
- Updated dependencies [169da36]
- Updated dependencies [a8cb4be]
- Updated dependencies [f502fa7]
  - @nest-boot/auth@8.7.0
  - @nest-boot/common@8.1.0
  - @nest-boot/config@8.1.0

## 8.1.0

### Minor Changes

- 15df025: Add `@nest-boot/mastra` for NestJS-native Mastra integration with injectable `BaseAgent`, `BaseTool`, `BaseStep`, and `BaseWorkflow` base classes, singleton provider auto-discovery, Express 5-compatible `/api/mastra` HTTP API protected by `@Can("manage", Mastra)`, embedded Mastra Studio middleware at `/api/mastra/studio`, and environment-driven PostgreSQL (`MASTRA_DATABASE_URL ?? DATABASE_URL`) / ClickHouse (`MASTRA_CLICKHOUSE_URL`) storage and observability defaults.
