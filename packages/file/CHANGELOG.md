# @nest-boot/file

## 8.11.0

### Minor Changes

- f215d84: Add FileService.uploadTemporaryFile and FileService.signTemporaryFileUrl for temporary server uploads and signed downloads through the existing file redirect without creating a File record.

## 8.10.1

### Patch Changes

- d605fd7: This v8 release changes the job format and processor API. Rename `dataSchema` to `payloadSchema` on each job and submit with `add(payload, opts)` or `addBulk([{ payload, opts }])`. BullMQ stores `{ payload, headers }` in `job.data` for single, bulk and scheduled jobs. Drain old jobs and refresh scheduler templates before running the new workers.
  
  Replace `JobExecution<typeof MyJob>` in processors with `JobContext<typeof MyJob>`. The processor receives a single context instance with parsed Zod output in `job.payload`, submission metadata in `job.headers`, retry counts in `job.attemptsMade` and `job.maxAttempts`, cancellation in `job.signal` and progress reporting through `job.updateProgress()`. Use the queue for native management operations. Producer results and Redis retain the original input.
  
  During processing, `JOB_REF` and `JobContext` resolve to the same instance. Before parsing, `JOB_REF` provides only the job ID, name and queue name.
  
  Queue now provides `job.schedule(id, options, payload)` and `queue.getJobSchedulerIds()`. Schedule and Job History use these APIs for recurring jobs. Their existing decorators and cleanup intervals stay unchanged.
- Updated dependencies [d605fd7]
- Updated dependencies [d605fd7]
- Updated dependencies [d605fd7]
  - @nest-boot/auth@8.20.0
  - @nest-boot/queue@8.10.0
  - @nest-boot/schedule@8.4.1

## 8.10.0

### Minor Changes

- 86c1e70: Export `createAuthDatabaseSession` for workspace-scoped background jobs and `WorkspaceFileBulkArgs` for application-defined file mutations.

### Patch Changes

- Updated dependencies [86c1e70]
- Updated dependencies [86c1e70]
- Updated dependencies [86c1e70]
- Updated dependencies [86c1e70]
  - @nest-boot/graphql@8.7.0
  - @nest-boot/graphql-connection@8.9.0
  - @nest-boot/queue@8.9.0
  - @nest-boot/auth@8.19.0

## 8.9.0

### Minor Changes

- a3e2638: Enable the recommended `nest-boot/enum-member-naming` rule and align TypeScript enum values with their uppercase member names. GraphQL schema names, Nest parameter positions and BullMQ state tokens stay unchanged.
  
  Breaking change for `WorkspaceInvitationStatus`, `CustomFieldType` and `FileStatus` consumers. Update raw filters and payloads and migrate stored values, defaults, check constraints, partial indexes and row-level security policies to uppercase before deploying. Review generated migrations for missing case-only changes.

### Patch Changes

- Updated dependencies [a3e2638]
- Updated dependencies [07b8628]
  - @nest-boot/graphql@8.6.1
  - @nest-boot/auth@8.18.0

## 8.8.0

### Minor Changes

- fc0c1a1: - `@nest-boot/file`: Automatically start an isolated loopback `fauxqs` S3 server when `ConfigService.isTesting` (`NODE_ENV=testing`) is active and no S3 endpoint is configured.
  - `@nest-boot/eslint`: Keep letters and digits attached within the same word when deriving expected kebab-case filenames (for example `S3` -> `s3` and `Ipv6` -> `ipv6`).

## 8.7.0

### Minor Changes

- e21c0e9: Rename GraphQL mutations and their dedicated input and result types to put the resource first. For example, use `workspaceCreate`, `WorkspaceCreateInput` and `WorkspaceCreatePayload`. This is a breaking change. Update operation documents, response keys and TypeScript imports, then regenerate client types. No aliases are provided.

### Patch Changes

