# @nest-boot/job-history

## 8.10.0

### Minor Changes

- 20a7211: Allow `@RunAsSubmitter()` jobs to run as users and administrators without a workspace and as system accounts. Capture verified identity and credential IDs, recheck grants on every attempt, and match immediate job receipts to the submitting identity. Export bulk selection arguments for users, workspace invitations and personal API keys, with scoped counts for pending invitations and personal keys.

### Patch Changes

- Updated dependencies [20a7211]
  - @nest-boot/auth@8.22.0

## 8.9.0

### Minor Changes

- d8ff19c: Use `Record<string, string>` for job headers. Queue transports string metadata. Auth selects `auth-` headers and restores the submitter on every attempt. Job History matches the same IDs independently of locale and other metadata.
  
  Upgrade these packages together. Drain pending jobs and history events before upgrading. Migrate stored `headers.auth` fields and rebuild the history indexes using the Project Manager migrations as a reference. Custom authorization providers must capture flat string headers and implement `select(headers)` to identify their fields.

### Patch Changes

- Updated dependencies [d8ff19c]
  - @nest-boot/queue@8.11.0
  - @nest-boot/auth@8.21.0

## 8.8.0

### Minor Changes

- d605fd7: Capture language, timezone and any submitter credentials by ID at submission time, once per batch. Apply `@RunAsSubmitter()` from `@nest-boot/auth/queue` to a `BaseJob` subclass to revalidate the workspace member and original credential and rebuild the current ability and database session on every attempt.
  
  Custom `JobAuthorization` providers can prepare the initial database session before the worker creates its entity manager. Queue converts `UnauthorizedException` to a non-retryable failure only during identity restoration.
  
  Job History replaces the `data` column with two nullable JSONB columns, `payload` and `headers`. Ownership queries and indexes use `headers.auth`. Immediate registration checks the job retained in Redis so a deduplicated submission cannot claim another submitter's history. After Redis removes a job, registration requires an existing matching history record.
  
  Drain pending jobs and history events, upgrade producers and workers together, and apply the new JSONB indexes. Archive old records before the upgrade. Project Manager uses a fresh database baseline. Existing installations need their own migration to replace `data`. Retained rows missing both nested IDs can appear in administrator system history.
- d605fd7: Pass a producer result to `JobService.getJob(job)` to read visible history immediately. If the snapshot is missing, the service verifies the job retained by BullMQ before saving it. History ID lookups remain database-only. Use `getJobOrThrow` with either input when a missing or inaccessible record should raise `NotFoundException`.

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

## 8.7.0

### Minor Changes

- 1ce938c: Use `job(id: ID!)` for a background job visible to the current user, authorized workspace or administrator session. This replaces `userJob`, `workspaceJob` and `systemJob`. In TypeScript, use `JobService.getJob` for all three lookups.
  
  Migrate `userJobs` to `currentUser.jobs`, `workspaceJobs` to `currentWorkspace.jobs`, and `systemJobs` to the system-only root `jobs`. The former root fields have been removed. Regenerate clients and update response paths before upgrading. No database migration is required.

### Patch Changes

- Updated dependencies [86c1e70]
- Updated dependencies [86c1e70]
- Updated dependencies [86c1e70]
- Updated dependencies [86c1e70]
  - @nest-boot/graphql@8.7.0
  - @nest-boot/graphql-connection@8.9.0
  - @nest-boot/queue@8.9.0
  - @nest-boot/auth@8.19.0

## 8.6.2

### Patch Changes

- a3e2638: Enable the recommended `nest-boot/enum-member-naming` rule and align TypeScript enum values with their uppercase member names. GraphQL schema names, Nest parameter positions and BullMQ state tokens stay unchanged.
  
  Breaking change for `WorkspaceInvitationStatus`, `CustomFieldType` and `FileStatus` consumers. Update raw filters and payloads and migrate stored values, defaults, check constraints, partial indexes and row-level security policies to uppercase before deploying. Review generated migrations for missing case-only changes.
