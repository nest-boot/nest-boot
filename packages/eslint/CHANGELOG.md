# @nest-boot/eslint

## 8.10.0

### Minor Changes

- 547aa72: Unify MikroORM `@Entity()` and `@Embeddable()` convention rules and add the `embeddables/<name>.embeddable.ts` model file role:
  
  - Recognize `embeddables/<name>.embeddable.ts` (including `@ObjectType()` + `@Embeddable()` classes) in `@nest-boot/eslint/app` and `@nest-boot/eslint/library` with model-layer import boundaries and `to-one-relation-reference` checks.
  - Extend `nest-boot/database-entity-property-config-from-types`, `database-entity-property-opt`, `database-entity-property-definite-assignment`, `database-entity-property-datetime-precision`, and `database-entity-property-no-spread` to `@Embeddable()` classes alongside `@Entity()`.
  - Synchronize `@Embedded()` options (`() => Target` / `() => [A, B]`, `array: true`, and `nullable: true`) and to-one relation `nullable` options (`@ManyToOne`, `@OneToOne`, `@TenantManyToOne`, `@UserManyToOne`, `@WorkspaceManyToOne`, and `@WorkspaceMemberManyToOne`) from TypeScript property types, infer `@Embedded()` on `@Embeddable()`-typed properties, and wrap initialized `@Embedded()` properties in `Opt<T>`.
  - Skip `@Formula()`, `@SerializedPrimaryKey()`, `static` / `#private` fields, and undecorated `private`, `protected`, or computed properties instead of inserting `@Property()`.

## 8.9.0

### Minor Changes

- a3e2638: Enable the recommended `nest-boot/enum-member-naming` rule and align TypeScript enum values with their uppercase member names. GraphQL schema names, Nest parameter positions and BullMQ state tokens stay unchanged.
  
  Breaking change for `WorkspaceInvitationStatus`, `CustomFieldType` and `FileStatus` consumers. Update raw filters and payloads and migrate stored values, defaults, check constraints, partial indexes and row-level security policies to uppercase before deploying. Review generated migrations for missing case-only changes.
- 44fb773: Share the 500-line limit through `@nest-boot/eslint/max-lines`. Only files named `*.spec.*`, `*.test.*`, `*.spec-d.*` or `*.test-d.*` receive the 1,000-line allowance. Test helpers and fixtures now follow the source limit.

## 8.8.3

### Patch Changes

- f932424: Fix `graphql-field-config-from-types` to infer GraphQL ID lists for string and number arrays named `ids` or ending in `Ids` or `IDs`. This prevents autofix from changing `postIds` from `[ID]` to `[String]`.

## 8.8.2

### Patch Changes

- 4a66508: Unify `OAuth` -> `oauth` and `GraphQL` -> `graphql` filename derivation across `@nest-boot/eslint/app` and `@nest-boot/eslint/library` while preserving existing `OauthModule` and `GraphqlModule` class names.
- fc0c1a1: - `@nest-boot/file`: Automatically start an isolated loopback `fauxqs` S3 server when `ConfigService.isTesting` (`NODE_ENV=testing`) is active and no S3 endpoint is configured.
  - `@nest-boot/eslint`: Keep letters and digits attached within the same word when deriving expected kebab-case filenames (for example `S3` -> `s3` and `Ipv6` -> `ipv6`).

## 8.8.1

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
- 6b2232d: Infer GraphQL ID lists for string and number arrays named like `memberIdsToAdd` or `labelIdsToRemove`. Preserve list and item nullability when fixing field decorators.
- e21c0e9: Align the GraphQL description rule examples with the resource-first mutation and input names.

## 8.8.0

### Minor Changes

- e82240c: Enable `database-no-raw-sql` and `database-prefer-unit-of-work` in the recommended TypeScript configuration. Prefer repository reads and managed writes so normal lifecycle subscribers can run. The checks cover MikroORM driver calls, exclude tests and allow read QueryBuilder execution.

### Patch Changes

