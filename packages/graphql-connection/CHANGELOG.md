## 8.10.0

### Minor Changes

- 31b6dbf: Add request-scoped language and timezone helpers for HTTP, commands and workers. Translations honor the scoped language and per-call overrides.
  
  Send an IANA timezone name or a fixed offset such as `+08:00` in `x-timezone` for calendar filters. Missing or invalid zones now use the runtime timezone instead of UTC or a validation error. Existing clients can still send `x-timezone-offset` when the new header is absent. Named zones use the offset at each calendar boundary, including daylight saving transitions.

### Patch Changes

- Updated dependencies [31b6dbf]
  - @nest-boot/request-context@8.7.0

## 8.9.0

### Minor Changes

- 86c1e70: Generate `BulkArgs` for mutations that select records with the connection's `query` and `filter`. Registered resources also support `customViewId` on these mutations. Saved and supplied conditions intersect before execution, without pagination or sorting.
  
  Keep original scalar inputs available across isolated resolver argument copies. Export `getConnectionFilterInput` and `getTimezoneOffset` so workers can reconstruct filters using their public inputs and the caller’s time zone.
- 86c1e70: Enable `id` filtering by default for connection lists and counts. Use `filter.id` for one ID, `filter.id.$in` for multiple IDs, or `id:…` in a search expression. Keyword search and ordering are unchanged. Register `id` with `filterable: false` to opt out.

### Patch Changes

- Updated dependencies [86c1e70]
  - @nest-boot/graphql@8.7.0

## 8.8.0

### Minor Changes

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

### Patch Changes

- ccc73f2: Narrow replacement callback values by operator. Handle null members in `$in` and `$nin` lists. Array-only comparisons keep non-null elements, and temporal callbacks retain SQL operands.
- 6673d33: Reject `array: true` on `date` and `datetime` filter fields during type checking and schema construction. Keep temporal fields scalar and use `$in`, `$nin` or `$between` for multiple values.
- 86ec863: Reject invalid UUID and bigint cursor IDs, year zero and timestamp offsets outside ±15:59 with `BAD_USER_INPUT` before querying PostgreSQL. UUID cursor IDs must pass `z.uuid()`, including when the ID breaks a sort tie.
- Updated dependencies [b203c96]
- Updated dependencies [b5fd542]
  - @nest-boot/database@8.13.0

## 8.7.0

### Minor Changes

- eeb4610: Document static enums with `describeEnumType` in the enum file and pass the enum directly to `GraphQLModule.forFeature({ enums: [IssueState] })`. The recommended ESLint rule `nest-boot/graphql-require-describe-enum-type` checks this pattern in TypeScript source.
  
  Static configuration objects are no longer accepted. Replace the removed Auth and GraphQL Connection configuration exports with `WorkspaceInvitationStatus`, `WorkspaceMemberStatus`, `WorkspaceMemberType`, `CountPrecision` and `OrderDirection`.
  
  Create dynamic enums with `createDynamicEnumType({ name, description, directives })` and share the result across fields and features. Pass only `{ type, values }` to `forFeature`. Plain object references and per-feature enum metadata are no longer accepted. Replace Auth configuration exports such as `userRoleEnum` with the corresponding reference, such as `UserRole`.

### Patch Changes

- Updated dependencies [081aa9c]
- Updated dependencies [eeb4610]
  - @nest-boot/graphql@8.6.0

## 8.6.0

### Minor Changes

- 2b41762: Accept any string ID in repository lookups, chunk boundaries and GraphQL connection cursors. DataLoader now matches keys exactly, preserving case. Pass IDs in the format returned by the database, such as lowercase UUIDs. The repository sends strings unchanged in a plain `$in` query. A string rejected by the database can fail the entire batch and abort an active transaction.

### Patch Changes

