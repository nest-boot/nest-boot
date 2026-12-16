# @nest-boot/file

## 8.3.2

### Patch Changes

- 265806a: Install BullMQ through `@nest-boot/queue`. Queue now exports `UnrecoverableError` and the `JobProgress`, `JobState` and `JobSchedulerTemplateOptions` types used by file, schedule and job history. Applications can remove their direct BullMQ dependency if they do not import it themselves.
- Updated dependencies [93c4e7d]
- Updated dependencies [93c4e7d]
- Updated dependencies [fe4bd3f]
- Updated dependencies [265806a]
- Updated dependencies [f7f07b1]
- Updated dependencies [44ba653]
- Updated dependencies [5436816]
- Updated dependencies [35740db]
- Updated dependencies [6bc948c]
- Updated dependencies [265806a]
- Updated dependencies [3edd3ee]
- Updated dependencies [764007c]
- Updated dependencies [93e3992]
  - @nest-boot/request-context@8.3.0
  - @nest-boot/auth@8.11.0
  - @nest-boot/graphql@8.3.0
  - @nest-boot/jwt@8.3.0
  - @nest-boot/database@8.7.0
  - @nest-boot/common@8.3.0
  - @nest-boot/queue@8.6.0
  - @nest-boot/schedule@8.3.2

## 8.3.1

### Patch Changes

- f79ac3f: **Breaking change in v8.** Calls such as `get<string>("APP_URL")` now fail to compile. Remove the type argument when reading environment variables. `ConfigService.get(key)` returns `string | undefined` and `ConfigService.getOrThrow(key)` returns `string`. Convert values such as ports in the caller. Pass defaults as strings, for example `Number(ConfigService.get("PORT", "4000"))`.
- Updated dependencies [6e37f38]
- Updated dependencies [f79ac3f]
- Updated dependencies [9573a7d]
- Updated dependencies [0501dfe]
- Updated dependencies [0501dfe]
  - @nest-boot/auth@8.10.0
  - @nest-boot/config@8.3.0
  - @nest-boot/database@8.6.1
  - @nest-boot/graphql@8.2.1
  - @nest-boot/jwt@8.2.1
  - @nest-boot/queue@8.5.1
  - @nest-boot/schedule@8.3.1
  - @nest-boot/common@8.2.1

## 8.3.0

### Minor Changes

- f486f9d: Add `LowercaseIdentifier`, `SnakeCaseIdentifier`, and `KebabCaseIdentifier` compile-time identifier validation types to `@nest-boot/common`, reuse `KebabCaseIdentifier` for `RoleName` and `PermissionName` in `@nest-boot/auth` (also rejecting trailing hyphens), enforce lowercase `snake_case` `field` names and required `replacement` mappings for non-entity aliases in `@nest-boot/graphql-connection`'s `ConnectionBuilder.addField()`, and rename `@nest-boot/file`'s `UserFileFilter` and `WorkspaceFileFilter` fields from `mimeType` and `createdAt` to `mime_type` and `created_at`.
- facfa9d: Register HTTP endpoints with `createDynamicController(Base, decorators?, name?)` and Nest's `Controller` decorator. Controller decorators cannot replace the class. `MastraController` is now abstract. Register the HTTP endpoints through `MastraServerModule.forRoot()` or `forRootAsync()`.
  
  Use the `*ModuleExtrasOptions` types for synchronous registration options in Auth, File, Health Check, JWT, Mastra Server, Metrics, and Job History.
  
  Reuse the configured JWKS path in global prefix exclusions. `JwtService.jwksPath` has been removed.
  
  The `setExtras()` transform can access the options host as its third argument. File shares its download path through this host.