- Updated dependencies [a3e2638]
- Updated dependencies [07b8628]
  - @nest-boot/graphql@8.6.1
  - @nest-boot/auth@8.18.0

## 8.6.1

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

## 8.6.0

### Minor Changes

- cb183d8: Keep the `primaryKey` option only on Auth. Auth and session-backed policies support only `uuid` and `bigint` IDs. Replace `DatabaseModule.forFeature` key strategies with MikroORM `@PrimaryKey` mappings on application entities. `DatabaseModule` infers session defaults and SQL casts from mapped columns, treating `bigserial` and `int8` as `bigint`. Set `autoincrement: false` for application-generated bigint IDs. Remove root registrations for CustomField and CustomView and omit `primaryKey` from JobHistory and Jwt options. These modules use UUIDv7 IDs. Migrate affected keys and their references before upgrading.
  
  Rename the `@nest-boot/database` export `primaryKeySql` to `withPrimaryKeyType`. Update imports and calls in RLS policies and triggers.

### Patch Changes

- e82240c: Merge job events and start file imports with one database statement each. Prevent stale queue failures from overwriting newer file imports and centralize conditional invitation updates and adapter deletes.
- e82240c: Extend `database-repository-definition` to replace inherited `this.getEntityManager()` calls with `this.em` inside repositories and report external `repository.getEntityManager()` calls. Inject `EntityManager` directly in services that need it, including `JobHistoryService`.
- Updated dependencies [e82240c]
- Updated dependencies [cb183d8]
- Updated dependencies [e82240c]
- Updated dependencies [e82240c]
- Updated dependencies [e82240c]
  - @nest-boot/auth@8.16.0
  - @nest-boot/database@8.12.0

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

### Patch Changes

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
  - @nest-boot/graphql-connection@8.6.0

## 8.4.0

### Minor Changes

- 341e185: Align minimum peer versions across Nest Boot packages. Where declared, the new minimums are MikroORM 7.2.13 (core, decorators and SQL), Express 5.3.0, GraphQL.js 17.1.0, ioredis 5.3.2 and Zod 4.2.0. The NestJS adapter for MikroORM keeps its own version range.

### Patch Changes

- ab4628f: Align datetime columns with JavaScript `Date` precision so cursor pagination preserves timestamp boundaries. The recommended `nest-boot/database-entity-property-datetime-precision` rule adds missing `length: 3` and reports higher precision without changing it.
  
  Generate and review a migration for existing tables. Reducing timestamp precision rounds sub-millisecond values and can introduce ties.