- e82240c: Extend `database-repository-definition` to replace inherited `this.getEntityManager()` calls with `this.em` inside repositories and report external `repository.getEntityManager()` calls. Inject `EntityManager` directly in services that need it, including `JobHistoryService`.

## 8.7.0

### Minor Changes

- eeb4610: Document static enums with `describeEnumType` in the enum file and pass the enum directly to `GraphQLModule.forFeature({ enums: [IssueState] })`. The recommended ESLint rule `nest-boot/graphql-require-describe-enum-type` checks this pattern in TypeScript source.
  
  Static configuration objects are no longer accepted. Replace the removed Auth and GraphQL Connection configuration exports with `WorkspaceInvitationStatus`, `WorkspaceMemberStatus`, `WorkspaceMemberType`, `CountPrecision` and `OrderDirection`.
  
  Create dynamic enums with `createDynamicEnumType({ name, description, directives })` and share the result across fields and features. Pass only `{ type, values }` to `forFeature`. Plain object references and per-feature enum metadata are no longer accepted. Replace Auth configuration exports such as `userRoleEnum` with the corresponding reference, such as `UserRole`.

### Patch Changes

- 081aa9c: The recommended ESLint rules require a local TypeScript `enum` for direct calls to `describeEnumType`. Replace plain or frozen object maps with enum declarations. Dynamic enums now use Reflect metadata. TypeScript rejects object spreads of dynamic enum references in feature contributions. Share the original `createDynamicEnumType` reference across features and supply `{ type, values }` for every registration.

## 8.6.0

### Minor Changes

- d2757a7: Upgrade the shared presets to ESLint 10 and its recommended JavaScript rules. Install `eslint@^10` alongside `@nest-boot/eslint`. ESLint 9 is no longer supported.
- 2b41762: Enable `nest-boot/database-no-entity-construction` in the recommended preset. Use `repository.create()` to run the ID generator of the current connection. The rule checks the constructed instance type, so mapped DTOs remain constructible. Test files are exempt by default.

### Patch Changes

- a45635f: Replace the shared `FileReference` entity, `FileReferenceRepository` and `replaceFileReferences` with business attachment entities. Extend `mixinWorkspaceFile(BaseEntity)` or `mixinUserFile(BaseEntity)`, declare the scoped relationship and unique constraints, and register each table through `FileModule.forFeature`. Define attachment resolvers and synchronization in the domain. Detaching the last link keeps the file in the library.
  
  For standalone MikroORM, use `createFileMapping` with its discovery callback.
  
  `mixinPosition` preserves static properties of its base. The entity inheritance lint rule supports virtual entities declared with an expression.

## 8.5.0

### Minor Changes

- 6fee19a: Report direct calls to MikroORM `setSessionContext()` and `clearSessionContext()` in the recommended ESLint configuration. Use `em.fork({ session })` to isolate work under a different database identity.
- ab4628f: Align datetime columns with JavaScript `Date` precision so cursor pagination preserves timestamp boundaries. The recommended `nest-boot/database-entity-property-datetime-precision` rule adds missing `length: 3` and reports higher precision without changing it.
  
  Generate and review a migration for existing tables. Reducing timestamp precision rounds sub-millisecond values and can introduce ties.