- b44809d: Register managed file owners through `UserFileModule.forFeature([Owner])` or `WorkspaceFileModule.forFeature([Owner])`. Import each scope's module to expose its services and GraphQL operations. Configure the redirect controller and temporary upload resolver as synchronous options on `FileModule.forRoot` or `forRootAsync`. Add `createDynamicController` and `createDynamicResolver` for applying route and decorator options during module registration. A bare module import leaves signed downloads disabled until a root registration mounts the redirect controller.
- c642464: Compose `mixinUserFileReferences` or `mixinWorkspaceFileReferences` on GraphQL owners to expose the existing paginated `files` field.
- af39c37: Root FileModule registration always mounts signed downloads and the temporary upload mutation. Remove the boolean values from `fileRedirectController` and `temporaryFileUploadResolver`.
- 4b48bb0: Map UserFile and WorkspaceFile as MikroORM subtypes in the shared file table. Create files through the scoped services and query File for cross-scope maintenance. Existing database schemas need a kind discriminator column.
- e69f217: Standardize root registration for configurable modules and remove redundant registration overrides. Register modules once with `forRoot()` or `forRootAsync(...)` in the application root and import static modules or `forFeature(...)` in feature modules. The app ESLint preset checks direct Nest Boot imports in the root module. ESLint can add `.forRoot()` to an unambiguous inline root import when the method accepts no arguments. Only `src/app/app.module.ts` may call `forRoot()` or `forRootAsync()`.

### Patch Changes

- 5fb3e30: Use injected repositories for operations in the current request or transaction. Read JWT keys with isolated identity maps and insert new keys without flushing unrelated changes.
- 780bd40: Use the task's database session for file imports and retention. Run job history synchronization and cleanup in an isolated system session.
- b047351: Add the `nest-boot/graphql-require-description` ESLint rule to `@nest-boot/eslint` and add comprehensive GraphQL SDL descriptions across framework object types, interfaces, input types, enums (including enum values), connections, fields, queries, mutations, and arguments.
- bc9a1c9: Use repositories for service persistence and remove the legacy ESLint suppressions. Support repository bindings for optionally mapped entities and explicit database sessions. Export the auth repositories used by application services. Applications that construct services manually must supply their repository dependencies. Nest-managed callers can continue injecting services as before.
- 445bc32: Rename entity capability interfaces to `HasUser`, `HasWorkspace`, `HasWorkspaceMember`, `HasPosition`, and `HasSoftDelete`. Replace the corresponding `With` imports with `Has` imports. File reference owners use the renamed interfaces with the same scope and nullability requirements.
  
  Mixin functions, generated class names, and composed types such as `WithLoadBy` keep their existing names.
- a4bfb22: Move entity authorization to the owner service. When upgrading, remove the manager and action arguments and call `CustomFieldService.applyValueChanges(owner, changes)` after authorizing the new or locked entity inside its transaction. The field service enforces workspace scope, field roles and value validation. Concurrent custom field reads batch definition queries by workspace and owner type within the request. Invitation lookups and file publication use the database transaction to scope their work.
  
  API key authentication now records `lastUsedAt` after validating the credential and its owner, before the business handler runs. Failed authentication leaves the timestamp unchanged. Remove any explicit registration of the former `ApiKeyUsageInterceptor` when upgrading.
- a3395a4: Share entry persistence checks between the app and library presets. Library entry points now report direct ORM handles and concrete repository imports, including repositories re-exported by other packages. The public preset exports and existing structure rule IDs are unchanged. Move file lifecycle and job history persistence behind services.
- 9f5919e: Export `getResourceOwnerType()` to read the entity class declared by `mixinTenant`. Personal and workspace files now declare their owners through the user and workspace mixins, preserving shared table access and orphan cleanup. Scoped file list criteria now accept the columns mapped by their file subtype, including in nested conditions. Define independent connections for `File`, `UserFile`, and `WorkspaceFile`.
- 52bb2f9: Declare typed jobs as Nest providers with `@Job(QueueClass)` and bind each processor to its job class. Queue providers expose management operations, and only jobs expose submission methods. The ESLint presets recognize queue and job providers when checking injected constructor parameter names. Queues share one Worker across job handlers. Set Worker options such as `concurrency` directly on `QueueOptions`. Producers and Workers use the same connection, prefix and repeat strategy. File imports, scheduled tasks and job history keep their existing Redis names.
  
  Rename `@nest-boot/queue-api` to `@nest-boot/job-history`. Register queryable job classes with `JobHistoryModule.forFeature([JobClass])`. Scoped queries match both the queue and job name. Synchronization still covers all registered business queues. History detaches its event listeners during shutdown and drains outstanding submissions before stopping its worker.