- 41a8ce8: Replace injected `ConnectionManager` queries with static `find`, `count`, `findByParent` and `countByParent` methods on generated connections. Page and count queries share the active transaction or request manager. Batch by the combined predicate and reuse parsed searches within a batch. Compatible aliases share the largest requested page per parent. QueryBuilder subqueries run separately. Nested pages and counts require the parent's one-to-many or many-to-many collection name and apply its declarative `where` alongside service and client filters. All Connection reads disable MikroORM filters (`filters: false`). Move default and collection filter conditions to explicit `where` clauses or RLS. File and custom field lists now explicitly select ready files and active definitions. Compatible queries use lateral joins with independent limits per parent, including single-table inheritance subtypes. Noncanonical bigint parent IDs use individual queries. Move calls into domain services.
  
  Allow history sources to declare a collection of their own snapshots without recursive type errors.
  
  Connection predicates and file list filters use MikroORM `ObjectQuery<Entity>`. Replace bare IDs and top-level arrays with `{ id }` and `{ id: { $in: ids } }`.
  
  Page options are limited to `where`, `refresh`, `disableIdentityMap` and `lockMode`. Counts accept only `where` and no longer run per-record checks. Express row visibility in `where` or RLS. Replace `populate` with DataLoader in field resolvers or batch-load page nodes in the service before authorization. Extra options are ignored at runtime.
  
  Connection pages and counts disable automatic population. Sort only by persisted, non-lazy scalar fields of the connection entity. Remove `sortable: true` from relation paths, lazy fields, formulas and transient properties. Match each sortable field’s `type` to its target property. Use `OrderFieldKey<typeof definition>` to get the public enum keys inferred from a builder chain. Filter-only aliases no longer affect cursor decoding. Use the generated connection args DTO in services to retain the registered sort keys. Schema startup validates the final MikroORM mappings, including PostgreSQL date columns. Cross-table filtering remains supported.
  
  Use `type: "datetime"` for timestamps. For PostgreSQL calendar dates, keep `type: "date"` and remove `calendarDate: true`. Calendar dates stay as YYYY-MM-DD strings in both `query` and `filter`. Connection resolves local timestamps and date ranges for both inputs using `X-Timezone-Offset`. Search now uses the same exclusive next-midnight boundary as structured filters, including the final microsecond of each day. Temporal callbacks receive resolved comparisons, including separate `$gte` and `$lt` bounds for a timestamp day and MikroORM SQL fragments for relative values. Overlapping conditions are preserved with `$and`. Reject unsupported dates and intervals before SQL execution. Startup rejects explicitly sub-millisecond precision for sortable `Date` fields. Both inputs now accept relative comparisons on scalar dates and timestamps. PostgreSQL evaluates offsets against transaction start in the caller’s fixed offset. Relative timestamps retain the time of day without rounding. Explicit timestamp offsets take precedence. Preserve MikroORM raw expressions returned by filter callbacks during date normalization and include them in filter cost estimates.
  
  Replace Connection `exclude` with `lazy: true` on fields that should be omitted by default. Account credentials, session tokens and API key hashes are now lazy and hidden. Internal authentication reads explicitly load the required fields.
  
  Batch compatible `User.sessions` pages across users and check expiration at the start of each SQL statement.
  
  Import `GraphQLConnectionModule` directly in feature modules to register shared enums. Remove calls to `GraphQLConnectionModule.forRoot()` and `GraphQLConnectionModule.forRootAsync()`.
  
  Enable `nest-boot/database-no-filters` in the recommended TypeScript preset outside tests. The rule allows `filters: false`. API key management reads, updates and revocations disable MikroORM filters. Use explicit `where` conditions for business rules and RLS for isolation.
- b203c96: Remove the default `activeFile` and `activeDefinition` filters. Direct file queries must specify the owner and `status: FileStatus.READY` for library results. Query active custom field definitions with `deletedAt: null`. Scoped services apply these conditions.
  
  Disable MikroORM filters for built-in repository `load`, `loadBy` and their `OrFail` variants. Database row policies still apply. Use explicit `where` conditions for business restrictions.
- Updated dependencies [f06e0bf]
- Updated dependencies [41a8ce8]
- Updated dependencies [b203c96]
- Updated dependencies [b5fd542]
- Updated dependencies [ccc73f2]
- Updated dependencies [e21c0e9]
- Updated dependencies [6673d33]
- Updated dependencies [86ec863]
  - @nest-boot/auth@8.17.0
  - @nest-boot/graphql-connection@8.8.0
  - @nest-boot/database@8.13.0

## 8.6.1

### Patch Changes