- 9708524: Move entity `Opt<T>` checks and import fixes to `nest-boot/database-entity-property-opt`. Recommended presets still enable both rules. Custom configurations that enable only `database-entity-property-config-from-types` can add the new rule to keep these checks.
- dd003ce: Use Nest Boot’s code-first schema builder with GraphQL Yoga and GraphQL.js 17 on Express 5. Install `graphql@^17.1.0` and Express 5. Field transforms now read `info.variableValues.coerced`. Configure the endpoint and plugins with `GraphQLModuleOptions` in `GraphQLModule.forRoot()` or `forRootAsync()`. Supply explicit return type functions for queries, mutations, and subscriptions. Each build applies schema transforms once for both Yoga and the optional SDL output. Applications can drop `@nestjs/graphql` and `@nestjs/apollo`. Register enum definitions and extra schema roots with `GraphQLModule.forFeature({ enums, types })`. Remove `include`, `autoTransformHttpErrors` and `preserveHttpStatusForExecutionErrors` from GraphQL module options. Invalid variables return HTTP 400. Nest HTTP exceptions are mapped automatically. GraphQL Yoga now honors an explicit `extensions.http.status` on resolver errors. Other resolver errors continue to use HTTP 200. Use Yoga result hooks to customize responses. Discovery covers all modules in the current Nest application, including Yoga plugins. Review module imports and registered providers to control resolver exposure. Schema builds leave caller-provided scalar mappings unchanged. Auth registers only the catalogs needed by enabled features. Defaults preserve the identity of object-valued enum members. The executable schema now maps unhandled resolver errors. Remove imports and registrations of the deleted `GraphQLExceptionFilter`. Root operations keep application filters. For nested `@ResolveField()` handlers, opt into `"guards"`, `"interceptors"` and `"filters"` with `fieldResolverEnhancers` (default `[]`). The filter setting applies to request-scoped provider failures too. Singleton fields without enhancers or parameter decorators skip Nest context creation.
  
  Subscriptions automatically use server-sent events on the GraphQL endpoint. Request-scoped and transient resolvers share one instance per subscription across the handler, filter and resolve callbacks. Cancellation stops pending field resolution across asynchronous argument preparation and charges. Each operation or event uses a single rate-limit identity for all charges and refunds. Subscriptions returning a single object inherit its default cost unless the field overrides it. Remove the `subscriptions` option and replace WebSocket clients with `graphql-sse` in its default distinct connection mode. With `GraphQLRateLimitModule` enabled, each subscription event reports its own charge and remaining balance in `extensions.cost`. Queries, mutations and subscription events refund unused points on success and retain successful debits on execution errors. Nest Boot validates up to 10,000 recursive selections per operation by default. Override `maxRecursiveSelections` in GraphQL module options. The rate limiter retains a separate cap on field analysis. Call function-valued object fields with their original receiver, arguments, context and resolve info. Calculate operation costs directly from GraphQL execution selections. Merge overlapping fields by response key and reserve the largest complete selection across concrete interface and union implementations. Prepare selected arguments asynchronously after the initial cost check. Reserve once per operation or accepted event. Give each resolver its own copy of mutable prepared inputs and use the original snapshot for pricing. Wait for earlier Yoga `onExecute` hooks to accept a query or mutation before reserving points. Preparation failures stop the operation before any writes. Field transforms receive `fieldNodes` and `variableValues` in their info argument. Remove the internal `setFieldCostReservationHandler` and `PREPARED_ARGS_EXTENSION` exports. Move field middleware logic to `@ResolveField()` handlers. Remove `@UseFieldMiddleware()`, field `middleware` options and `buildSchemaOptions.fieldMiddleware`. The `debug`, `graphiql` and `introspection` options each default to `!configService.isProduction`. Setting `DEBUG` no longer changes error visibility, editor access or schema introspection. Each explicit option overrides only its own default. Duplicate enum registrations must use the same object identities for member values. Errors in `resolve` affect one event. A failed event source sends a final GraphQL error and completes the stream.
  
  Honor application field resolvers and Yoga plugin responses consistently with and without subscriptions. Map getter and context failures through the same GraphQL error handling. Cap each operation or subscription event at its reservation. Refund unused points on success and log underestimated costs without charging extra. Report the points charged in `actualQueryCost`. If pricing or a refund fails during settlement, keep the reservation and preserve the result and subscription. Isolate mutable field arguments and run the limiter after application plugins. Isolate prepared arguments by concrete field and the full ordered selection so aliases that share fragments are priced and resolved consistently. Hide internal pricing and serialization errors when debug mode is disabled.
  
  Custom GraphQL rate limit drivers must replace `update(input)` with `adjust(input)` and add `input.points` to the available balance. The sign convention is reversed. Negative values reserve points and positive values refund them. The built-in memory and Redis drivers require no configuration changes.

## 8.4.0

### Minor Changes