- Updated dependencies [7a43577]
- Updated dependencies [a6cc986]
- Updated dependencies [6c94bda]
- Updated dependencies [211fa43]
- Updated dependencies [f486f9d]
- Updated dependencies [facfa9d]
- Updated dependencies [af39c37]
- Updated dependencies [fdb695c]
- Updated dependencies [6ed3012]
- Updated dependencies [a12cbd2]
- Updated dependencies [5fb3e30]
- Updated dependencies [a2937fc]
- Updated dependencies [3c9d9e2]
- Updated dependencies [b44809d]
- Updated dependencies [8ce7fb7]
- Updated dependencies [8ce7fb7]
- Updated dependencies [2924dea]
- Updated dependencies [b047351]
- Updated dependencies [60b0183]
- Updated dependencies [af39c37]
- Updated dependencies [2a4ca06]
- Updated dependencies [152b01b]
- Updated dependencies [3f052af]
- Updated dependencies [bc9a1c9]
- Updated dependencies [445bc32]
- Updated dependencies [0d798eb]
- Updated dependencies [3f71adf]
- Updated dependencies [07b2bc2]
- Updated dependencies [fbd73f0]
- Updated dependencies [36e6a04]
- Updated dependencies [a4bfb22]
- Updated dependencies [8b6fe74]
- Updated dependencies [e69f217]
- Updated dependencies [5045088]
- Updated dependencies [2264791]
- Updated dependencies [9f5919e]
- Updated dependencies [52bb2f9]
  - @nest-boot/auth@8.9.0
  - @nest-boot/common@8.2.0
  - @nest-boot/graphql-connection@8.4.0
  - @nest-boot/graphql@8.2.0
  - @nest-boot/jwt@8.2.0
  - @nest-boot/database@8.6.0
  - @nest-boot/queue@8.5.0
  - @nest-boot/request-context@8.2.0
  - @nest-boot/validator@8.2.0
  - @nest-boot/config@8.2.0
  - @nest-boot/schedule@8.3.0

## 8.2.0

### Minor Changes

- 3d3a2ea: Support both user-owned (`UserFile`) and workspace-owned (`WorkspaceFile`) managed files and polymorphic file references (`FileModule.forFeature`) backed by shared `file` and `file_reference` tables with scope-aware Row-Level Security, owner-immutability triggers, and `FileModuleOptions.user` / `FileModuleOptions.workspace` toggles:
  
  - Split scoped file views, CASL subjects, GraphQL inputs/connections/resolvers, and services into `UserFile` / `UserFileService` (`uploadUserFile`, `importUserFile`, `listUserFiles`, `getUserFile`, `signUserFileUrl`, `updateUserFile`, `deleteUserFile`) and `WorkspaceFile` / `WorkspaceFileService` (`uploadWorkspaceFile`, `importWorkspaceFile`, `listWorkspaceFiles`, `getWorkspaceFile`, `signWorkspaceFileUrl`, `updateWorkspaceFile`, `deleteWorkspaceFile`), while `FileService` retains shared URL and staging helpers (`getFileUrl`, `parseFileUrl`, `missingFileUrl`, `isTemporaryFile`).
  - Expose `User.file(id)` / `User.files(..., used)`, `Workspace.file(id)` / `Workspace.files(..., used)`, `createUserFile` / `updateUserFile` / `deleteUserFile`, `createWorkspaceFile` / `updateWorkspaceFile` / `deleteWorkspaceFile`, and scoped `files` fields on GraphQL object owners registered via `FileModule.forFeature`.
  - Make the `File` persistence entity internal-only (omitted from the GraphQL schema) and keep `createdBy` / `lastModifiedBy` workspace member audit fields scoped exclusively to `WorkspaceFile`.

### Patch Changes

- Updated dependencies [52f6a1e]
  - @nest-boot/auth@8.8.0

## 8.1.0

### Minor Changes