- 7e4463c: Add an inclusive cursor range bound alongside the strict tie-breaking predicate for non-null cursors on root-table scalar sort fields (`NOT NULL` columns in both directions, and nullable root columns when the effective SQL order places `NULL` values first) so PostgreSQL B-tree indexes can seek directly to the cursor boundary on deep pages. Validate cursor payloads against the sort field's scalar type and nullability metadata before querying the database.
- Updated dependencies [2b41762]
- Updated dependencies [a45635f]
- Updated dependencies [2b41762]
- Updated dependencies [06a7f8e]
- Updated dependencies [f81f802]
- Updated dependencies [ece8127]
- Updated dependencies [a45635f]
  - @nest-boot/database@8.10.0

## 8.5.0

### Minor Changes

- 341e185: Align minimum peer versions across Nest Boot packages. Where declared, the new minimums are MikroORM 7.2.13 (core, decorators and SQL), Express 5.3.0, GraphQL.js 17.1.0, ioredis 5.3.2 and Zod 4.2.0. The NestJS adapter for MikroORM keeps its own version range.
- 250a3c1: Upgrade these packages together. Replace `complexity`, `maxComplexity` and `defaultComplexity` with `cost`, `maxCost` and `defaultCost`. Use numeric `@ObjectType` and `@Field` costs. Resolver decorators accept a fixed price or a function of the effective arguments returning only the invocation cost. Replace subtree estimators with `listSize` for list cardinality. Remove static class pricing, the standalone complexity decorator and directive, and raw pricing extensions.
  
  Root mutations add 10 points per field. Connections and counts automatically price search and filters. Each connection reserves its requested rows once and measures the original edges on resolution, even for page-info-only selections. An explicit field cost overrides the resolver price independently of row and child costs.
- 341e185: Raise the minimum supported NestJS version to 12.6.0. Applications using NestJS 12.0 through 12.5 should upgrade `@nestjs/common` and `@nestjs/core` together within the NestJS 12 release line.

### Patch Changes