- e82240c: Merge job events and start file imports with one database statement each. Prevent stale queue failures from overwriting newer file imports and centralize conditional invitation updates and adapter deletes.
- cb183d8: Keep the `primaryKey` option only on Auth. Auth and session-backed policies support only `uuid` and `bigint` IDs. Replace `DatabaseModule.forFeature` key strategies with MikroORM `@PrimaryKey` mappings on application entities. `DatabaseModule` infers session defaults and SQL casts from mapped columns, treating `bigserial` and `int8` as `bigint`. Set `autoincrement: false` for application-generated bigint IDs. Remove root registrations for CustomField and CustomView and omit `primaryKey` from JobHistory and Jwt options. These modules use UUIDv7 IDs. Migrate affected keys and their references before upgrading.
  
  Rename the `@nest-boot/database` export `primaryKeySql` to `withPrimaryKeyType`. Update imports and calls in RLS policies and triggers.
- e82240c: Extend `database-repository-definition` to replace inherited `this.getEntityManager()` calls with `this.em` inside repositories and report external `repository.getEntityManager()` calls. Inject `EntityManager` directly in services that need it, including `JobHistoryService`.
- Updated dependencies [e82240c]
- Updated dependencies [cb183d8]
- Updated dependencies [e82240c]
- Updated dependencies [e82240c]
- Updated dependencies [e82240c]
  - @nest-boot/auth@8.16.0
  - @nest-boot/database@8.12.0
  - @nest-boot/jwt@8.5.0

## 8.6.0

### Minor Changes

- b7a34da: Remove `primaryKey` configuration from `FileModuleOptions` and the unused `FileService.createDraft` helper. Managed `File`, `UserFile` and `WorkspaceFile` records always use UUIDv7 primary keys, permanent storage keys under `files/YYYY/MM/DD/` require lowercase UUIDv4 or UUIDv7 filenames without `id-` base64url encoding, and file resolvers and services validate UUID file IDs up front. Auth owners and domain attachment entities continue to support independent `primaryKey` configurations.
  
  Before upgrading an installation that configured `FileModule` `primaryKey`, drain the `file` import queue, migrate `file.id` and referencing `file_id` columns back to `uuid`, and rename any `id-` permanent storage objects and saved download paths to their lowercase UUID keys.

## 8.5.1

### Patch Changes

- eeb4610: Document static enums with `describeEnumType` in the enum file and pass the enum directly to `GraphQLModule.forFeature({ enums: [IssueState] })`. The recommended ESLint rule `nest-boot/graphql-require-describe-enum-type` checks this pattern in TypeScript source.
  
  Static configuration objects are no longer accepted. Replace the removed Auth and GraphQL Connection configuration exports with `WorkspaceInvitationStatus`, `WorkspaceMemberStatus`, `WorkspaceMemberType`, `CountPrecision` and `OrderDirection`.
  
  Create dynamic enums with `createDynamicEnumType({ name, description, directives })` and share the result across fields and features. Pass only `{ type, values }` to `forFeature`. Plain object references and per-feature enum metadata are no longer accepted. Replace Auth configuration exports such as `userRoleEnum` with the corresponding reference, such as `UserRole`.
- Updated dependencies [081aa9c]
- Updated dependencies [eeb4610]
  - @nest-boot/graphql@8.6.0
  - @nest-boot/auth@8.14.0
  - @nest-boot/graphql-connection@8.7.0

## 8.5.0

### Minor Changes