- 53075d1: Add container-isolated dynamic GraphQL resolver helpers (`createDynamicResolver` and `withDynamicResolver`) to `@nest-boot/graphql` and adopt them across GraphQL extension modules:
  
  - `@nest-boot/graphql`: Export `createDynamicResolver`, `withDynamicResolver`, `DynamicResolver`, `DynamicResolverOptions`, and `DynamicResolverFactoryOptions` to configure resolver class `decorators` dynamically per Nest container without mutating shared base classes, handle in-memory schema defaults in Nest `preview: true` mode, and raise minimum `@nestjs/common` / `@nestjs/core` (`^12.6.0`) and `@nestjs/graphql` / `@nestjs/apollo` (`^14.2.0`) peer dependencies across the updated packages.
  - `@nest-boot/file`: Configure the temporary upload resolver with `FileModule.forRoot({ graphql: { decorators } })` or `forRootAsync`.
  - `@nest-boot/queue-api`: Add `QueueApiModule.forRoot` / `forRootAsync` (preserving direct `QueueApiModule` imports) backed by `createDynamicResolver` with `decorators` options for `JobResolver`.
- 6bb8aff: Add a database-backed FileModule for staged S3 uploads, signed downloads, workspace file queries, cascading owner references and retryable cleanup. Node.js uploads accept a workspace ID or entity. URL imports use the authenticated workspace. Both return a ready File by default. Pass `{ background: true }` to `importFile` to queue the import and return a pending File.
  
  `@nest-boot/file` installs its AWS SDK and `@nest-boot/jwt` dependencies. FileModule imports JwtModule for signed downloads. Configure the issuer through `APP_URL` or the application's JwtModule options. Its GraphQL and Nest peers declare their own server and HTTP adapter dependencies.
  
  Migrate applications using `@nest-boot/storage` or `@nest-boot/storage-graphql` to `@nest-boot/file`. The file module requires database migrations for managed files and references. Configure S3 with `S3_*` environment variables. Configure signed links under `redirect` and temporary upload resolver decorators under `upload.decorators`. Clients that previously requested upload forms over REST should call the `createTemporaryFileUploads` mutation and POST their multipart data to the returned S3 URL.
  
  GraphQL `createFile` returns a pending file ID. Run the file queue worker and poll `file(id) { status url }` for the signed URL.
  
  All allowed MIME types default to `"1GB"` (1,073,741,824 bytes), the maximum per file. Set smaller limits in `upload.limits` using integer byte counts or size strings such as `"5MB"`.
- ddc2b95: Resolve runtime environment configuration via `@nest-boot/config` (`ConfigModule` and required `ConfigService` injection) and normalize pure module option defaults centrally in each package's `MODULE_OPTIONS_TOKEN` provider (keeping runtime ORM/SDK driver and store initialization in `MIKRO_ORM_MODULE_OPTIONS` and `Mastra` factories) so services only inject resolved `ModuleOptions`, and remove `API_KEY_PREFIX` (`@nest-boot/auth`) along with the legacy `getDatabaseConfig` (`@nest-boot/database`), `loadConfigFromEnv` (`@nest-boot/redis`), and `GRAPHQL_COMPLEXITY_MODULE_OPTIONS_TOKEN` (`@nest-boot/graphql-rate-limit`) public exports.
- bfdab2b: Rename the batch mutation `createTemporaryFileUploadUrls` to `createTemporaryFileUploads` and its result type `TemporaryFileUploadUrl` to `TemporaryFileUpload`. Update GraphQL operations, fragments, and TypeScript imports to use the new names. The input and upload fields are unchanged.

### Patch Changes