- 943501e: Preserve cursor values when sorting through MikroORM references. Connections with no public sort fields now omit `orderBy` and retain descending ID pagination. TypeScript rejects `sortable: true` on filter callbacks. Use a string property path for sorting.
- dd003ce: Use Nest Boot’s code-first schema builder with GraphQL Yoga and GraphQL.js 17 on Express 5. Install `graphql@^17.1.0` and Express 5. Field transforms now read `info.variableValues.coerced`. Configure the endpoint and plugins with `GraphQLModuleOptions` in `GraphQLModule.forRoot()` or `forRootAsync()`. Supply explicit return type functions for queries, mutations, and subscriptions. Each build applies schema transforms once for both Yoga and the optional SDL output. Applications can drop `@nestjs/graphql` and `@nestjs/apollo`. Register enum definitions and extra schema roots with `GraphQLModule.forFeature({ enums, types })`. Remove `include`, `autoTransformHttpErrors` and `preserveHttpStatusForExecutionErrors` from GraphQL module options. Invalid variables return HTTP 400. Nest HTTP exceptions are mapped automatically. GraphQL Yoga now honors an explicit `extensions.http.status` on resolver errors. Other resolver errors continue to use HTTP 200. Use Yoga result hooks to customize responses. Discovery covers all modules in the current Nest application, including Yoga plugins. Review module imports and registered providers to control resolver exposure. Schema builds leave caller-provided scalar mappings unchanged. Auth registers only the catalogs needed by enabled features. Defaults preserve the identity of object-valued enum members. The executable schema now maps unhandled resolver errors. Remove imports and registrations of the deleted `GraphQLExceptionFilter`. Root operations keep application filters. For nested `@ResolveField()` handlers, opt into `"guards"`, `"interceptors"` and `"filters"` with `fieldResolverEnhancers` (default `[]`). The filter setting applies to request-scoped provider failures too. Singleton fields without enhancers or parameter decorators skip Nest context creation.
  
  Subscriptions automatically use server-sent events on the GraphQL endpoint. Request-scoped and transient resolvers share one instance per subscription across the handler, filter and resolve callbacks. Cancellation stops pending field resolution across asynchronous argument preparation and charges. Each operation or event uses a single rate-limit identity for all charges and refunds. Subscriptions returning a single object inherit its default cost unless the field overrides it. Remove the `subscriptions` option and replace WebSocket clients with `graphql-sse` in its default distinct connection mode. With `GraphQLRateLimitModule` enabled, each subscription event reports its own charge and remaining balance in `extensions.cost`. Queries, mutations and subscription events refund unused points on success and retain successful debits on execution errors. Nest Boot validates up to 10,000 recursive selections per operation by default. Override `maxRecursiveSelections` in GraphQL module options. The rate limiter retains a separate cap on field analysis. Call function-valued object fields with their original receiver, arguments, context and resolve info. Calculate operation costs directly from GraphQL execution selections. Merge overlapping fields by response key and reserve the largest complete selection across concrete interface and union implementations. Prepare selected arguments asynchronously after the initial cost check. Reserve once per operation or accepted event. Give each resolver its own copy of mutable prepared inputs and use the original snapshot for pricing. Wait for earlier Yoga `onExecute` hooks to accept a query or mutation before reserving points. Preparation failures stop the operation before any writes. Field transforms receive `fieldNodes` and `variableValues` in their info argument. Remove the internal `setFieldCostReservationHandler` and `PREPARED_ARGS_EXTENSION` exports. Move field middleware logic to `@ResolveField()` handlers. Remove `@UseFieldMiddleware()`, field `middleware` options and `buildSchemaOptions.fieldMiddleware`. The `debug`, `graphiql` and `introspection` options each default to `!configService.isProduction`. Setting `DEBUG` no longer changes error visibility, editor access or schema introspection. Each explicit option overrides only its own default. Duplicate enum registrations must use the same object identities for member values. Errors in `resolve` affect one event. A failed event source sends a final GraphQL error and completes the stream.
  
  Honor application field resolvers and Yoga plugin responses consistently with and without subscriptions. Map getter and context failures through the same GraphQL error handling. Cap each operation or subscription event at its reservation. Refund unused points on success and log underestimated costs without charging extra. Report the points charged in `actualQueryCost`. If pricing or a refund fails during settlement, keep the reservation and preserve the result and subscription. Isolate mutable field arguments and run the limiter after application plugins. Isolate prepared arguments by concrete field and the full ordered selection so aliases that share fragments are priced and resolved consistently. Hide internal pricing and serialization errors when debug mode is disabled.
  
  Custom GraphQL rate limit drivers must replace `update(input)` with `adjust(input)` and add `input.points` to the available balance. The sign convention is reversed. Negative values reserve points and positive values refund them. The built-in memory and Redis drivers require no configuration changes.
- Updated dependencies [341e185]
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
  - @nest-boot/database@8.9.0
  - @nest-boot/graphql@8.5.0
  - @nest-boot/request-context@8.5.0

## 8.4.0

### Minor Changes

- f486f9d: Add `LowercaseIdentifier`, `SnakeCaseIdentifier`, and `KebabCaseIdentifier` compile-time identifier validation types to `@nest-boot/common`, reuse `KebabCaseIdentifier` for `RoleName` and `PermissionName` in `@nest-boot/auth` (also rejecting trailing hyphens), enforce lowercase `snake_case` `field` names and required `replacement` mappings for non-entity aliases in `@nest-boot/graphql-connection`'s `ConnectionBuilder.addField()`, and rename `@nest-boot/file`'s `UserFileFilter` and `WorkspaceFileFilter` fields from `mimeType` and `createdAt` to `mime_type` and `created_at`.
- fdb695c: Add user and workspace saved views for opt-in GraphQL connections. Apply saved definitions with `customViewId` on matching root and nested list and count fields, intersect request criteria with saved criteria, and allow per-request sort overrides. Infer user or workspace scope from the owner declared by the resource’s tenant mixin. Use `intersectConnectionFilters` to combine additional public criteria with a coerced connection filter and validate the combined predicate against the field’s active scalar. Batch concurrent saved-view reads within the same database session and visibility scope.
- 8ce7fb7: Add a `calendarDate` option for calendar-date filters. Enable it on `date` connection fields backed by PostgreSQL `date` to preserve date-only operands in comparisons.
- e69f217: Standardize root registration for configurable modules and remove redundant registration overrides. Register modules once with `forRoot()` or `forRootAsync(...)` in the application root and import static modules or `forFeature(...)` in feature modules. The app ESLint preset checks direct Nest Boot imports in the root module. ESLint can add `.forRoot()` to an unambiguous inline root import when the method accepts no arguments. Only `src/app/app.module.ts` may call `forRoot()` or `forRootAsync()`.