- f7e636b: Disallow direct `process.env` reads and writes in production TypeScript source files under `@nest-boot/eslint/app` and `@nest-boot/eslint/library` via ESLint's `no-restricted-properties` rule, recommending `ConfigService` / resolved module options for reads and explicit options for writes while exempting test files (`*.spec.*`, `*.spec-d.*`, `test/**`).

## 8.3.0

### Minor Changes

- 35740db: Import `NestFactory` directly from `@nestjs/core`. The `@nest-boot/common` wrapper and its one-bootstrap-per-process restriction have been removed. `CommandFactory` now uses Nest's native application context factory. Remove any explicit configuration of the deleted `nest-boot/common-no-direct-nest-factory` ESLint rule.

### Patch Changes

- 5436816: Automatically fix missing or false `ref` options on `@ManyToOne` and `@OneToOne` properties typed as `Ref<T>` in the app and library presets.
- fe4bd3f: Check the enum description supplied to `createDynamicEnumType()` with the existing `graphql-require-description` rule. Dynamic members still supply their own descriptions when registered.
- 3edd3ee: **Breaking change in v8.** Upgrade `@nest-boot/command` and `@nest-boot/repl` together. Register `ReplCommand` in `AppModule.providers` and replace the standalone `repl(AppModule)` entry with `nb repl` or `node dist/cli.js repl`. The `repl` function has been removed.
  
  An interactive session shares the CLI's `command` request context until exit. Commands can use `this.context.app` and record a termination signal in `this.context.shutdown.signal`. The CLI owns application shutdown. Updated ESLint guidance and request context documentation reflect this lifecycle.

## 8.2.0

### Minor Changes

- a12cbd2: Remove `subscribers` from `DatabaseModuleOptions` (rejecting runtime `subscribers` options in `resolveDatabaseOptions`) in favor of `@Injectable()` `EventSubscriber` providers that register themselves via `em.getEventManager().registerSubscriber(this)` inside their owning domain module, and add `subscribers/*.subscriber.ts` role and layer-boundary checks to `@nest-boot/eslint/app`.
- a2937fc: Register `@Repository(Entity)` classes directly in Nest module `providers` and optionally export them by class. Import `DatabaseModule` to supply the entity manager. Nest Boot discovers the entities and shares MikroORM's cached repository instances.
  
  Remove the `repositories` option from `forFeature` and `forFeatureAsync` and retire the ESLint rules that prohibited direct registration and repository exports.
  
  Extend `database-repository-definition` to flag explicit constructors, Nest property injection, and static members that conflict with repository provider registration.
- 53a7320: Split the standalone `@nest-boot/eslint/base` preset from plugin-only `nestBoot.configs.recommended` (removing `@nest-boot/eslint/recommended`), enforce `max-lines` (`500` for general files and `1000` for tests and `test/**` fixtures with `skipBlankLines` and `skipComments`), allow unexported file-private top-level helper functions outside module files in `app` and `library` presets, and allow single-segment `kebab-case` topic-suffixed co-located test splits (`foo.<topic>.spec.*` and `foo.<topic>.spec-d.*`).
- 2bb1a8c: Seal application and library layer dependency escape hatches (`utils/`, `enums/`, `schemas/`, `interfaces/`, `types/`, `connections/`, and Mastra provider persistence boundaries), add `nest-boot/queue-require-module-import` and `nest-boot/logger-no-direct-nestjs-import`, and upgrade structural lint diagnostics into actionable refactoring prompts.
- b047351: Add the `nest-boot/graphql-require-description` ESLint rule to `@nest-boot/eslint` and add comprehensive GraphQL SDL descriptions across framework object types, interfaces, input types, enums (including enum values), connections, fields, queries, mutations, and arguments.
- fb3ac46: Require services to access entities through repositories even when no custom repository has been declared.
- 8b6fe74: Apply `database-prefer-repository` to entity access in resolvers, ordinary functions and other production code even when the entity has no repository. The rule no longer scans the TypeScript program for repository declarations. Existing repository, subscriber and test exemptions remain in effect.
  
  Move the workspace write-lock helper into `WorkspaceRepository`. Membership, invitation and workspace mutations keep the lock on their active transaction. Encapsulate the invitation email lookup and its temporary database role in `UserRepository`.