- dd003ce: Use Nest Boot’s code-first schema builder with GraphQL Yoga and GraphQL.js 17 on Express 5. Install `graphql@^17.1.0` and Express 5. Field transforms now read `info.variableValues.coerced`. Configure the endpoint and plugins with `GraphQLModuleOptions` in `GraphQLModule.forRoot()` or `forRootAsync()`. Supply explicit return type functions for queries, mutations, and subscriptions. Each build applies schema transforms once for both Yoga and the optional SDL output. Applications can drop `@nestjs/graphql` and `@nestjs/apollo`. Register enum definitions and extra schema roots with `GraphQLModule.forFeature({ enums, types })`. Remove `include`, `autoTransformHttpErrors` and `preserveHttpStatusForExecutionErrors` from GraphQL module options. Invalid variables return HTTP 400. Nest HTTP exceptions are mapped automatically. GraphQL Yoga now honors an explicit `extensions.http.status` on resolver errors. Other resolver errors continue to use HTTP 200. Use Yoga result hooks to customize responses. Discovery covers all modules in the current Nest application, including Yoga plugins. Review module imports and registered providers to control resolver exposure. Schema builds leave caller-provided scalar mappings unchanged. Auth registers only the catalogs needed by enabled features. Defaults preserve the identity of object-valued enum members. The executable schema now maps unhandled resolver errors. Remove imports and registrations of the deleted `GraphQLExceptionFilter`. Root operations keep application filters. For nested `@ResolveField()` handlers, opt into `"guards"`, `"interceptors"` and `"filters"` with `fieldResolverEnhancers` (default `[]`). The filter setting applies to request-scoped provider failures too. Singleton fields without enhancers or parameter decorators skip Nest context creation.
  
  Subscriptions automatically use server-sent events on the GraphQL endpoint. Request-scoped and transient resolvers share one instance per subscription across the handler, filter and resolve callbacks. Cancellation stops pending field resolution across asynchronous argument preparation and charges. Each operation or event uses a single rate-limit identity for all charges and refunds. Subscriptions returning a single object inherit its default cost unless the field overrides it. Remove the `subscriptions` option and replace WebSocket clients with `graphql-sse` in its default distinct connection mode. With `GraphQLRateLimitModule` enabled, each subscription event reports its own charge and remaining balance in `extensions.cost`. Queries, mutations and subscription events refund unused points on success and retain successful debits on execution errors. Nest Boot validates up to 10,000 recursive selections per operation by default. Override `maxRecursiveSelections` in GraphQL module options. The rate limiter retains a separate cap on field analysis. Call function-valued object fields with their original receiver, arguments, context and resolve info. Calculate operation costs directly from GraphQL execution selections. Merge overlapping fields by response key and reserve the largest complete selection across concrete interface and union implementations. Prepare selected arguments asynchronously after the initial cost check. Reserve once per operation or accepted event. Give each resolver its own copy of mutable prepared inputs and use the original snapshot for pricing. Wait for earlier Yoga `onExecute` hooks to accept a query or mutation before reserving points. Preparation failures stop the operation before any writes. Field transforms receive `fieldNodes` and `variableValues` in their info argument. Remove the internal `setFieldCostReservationHandler` and `PREPARED_ARGS_EXTENSION` exports. Move field middleware logic to `@ResolveField()` handlers. Remove `@UseFieldMiddleware()`, field `middleware` options and `buildSchemaOptions.fieldMiddleware`. The `debug`, `graphiql` and `introspection` options each default to `!configService.isProduction`. Setting `DEBUG` no longer changes error visibility, editor access or schema introspection. Each explicit option overrides only its own default. Duplicate enum registrations must use the same object identities for member values. Errors in `resolve` affect one event. A failed event source sends a final GraphQL error and completes the stream.
  
  Honor application field resolvers and Yoga plugin responses consistently with and without subscriptions. Map getter and context failures through the same GraphQL error handling. Cap each operation or subscription event at its reservation. Refund unused points on success and log underestimated costs without charging extra. Report the points charged in `actualQueryCost`. If pricing or a refund fails during settlement, keep the reservation and preserve the result and subscription. Isolate mutable field arguments and run the limiter after application plugins. Isolate prepared arguments by concrete field and the full ordered selection so aliases that share fragments are priced and resolved consistently. Hide internal pricing and serialization errors when debug mode is disabled.
  
  Custom GraphQL rate limit drivers must replace `update(input)` with `adjust(input)` and add `input.points` to the available balance. The sign convention is reversed. Negative values reserve points and positive values refund them. The built-in memory and Redis drivers require no configuration changes.
- Updated dependencies [341e185]
- Updated dependencies [dd003ce]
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
- Updated dependencies [250a3c1]
  - @nest-boot/auth@8.12.0
  - @nest-boot/database@8.9.0
  - @nest-boot/graphql@8.5.0
  - @nest-boot/graphql-connection@8.5.0
  - @nest-boot/queue@8.7.0
  - @nest-boot/request-context@8.5.0

## 8.3.1

### Patch Changes

- b93e377: Register job visibility in a dedicated feature module so `JobHistoryModule.forFeature()` reuses the shared `JobHistoryModule` and its `JobService`.
- 265806a: Install BullMQ through `@nest-boot/queue`. Queue now exports `UnrecoverableError` and the `JobProgress`, `JobState` and `JobSchedulerTemplateOptions` types used by file, schedule and job history. Applications can remove their direct BullMQ dependency if they do not import it themselves.
- 0b0db82: Require an administrator session to read system job history.
- Updated dependencies [93c4e7d]
- Updated dependencies [93c4e7d]
- Updated dependencies [fe4bd3f]
- Updated dependencies [265806a]
- Updated dependencies [f7f07b1]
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
  - @nest-boot/database@8.7.0
  - @nest-boot/common@8.3.0
  - @nest-boot/queue@8.6.0