### Patch Changes

- b047351: Add the `nest-boot/graphql-require-description` ESLint rule to `@nest-boot/eslint` and add comprehensive GraphQL SDL descriptions across framework object types, interfaces, input types, enums (including enum values), connections, fields, queries, mutations, and arguments.
- 2a4ca06: Report invalid list and count search expressions as GraphQL input errors.
- Updated dependencies [211fa43]
- Updated dependencies [f486f9d]
- Updated dependencies [facfa9d]
- Updated dependencies [af39c37]
- Updated dependencies [6ed3012]
- Updated dependencies [a12cbd2]
- Updated dependencies [a2937fc]
- Updated dependencies [3c9d9e2]
- Updated dependencies [b44809d]
- Updated dependencies [8ce7fb7]
- Updated dependencies [2924dea]
- Updated dependencies [b047351]
- Updated dependencies [60b0183]
- Updated dependencies [3f052af]
- Updated dependencies [bc9a1c9]
- Updated dependencies [445bc32]
- Updated dependencies [0d798eb]
- Updated dependencies [3f71adf]
- Updated dependencies [07b2bc2]
- Updated dependencies [fbd73f0]
- Updated dependencies [36e6a04]
- Updated dependencies [e69f217]
- Updated dependencies [5045088]
- Updated dependencies [2264791]
- Updated dependencies [9f5919e]
  - @nest-boot/common@8.2.0
  - @nest-boot/graphql@8.2.0
  - @nest-boot/database@8.6.0
  - @nest-boot/request-context@8.2.0

## 8.3.0

### Minor Changes

- 5c2a6bf: Connection queries require exactly one of `first` or `last`, with a page size from 1 to 100. Use `after` with `first` or `before` with `last`. This also applies to Auth and job connections.
  
  Generated Connections provide a default complexity callback for queries and nested fields. The rate limiter reserves one point per requested edge and charges it per resolved edge, including for cursor-only selections. It also prices normalized filters. Invalid pagination reports `BAD_USER_INPUT` on the executed field.
  
  With Nest Boot's `GraphQLModule`, its `Query`, `Mutation`, `ResolveField`, and `Field` decorators use a return type's static `complexity` as a field default, including on Connection subclasses. Explicit field costs take precedence. Set field complexity explicitly for custom Connections that supply their own pagination cost.
  
  The `connectionComplexity` export has been removed from `@nest-boot/graphql-rate-limit`. Use the generated `Connection.complexity` or provide a field-level `complexity` callback for custom pagination.
  
  Complexity callbacks receive `resolved.result` during settlement. The Nest Boot GraphQL decorators and `defineComplexity` infer the result using the same rule as NestJS's `@Field` default value.
  
  The shared ESLint config enables `nest-boot/graphql-no-direct-nestjs-import`. Import public GraphQL APIs from `@nest-boot/graphql` to use the field decorators that register default complexity.