- e69f217: Standardize root registration for configurable modules and remove redundant registration overrides. Register modules once with `forRoot()` or `forRootAsync(...)` in the application root and import static modules or `forFeature(...)` in feature modules. The app ESLint preset checks direct Nest Boot imports in the root module. ESLint can add `.forRoot()` to an unambiguous inline root import when the method accepts no arguments. Only `src/app/app.module.ts` may call `forRoot()` or `forRootAsync()`.
- a3395a4: Share entry persistence checks between the app and library presets. Library entry points now report direct ORM handles and concrete repository imports, including repositories re-exported by other packages. The public preset exports and existing structure rule IDs are unchanged. Move file lifecycle and job history persistence behind services.
- 5045088: Import `NestFactory` from `@nest-boot/common` for HTTP applications, standalone contexts and microservices. Only one bootstrap attempt is allowed per Node.js process, including CLI commands. Start another process after a failure or shutdown.
  
  Install `@nest-boot/repl` and move the `repl` import there from `@nest-boot/request-context`. Each session keeps its request context until exit and closes its Nest application on shutdown.
- 52bb2f9: Declare typed jobs as Nest providers with `@Job(QueueClass)` and bind each processor to its job class. Queue providers expose management operations, and only jobs expose submission methods. The ESLint presets recognize queue and job providers when checking injected constructor parameter names. Queues share one Worker across job handlers. Set Worker options such as `concurrency` directly on `QueueOptions`. Producers and Workers use the same connection, prefix and repeat strategy. File imports, scheduled tasks and job history keep their existing Redis names.
  
  Rename `@nest-boot/queue-api` to `@nest-boot/job-history`. Register queryable job classes with `JobHistoryModule.forFeature([JobClass])`. Scoped queries match both the queue and job name. Synchronization still covers all registered business queues. History detaches its event listeners during shutdown and drains outstanding submissions before stopping its worker.

### Patch Changes

- ea75cd5: Translate the `@nest-boot/eslint` package `README.md` and all rule documentation pages under `docs/rules/` to English.
- 46caab9: Ignore unrelated forRoot methods and check local metadata constants for missing root registrations.

## 8.1.0

### Minor Changes

- 5c2a6bf: Connection queries require exactly one of `first` or `last`, with a page size from 1 to 100. Use `after` with `first` or `before` with `last`. This also applies to Auth and job connections.
  
  Generated Connections provide a default complexity callback for queries and nested fields. The rate limiter reserves one point per requested edge and charges it per resolved edge, including for cursor-only selections. It also prices normalized filters. Invalid pagination reports `BAD_USER_INPUT` on the executed field.
  
  With Nest Boot's `GraphQLModule`, its `Query`, `Mutation`, `ResolveField`, and `Field` decorators use a return type's static `complexity` as a field default, including on Connection subclasses. Explicit field costs take precedence. Set field complexity explicitly for custom Connections that supply their own pagination cost.
  
  The `connectionComplexity` export has been removed from `@nest-boot/graphql-rate-limit`. Use the generated `Connection.complexity` or provide a field-level `complexity` callback for custom pagination.
  
  Complexity callbacks receive `resolved.result` during settlement. The Nest Boot GraphQL decorators and `defineComplexity` infer the result using the same rule as NestJS's `@Field` default value.
  
  The shared ESLint config enables `nest-boot/graphql-no-direct-nestjs-import`. Import public GraphQL APIs from `@nest-boot/graphql` to use the field decorators that register default complexity.