## 8.3.0

### Minor Changes

- facfa9d: Register HTTP endpoints with `createDynamicController(Base, decorators?, name?)` and Nest's `Controller` decorator. Controller decorators cannot replace the class. `MastraController` is now abstract. Register the HTTP endpoints through `MastraServerModule.forRoot()` or `forRootAsync()`.
  
  Use the `*ModuleExtrasOptions` types for synchronous registration options in Auth, File, Health Check, JWT, Mastra Server, Metrics, and Job History.
  
  Reuse the configured JWKS path in global prefix exclusions. `JwtService.jwksPath` has been removed.
  
  The `setExtras()` transform can access the options host as its third argument. File shares its download path through this host.
- 07b2bc2: Register job queries with `JobHistoryModule.forRoot()` or `forRootAsync()`. Set resolver decorators on the registration options. Feature modules can import `JobHistoryModule` for job services.
  
  Remove `withDynamicController` and `withDynamicResolver`. Use `createDynamicController` or `createDynamicResolver` when declaring controllers and providers.
- 52bb2f9: Declare typed jobs as Nest providers with `@Job(QueueClass)` and bind each processor to its job class. Queue providers expose management operations, and only jobs expose submission methods. The ESLint presets recognize queue and job providers when checking injected constructor parameter names. Queues share one Worker across job handlers. Set Worker options such as `concurrency` directly on `QueueOptions`. Producers and Workers use the same connection, prefix and repeat strategy. File imports, scheduled tasks and job history keep their existing Redis names.
  
  Rename `@nest-boot/queue-api` to `@nest-boot/job-history`. Register queryable job classes with `JobHistoryModule.forFeature([JobClass])`. Scoped queries match both the queue and job name. Synchronization still covers all registered business queues. History detaches its event listeners during shutdown and drains outstanding submissions before stopping its worker.

### Patch Changes

- af39c37: Use `createDynamicResolver(BaseResolver, decorators)` to apply class decorators during resolver registration. It returns the base resolver when the decorators array is empty and rejects class replacements.
- 780bd40: Use the task's database session for file imports and retention. Run job history synchronization and cleanup in an isolated system session.
- b047351: Add the `nest-boot/graphql-require-description` ESLint rule to `@nest-boot/eslint` and add comprehensive GraphQL SDL descriptions across framework object types, interfaces, input types, enums (including enum values), connections, fields, queries, mutations, and arguments.
- af39c37: Use module extras defaults when an application omits a structural option or explicitly passes `undefined`.
- bc9a1c9: Use repositories for service persistence and remove the legacy ESLint suppressions. Support repository bindings for optionally mapped entities and explicit database sessions. Export the auth repositories used by application services. Applications that construct services manually must supply their repository dependencies. Nest-managed callers can continue injecting services as before.
- a3395a4: Share entry persistence checks between the app and library presets. Library entry points now report direct ORM handles and concrete repository imports, including repositories re-exported by other packages. The public preset exports and existing structure rule IDs are unchanged. Move file lifecycle and job history persistence behind services.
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
  - @nest-boot/database@8.6.0
  - @nest-boot/queue@8.5.0
  - @nest-boot/request-context@8.2.0

## 8.2.0

### Minor Changes