- e025a3e: ConnectionBuilder and ConnectionManager.find now require BaseEntity. Default lists sort by descending UUID. Explicit orders use the selected field and ID as a tie-breaker. Cursors encode the ID and, when applicable, the selected sort value. Restart pagination when upgrading from an incompatible cursor.
- 4c9ae88: Align dynamic module static configuration methods with the NestJS community guidelines:
  
  - Mark `I18nModule` and `ViewModule` with `@Global()` directly (removing `isGlobal` registration extras and supporting zero-config direct `I18nModule` imports alongside `ViewModule`).
  - Switch global once-per-application infrastructure modules (`CryptModule`, `GraphQLConnectionModule`, `HashModule`, `I18nModule`, `LoggerModule`, `MailerModule`, `RedisModule`, and `ViewModule`) from `register` / `registerAsync` to `forRoot` / `forRootAsync`.
- d902914: Import the module class directly for its default configuration. The TypeScript signature of `forRoot(options)` now requires an options object. To request a dynamic registration with default options explicitly, pass `{}`.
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

- ce0a4d3: Charge the base cost of each connection row once. Generated edge nodes, including Auth API-key nodes, have a zero base cost. Child fields and nested objects keep their own costs.
- 2d63e72: Omit the empty supported-fields list from the GraphQL filter description when a connection declares no filterable fields.
- f47d828: Reorganize internal implementations and type declarations under their library role directories while preserving the package entry points.
- 6c8703e: Align library implementations with the shared ESLint preset while preserving package exports. Declare MikroORM reference options explicitly on auth entity relations.
- Updated dependencies [3f52d8a]
- Updated dependencies [70c4c74]
- Updated dependencies [5c2a6bf]
- Updated dependencies [6225e57]
- Updated dependencies [dedddc3]
- Updated dependencies [d9520e8]
- Updated dependencies [06d04d6]
- Updated dependencies [7bee151]
- Updated dependencies [27edd19]
- Updated dependencies [97fad07]
- Updated dependencies [53075d1]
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
- Updated dependencies [169da36]
  - @nest-boot/graphql@8.1.0
  - @nest-boot/database@8.5.0
  - @nest-boot/common@8.1.0
  - @nest-boot/request-context@8.1.0

## 8.2.0

### Minor Changes

- 49c8b4e: Automatically segment `$fulltext` operands with `@nest-boot/database`'s multilingual `tokenizer` through `mikro-orm-filter-query-schema`'s `operatorTransforms.$fulltext`, after operand validation and before field mapping or replacement callbacks. Query strings, GraphQL filter inputs, and explicit `filterQuerySchema.parse(...)` calls use the same normalization, including logical groups. Preserve native programmatic `args.filter` and `options.where` conditions, other comparison operands, and tokenless full-text constraints.
  
  Declare `@nest-boot/database` as a runtime peer dependency and document using `SearchableProperty` to keep stored and queried word boundaries aligned. Existing search columns should be rebuilt with the same tokenizer when adopting multilingual full-text queries.

### Patch Changes

- Updated dependencies [5278540]
- Updated dependencies [9c70019]
  - @nest-boot/database@8.2.0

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

## 8.0.4 (2026-10-10)

### 🚀 Features

