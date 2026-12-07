# @nest-boot/file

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