- ccbf924: Replace `@Can` and `AuthGuard` route permission checking with `@PreAuthorize` / `@PostAuthorize` / `@GuardAuthorize` decorators and automatic global `AuthGuard` registration:
  
  - Add method-only `@PreAuthorize` (shorthand and sync/async `({ ability, instance }, ...args)` predicate overloads) with synchronous fast-path execution to preserve DataLoader batching, Promise rejection semantics on denial for `async` and Promise-returning methods, fail-closed `ForbiddenException` enforcement, full own Reflect metadata preservation, and strict `TypedPropertyDescriptor` compile-time checking.
  - Add `@PostAuthorize` (single-action entity shorthand `@PostAuthorize(action)` with compile-time object return checking, runtime array/plain-object fail-closed rejection, and `null`/`undefined` passthrough, plus sync/async `({ ability, instance }, result, ...args)` predicate overloads and ordered RxJS `Observable` support).
  - Add self-contained NestJS Guard-level `@GuardAuthorize` decorator (shorthand `(action, subject, field?)` and sync/async `({ ability }, executionContext)` predicate overloads) attaching pre-built `CanActivate` guard instances to `GUARDS_METADATA` in top-to-bottom AND short-circuit order for class-level and route-level guard enforcement.
  - Remove `@Can`, `CAN_METADATA`, `CanSubject`, `CanSubjectCallback`, and `AuthGuard` route-argument/permission checking and `AuthContext` coupling; keep `AuthGuard` synchronous and focused solely on authentication (401) and `@Public()`, and automatically register `AuthGuard` globally as `APP_GUARD` in `AuthCoreModule`.
  - Always register `AuthMiddleware` (removing `middleware.register`), ensuring `AuthMiddleware` / internal `AuthContextService` consistently initialize `AuthAbility` for both authenticated and anonymous HTTP requests.
  - Remove `AuthContext` and `AuthContextPatch` from the public API (moving request-context and RLS synchronization to internal `AuthContextService`), store detached `ApiKey` entities (without the `key` hash) directly in `RequestContext`, and synchronize validated `Workspace` / `WorkspaceMember` / `AuthAbility` directly into `RequestContext` so application services read them via `RequestContext.get` / `RequestContext.getOrThrow`.
  - Adopt `@PreAuthorize` / `@PostAuthorize` across `@nest-boot/auth` services (`UserService`, `SessionService`, `WorkspaceService`, `WorkspaceMemberService`, `WorkspaceInvitationService`, `SystemAccountService`) and `@nest-boot/file` (`FileService`).
  - Protect dynamic `MastraController` by default with `@GuardAuthorize("manage", Mastra)` and add `@MastraAuthorize` (class-level discovery authorization for Mastra tools, agents, and workflows) in `@nest-boot/mastra`.
- 06d04d6: Re-export DatabaseModule from synchronous and asynchronous database feature registrations. The recommended ESLint rule `nest-boot/database-no-redundant-module-import` uses this contract to remove redundant imports directly from module metadata.
  
  The app preset also reports database module re-exports from domain modules.
  
  Tests that replace the entire DatabaseModule through Nest’s overrideModule must switch to overriding the ORM provider when importing database features.
- a8cb4be: Add `ValidatorModule` (`ValidatorModule.forRoot` / `ValidatorModule.forRootAsync` with `ValidatorModuleOptions`) to `@nest-boot/validator` to register the global Zod validation pipe via `APP_PIPE`, automatically import `ValidatorModule` in `AuthModule`, `FileModule`, and `CustomFieldModule`, and internalize `ZodValidationPipe`, `ZodValidationPipeOptions`, and `ZOD_VALIDATION_PIPE_OPTIONS`.
- Updated dependencies [3f52d8a]
- Updated dependencies [043a007]
- Updated dependencies [ccbf924]
- Updated dependencies [423d19b]
- Updated dependencies [70c4c74]
- Updated dependencies [ce0a4d3]
- Updated dependencies [5c2a6bf]
- Updated dependencies [2d63e72]
- Updated dependencies [e025a3e]
- Updated dependencies [e65ce7c]
- Updated dependencies [2c12672]
- Updated dependencies [6225e57]
- Updated dependencies [dedddc3]
- Updated dependencies [d9520e8]
- Updated dependencies [06d04d6]
- Updated dependencies [7bee151]
- Updated dependencies [27edd19]
- Updated dependencies [97fad07]
- Updated dependencies [4c9ae88]
- Updated dependencies [53075d1]
- Updated dependencies [0b617f2]
- Updated dependencies [361f26f]
- Updated dependencies [d902914]
- Updated dependencies [ec31b0c]
- Updated dependencies [043a007]
- Updated dependencies [79d781a]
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
  - @nest-boot/graphql@8.1.0
  - @nest-boot/auth@8.7.0
  - @nest-boot/database@8.5.0
  - @nest-boot/queue@8.4.0
  - @nest-boot/graphql-connection@8.3.0
  - @nest-boot/jwt@8.1.0
  - @nest-boot/common@8.1.0
  - @nest-boot/request-context@8.1.0
  - @nest-boot/schedule@8.2.0
  - @nest-boot/validator@8.1.0
  - @nest-boot/config@8.1.0