- ⚠️  release Nest Boot v8 ([#413](https://github.com/nest-boot/nest-boot/pull/413))

### ⚠️  Breaking Changes

- release Nest Boot v8  ([#413](https://github.com/nest-boot/nest-boot/pull/413))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4
- Updated @nest-boot/eslint-config to 8.0.2
- Updated @nest-boot/eslint-plugin to 8.0.1
- Updated @nest-boot/tsconfig to 8.0.0
- Updated @nest-boot/graphql to 8.0.4

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.4-beta.4 (2026-10-10)

### 🩹 Fixes

- **graphql-connection:** upgrade search-syntax to v4 ([#408](https://github.com/nest-boot/nest-boot/pull/408))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.4-beta.3 (2026-10-10)

### 🚀 Features

- ⚠️  **runtime:** require Node 24.21 and validate packed consumers ([#406](https://github.com/nest-boot/nest-boot/pull/406))

### ⚠️  Breaking Changes

- **runtime:** require Node 24.21 and validate packed consumers  ([#406](https://github.com/nest-boot/nest-boot/pull/406))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4-beta.3
- Updated @nest-boot/eslint-config to 8.0.2-beta.4
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.5
- Updated @nest-boot/tsconfig to 8.0.0-beta.5
- Updated @nest-boot/graphql to 8.0.4-beta.3

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.4-beta.2 (2026-10-10)

### 🩹 Fixes

- **deps:** upgrade production dependencies and Nodemailer 10 ([#405](https://github.com/nest-boot/nest-boot/pull/405))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4-beta.2
- Updated @nest-boot/graphql to 8.0.4-beta.2

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.4-beta.1 (2026-10-10)

### 🚀 Features

- **eslint-config:** adopt JSDoc and retire TypeDoc ([#404](https://github.com/nest-boot/nest-boot/pull/404))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4-beta.1
- Updated @nest-boot/eslint-config to 8.0.2-beta.3
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.4
- Updated @nest-boot/graphql to 8.0.4-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.4-beta.0 (2026-10-09)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4-beta.0
- Updated @nest-boot/eslint-config to 8.0.2-beta.2
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.3
- Updated @nest-boot/graphql to 8.0.4-beta.0

## 8.0.3-beta.0 (2026-10-09)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.3-beta.0
- Updated @nest-boot/eslint-config to 8.0.2-beta.1
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.2
- Updated @nest-boot/graphql to 8.0.3-beta.0

## 8.0.2-beta.1 (2026-09-24)

### 🚀 Features

- refresh example client and normalize date filters ([#375](https://github.com/nest-boot/nest-boot/pull/375))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.2-beta.0 (2026-09-23)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.2-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.1
- Updated @nest-boot/graphql to 8.0.2-beta.0

## 8.0.1-beta.3 (2026-09-20)

### 🩹 Fixes

- **graphql-connection:** paginate nullable sort fields ([#340](https://github.com/nest-boot/nest-boot/pull/340))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.1-beta.2 (2026-09-20)

### 🩹 Fixes

- **graphql-connection:** accept null optional arguments ([#335](https://github.com/nest-boot/nest-boot/pull/335))
- **graphql-rate-limit:** validate connection page sizes ([#338](https://github.com/nest-boot/nest-boot/pull/338))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.1-beta.1 (2026-09-19)

### 🚀 Features

- ⚠️  **auth:** unify auth entities, services and GraphQL APIs ([#331](https://github.com/nest-boot/nest-boot/pull/331))

### ⚠️  Breaking Changes

- **auth:** unify auth entities, services and GraphQL APIs  ([#331](https://github.com/nest-boot/nest-boot/pull/331))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.1-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.0
- Updated @nest-boot/tsconfig to 8.0.0-beta.4
- Updated @nest-boot/graphql to 8.0.1-beta.0

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.1-beta.0 (2026-09-17)

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql to 8.0.0-beta.4

## 8.0.0-beta.4 (2026-09-16)

### 🚀 Features

- ⚠️  **mikro-orm:** adopt native RLS and remove the custom RLS package ([#329](https://github.com/nest-boot/nest-boot/pull/329))

### ⚠️  Breaking Changes

- **mikro-orm:** adopt native RLS and remove the custom RLS package  ([#329](https://github.com/nest-boot/nest-boot/pull/329))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.0-beta.3 (2026-09-08)

### 🚀 Features

- ⚠️  **auth:** rebuild authentication and authorization ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### ⚠️  Breaking Changes

- **auth:** rebuild authentication and authorization  ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.0-beta.3
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.3
- Updated @nest-boot/tsconfig to 8.0.0-beta.3
- Updated @nest-boot/graphql to 8.0.0-beta.3

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.0-beta.2 (2026-08-31)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.0-beta.2
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.2
- Updated @nest-boot/tsconfig to 8.0.0-beta.2
- Updated @nest-boot/graphql to 8.0.0-beta.2

## 8.0.0-beta.1 (2026-08-31)

### 🚀 Features

- ⚠️  migrate to NestJS 12 and ESM ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### ⚠️  Breaking Changes

- migrate to NestJS 12 and ESM  ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 8.0.0-beta.1
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.1
- Updated @nest-boot/tsconfig to 8.0.0-beta.1
- Updated @nest-boot/graphql to 8.0.0-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.11.1 (2026-08-31)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.5
- Updated @nest-boot/eslint-plugin to 7.2.5
- Updated @nest-boot/tsconfig to 7.3.5
- Updated @nest-boot/graphql to 7.3.5

## 7.11.0 (2026-08-29)

### 🚀 Features

- **graphql-connection:** expose bounded total count semantics ([#307](https://github.com/nest-boot/nest-boot/pull/307))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.10.5 (2026-08-29)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.4
- Updated @nest-boot/eslint-plugin to 7.2.4
- Updated @nest-boot/tsconfig to 7.3.4
- Updated @nest-boot/graphql to 7.3.4

## 7.10.4 (2026-08-29)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.3
- Updated @nest-boot/eslint-plugin to 7.2.3
- Updated @nest-boot/tsconfig to 7.3.3
- Updated @nest-boot/graphql to 7.3.3

## 7.10.3 (2026-08-29)

### 🩹 Fixes

- **graphql-connection:** align cursor tie-break direction ([#303](https://github.com/nest-boot/nest-boot/pull/303))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.10.2 (2026-08-28)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.2
- Updated @nest-boot/eslint-plugin to 7.2.2
- Updated @nest-boot/tsconfig to 7.3.2
- Updated @nest-boot/graphql to 7.3.2

## 7.10.1 (2026-08-27)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.1
- Updated @nest-boot/eslint-plugin to 7.2.1
- Updated @nest-boot/tsconfig to 7.3.1
- Updated @nest-boot/graphql to 7.3.1

## 7.10.0 (2026-08-12)

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.3.0
- Updated @nest-boot/eslint-plugin to 7.2.0
- Updated @nest-boot/tsconfig to 7.3.0
- Updated @nest-boot/graphql to 7.3.0

## 7.9.1 (2026-06-17)

### 🩹 Fixes

- update filter query schema dependency ([#275](https://github.com/nest-boot/nest-boot/pull/275))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.2.1
- Updated @nest-boot/eslint-plugin to 7.1.1
- Updated @nest-boot/tsconfig to 7.2.1
- Updated @nest-boot/graphql to 7.2.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.9.0 (2026-06-17)

### 🚀 Features

- support fulltext field mapping in graphql connection ([#274](https://github.com/nest-boot/nest-boot/pull/274))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.2.0
- Updated @nest-boot/eslint-plugin to 7.1.0
- Updated @nest-boot/tsconfig to 7.2.0
- Updated @nest-boot/graphql to 7.2.0

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.8.0 (2026-06-07)

### 🚀 Features

- add row level security driver ([#236](https://github.com/nest-boot/nest-boot/pull/236))

### 🧱 Updated Dependencies

- Updated @nest-boot/eslint-config to 7.1.0
- Updated @nest-boot/eslint-plugin to 7.0.8
- Updated @nest-boot/tsconfig to 7.1.0
- Updated @nest-boot/graphql to 7.1.5

### ❤️ Thank You

- Xudong Huang @xudongcc

# @nest-boot/graphql-connection

## 7.7.2

### Patch Changes

- fadc3d0: fix: disable identity map for count queries in connection query builder

## 7.7.1

### Patch Changes

- 3f42c62: add comprehensive TSDoc coverage and translate comments to English

## 7.7.0

### Minor Changes

- db0a4ba: feat(graphql-connection): support prefix search

## 7.6.3

### Patch Changes

- f242b5b: fix(graphql-connection): pass fulltext option to search-syntax for full-text search

## 7.6.2

### Patch Changes

- 372cb9e: chore: use defineConfig to configure eslint
- 372cb9e: fix: add typedoc

## 7.6.1

### Patch Changes

- fc593f8: fix: upgrade search-syntax

## 7.6.0

### Minor Changes

- 5684aab: feat: connectionBuilder.build newly added return filterQuerySchema

## 7.5.0

### Minor Changes

- 7636d13: feat: support $fulltext

## 7.4.0

### Minor Changes

- ce5c7b7: feat: improve field options handling and add UnknownFieldError for better error management
- ce5c7b7: feat: add zod dependency and enhance connection query builder with filter capabilities
- ce5c7b7: feat: use search-syntax library for query string parsing

## 7.3.0

### Minor Changes

- f1180a5: feat: improve field options handling and add UnknownFieldError for better error management
- f1180a5: feat: add zod dependency and enhance connection query builder with filter capabilities

## 7.2.1

### Patch Changes

- bf35af9: fix: update @nestjs packages to version 11.1.9 across multiple packages

## 7.2.0

### Minor Changes

- 4e8cd0e: feat: ConnectionBuilder 构建结果携带实体名称作为前缀

## 7.1.0

### Minor Changes

- c752bdc: feat: GraphQL Connection Module changed to global module

## 7.0.1

### Patch Changes

- a1a2490: fix: update @nest-boot dependencies to version 7.0.0 across multiple packages

## 7.0.0

### Major Changes

- 14895ac: ESLint 升级到 v9

### Patch Changes

- 20f3262: fix: 重构 eslint-plugin 和移除 queue 模块
- 762ad68: 更新 @nestjs/apollo 依赖版本至 ^13.0.0
- b5e6548: 重新发布版本
- f9c03c3: 修复 ESLint
- Updated dependencies [49659ef]
- Updated dependencies [34591c8]
- Updated dependencies [20f3262]
- Updated dependencies [79ef4a8]
- Updated dependencies [eec2ebc]
- Updated dependencies [b5e6548]
- Updated dependencies [f9c03c3]
- Updated dependencies [14895ac]
- Updated dependencies [aeedd1c]
  - @nest-boot/graphql@7.0.0

## 7.0.0-beta.4

### Patch Changes

- f9c03c3: 修复 ESLint
- Updated dependencies [f9c03c3]
  - @nest-boot/graphql@7.0.0-beta.7

## 7.0.0-beta.3

### Patch Changes

- 20f3262: fix: 重构 eslint-plugin 和移除 queue 模块
- Updated dependencies [20f3262]
  - @nest-boot/graphql@7.0.0-beta.6

## 7.0.0-beta.2

### Patch Changes

- b5e6548: 重新发布版本

## 7.0.0-beta.1

### Patch Changes

- 762ad68: 更新 @nestjs/apollo 依赖版本至 ^13.0.0

## 7.0.0-beta.0

### Major Changes

- 14895ac: ESLint 升级到 v9

## 6.10.4

### Patch Changes

- bcd62cb: fix: Update dependencies across multiple packages to latest versions.
- Updated dependencies [bcd62cb]
  - @nest-boot/database@6.17.1
  - @nest-boot/common@6.10.2

## 6.10.3

### Patch Changes

- d19de29: fix: 固定 chevrotain 版本为 10.5.0

## 6.10.2

### Patch Changes

- 8372590: 更新依赖
- Updated dependencies [8372590]
- Updated dependencies [8372590]
  - @nest-boot/database@6.11.0
  - @nest-boot/common@6.10.1

## 6.10.1

### Patch Changes

- fba38d1: 修复 totalCount 统计不遵守过滤器的问题

## 7.0.0

### Major Changes

- 0bb91b3: 重新实现 GraphQL Connection