- 5c2a6bf: Connection queries require exactly one of `first` or `last`, with a page size from 1 to 100. Use `after` with `first` or `before` with `last`. This also applies to Auth and job connections.
  
  Generated Connections provide a default complexity callback for queries and nested fields. The rate limiter reserves one point per requested edge and charges it per resolved edge, including for cursor-only selections. It also prices normalized filters. Invalid pagination reports `BAD_USER_INPUT` on the executed field.
  
  With Nest Boot's `GraphQLModule`, its `Query`, `Mutation`, `ResolveField`, and `Field` decorators use a return type's static `complexity` as a field default, including on Connection subclasses. Explicit field costs take precedence. Set field complexity explicitly for custom Connections that supply their own pagination cost.
  
  The `connectionComplexity` export has been removed from `@nest-boot/graphql-rate-limit`. Use the generated `Connection.complexity` or provide a field-level `complexity` callback for custom pagination.
  
  Complexity callbacks receive `resolved.result` during settlement. The Nest Boot GraphQL decorators and `defineComplexity` infer the result using the same rule as NestJS's `@Field` default value.
  
  The shared ESLint config enables `nest-boot/graphql-no-direct-nestjs-import`. Import public GraphQL APIs from `@nest-boot/graphql` to use the field decorators that register default complexity.
- 53075d1: Add container-isolated dynamic GraphQL resolver helpers (`createDynamicResolver` and `withDynamicResolver`) to `@nest-boot/graphql` and adopt them across GraphQL extension modules:
  
  - `@nest-boot/graphql`: Export `createDynamicResolver`, `withDynamicResolver`, `DynamicResolver`, `DynamicResolverOptions`, and `DynamicResolverFactoryOptions` to configure resolver class `decorators` dynamically per Nest container without mutating shared base classes, handle in-memory schema defaults in Nest `preview: true` mode, and raise minimum `@nestjs/common` / `@nestjs/core` (`^12.6.0`) and `@nestjs/graphql` / `@nestjs/apollo` (`^14.2.0`) peer dependencies across the updated packages.
  - `@nest-boot/file`: Configure the temporary upload resolver with `FileModule.forRoot({ graphql: { decorators } })` or `forRootAsync`.
  - `@nest-boot/queue-api`: Add `QueueApiModule.forRoot` / `forRootAsync` (preserving direct `QueueApiModule` imports) backed by `createDynamicResolver` with `decorators` options for `JobResolver`.
- 0b617f2: Adopt the database BaseEntity for Auth, signing keys and job records. Auth identifiers and their foreign keys now use UUIDs. Migrate existing data, referencing tables and persisted resource identifiers together. Integer-based custom scope policies must set their cast explicitly. Native inserts must supply an ID.
- a246b76: Unify Nest Boot modules around non-global singleton core modules, explicit per-module imports, and a new `@nest-boot/config` package:
  
  - Add `ConfigurableModuleBuilder` and `ConditionalModule` to `@nest-boot/common` so `XxxModule.forRoot(options)` / `XxxModule.forRootAsync(options)` configures options at most once per application, direct `XxxModule` imports share the same singleton `XxxCoreModule` providers, and `ConditionalModule.registerWhen()` conditionally mounts self-contained modules via Nest DI without deadlocking asynchronous configuration.
  - Remove `@Global()` across all `@nest-boot/*` modules. Framework modules now import their `@nest-boot/*` dependencies internally, `forFeature` / `forFeatureAsync` methods self-import their host module, and application feature modules explicitly import the modules whose providers they inject.
  - Add `@nest-boot/config` (`ConfigModule`, `ConfigService`, `registerAs`, and re-exported `@nestjs/config` utilities) with preset `.env` / `.testing.env` loading, variable expansion, caching, `forRoot` / `forRootAsync` overrides, and `forFeature` namespaced configuration factories.
  - Add `QueueModule.forRoot` / `QueueModule.forRootAsync` (`QueueModuleOptions`) to `@nest-boot/queue` and resolve `REDIS_URL`, `QUEUE_PREFIX`, and `SCHEDULE_QUEUE_PREFIX` through `ConfigService` in `@nest-boot/queue` and `@nest-boot/schedule`.
  - Unify `DatabaseModule.forRootAsync` top-level `driverHint` option to `driver` (matching `DatabaseModule.forRoot` and `@mikro-orm/nestjs`) and preserve it as the runtime driver fallback.
  - Move `zod` (`^4.0.0`) from `dependencies` to `peerDependencies` in `@nest-boot/graphql-connection`.
  - Update `@nest-boot/eslint` library and application structure rules to enforce `@nest-boot/common`'s `ConfigurableModuleBuilder` and allow root dynamic module definitions under `src/app/modules/*.module.ts`.