- 2b41762: Configure `primaryKey: { type, generate }` per database feature or independently in Auth, Custom Field, Custom View, File, Job History and JWT. UUIDv7 remains the default. Application-generated UUID, bigint and text keys pass through as strings without ID format checks or case conversion. IDs are generated exclusively by MikroORM `onCreate`. Use `repository.create(data)` for immediate IDs or pass `{ persist: false }` for drafts. Direct construction leaves the ID unset until flush. Native inserts must supply an ID. Built-in relations, policies and triggers follow the configured storage type. The key strategy preserves mapped column names and serialization settings. Custom fields read only stored JSON properties, including IDs such as `constructor`. Existing data and references require an explicit migration when changing key types.
- 89504ef: Define file fields and resolvers on each GraphQL type that owns attachments. The `HasWorkspaceFileReferences` and `HasUserFileReferences` interfaces have been removed. Use `WorkspaceFileConnectionArgs` and `UserFileConnectionArgs` for both library and linked file queries. They replace `ReferencedWorkspaceFileConnectionArgs` and `ReferencedUserFileConnectionArgs`.
  
  File connections support full-text search on filenames. For example, `query: "release used:false"` finds unused files named `Project Release notes.txt`. Generate a migration for the new `searchable_text` column and GIN index. Applications keeping existing file rows must populate the column for those filenames using `toSearchableText(file.filename)` from `@nest-boot/database`.
  
  Select `used` in place of `isUsed`. To find unused files, replace the standalone `used` argument with `filter: { used: false }` or `query: "used:false"`. GraphQL batches usage checks and charges one point per selected file. The `FileUsage` virtual entity has been removed. Call `WorkspaceFileService.isWorkspaceFileUsed(file)` or `UserFileService.isUserFileUsed(file)` in application code. For direct MikroORM queries, populate the lazy `used` property.
  
  Import `File` in place of the removed `FileObject` alias. Sign downloads through `signUserFileUrl` or `signWorkspaceFileUrl` on the scoped service. Direct calls to `FileService.signScopedFileUrl` require the expected file class as the second argument.
  
  Temporary upload keys under `tmp/` require UUIDv7 filenames. Permanent files continue to support configurable primary keys.
- 05ac25b: `File` exposes a read-only `kind` discriminator for ORM queries and serialized records. GraphQL clients can use `__typename` to identify the concrete file type.
  
  The file package no longer exports `FileConnection` or `FileConnectionArgs`. Use `UserFileConnection` and `UserFileConnectionArgs` for personal files or `WorkspaceFileConnection` and `WorkspaceFileConnectionArgs` for workspace files. Use the `File` root entity for ORM queries across enabled subtypes.
  
  File list services now accept MikroORM `FilterQuery<UserFile>` and `FilterQuery<WorkspaceFile>`. Replace imports of `ScopedFileWhere` with `FilterQuery` from `@mikro-orm/core`. Use fields mapped by the selected subtype. File reads, writes and draft creation use the corresponding subtype repository.
- a45635f: Replace the shared `FileReference` entity, `FileReferenceRepository` and `replaceFileReferences` with business attachment entities. Extend `mixinWorkspaceFile(BaseEntity)` or `mixinUserFile(BaseEntity)`, declare the scoped relationship and unique constraints, and register each table through `FileModule.forFeature`. Define attachment resolvers and synchronization in the domain. Detaching the last link keeps the file in the library.
  
  For standalone MikroORM, use `createFileMapping` with its discovery callback.
  
  `mixinPosition` preserves static properties of its base. The entity inheritance lint rule supports virtual entities declared with an expression.

### Patch Changes

- 9666faf: Batch database reads when signing download URLs for user and workspace files. Each link uses persisted metadata and checks read access without overwriting unsaved edits.
- Updated dependencies [f292f1e]
- Updated dependencies [2b41762]
- Updated dependencies [7e4463c]
- Updated dependencies [a45635f]
- Updated dependencies [2b41762]
- Updated dependencies [06a7f8e]
- Updated dependencies [f81f802]
- Updated dependencies [ece8127]
- Updated dependencies [a45635f]
  - @nest-boot/auth@8.13.0
  - @nest-boot/database@8.10.0
  - @nest-boot/jwt@8.4.0
  - @nest-boot/graphql-connection@8.6.0

## 8.4.0

### Minor Changes

- 341e185: Align minimum peer versions across Nest Boot packages. Where declared, the new minimums are MikroORM 7.2.13 (core, decorators and SQL), Express 5.3.0, GraphQL.js 17.1.0, ioredis 5.3.2 and Zod 4.2.0. The NestJS adapter for MikroORM keeps its own version range.

### Patch Changes

- ab4628f: Align datetime columns with JavaScript `Date` precision so cursor pagination preserves timestamp boundaries. The recommended `nest-boot/database-entity-property-datetime-precision` rule adds missing `length: 3` and reports higher precision without changing it.
  
  Generate and review a migration for existing tables. Reducing timestamp precision rounds sub-millisecond values and can introduce ties.