- 2c12672: Switch `@nest-boot/crypt` to `node-jwe`, expose the generic `@nest-boot/eslint/base` preset, and upgrade `@nest-boot/database-crypt` to stateless bidirectional transparent encryption:
  
  - `@nest-boot/eslint`: export the framework-agnostic `@nest-boot/eslint/base` flat configuration preset (inherited by `@nest-boot/eslint/recommended`) without `nest-boot/*` domain or layout rules, recognize `EncryptedType` in `@Property()`, and align `nest-boot/database-entity-property-config-from-types` with `@EncryptedProperty()` omitting storage type options and requiring string-compatible property types.
  - `@nest-boot/crypt`: switch `CryptService` from `jose` to `node-jwe`, remove `jose` from `peerDependencies`, remove the obsolete `isJwe` heuristic utility, namespace HKDF `info` under `"crypt"` / `"crypt:<context>"` with stateless on-demand key derivation for shared `APP_SECRET` domain separation, and add synchronous `encryptSync()` / `decryptSync()` APIs backed by `node:crypto` `hkdfSync`.
  - `@nest-boot/database-crypt`: replace unidirectional `@BeforeCreate` / `@BeforeUpdate` hooks with a stateless MikroORM custom `EncryptedType` so `@EncryptedProperty()` transparently encrypts on write, automatically decrypts on read (matching `@Property()` loading and serialization defaults), keeps plaintext in JavaScript memory without caching plaintexts across operations, fixes SQL columns to unbounded `TEXT` (disallowing custom `type`, `columnType`, `columnTypes`, `length`, `defaultRaw`, and `concurrencyCheck`), lifts non-null defaults into `onCreate` (preserving explicit `null`s) so SQL DDL never emits plaintext `DEFAULT` clauses, and compares snapshots by decrypted plaintext in `compareValues()` to prevent phantom `UPDATE`s on `em.flush()`.
  - `@nest-boot/jwt`: switch `Jwk.privateKey` to `@EncryptedProperty({ context: "jwt", lazy: true, hidden: true })` so verification queries avoid fetching encrypted private keys and signing key rotation encrypts and decrypts transparently via `CryptModule`.
- dedddc3: Replace `EntityService`, `IdEntity`, `@InjectRepository`, and `getRepositoryToken` with `EntityRepository` (`load`, `loadOrFail`, `findOneOrFail`, `chunkById`), `mixinLoadBy` (`LoadablePropertyKey`, `WithLoadBy`), `@Repository(Entity)`, and `DatabaseModule.forFeature({ repositories })` / `forFeatureAsync({ repositories })` (constraining `EntityRepository`, `@Repository`, `ChunkByIdOptions`, and `IdOrEntity` to `BaseEntity`), configure `entityRepository: EntityRepository` and `findOneOrFailHandler` by default, and enforce `nest-boot/database-no-repository-lookup`, `nest-boot/database-repository-definition`, `nest-boot/database-repository-registration`, `nest-boot/database-prefer-repository` (covering all repository-provided methods), `app-structure/no-repository-export`, `entity-base-class`, and `Entry -> Service -> Repository -> Model` architectural boundaries in `@nest-boot/eslint`.
- 06d04d6: Re-export DatabaseModule from synchronous and asynchronous database feature registrations. The recommended ESLint rule `nest-boot/database-no-redundant-module-import` uses this contract to remove redundant imports directly from module metadata.
  
  The app preset also reports database module re-exports from domain modules.
  
  Tests that replace the entire DatabaseModule through Nest’s overrideModule must switch to overriding the ORM provider when importing database features.
- 91ff7b4: Enforce Nest Boot application layout, declaration naming, and domain import boundaries in the `@nest-boot/eslint/app` preset. The preset also checks runtime import cycles, decorator placement, and database access boundaries for controllers, resolvers, processors, commands, and schedulers.
  
  Resolve dependency checks relative to the application and keep type-aware lint rules scoped to TypeScript files.
  
  Enforce application file layout and class names for Nest Boot Mastra workflows, steps, agents, and tools.