- 8f3375a: Move counts out of paginated connections. Connection types now return `edges` and `pageInfo`; `totalCount`, `totalCountRelation`, and the count-selection `info` option have been removed. Auth and Queue API connections follow the same contract.
  
  Define a separate count field with `Count`, the connection's generated `CountArgs`, and `ConnectionManager.count`. Reuse the list's scope and filter inputs. The result reports `EXACT` for up to 10,000 matches and `AT_LEAST` above that threshold. The generated filter provides an automatic complexity of 10 base points plus the same filter costs as a list. Auth exposes `Query.usersCount`, `Query.workspacesCount`, and `Workspace.membersCount` under the permissions of their respective lists.

### Patch Changes

- d9520e8: Unify `DatabaseModule.forFeature(options)` and `DatabaseModule.forFeatureAsync(options)` around object-based feature options (`{ entities?, discovery?, contextName? }`) via `DatabaseModuleFeatureOptions` and `DatabaseModuleFeatureAsyncOptions`, replacing `MikroOrmModuleFeatureOptions` and legacy entity-array arguments or factory return values. Feature registrations are scoped to the current Nest application through `DatabaseFeatureRegistry`, support hook-only registrations without `entities`, and execute `discovery.afterDiscovered` hooks before the root connection hook regardless of `autoLoadEntities`.
- 06d04d6: Re-export DatabaseModule from synchronous and asynchronous database feature registrations. The recommended ESLint rule `nest-boot/database-no-redundant-module-import` uses this contract to remove redundant imports directly from module metadata.
  
  The app preset also reports database module re-exports from domain modules.
  
  Tests that replace the entire DatabaseModule through Nest’s overrideModule must switch to overriding the ORM provider when importing database features.
- f47d828: Reorganize internal implementations and type declarations under their library role directories while preserving the package entry points.
- 6c8703e: Align library implementations with the shared ESLint preset while preserving package exports. Declare MikroORM reference options explicitly on auth entity relations.
- ddc2b95: Resolve runtime environment configuration via `@nest-boot/config` (`ConfigModule` and required `ConfigService` injection) and normalize pure module option defaults centrally in each package's `MODULE_OPTIONS_TOKEN` provider (keeping runtime ORM/SDK driver and store initialization in `MIKRO_ORM_MODULE_OPTIONS` and `Mastra` factories) so services only inject resolved `ModuleOptions`, and remove `API_KEY_PREFIX` (`@nest-boot/auth`) along with the legacy `getDatabaseConfig` (`@nest-boot/database`), `loadConfigFromEnv` (`@nest-boot/redis`), and `GRAPHQL_COMPLEXITY_MODULE_OPTIONS_TOKEN` (`@nest-boot/graphql-rate-limit`) public exports.
- Updated dependencies [3f52d8a]
- Updated dependencies [043a007]
- Updated dependencies [ccbf924]
- Updated dependencies [423d19b]
- Updated dependencies [70c4c74]
- Updated dependencies [ce0a4d3]
- Updated dependencies [5c2a6bf]
- Updated dependencies [2d63e72]
- Updated dependencies [e025a3e]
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
  - @nest-boot/common@8.1.0
  - @nest-boot/request-context@8.1.0

## 8.1.2

### Patch Changes