- e8b7ab7: Serve queries, mutations and subscriptions with GraphQL Yoga on the same Express endpoint. Yoga's SSE stream limits read-ahead when a client stalls. Remove Apollo Server, its Express adapter and server-side `graphql-sse`. Browser clients can continue using `graphql-sse` in distinct connection mode.
  
  Replace Apollo plugin callbacks with Yoga hooks in `plugins` or singleton `@Plugin()` providers. Use `onExecute` for queries and mutations and `onSubscribe` for subscriptions. The rate limiter passes the GraphQL context directly to `getId({ req })`. Each accepted event has its own reservation and settlement. The logger hashes the document once per operation.
  
  Use Yoga's built-in GraphiQL editor with GET for SSE subscriptions. The editor targets the current page by default. Replace `graphiql.url` with `graphiql.endpoint` and migrate the former `headers` object to `defaultHeaders: JSON.stringify(headers)` for editable defaults or `additionalHeaders: headers` for fixed headers.
  
  Let Yoga parse requests, create the context after validation, negotiate response formats and set HTTP statuses. Clients using `application/json` should check `errors` on HTTP 200. A mutation may already have executed when the server returns HTTP 406. SSE clients should handle non-2xx responses during setup. Yoga's default CORS policy allows credentials from any origin. For cookie-based authentication, restrict origins and enforce CSRF protection before requests reach Yoga.
  
  Preserve field paths and source locations when Yoga masks unexpected failures. Nest HTTP exceptions use the status name from `getStatus()` as the GraphQL code. Move custom domain codes to `GraphQLError.extensions.code` in resolvers or exception filters. Yoga no longer receives a status inferred from a GraphQL error code. Set `extensions.http.status` for an explicit override. Nest HTTP exceptions still supply their status before execution.
  
  Replace `GraphQLUnauthenticatedError` and `GraphQLForbiddenError` with Nest's `UnauthorizedException` and `ForbiddenException`. Clients should expect `UNAUTHORIZED` in place of `UNAUTHENTICATED`.
  
  Replace `GraphQLBadUserInputError` and `GraphQLTooManyRequestsError` with `GraphQLError` from `graphql`. Set `extensions.code` to `BAD_USER_INPUT` for invalid field input. For a rate-limit rejection, set `extensions.code` to `TOO_MANY_REQUESTS` and `extensions.http.status` to `429`.