- 957ef00: Add the `@nest-boot/eslint/recommended` shared preset (inherited by `@nest-boot/eslint/app`, `@nest-boot/eslint/library`, and `@nest-boot/eslint/eslint-plugin`) and promote the `nest-boot/test-layout` rule to enforce test file naming (`*.spec.*`, `*.spec-d.*`, and Vitest entry suffix checks), `test/{integration,e2e}/` placement, and adjacent implementation stems for co-located tests.
- 266f018: Split shared ESLint flat configuration presets into `@nest-boot/eslint/app` and `@nest-boot/eslint/library` subpath exports aligned with `@nest-boot/tsconfig`, and keep the root `@nest-boot/eslint` entry as a standard ESLint v9 plugin where `configs.recommended` enables only the `nest-boot/*` domain rules.
- f47d828: Enforce library source layouts for published types, GraphQL DTOs, enums and Nest providers, and keep standalone helper functions out of module declarations. Place library modules and their optional matching module definitions at the source root.
  
  Require schema implementations and their colocated tests to follow the `schemas/*.schema.ts` layout in both the library and app presets.
  
  Check that library module definitions build their root registration with Nest’s `ConfigurableModuleBuilder` and root overrides delegate to that generated class. Keep independent constants in a separate `*.constants.ts` file.
- 6c8703e: Apply implementation naming, role directory, runtime import cycle and MikroORM reference checks to the library preset. Standalone functions belong in matching utility files. Library decorators and constructor factories keep their public names and role-specific filenames.
- e964374: Merge `@nest-boot/eslint-config` and `@nest-boot/eslint-plugin` into `@nest-boot/eslint`. Use `@nest-boot/eslint/app` or `@nest-boot/eslint/library` for the full shared flat configuration presets, or the root `@nest-boot/eslint` plugin export (`configs.recommended`) for Nest Boot custom rules only.
- 98dca9a: Use `nest-boot/<domain>-<rule>` for every Nest Boot ESLint rule. Move `@nest-boot/entity-property-*` to `nest-boot/database-entity-property-*`, `@nest-boot/graphql-field-*` to `nest-boot/graphql-field-*`, and `@nest-boot/queue/processor-name` to `nest-boot/queue-processor-name` in rule settings, inline directives, and suppression files.
  
  To configure rules manually in a flat configuration, register the default export from `@nest-boot/eslint` under `"nest-boot"` (or spread `configs.recommended`).
- c7caffb: Check constructor parameter names against their injected types in the recommended rules and add a dedicated `@nest-boot/eslint/eslint-plugin` preset. Share test conventions, ignore build and coverage directories, and apply type-aware rules only to TypeScript files.
- a246b76: Unify Nest Boot modules around non-global singleton core modules, explicit per-module imports, and a new `@nest-boot/config` package:
  
  - Add `ConfigurableModuleBuilder` and `ConditionalModule` to `@nest-boot/common` so `XxxModule.forRoot(options)` / `XxxModule.forRootAsync(options)` configures options at most once per application, direct `XxxModule` imports share the same singleton `XxxCoreModule` providers, and `ConditionalModule.registerWhen()` conditionally mounts self-contained modules via Nest DI without deadlocking asynchronous configuration.
  - Remove `@Global()` across all `@nest-boot/*` modules. Framework modules now import their `@nest-boot/*` dependencies internally, `forFeature` / `forFeatureAsync` methods self-import their host module, and application feature modules explicitly import the modules whose providers they inject.
  - Add `@nest-boot/config` (`ConfigModule`, `ConfigService`, `registerAs`, and re-exported `@nestjs/config` utilities) with preset `.env` / `.testing.env` loading, variable expansion, caching, `forRoot` / `forRootAsync` overrides, and `forFeature` namespaced configuration factories.
  - Add `QueueModule.forRoot` / `QueueModule.forRootAsync` (`QueueModuleOptions`) to `@nest-boot/queue` and resolve `REDIS_URL`, `QUEUE_PREFIX`, and `SCHEDULE_QUEUE_PREFIX` through `ConfigService` in `@nest-boot/queue` and `@nest-boot/schedule`.
  - Unify `DatabaseModule.forRootAsync` top-level `driverHint` option to `driver` (matching `DatabaseModule.forRoot` and `@mikro-orm/nestjs`) and preserve it as the runtime driver fallback.
  - Move `zod` (`^4.0.0`) from `dependencies` to `peerDependencies` in `@nest-boot/graphql-connection`.
  - Update `@nest-boot/eslint` library and application structure rules to enforce `@nest-boot/common`'s `ConfigurableModuleBuilder` and allow root dynamic module definitions under `src/app/modules/*.module.ts`.