- 618e81f: Separate workspace selection from authentication. Rename the request decorators to AuthUser, AuthSession, AuthApiKey, AuthWorkspaceMember, AuthWorkspace and SelectedWorkspace, while preserving currentUser, currentSession and currentWorkspaceMember GraphQL names. Expose selection through selectedWorkspace and authenticated workspace scope through currentWorkspace. Rename authentication response user data to AuthUserData. Update example clients and preserve the 8.x release series.
  
  Header selection takes precedence over the workspace Cookie for all credential types. Selection does not require membership or grant permissions. WorkspaceApiKey requires explicit selection for private access, applies member grants only in its owning workspace, and can access other workspaces through explicit public-resource rules. Malformed selectors return 400; empty headers clear selection and unknown IDs do not fall back to the Cookie.
  
  Project authenticated user, active workspace member, authenticated workspace and selected target into app.auth.user.id, app.auth.workspace_member.id, app.auth.workspace.id and app.selected.workspace.id. System credentials use the existing authenticated role and derive workspace scope from effective account/key/configuration grants without a database system-account identifier. Keep request context preparation outside business transactions. Generate example policy migrations from the native ORM metadata.
  
  Retain captured API-key usage auditing when member credentials access public resources outside their owning workspace, without changing the business request's scope.
  
  Use entity classes as authenticated identity tokens and SELECTED_WORKSPACE for independent selection. Resolve cleanup managers from RequestContext while keeping explicit persistence entry-point managers and standard Nest service injection. Update queue-api token consumption.
- Updated dependencies [a6aa885]
- Updated dependencies [783c5cd]
- Updated dependencies [618e81f]
  - @nest-boot/auth@8.3.0
  - @nest-boot/database@8.3.0
  - @nest-boot/queue@8.3.0

## 8.1.1

### Patch Changes

- 5278540: Add built-in `nb database:*` commands for database creation, migrations, schema management, and seeders. Commands use the application's initialized ORM, return CLI exit codes, and close resources through CommandFactory. Schema create/update/drop print SQL unless `--run` is supplied.
  
  Enable module entity auto-loading by default and add `DatabaseModule.forFeatureAsync` for configuration-dependent entity registration before ORM initialization. Include migration and seeder extensions in framework defaults. The database package now requires `@nest-boot/command`.
  
  AuthModule automatically registers its existing entities with DatabaseModule, including asynchronous module options. Remove `withAuthDatabaseConfig` and use the application CLI module graph for database commands. Auth now requires the DatabaseModule integration. QueueApiModule automatically registers its Job history entity. Move custom standalone MikroORM configuration into DatabaseModule; the example removes its config file and switches migration/seeder scripts to `nb`.
- 58faaca: Make workspace features opt-in with `workspace: { enabled: true }`. Omission, an empty object, and `enabled: false` now load only base authentication. Workspace, member, invitation, service-account, and member API-key services and GraphQL APIs are available only when enabled. Disabled middleware ignores workspace selectors and does not query member credentials or memberships; its default user roles no longer grant workspace creation.
  
  AuthModule selects base or workspace entities from the resolved synchronous or asynchronous options. The exported `entities` array contains base authentication entities and `workspaceEntities` contains the optional models for direct ORM consumers. Remove the inverse `User.members` collection to prevent discovery of optional entities; use `WorkspaceMemberService` instead. Existing workspace users must explicitly enable `workspace: { enabled: true }`.
- Updated dependencies [5278540]
- Updated dependencies [49c8b4e]
- Updated dependencies [9c70019]
- Updated dependencies [58faaca]
- Updated dependencies [5732acb]
  - @nest-boot/database@8.2.0
  - @nest-boot/auth@8.2.0
  - @nest-boot/graphql-connection@8.2.0

## 8.1.0

### Minor Changes