- dd003ce: Use Nest Boot’s code-first schema builder with GraphQL Yoga and GraphQL.js 17 on Express 5. Install `graphql@^17.1.0` and Express 5. Field transforms now read `info.variableValues.coerced`. Configure the endpoint and plugins with `GraphQLModuleOptions` in `GraphQLModule.forRoot()` or `forRootAsync()`. Supply explicit return type functions for queries, mutations, and subscriptions. Each build applies schema transforms once for both Yoga and the optional SDL output. Applications can drop `@nestjs/graphql` and `@nestjs/apollo`. Register enum definitions and extra schema roots with `GraphQLModule.forFeature({ enums, types })`. Remove `include`, `autoTransformHttpErrors` and `preserveHttpStatusForExecutionErrors` from GraphQL module options. Invalid variables return HTTP 400. Nest HTTP exceptions are mapped automatically. GraphQL Yoga now honors an explicit `extensions.http.status` on resolver errors. Other resolver errors continue to use HTTP 200. Use Yoga result hooks to customize responses. Discovery covers all modules in the current Nest application, including Yoga plugins. Review module imports and registered providers to control resolver exposure. Schema builds leave caller-provided scalar mappings unchanged. Auth registers only the catalogs needed by enabled features. Defaults preserve the identity of object-valued enum members. The executable schema now maps unhandled resolver errors. Remove imports and registrations of the deleted `GraphQLExceptionFilter`. Root operations keep application filters. For nested `@ResolveField()` handlers, opt into `"guards"`, `"interceptors"` and `"filters"` with `fieldResolverEnhancers` (default `[]`). The filter setting applies to request-scoped provider failures too. Singleton fields without enhancers or parameter decorators skip Nest context creation.
  
  Subscriptions automatically use server-sent events on the GraphQL endpoint. Request-scoped and transient resolvers share one instance per subscription across the handler, filter and resolve callbacks. Cancellation stops pending field resolution across asynchronous argument preparation and charges. Each operation or event uses a single rate-limit identity for all charges and refunds. Subscriptions returning a single object inherit its default cost unless the field overrides it. Remove the `subscriptions` option and replace WebSocket clients with `graphql-sse` in its default distinct connection mode. With `GraphQLRateLimitModule` enabled, each subscription event reports its own charge and remaining balance in `extensions.cost`. Queries, mutations and subscription events refund unused points on success and retain successful debits on execution errors. Nest Boot validates up to 10,000 recursive selections per operation by default. Override `maxRecursiveSelections` in GraphQL module options. The rate limiter retains a separate cap on field analysis. Call function-valued object fields with their original receiver, arguments, context and resolve info. Calculate operation costs directly from GraphQL execution selections. Merge overlapping fields by response key and reserve the largest complete selection across concrete interface and union implementations. Prepare selected arguments asynchronously after the initial cost check. Reserve once per operation or accepted event. Give each resolver its own copy of mutable prepared inputs and use the original snapshot for pricing. Wait for earlier Yoga `onExecute` hooks to accept a query or mutation before reserving points. Preparation failures stop the operation before any writes. Field transforms receive `fieldNodes` and `variableValues` in their info argument. Remove the internal `setFieldCostReservationHandler` and `PREPARED_ARGS_EXTENSION` exports. Move field middleware logic to `@ResolveField()` handlers. Remove `@UseFieldMiddleware()`, field `middleware` options and `buildSchemaOptions.fieldMiddleware`. The `debug`, `graphiql` and `introspection` options each default to `!configService.isProduction`. Setting `DEBUG` no longer changes error visibility, editor access or schema introspection. Each explicit option overrides only its own default. Duplicate enum registrations must use the same object identities for member values. Errors in `resolve` affect one event. A failed event source sends a final GraphQL error and completes the stream.
  
  Honor application field resolvers and Yoga plugin responses consistently with and without subscriptions. Map getter and context failures through the same GraphQL error handling. Cap each operation or subscription event at its reservation. Refund unused points on success and log underestimated costs without charging extra. Report the points charged in `actualQueryCost`. If pricing or a refund fails during settlement, keep the reservation and preserve the result and subscription. Isolate mutable field arguments and run the limiter after application plugins. Isolate prepared arguments by concrete field and the full ordered selection so aliases that share fragments are priced and resolved consistently. Hide internal pricing and serialization errors when debug mode is disabled.
  
  Custom GraphQL rate limit drivers must replace `update(input)` with `adjust(input)` and add `input.points` to the available balance. The sign convention is reversed. Negative values reserve points and positive values refund them. The built-in memory and Redis drivers require no configuration changes.
- 52254dd: Fix repeated schema changes when no file reference owners are registered. Standalone files remain supported and the database still rejects all references. If an existing database uses `CHECK (false)` for `file_reference_owner_type_check`, explicitly drop that constraint before adding its replacement in the same migration.
- Updated dependencies [341e185]
- Updated dependencies [dd003ce]
- Updated dependencies [efdfd52]
- Updated dependencies [943501e]
- Updated dependencies [ab4628f]
- Updated dependencies [62f5fd1]
- Updated dependencies [e8b7ab7]
- Updated dependencies [250a3c1]
- Updated dependencies [e8b7ab7]
- Updated dependencies [e8b7ab7]
- Updated dependencies [e8b7ab7]
- Updated dependencies [e8b7ab7]
- Updated dependencies [dd003ce]
- Updated dependencies [dd003ce]
- Updated dependencies [d06d67c]
- Updated dependencies [250a3c1]
- Updated dependencies [e8b7ab7]
- Updated dependencies [d06d67c]
- Updated dependencies [dd003ce]
- Updated dependencies [e8b7ab7]
- Updated dependencies [341e185]
- Updated dependencies [a5766eb]
- Updated dependencies [6d5162f]
- Updated dependencies [250a3c1]
  - @nest-boot/auth@8.12.0
  - @nest-boot/database@8.9.0
  - @nest-boot/graphql@8.5.0
  - @nest-boot/graphql-connection@8.5.0
  - @nest-boot/queue@8.7.0
  - @nest-boot/schedule@8.4.0
  - @nest-boot/validator@8.3.0
  - @nest-boot/config@8.4.0
  - @nest-boot/jwt@8.3.1
  - @nest-boot/request-context@8.5.0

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