### Patch Changes

- f022724: Clarify `nest-boot/graphql-field-config-from-types` diagnostics by distinguishing missing `@Field` decorators from misaligned `@Field` configurations and mentioning `@HideField()` for properties excluded from the GraphQL schema.
- 28bff9e: Preserve inherited MikroORM column metadata when a subclass redeclares a field for GraphQL.
- 361f26f: Refactor `@nest-boot/eslint` onto the latest standard ESLint plugin toolchain (`@typescript-eslint/utils`, `@typescript-eslint/rule-tester`, `eslint-doc-generator`, and `eslint-plugin-eslint-plugin`), exporting a single standard ESLint v9 plugin object (`{ meta, rules, configs }`), removing custom fixer/decorator/barrel-origin wrappers, and generating verified rule documentation under `docs/rules/`. Also use TypeScript type information in `nest-boot/graphql-field-config-from-types` and `nest-boot/database-entity-property-config-from-types` for custom scalars, constructors, enum objects, instantiated MikroORM column types, `bigint`, and JSON-backed unions, and add explicit `@HideField()` decorators to non-GraphQL credential fields on `Account` and `Session` in `@nest-boot/auth`.
- 9c7bf64: Switch `@nest-boot/hash` to Node.js native `node:crypto` Argon2id with stateless HKDF-SHA256 pepper derivation and remove `@nest-boot/database-hash`:
  
  - `@nest-boot/hash`: replace `@node-rs/argon2` with Node.js 24 built-in `node:crypto` `argon2` and `timingSafeEqual` (zero external native binary dependencies), derive 32-byte Argon2 peppers statelessly on demand via `hkdfSync` under the `"hash"` / `"hash:<context>"` `info` domain (`HashOptions`) for shared `APP_SECRET` domain separation, make `HashService` a pure `@Injectable()` service backed by `@nest-boot/config` `ConfigModule` / `ConfigService` (removing static singleton state, `create()`, and event-loop-blocking `*Sync` methods), return `false` safely on malformed or out-of-bounds PHC strings in `verify()`, and fix `estimateEntropy()` floating-point overflow on long secrets.
  - `@nest-boot/eslint`: remove obsolete `@nest-boot/database-hash` (`HashedProperty`) references from entity property rules after removing `@nest-boot/database-hash`.
- 121ca41: Report redundant MikroORM Opt wrappers on nullable entity properties and preserve nullability when fixing them. Align JavaScript Date properties with datetime columns.
- d0fab4e: Replace standalone RLS policy factories with composable `BaseEntity` mixins and add composite tenant `ManyToOne` decorators:
  
  - `@nest-boot/database`: add `mixinSoftDelete` (`WithSoftDelete`), `mixinTenant`, and `@TenantManyToOne`; expose GraphQL `@ObjectType({ isAbstract: true })` and `@Field()` (`id`, `createdAt`, `updatedAt`) on `BaseEntity`; require `BaseEntity` on entity mixins and rename `Positioned` to `WithPosition`; bump `@mikro-orm/*` to `7.2.13`.
  - `@nest-boot/auth`: add `mixinUser` (`WithUser`), `mixinWorkspace` (`WithWorkspace`), `mixinWorkspaceMember` (`WithWorkspaceMember`), `@UserManyToOne`, `@WorkspaceManyToOne`, and `@WorkspaceMemberManyToOne`.
  - `@nest-boot/custom-field`: require `BaseEntity` in `mixinCustomFields`, mark generated abstract classes with `@ObjectType({ isAbstract: true })`, and adopt `mixinWorkspace`.
  - `@nest-boot/eslint`: recognize `TenantManyToOne`, `UserManyToOne`, `WorkspaceManyToOne`, and `WorkspaceMemberManyToOne` as relation decorators in entity and GraphQL field rules.