- f21d5e5: Use Redis for queue state and processing without database migrations. QueueModule
  provides singleton queues, explicitly started Workers, native QueueEvents readers
  and health checks without database, GraphQL, auth or schedule dependencies.
  QueueManager discovers queues once, creates readers in producer-only applications
  as well as Workers, and exposes start(queueNames?) and stop(queueNames?) for
  consumer lifecycle management. Replace queue:run with queue:start; omitted filters
  start every registered consumer, selected names apply uniformly, and unknown names
  fail before starting Workers. Readers use BullMQ's default position without
  replaying retained events on startup.
  
  Move Job persistence, GraphQL queries and the standard JobQueue / JobProcessor
  into the optional @nest-boot/queue-api package. Import QueueApiModule alongside the
  application's global DatabaseModule, GraphQLModule and configured AuthModule.
  Import JobEntity, JobStatus, JobService and JobResolver from queue-api; the task
  type Job<Q, N> and its JobName / JobResult helpers remain in queue. AuthGuard
  protects queries, while JobService scopes records and counts using trusted auth
  identity without Job RLS. JobService injects EntityManager directly and provides
  scoped single-record and paginated reads across queues without generic CRUD.
  
  Add the parameterless @QueueVisible() decorator to queue-api. Scoped single-record
  reads, pages and counts only include queues registered in the API application with
  an explicit marker on their concrete class. Unmarked, inherited-only and
  unregistered queues stay hidden; an empty visible set returns no records. Existing
  authorization checks still apply, and synchronization and cleanup are independent
  of API visibility.
  
  Queue-api forwards source events to the built-in job queue with 24-hour
  deduplication by qualified source name and Redis Stream ID. Job records use
  database-generated UUIDs and ordinary application migrations. Atomic bigint
  lastEventMs / lastEventSeq checks prevent duplicate or out-of-order events from
  overwriting newer records. Shutdown drains source Workers, readers and pending
  snapshots, then the Job Worker. Daily cleanup runs at 00:00 UTC using BullMQ Job
  Scheduler directly, with no schedule dependency. It removes records whose last
  event is more than 30 days old in guarded batches of 1000, regardless of status,
  falling back to createdAt when lastEventMs is zero. Redis jobs remain intact;
  a later event recreates deleted history with a new UUID.
  
  Declare static names with @Queue(name), or use @Queue() to derive a kebab-case name
  from the class. Runtime options belong in constructors. Declare jobSchemas with
  Zod object data and optional result schemas, and implement one typed processXXX
  method per job on singleton @Processor(QueueClass) classes. Parameter and Promise
  result types are checked for each job, optional Worker arguments are constrained,
  and names that map to the same handler are rejected. Unknown jobs and missing
  handlers fail without automatic retries. Validate with parseAsync at submission,
  processing and completion, discard parsed results, and retain original z.input
  values across processing and retries. Native updateData remains unchanged.
  
  Use read-only processor.worker and queue.queueEvents accessors backed by internal
  Symbols. Remove legacy event decorators, QueueEventsHost, Processor.on wrappers,
  the generic process(job) handler, module configuration helpers, database queue
  storage and queue:migrate. Update Schedule to the same typed queue API. Add the
  @nest-boot/queue/processor-name rule to require matching queue and processor class
  prefixes, enable it in the shared config, and remove obsolete migration rules.
  
  Restrict Job connection sorting to CREATED_AT, defaulting to descending creation
  time with UUID as the internal tie-breaker. Keep queue, name and status filtering.
  Use identity-first expression indexes on (userId, created_at, id) and
  (workspaceId, created_at, id) for cross-queue scoped reads. ConnectionBuilder respects
  an explicit sortable: false declaration for id while retaining its default
  behavior for other connections. Correct OrderInterface.field to represent the
  entity path received after GraphQL enum coercion.
  
  Split Job GraphQL reads into userJob/userJobs, workspaceJob/workspaceJobs and
  systemJob/systemJobs. Scope every single-record read, page and count in JobService;
  remove unscoped job/jobs and getJob/getJobConnection. Workspace reads reuse auth's
  active-membership and read checks. System reads require a configured administrator
  session and match only records whose userId and workspaceId are absent or JSON
  null; API keys do not inherit administrator access. Remove Job RLS policies and
  session-variable requirements, keeping other entity policies unchanged. Add a
  partial system-task cursor index. Direct ORM access remains a trusted internal
  API without ownership enforcement.

### Patch Changes

- Updated dependencies [f21d5e5]
  - @nest-boot/queue@8.2.0
  - @nest-boot/graphql-connection@8.1.0
