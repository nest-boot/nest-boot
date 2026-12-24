## 8.13.1

### Patch Changes

- 63f0195: Reuse existing PostgreSQL request roles and grants in newly generated initialization migrations so a schema owner with both roles can migrate without CREATEROLE or ADMIN OPTION.

## 8.13.0

### Minor Changes

- b5fd542: Add `normalizeWhere` to combine scalar equalities, fold same-field equality alternatives into `$in`, intersect lists and tighten numeric ranges in MikroORM queries. Use `normalizeUuid` to match standard UUIDs case-insensitively in filters and repository loaders. Repository loaders query other UUID spellings individually so PostgreSQL can match them.

### Patch Changes

- b203c96: Remove the default `activeFile` and `activeDefinition` filters. Direct file queries must specify the owner and `status: FileStatus.READY` for library results. Query active custom field definitions with `deletedAt: null`. Scoped services apply these conditions.
  
  Disable MikroORM filters for built-in repository `load`, `loadBy` and their `OrFail` variants. Database row policies still apply. Use explicit `where` conditions for business restrictions.

## 8.12.0

### Minor Changes

- cb183d8: Keep the `primaryKey` option only on Auth. Auth and session-backed policies support only `uuid` and `bigint` IDs. Replace `DatabaseModule.forFeature` key strategies with MikroORM `@PrimaryKey` mappings on application entities. `DatabaseModule` infers session defaults and SQL casts from mapped columns, treating `bigserial` and `int8` as `bigint`. Set `autoincrement: false` for application-generated bigint IDs. Remove root registrations for CustomField and CustomView and omit `primaryKey` from JobHistory and Jwt options. These modules use UUIDv7 IDs. Migrate affected keys and their references before upgrading.
  
  Rename the `@nest-boot/database` export `primaryKeySql` to `withPrimaryKeyType`. Update imports and calls in RLS policies and triggers.
- e82240c: Expose inherited tenant scope metadata and add `createHistoryEntity` and `HistoryModule.forFeature` for transactional snapshots of MikroORM entities. Each snapshot has a UUIDv7 ID and preserves the source key type. Derive `changedFields` from the current MikroORM change set and capture full snapshots without reading prior history.

### Patch Changes

- e82240c: Extend `database-repository-definition` to replace inherited `this.getEntityManager()` calls with `this.em` inside repositories and report external `repository.getEntityManager()` calls. Inject `EntityManager` directly in services that need it, including `JobHistoryService`.

## 8.11.0

### Minor Changes

- 7026dba: Use `DatabaseSession` in request-context middleware before `"database"` to contribute the initial role and session variables. Contributions combine with the root session factory. Duplicate roles or variable names stop the request before the first fork.
  
  `AuthModule` now initializes HTTP database sessions as `anonymous` with empty identity variables. Auth owns those settings and preserves independent application variables during identity changes. CLI and background contexts keep their existing defaults.

### Patch Changes

- Updated dependencies [845529b]
  - @nest-boot/request-context@8.6.0

## 8.10.0

### Minor Changes

- 2b41762: Configure `primaryKey: { type, generate }` per database feature or independently in Auth, Custom Field, Custom View, File, Job History and JWT. UUIDv7 remains the default. Application-generated UUID, bigint and text keys pass through as strings without ID format checks or case conversion. IDs are generated exclusively by MikroORM `onCreate`. Use `repository.create(data)` for immediate IDs or pass `{ persist: false }` for drafts. Direct construction leaves the ID unset until flush. Native inserts must supply an ID. Built-in relations, policies and triggers follow the configured storage type. The key strategy preserves mapped column names and serialization settings. Custom fields read only stored JSON properties, including IDs such as `constructor`. Existing data and references require an explicit migration when changing key types.
- 2b41762: Accept any string ID in repository lookups, chunk boundaries and GraphQL connection cursors. DataLoader now matches keys exactly, preserving case. Pass IDs in the format returned by the database, such as lowercase UUIDs. The repository sends strings unchanged in a plain `$in` query. A string rejected by the database can fail the entire batch and abort an active transaction.
- 06a7f8e: Add protected `EntityRepository.createLoader()` for custom batched reads. Repository loaders release each batch at dispatch so long-lived managers can reclaim completed batches.
  
  Support `disableIdentityMap` and `refresh` on `load()`, `loadBy()` and both `OrFail` variants. Concurrent reads with matching options now batch even when the identity map is globally disabled. Finish pending reads before switching managers or sessions, since a context change rejects the affected batch.
- f81f802: Add `toSearchableText(input)` to prepare text for native inserts and `$fulltext` queries. It joins the same lowercase tokens as `@SearchableProperty` and returns `null` when the input contains no words.
- ece8127: Use session-backed SQL column defaults for tenant assignment in `mixinTenant`, `mixinWorkspace`, `mixinWorkspaceMember` and `mixinUser`. Omit the column or use SQL `DEFAULT` to assign the current tenant. The insert trigger no longer replaces explicit SQL `NULL` values. Normal column constraints and RLS policies apply.
  
  `DatabaseModule` preserves single-column defaults and comments on shared composite foreign keys in PostgreSQL and PGlite. Standalone MikroORM schema generation can register `mixinSharedColumnSchemaGenerator(SqlSchemaGenerator)` or `mixinSharedColumnSchemaGenerator(PgliteSchemaGenerator)` in `extensions`. Regenerate migrations to install the column defaults and remove the tenant assignment triggers.

### Patch Changes

- a45635f: Replace the shared `FileReference` entity, `FileReferenceRepository` and `replaceFileReferences` with business attachment entities. Extend `mixinWorkspaceFile(BaseEntity)` or `mixinUserFile(BaseEntity)`, declare the scoped relationship and unique constraints, and register each table through `FileModule.forFeature`. Define attachment resolvers and synchronization in the domain. Detaching the last link keeps the file in the library.
  
  For standalone MikroORM, use `createFileMapping` with its discovery callback.
  
  `mixinPosition` preserves static properties of its base. The entity inheritance lint rule supports virtual entities declared with an expression.
- a45635f: Fix inverse collection loading with scoped to-one relations. MikroORM now reads and writes each public reference by primary key, while a hidden mapping enforces the composite foreign key. This removes the runtime patch to the SQL driver's bulk insert method.
  
  Check the generated migration for indexes and unique constraints. To retain the previous column order in a separate `@Index` or `@Unique`, explicitly include the tenant property after the scoped relation. The relation decorator's `index: true` continues to index both columns.

## 8.9.0

### Minor Changes

- 341e185: Align minimum peer versions across Nest Boot packages. Where declared, the new minimums are MikroORM 7.2.13 (core, decorators and SQL), Express 5.3.0, GraphQL.js 17.1.0, ioredis 5.3.2 and Zod 4.2.0. The NestJS adapter for MikroORM keeps its own version range.
- d06d67c: Replace `mixinLoadBy` and `WithLoadBy` with typed `EntityRepository.loadBy(property, value)` and `loadByOrFail(property, value, options?)`. Migrate generated methods such as `loadByEmail(email)` to `loadBy("email", email)`. When a field matches multiple rows, the methods return the visible row with the lowest ID. Primary keys and simple unique fields declared in MikroORM metadata share a direct lookup without sorting or `DISTINCT ON`.
- 341e185: Raise the minimum supported NestJS version to 12.6.0. Applications using NestJS 12.0 through 12.5 should upgrade `@nestjs/common` and `@nestjs/core` together within the NestJS 12 release line.
- a5766eb: Database logs use NestJS Logger with the `Database` context. Filter on `context` and `msg`. MikroORM log categories stay internal. `DatabaseModuleOptions.debug` now accepts only a boolean and defaults to `configService.isDebug`. Replace namespace arrays with `true` to include ordinary queries and an entity discovery summary (`entityCount` and `entities`) or `false` to log only slow queries. Passing `undefined` for `debug` or `slowQueryThreshold` preserves the defaults. The built-in logger keeps SQL, binding values and execution statistics in separate fields. Queries taking at least `slowQueryThreshold` (500 ms by default) emit a separate warning, or an error on failure. Slow query logs include available `params` even with debugging disabled. Redact sensitive values at the logging destination.

### Patch Changes

- d06d67c: Isolate repository batches and managed entities across database scopes. Finish outstanding reads and writes before switching identities.
- Updated dependencies [341e185]
- Updated dependencies [1fbbe58]
- Updated dependencies [efdfd52]
- Updated dependencies [62f5fd1]
- Updated dependencies [e8b7ab7]
- Updated dependencies [250a3c1]
- Updated dependencies [e8b7ab7]
- Updated dependencies [e8b7ab7]
- Updated dependencies [e8b7ab7]
- Updated dependencies [e8b7ab7]
- Updated dependencies [dd003ce]
- Updated dependencies [dd003ce]
- Updated dependencies [250a3c1]
- Updated dependencies [e8b7ab7]
- Updated dependencies [dd003ce]
- Updated dependencies [e8b7ab7]
- Updated dependencies [341e185]
- Updated dependencies [6d5162f]
- Updated dependencies [250a3c1]
  - @nest-boot/graphql@8.5.0
  - @nest-boot/command@8.6.0
  - @nest-boot/config@8.4.0
  - @nest-boot/request-context@8.5.0

## 8.8.0

### Minor Changes

- 04b412d: Register entities through repository providers or feature modules. Default entity and migration directory scans are removed.
  
  Built-in Seeder support, the `nb database seeder` commands and both `fresh --seed` options are removed.
  
  The Vite plugin builds `src/cli.ts` without creating a separate database directory. Import the generated migration index in the CLI entry. The command runner no longer installs a process-wide MikroORM import hook.
- c3e33d9: Pass an array of Nest modules to `CommandFactory.run()` to include CLI-only features alongside the application module.
  
  Register ordered MikroORM migration classes with `DatabaseModule.forFeature({ migrations })` in the CLI. Replace the old `migrationsList` option on root and feature registrations with this single entry point.
  
  `nb database migration create` now accepts only `--initial` and `--dump`. Remove `--name`, `--path` and `--blank` from existing scripts.
  
  When `nb database migration init` or `create` writes a TypeScript migration, it rebuilds a statically imported `migrations` array in filename order. Commit the generated `index.ts` alongside the migrations and rebuild the CLI.

### Patch Changes

- 127266b: Scope request-context middleware to each Nest application. Upgrade these packages together. Replace static `RequestContext.registerMiddleware(...)` calls with `use(...)` on the `RequestContextMiddlewareManager` exported by `RequestContextModule`.
  
  Built-in entrypoints provide the application automatically. In standalone workers and tests, pass `moduleRef: app.get(ModuleRef)` to `RequestContext.run` to run application middleware. Detached roots retain the current application and start with fresh request data.
- Updated dependencies [127266b]
- Updated dependencies [04b412d]
- Updated dependencies [c3e33d9]
- Updated dependencies [cc297ab]
- Updated dependencies [1dbc24e]
  - @nest-boot/request-context@8.4.0
  - @nest-boot/command@8.5.0
  - @nest-boot/graphql@8.4.0

## 8.7.0

### Minor Changes

- 5436816: Use MikroORM's native `MetadataProvider` by default. Bundled entities no longer require TypeScript sources or declaration files. Specify column types, nullability and relation targets explicitly. Applications that rely on source inference can install `@mikro-orm/reflection` and pass `metadataProvider: TsMorphMetadataProvider` to `DatabaseModule.forRoot()`.

### Patch Changes

- Updated dependencies [93c4e7d]
- Updated dependencies [f7f07b1]
- Updated dependencies [35740db]
- Updated dependencies [3edd3ee]
  - @nest-boot/request-context@8.3.0
  - @nest-boot/graphql@8.3.0
  - @nest-boot/common@8.3.0
  - @nest-boot/command@8.4.0

## 8.6.1

### Patch Changes

- f79ac3f: **Breaking change in v8.** Calls such as `get<string>("APP_URL")` now fail to compile. Remove the type argument when reading environment variables. `ConfigService.get(key)` returns `string | undefined` and `ConfigService.getOrThrow(key)` returns `string`. Convert values such as ports in the caller. Pass defaults as strings, for example `Number(ConfigService.get("PORT", "4000"))`.
- 0501dfe: Remove the unused direct dependency on `@nest-boot/config` from `@nest-boot/graphql-rate-limit`. Remove the unused `dotenv` development dependency and the duplicate development declaration for `dataloader` from `@nest-boot/database`.
- Updated dependencies [f79ac3f]
- Updated dependencies [9573a7d]
- Updated dependencies [0501dfe]
  - @nest-boot/config@8.3.0
  - @nest-boot/graphql@8.2.1
  - @nest-boot/common@8.2.1

## 8.6.0

### Minor Changes

- a12cbd2: Remove `subscribers` from `DatabaseModuleOptions` (rejecting runtime `subscribers` options in `resolveDatabaseOptions`) in favor of `@Injectable()` `EventSubscriber` providers that register themselves via `em.getEventManager().registerSubscriber(this)` inside their owning domain module, and add `subscribers/*.subscriber.ts` role and layer-boundary checks to `@nest-boot/eslint/app`.
- a2937fc: Register `@Repository(Entity)` classes directly in Nest module `providers` and optionally export them by class. Import `DatabaseModule` to supply the entity manager. Nest Boot discovers the entities and shares MikroORM's cached repository instances.
  
  Remove the `repositories` option from `forFeature` and `forFeatureAsync` and retire the ESLint rules that prohibited direct registration and repository exports.
  
  Extend `database-repository-definition` to flag explicit constructors, Nest property injection, and static members that conflict with repository provider registration.
- 3f052af: Mount metrics and health HTTP endpoints with `forRoot()` or `forRootAsync()`. Configure their paths and class decorators at registration time. Bare imports provide services and registries without mounting routes.
  
  Applications that register the exported controllers directly must supply their module route prefix. The controllers now handle GET at the module root.
- bc9a1c9: Use repositories for service persistence and remove the legacy ESLint suppressions. Support repository bindings for optionally mapped entities and explicit database sessions. Export the auth repositories used by application services. Applications that construct services manually must supply their repository dependencies. Nest-managed callers can continue injecting services as before.
- 445bc32: Rename entity capability interfaces to `HasUser`, `HasWorkspace`, `HasWorkspaceMember`, `HasPosition`, and `HasSoftDelete`. Replace the corresponding `With` imports with `Has` imports. File reference owners use the renamed interfaces with the same scope and nullability requirements.
  
  Mixin functions, generated class names, and composed types such as `WithLoadBy` keep their existing names.
- e69f217: Standardize root registration for configurable modules and remove redundant registration overrides. Register modules once with `forRoot()` or `forRootAsync(...)` in the application root and import static modules or `forFeature(...)` in feature modules. The app ESLint preset checks direct Nest Boot imports in the root module. ESLint can add `.forRoot()` to an unambiguous inline root import when the method accepts no arguments. Only `src/app/app.module.ts` may call `forRoot()` or `forRootAsync()`.
- 9f5919e: Export `getResourceOwnerType()` to read the entity class declared by `mixinTenant`. Personal and workspace files now declare their owners through the user and workspace mixins, preserving shared table access and orphan cleanup. Scoped file list criteria now accept the columns mapped by their file subtype, including in nested conditions. Define independent connections for `File`, `UserFile`, and `WorkspaceFile`.

### Patch Changes

- 6ed3012: Register driver-specific MikroORM and EntityManager aliases through dynamic module providers without changing DatabaseCoreModule metadata.
- b047351: Add the `nest-boot/graphql-require-description` ESLint rule to `@nest-boot/eslint` and add comprehensive GraphQL SDL descriptions across framework object types, interfaces, input types, enums (including enum values), connections, fields, queries, mutations, and arguments.
- 36e6a04: Show each `forFeature()` and `forFeatureAsync()` registration as `DatabaseFeatureModule` in Nest startup logs. Each registration keeps its own configuration and discovery hooks.
- 2264791: Register infrastructure health indicators through the shared health registry. Synchronous and asynchronous module options still support `healthCheck: false`. Call `HealthCheckModule.forRoot()` to expose the HTTP endpoint.
- Updated dependencies [97e13cc]
- Updated dependencies [211fa43]
- Updated dependencies [f486f9d]
- Updated dependencies [facfa9d]
- Updated dependencies [af39c37]
- Updated dependencies [3c9d9e2]
- Updated dependencies [b44809d]
- Updated dependencies [8ce7fb7]
- Updated dependencies [2924dea]
- Updated dependencies [60b0183]
- Updated dependencies [af39c37]
- Updated dependencies [3f052af]
- Updated dependencies [0d798eb]
- Updated dependencies [3f71adf]
- Updated dependencies [07b2bc2]
- Updated dependencies [fbd73f0]
- Updated dependencies [e69f217]
- Updated dependencies [5045088]
  - @nest-boot/command@8.3.0
  - @nest-boot/common@8.2.0
  - @nest-boot/graphql@8.2.0
  - @nest-boot/health-check@8.2.0
  - @nest-boot/request-context@8.2.0
  - @nest-boot/config@8.2.0

## 8.5.0

### Minor Changes

- 70c4c74: Automatically mount `HealthCheckModule` from `DatabaseModule`, `RedisModule`, and `QueueModule` via `ConditionalModule` unless `healthCheck: false` is configured, add `enabled?: boolean` to `HealthCheckModuleOptions`, replace `@nestjs/terminus` with a built-in `HealthIndicatorService` and `HealthCheckService`, internalize `DatabaseHealthIndicator`, `RedisHealthIndicator`, and `QueueHealthIndicator`, and remove `MailerHealthIndicator` from `@nest-boot/mailer`.
- 6225e57: Export a PostgreSQL BaseEntity with application-generated UUIDv7 primary keys and millisecond-precision creation and update timestamps. Direct SQL inserts into tables using this base must supply an ID.
- dedddc3: Replace `EntityService`, `IdEntity`, `@InjectRepository`, and `getRepositoryToken` with `EntityRepository` (`load`, `loadOrFail`, `findOneOrFail`, `chunkById`), `mixinLoadBy` (`LoadablePropertyKey`, `WithLoadBy`), `@Repository(Entity)`, and `DatabaseModule.forFeature({ repositories })` / `forFeatureAsync({ repositories })` (constraining `EntityRepository`, `@Repository`, `ChunkByIdOptions`, and `IdOrEntity` to `BaseEntity`), configure `entityRepository: EntityRepository` and `findOneOrFailHandler` by default, and enforce `nest-boot/database-no-repository-lookup`, `nest-boot/database-repository-definition`, `nest-boot/database-repository-registration`, `nest-boot/database-prefer-repository` (covering all repository-provided methods), `app-structure/no-repository-export`, `entity-base-class`, and `Entry -> Service -> Repository -> Model` architectural boundaries in `@nest-boot/eslint`.
- d9520e8: Unify `DatabaseModule.forFeature(options)` and `DatabaseModule.forFeatureAsync(options)` around object-based feature options (`{ entities?, discovery?, contextName? }`) via `DatabaseModuleFeatureOptions` and `DatabaseModuleFeatureAsyncOptions`, replacing `MikroOrmModuleFeatureOptions` and legacy entity-array arguments or factory return values. Feature registrations are scoped to the current Nest application through `DatabaseFeatureRegistry`, support hook-only registrations without `entities`, and execute `discovery.afterDiscovered` hooks before the root connection hook regardless of `autoLoadEntities`.
- 06d04d6: Re-export DatabaseModule from synchronous and asynchronous database feature registrations. The recommended ESLint rule `nest-boot/database-no-redundant-module-import` uses this contract to remove redundant imports directly from module metadata.
  
  The app preset also reports database module re-exports from domain modules.
  
  Tests that replace the entire DatabaseModule through Nest’s overrideModule must switch to overriding the ORM provider when importing database features.
- 7bee151: Add `generatePositions` to generate lexicographically ordered fractional keys and `mixinPosition` to store them on MikroORM entities with matching PostgreSQL sort order.
- 27edd19: Add the `nb database migration init` command to generate `Migration00000000000000` for provisioning shared `anonymous` and `authenticated` request roles, schema usage, and default privileges before entity migrations.
- ddc2b95: Resolve runtime environment configuration via `@nest-boot/config` (`ConfigModule` and required `ConfigService` injection) and normalize pure module option defaults centrally in each package's `MODULE_OPTIONS_TOKEN` provider (keeping runtime ORM/SDK driver and store initialization in `MIKRO_ORM_MODULE_OPTIONS` and `Mastra` factories) so services only inject resolved `ModuleOptions`, and remove `API_KEY_PREFIX` (`@nest-boot/auth`) along with the legacy `getDatabaseConfig` (`@nest-boot/database`), `loadConfigFromEnv` (`@nest-boot/redis`), and `GRAPHQL_COMPLEXITY_MODULE_OPTIONS_TOKEN` (`@nest-boot/graphql-rate-limit`) public exports.
- c79c470: Support `property.nullable` (and `deleteRule: "set null"` when `nullable: true`) in `mixinTenant`, `mixinUser`, `mixinWorkspace`, and `mixinWorkspaceMember`.
- d0fab4e: Replace standalone RLS policy factories with composable `BaseEntity` mixins and add composite tenant `ManyToOne` decorators:
  
  - `@nest-boot/database`: add `mixinSoftDelete` (`WithSoftDelete`), `mixinTenant`, and `@TenantManyToOne`; expose GraphQL `@ObjectType({ isAbstract: true })` and `@Field()` (`id`, `createdAt`, `updatedAt`) on `BaseEntity`; require `BaseEntity` on entity mixins and rename `Positioned` to `WithPosition`; bump `@mikro-orm/*` to `7.2.13`.
  - `@nest-boot/auth`: add `mixinUser` (`WithUser`), `mixinWorkspace` (`WithWorkspace`), `mixinWorkspaceMember` (`WithWorkspaceMember`), `@UserManyToOne`, `@WorkspaceManyToOne`, and `@WorkspaceMemberManyToOne`.
  - `@nest-boot/custom-field`: require `BaseEntity` in `mixinCustomFields`, mark generated abstract classes with `@ObjectType({ isAbstract: true })`, and adopt `mixinWorkspace`.
  - `@nest-boot/eslint`: recognize `TenantManyToOne`, `UserManyToOne`, `WorkspaceManyToOne`, and `WorkspaceMemberManyToOne` as relation decorators in entity and GraphQL field rules.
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
- 6c8703e: Align library implementations with the shared ESLint preset while preserving package exports. Declare MikroORM reference options explicitly on auth entity relations.
- Updated dependencies [3f52d8a]
- Updated dependencies [70c4c74]
- Updated dependencies [5c2a6bf]
- Updated dependencies [97fad07]
- Updated dependencies [53075d1]
- Updated dependencies [d902914]
- Updated dependencies [ec31b0c]
- Updated dependencies [043a007]
- Updated dependencies [79d781a]
- Updated dependencies [043a007]
- Updated dependencies [f47d828]
- Updated dependencies [6c8703e]
- Updated dependencies [ddc2b95]
- Updated dependencies [90b8a84]
- Updated dependencies [495015d]
- Updated dependencies [a246b76]
- Updated dependencies [169da36]
  - @nest-boot/command@8.2.0
  - @nest-boot/graphql@8.1.0
  - @nest-boot/health-check@8.1.0
  - @nest-boot/common@8.1.0
  - @nest-boot/request-context@8.1.0
  - @nest-boot/config@8.1.0

## 8.4.0

### Minor Changes

- 5fb9ad8: Ignore the `mastra` schema by default in `schemaGenerator.ignoreSchema` for both `DatabaseModule` and `getDatabaseConfig()`, preserving the default when partial `schemaGenerator` options are supplied while allowing explicit `ignoreSchema` overrides.

## 8.3.0

### Minor Changes

- 783c5cd: Use space-separated paths for all built-in CLI commands. Run database commands
  as `nb database create`, `nb database migration create`,
  `nb database schema update`, or `nb database seeder run`, and start queue
  consumers with `nb queue start`. Update existing scripts to separate command
  words with spaces; colon-separated command paths are no longer registered.
  
  Entering a valid command prefix, such as `nb database` or
  `nb database migration`, now lists matching subcommands and exits successfully
  without executing any of them. Existing complete command paths retain priority.

### Patch Changes

- Updated dependencies [783c5cd]
  - @nest-boot/command@8.1.0

## 8.2.0

### Minor Changes

- 5278540: Add built-in `nb database:*` commands for database creation, migrations, schema management, and seeders. Commands use the application's initialized ORM, return CLI exit codes, and close resources through CommandFactory. Schema create/update/drop print SQL unless `--run` is supplied.
  
  Enable module entity auto-loading by default and add `DatabaseModule.forFeatureAsync` for configuration-dependent entity registration before ORM initialization. Include migration and seeder extensions in framework defaults. The database package now requires `@nest-boot/command`.
  
  AuthModule automatically registers its existing entities with DatabaseModule, including asynchronous module options. Remove `withAuthDatabaseConfig` and use the application CLI module graph for database commands. Auth now requires the DatabaseModule integration. QueueApiModule automatically registers its Job history entity. Move custom standalone MikroORM configuration into DatabaseModule; the example removes its config file and switches migration/seeder scripts to `nb`.
- 9c70019: Add `onFullTextCreate` and `onFullTextUpdate` for native MikroORM full-text properties. Accept a source name or source name array, produce one lowercase segmented string, clear empty values, and preserve targets across unrelated updates. Export `tokenizer` and `whenChanged` for reusable tokenization and dependency guards.
  
  Add `SearchableProperty` as shorthand for `FullTextType`, a full-text index, and both lifecycle handlers. Infer the entity type from the decorated class and check source names without explicit type arguments. Its options exclude the internally managed `type`, `index`, `onCreate`, and `onUpdate` settings.
  
  Adapt entity lint rules to searchable property options, nullable and initializer inference, decorator aliases and namespace imports. Preserve native full-text types and callbacks while removing redundant `Property` and `SearchableProperty` type arguments so the entity type is inferred from its class.
  
  Enable `entity-property-no-spread` to require explicit options in entity field decorators. Report shared configuration spreads without automatically expanding them, and preserve existing spreads when removing redundant native decorator type arguments.
  
  Rename the entity definite-assignment rule to `entity-property-definite-assignment` for consistent entity property naming. Update the rule key in custom ESLint configurations; the shared config uses the new name.
  
  Reject derived updates when a required source property has not been loaded or explicitly assigned, preventing partial entity updates from discarding combined full-text tokens. Preserve the original options object, comments, and quoted keys when only removing a redundant native decorator generic.

## 8.1.1

### Patch Changes

- 93e48df: Fix VectorType compatibility with MikroORM 7.2 public types by implementing the custom type directly and removing the pgvector Node.js dependency. Preserve null and undefined values and property-level dimension precedence. Reject empty vectors, non-finite numbers, malformed vector text, and invalid dimensions before sending them to the database. The PostgreSQL vector extension is still required.

## 8.1.0

### Minor Changes

- 2d898a6: Rename the database configuration loader from loadConfigFromEnv() to getDatabaseConfig(), removing the old export. Update imports and calls to use getDatabaseConfig(). Add withAuthDatabaseConfig(config) to register built-in Auth entities for runtime and CLI discovery without manual array construction. The helpers preserve application configuration, return new objects and deduplicate entity registrations. Compose them with Queue's withQueueDatabaseConfig and reuse the configuration factory in DatabaseModule.forRootAsync; the example no longer needs any casts.

## 8.0.5 (2026-10-10)

### 🚀 Features

- ⚠️  release Nest Boot v8 ([#413](https://github.com/nest-boot/nest-boot/pull/413))
- 升级 Nest.js 到 v11 ([14895ac9](https://github.com/nest-boot/nest-boot/commit/14895ac9))
- 添加 @SearchableProperty 语法糖 ([b3ca0ad8](https://github.com/nest-boot/nest-boot/commit/b3ca0ad8))
- 支持 @Transactional 装饰器控制方法是否启用事务 ([7760eecf](https://github.com/nest-boot/nest-boot/commit/7760eecf))
- 请求上下文中间件支持使用依赖控制顺序 ([#122](https://github.com/nest-boot/nest-boot/pull/122))
- RequestContext.type 属性，认证守卫数据库查询移动到请求上下文中间件实现。 ([#120](https://github.com/nest-boot/nest-boot/pull/120))
- 支持请求级别事务 ([#108](https://github.com/nest-boot/nest-boot/pull/108))
- 心跳检查支持自定义检测 SQL 语句 ([#100](https://github.com/nest-boot/nest-boot/pull/100))
- updating dependency packages ([#59](https://github.com/nest-boot/nest-boot/pull/59))
- ⚠️  refactoring based on MikroORM v6 ([8a9bdcae](https://github.com/nest-boot/nest-boot/commit/8a9bdcae))
- Can ignore importing the RequestContextModule ([#37](https://github.com/nest-boot/nest-boot/pull/37))
- **queue:** 队列增加 @Consumer 装饰器并添加示例 ([#14](https://github.com/nest-boot/nest-boot/pull/14))
- **search:** 搜索语法支持字段别名，并添加一个 pg 全文搜索示例。 ([42aa26b6](https://github.com/nest-boot/nest-boot/commit/42aa26b6))
- database 和 redis 健康检查自动注入 ([76822e0f](https://github.com/nest-boot/nest-boot/commit/76822e0f))
- 调度改为依赖队列实现，升级依赖。 ([1c0280d4](https://github.com/nest-boot/nest-boot/commit/1c0280d4))
- 拆分 queue-dashboard，移除 swc 因为不支持生成 d.ts ([84638281](https://github.com/nest-boot/nest-boot/commit/84638281))
- ⚠️  升级到 Nest.js v10 并启用 SWC ([d295aa04](https://github.com/nest-boot/nest-boot/commit/d295aa04))
- **database:** 添加软删除装饰器 ([267848e5](https://github.com/nest-boot/nest-boot/commit/267848e5))
- 调整 Search 和 GraphQL 模块类型并更新依赖 ([8aa1cdd3](https://github.com/nest-boot/nest-boot/commit/8aa1cdd3))
- RequestContext 支持中间件，队列不用再手工注入上下文。 ([497e887c](https://github.com/nest-boot/nest-boot/commit/497e887c))
- 添加队列仪表盘，并升级依赖 ([964818a9](https://github.com/nest-boot/nest-boot/commit/964818a9))
- 添加队列模块，重构定时任务和数据库入口 ([2ec92163](https://github.com/nest-boot/nest-boot/commit/2ec92163))
- 添加定时任务调度模块并升级依赖 ([21ec6b0c](https://github.com/nest-boot/nest-boot/commit/21ec6b0c))
- ⚠️  拆分 CommonModule 为 RequestContextModule 和 LoggerModule ([311ce896](https://github.com/nest-boot/nest-boot/commit/311ce896))
- ⚠️  v4.0.0 ([f13d7e6d](https://github.com/nest-boot/nest-boot/commit/f13d7e6d))
- 重构 ([eedb426a](https://github.com/nest-boot/nest-boot/commit/eedb426a))
- 更新搜索语法解析器 ([fc237516](https://github.com/nest-boot/nest-boot/commit/fc237516))
- 升级依赖并支持搜索语法 ([52ca0952](https://github.com/nest-boot/nest-boot/commit/52ca0952))
- ⚠️  update nest.js v9.x ([dc0e72ca](https://github.com/nest-boot/nest-boot/commit/dc0e72ca))
- migration format ([f541e881](https://github.com/nest-boot/nest-boot/commit/f541e881))
- database config util ([16de263a](https://github.com/nest-boot/nest-boot/commit/16de263a))
- ⚠️  Mikro ORM ([48b6229d](https://github.com/nest-boot/nest-boot/commit/48b6229d))
- add tenant module ([be71e8fa](https://github.com/nest-boot/nest-boot/commit/be71e8fa))
- Independent search engine ([#1](https://github.com/nest-boot/nest-boot/pull/1))
- yarn ([73845d8f](https://github.com/nest-boot/nest-boot/commit/73845d8f))

### 🩹 Fixes

- 移除 database 和 health-check 模块并格式化代码 ([49659ef9](https://github.com/nest-boot/nest-boot/commit/49659ef9))
- 升级依赖 ([528189ef](https://github.com/nest-boot/nest-boot/commit/528189ef))
- 更新 @nest-boot/tsconfig 依赖版本为 workspace:* ([4052974e](https://github.com/nest-boot/nest-boot/commit/4052974e))
- 移除 @nest-boot/common 依赖及相关配置，更新工作流以简化发布流程 ([#147](https://github.com/nest-boot/nest-boot/pull/147))
- Update dependencies across multiple packages to latest versions. ([#137](https://github.com/nest-boot/nest-boot/pull/137))
- 关闭数据库连接前先回滚所有活动的事务。 ([#128](https://github.com/nest-boot/nest-boot/pull/128))
- 修复在应用关闭时没有断开数据库连接 ([#116](https://github.com/nest-boot/nest-boot/pull/116))
- 修复 SqlEntityManager 未别名到 EntityManager ([#114](https://github.com/nest-boot/nest-boot/pull/114))
- 改为使用 RequestContext 方式包装请求事务，以兼容 GraphQL。 ([#110](https://github.com/nest-boot/nest-boot/pull/110))
- 暴露健康检查配置 ([#102](https://github.com/nest-boot/nest-boot/pull/102))
- deps ([#46](https://github.com/nest-boot/nest-boot/pull/46))
- remove event-emitter, use tsc build ([#42](https://github.com/nest-boot/nest-boot/pull/42))
- **database:** nO_COLOR to MIKRO_ORM_NO_COLOR prevent conflict ([2fc193f5](https://github.com/nest-boot/nest-boot/commit/2fc193f5))
- **database:** 去除 MikroORM 自带的 RequestContext，以优化性能。 ([2c39df4a](https://github.com/nest-boot/nest-boot/commit/2c39df4a))
- **auth:** 修正依赖 ([2ca190c5](https://github.com/nest-boot/nest-boot/commit/2ca190c5))
- **database:** 修正 forFeature 类型 ([30c3bd19](https://github.com/nest-boot/nest-boot/commit/30c3bd19))
- 更新依赖 ([9919c1e7](https://github.com/nest-boot/nest-boot/commit/9919c1e7))
- 更新依赖，graphql 和 search 恢复统计总数。 ([564f121a](https://github.com/nest-boot/nest-boot/commit/564f121a))
- 优化关闭 debug 的情况下也会输出日志 ([b36e02ec](https://github.com/nest-boot/nest-boot/commit/b36e02ec))
- 调整 Database 注册中间件 ([3c19164b](https://github.com/nest-boot/nest-boot/commit/3c19164b))
- 更新依赖 ([57198054](https://github.com/nest-boot/nest-boot/commit/57198054))
- 升级依赖，修复 GraphQL 查询不支持嵌套字段 ([324b6c67](https://github.com/nest-boot/nest-boot/commit/324b6c67))
- 修复搜索模块不能关联查询 ([3e6bed3f](https://github.com/nest-boot/nest-boot/commit/3e6bed3f))
- 使用 semantic-release ([c1b26504](https://github.com/nest-boot/nest-boot/commit/c1b26504))
- 修改包名 ([0853686a](https://github.com/nest-boot/nest-boot/commit/0853686a))
- update ([7bfb6067](https://github.com/nest-boot/nest-boot/commit/7bfb6067))
- 重构 ([6d260a07](https://github.com/nest-boot/nest-boot/commit/6d260a07))
- 升级依赖，Search 使用 Repository ([b0e57c5b](https://github.com/nest-boot/nest-boot/commit/b0e57c5b))
- **database:** update peer dependencies ([93c6e242](https://github.com/nest-boot/nest-boot/commit/93c6e242))
- update deps ([264e9a5f](https://github.com/nest-boot/nest-boot/commit/264e9a5f))
- update ([eb0d7674](https://github.com/nest-boot/nest-boot/commit/eb0d7674))
- use yarn ([eae365ba](https://github.com/nest-boot/nest-boot/commit/eae365ba))
- fix version ([cb0399a5](https://github.com/nest-boot/nest-boot/commit/cb0399a5))
- update ([5da4ccb6](https://github.com/nest-boot/nest-boot/commit/5da4ccb6))
- update ([93dc335a](https://github.com/nest-boot/nest-boot/commit/93dc335a))
- use turborepo ([b7245ba8](https://github.com/nest-boot/nest-boot/commit/b7245ba8))
- update deps ([f8b3664c](https://github.com/nest-boot/nest-boot/commit/f8b3664c))
- update deps ([ffc2dd30](https://github.com/nest-boot/nest-boot/commit/ffc2dd30))
- fix deps ([0b27785a](https://github.com/nest-boot/nest-boot/commit/0b27785a))
- fix sql-formatter deps ([61eb8f42](https://github.com/nest-boot/nest-boot/commit/61eb8f42))
- update deps ([41adaffa](https://github.com/nest-boot/nest-boot/commit/41adaffa))
- use workspace deps ([8ef440b6](https://github.com/nest-boot/nest-boot/commit/8ef440b6))
- update deps ([a08f25d6](https://github.com/nest-boot/nest-boot/commit/a08f25d6))
- fix dependencies ([fd0068b0](https://github.com/nest-boot/nest-boot/commit/fd0068b0))
- fix dependencies ([e30eb305](https://github.com/nest-boot/nest-boot/commit/e30eb305))
- build error ([7ea68012](https://github.com/nest-boot/nest-boot/commit/7ea68012))
- compatible with semantic-release ([94aa63cd](https://github.com/nest-boot/nest-boot/commit/94aa63cd))

### ⚠️  Breaking Changes

- release Nest Boot v8  ([#413](https://github.com/nest-boot/nest-boot/pull/413))
- refactoring based on MikroORM v6  ([8a9bdcae](https://github.com/nest-boot/nest-boot/commit/8a9bdcae))
  MikroORM v6
- 升级到 Nest.js v10 并启用 SWC  ([d295aa04](https://github.com/nest-boot/nest-boot/commit/d295aa04))
  升级到 Nest.js v10 并启用 SWC
- 拆分 CommonModule 为 RequestContextModule 和 LoggerModule  ([311ce896](https://github.com/nest-boot/nest-boot/commit/311ce896))
  拆分 CommonModule 为 RequestContextModule 和 LoggerModule
- v4.0.0  ([f13d7e6d](https://github.com/nest-boot/nest-boot/commit/f13d7e6d))
  v4.0.0
- update nest.js v9.x  ([dc0e72ca](https://github.com/nest-boot/nest-boot/commit/dc0e72ca))
  it breaks something
- Mikro ORM  ([48b6229d](https://github.com/nest-boot/nest-boot/commit/48b6229d))
  Mikro ORM

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4
- Updated @nest-boot/eslint-config to 8.0.2
- Updated @nest-boot/eslint-plugin to 8.0.1
- Updated @nest-boot/health-check to 8.0.2
- Updated @nest-boot/tsconfig to 8.0.0

### ❤️ Thank You

- d4rkcr0w
- D4rkCr0w
- Xudong Huang @xudongcc

## 8.0.5-beta.6 (2026-10-10)

This was a version bump only for @nest-boot/database to align it with other projects, there were no code changes.

## 8.0.5-beta.5 (2026-10-10)

### 🚀 Features

- ⚠️  **runtime:** require Node 24.21 and validate packed consumers ([#406](https://github.com/nest-boot/nest-boot/pull/406))

### ⚠️  Breaking Changes

- **runtime:** require Node 24.21 and validate packed consumers  ([#406](https://github.com/nest-boot/nest-boot/pull/406))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4-beta.3
- Updated @nest-boot/eslint-config to 8.0.2-beta.4
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.5
- Updated @nest-boot/health-check to 8.0.2-beta.4
- Updated @nest-boot/tsconfig to 8.0.0-beta.5

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.5-beta.4 (2026-10-10)

### 🩹 Fixes

- **deps:** upgrade production dependencies and Nodemailer 10 ([#405](https://github.com/nest-boot/nest-boot/pull/405))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4-beta.2
- Updated @nest-boot/health-check to 8.0.2-beta.3

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.5-beta.3 (2026-10-10)

### 🚀 Features

- **eslint-config:** adopt JSDoc and retire TypeDoc ([#404](https://github.com/nest-boot/nest-boot/pull/404))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4-beta.1
- Updated @nest-boot/eslint-config to 8.0.2-beta.3
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.4
- Updated @nest-boot/health-check to 8.0.2-beta.2

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.5-beta.2 (2026-10-10)

### 🩹 Fixes

- **release:** recover incomplete npm publications ([#403](https://github.com/nest-boot/nest-boot/pull/403))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.5-beta.1 (2026-10-09)

### 🚀 Features

- **database:** add automatic database health checks ([#400](https://github.com/nest-boot/nest-boot/pull/400))

### 🧱 Updated Dependencies

- Updated @nest-boot/health-check to 8.0.2-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.5-beta.0 (2026-10-09)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.4-beta.0
- Updated @nest-boot/eslint-config to 8.0.2-beta.2
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.3

## 8.0.4-beta.1 (2026-10-09)

### 🚀 Features

- ⚠️  **database:** rename database integration packages and APIs ([#397](https://github.com/nest-boot/nest-boot/pull/397))

### 🩹 Fixes

- 移除 database 和 health-check 模块并格式化代码 ([49659ef9](https://github.com/nest-boot/nest-boot/commit/49659ef9))
- 升级依赖 ([528189ef](https://github.com/nest-boot/nest-boot/commit/528189ef))

### ⚠️  Breaking Changes

- **database:** rename database integration packages and APIs  ([#397](https://github.com/nest-boot/nest-boot/pull/397))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.3-beta.0
- Updated @nest-boot/eslint-config to 8.0.2-beta.1
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.2

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.4-beta.0 (2026-09-23)

### 🩹 Fixes

- **eslint-plugin:** generate valid MikroORM 7 decorator imports ([#370](https://github.com/nest-boot/nest-boot/pull/370))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.2-beta.0
- Updated @nest-boot/eslint-config to 8.0.2-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.3-beta.3 (2026-09-20)

### 🩹 Fixes

- **mikro-orm:** hydrate entity service references ([#342](https://github.com/nest-boot/nest-boot/pull/342))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.3-beta.2 (2026-09-19)

### 🚀 Features

- ⚠️  **auth:** unify auth entities, services and GraphQL APIs ([#331](https://github.com/nest-boot/nest-boot/pull/331))

### ⚠️  Breaking Changes

- **auth:** unify auth entities, services and GraphQL APIs  ([#331](https://github.com/nest-boot/nest-boot/pull/331))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.1-beta.0
- Updated @nest-boot/eslint-config to 8.0.1-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.0
- Updated @nest-boot/tsconfig to 8.0.0-beta.4

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.3-beta.1 (2026-09-16)

### 🚀 Features

- ⚠️  **mikro-orm:** adopt native RLS and remove the custom RLS package ([#329](https://github.com/nest-boot/nest-boot/pull/329))

### ⚠️  Breaking Changes

- **mikro-orm:** adopt native RLS and remove the custom RLS package  ([#329](https://github.com/nest-boot/nest-boot/pull/329))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.3-beta.0 (2026-09-08)

### 🚀 Features

- ⚠️  **auth:** rebuild authentication and authorization ([#316](https://github.com/nest-boot/nest-boot/pull/316))
- ⚠️  **mikro-orm:** replace MySQL and SQLite with PGlite ([#326](https://github.com/nest-boot/nest-boot/pull/326))

### 🩹 Fixes

- **release:** keep beta releases on the v8 line ([#328](https://github.com/nest-boot/nest-boot/pull/328))

### ⚠️  Breaking Changes

- **auth:** rebuild authentication and authorization  ([#316](https://github.com/nest-boot/nest-boot/pull/316))
- **mikro-orm:** replace MySQL and SQLite with PGlite  ([#326](https://github.com/nest-boot/nest-boot/pull/326))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 9.0.0-beta.1 (2026-09-08)

### 🚀 Features

- ⚠️  **auth:** rebuild authentication and authorization ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### ⚠️  Breaking Changes

- **auth:** rebuild authentication and authorization  ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.0-beta.6
- Updated @nest-boot/eslint-config to 8.0.0-beta.3
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.3
- Updated @nest-boot/tsconfig to 8.0.0-beta.3

### ❤️ Thank You

- Xudong Huang @xudongcc

## 9.0.0-beta.0 (2026-09-07)

### 🚀 Features

- ⚠️  **mikro-orm:** replace MySQL and SQLite with PGlite ([#326](https://github.com/nest-boot/nest-boot/pull/326))

### ⚠️  Breaking Changes

- **mikro-orm:** replace MySQL and SQLite with PGlite  ([#326](https://github.com/nest-boot/nest-boot/pull/326))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.2 (2026-09-07)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.0-beta.5

## 8.0.1 (2026-09-04)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.0-beta.4

# 8.0.0 (2026-09-01)

### 🚀 Features

- ⚠️  migrate to NestJS 12 and ESM ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### ⚠️  Breaking Changes

- migrate to NestJS 12 and ESM  ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.0-beta.3

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.0-beta.2 (2026-08-31)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.0-beta.2
- Updated @nest-boot/eslint-config to 8.0.0-beta.2
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.2
- Updated @nest-boot/tsconfig to 8.0.0-beta.2

## 8.0.0-beta.1 (2026-08-31)

### 🚀 Features

- ⚠️  migrate to NestJS 12 and ESM ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### ⚠️  Breaking Changes

- migrate to NestJS 12 and ESM  ([#312](https://github.com/nest-boot/nest-boot/issues/312))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 8.0.0-beta.1
- Updated @nest-boot/eslint-config to 8.0.0-beta.1
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.1
- Updated @nest-boot/tsconfig to 8.0.0-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.7.7 (2026-08-31)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.6
- Updated @nest-boot/eslint-config to 7.3.5
- Updated @nest-boot/eslint-plugin to 7.2.5
- Updated @nest-boot/tsconfig to 7.3.5

## 7.7.6 (2026-08-29)

### 🩹 Fixes

- **mikro-orm:** batch entity service operations per context ([#308](https://github.com/nest-boot/nest-boot/pull/308))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.7.5 (2026-08-29)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.5
- Updated @nest-boot/eslint-config to 7.3.4
- Updated @nest-boot/eslint-plugin to 7.2.4
- Updated @nest-boot/tsconfig to 7.3.4

## 7.7.4 (2026-08-29)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.4
- Updated @nest-boot/eslint-config to 7.3.3
- Updated @nest-boot/eslint-plugin to 7.2.3
- Updated @nest-boot/tsconfig to 7.3.3

## 7.7.3 (2026-08-28)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.3

## 7.7.2 (2026-08-28)

### 🚀 Features

- **config:** use URL-only environment connections ([8b50be63](https://github.com/nest-boot/nest-boot/commit/8b50be63))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.2
- Updated @nest-boot/eslint-config to 7.3.2
- Updated @nest-boot/eslint-plugin to 7.2.2
- Updated @nest-boot/tsconfig to 7.3.2

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.7.1 (2026-08-27)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.1
- Updated @nest-boot/eslint-config to 7.3.1
- Updated @nest-boot/eslint-plugin to 7.2.1
- Updated @nest-boot/tsconfig to 7.3.1

## 7.7.0 (2026-08-12)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.0
- Updated @nest-boot/eslint-config to 7.3.0
- Updated @nest-boot/eslint-plugin to 7.2.0
- Updated @nest-boot/tsconfig to 7.3.0

## 7.6.1 (2026-06-17)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.6.1
- Updated @nest-boot/eslint-config to 7.2.1
- Updated @nest-boot/eslint-plugin to 7.1.1
- Updated @nest-boot/tsconfig to 7.2.1

## 7.6.0 (2026-06-17)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.6.0
- Updated @nest-boot/eslint-config to 7.2.0
- Updated @nest-boot/eslint-plugin to 7.1.0
- Updated @nest-boot/tsconfig to 7.2.0

## 7.5.0 (2026-06-07)

### 🚀 Features

- add row level security driver ([#236](https://github.com/nest-boot/nest-boot/pull/236))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.5.0
- Updated @nest-boot/eslint-config to 7.1.0
- Updated @nest-boot/eslint-plugin to 7.0.8
- Updated @nest-boot/tsconfig to 7.1.0

### ❤️ Thank You

- Xudong Huang @xudongcc

# @nest-boot/mikro-orm

## 7.4.0

### Minor Changes

- dbce7e8: feat: wrap entity removal in transactions to ensure data consistency in entity service

## 7.3.2

### Patch Changes

- 3f42c62: add comprehensive TSDoc coverage and translate comments to English
- Updated dependencies [3f42c62]
  - @nest-boot/request-context@7.4.3

## 7.3.1

### Patch Changes

- 8be49e8: fix(mikro-orm): move base configuration inside loadConfigFromEnv function

## 7.3.0

### Minor Changes

- d0b5699: feat(mikro-orm): add logging support and update configuration options

## 7.2.4

### Patch Changes

- 372cb9e: chore: use defineConfig to configure eslint
- 372cb9e: fix: add typedoc
- Updated dependencies [372cb9e]
- Updated dependencies [372cb9e]
  - @nest-boot/request-context@7.4.2

## 7.2.3

### Patch Changes

- d663833: fix: eslint

## 7.2.2

### Patch Changes

- bf35af9: fix: update @nestjs packages to version 11.1.9 across multiple packages
- Updated dependencies [bf35af9]
  - @nest-boot/request-context@7.4.1

## 7.2.1

### Patch Changes

- 59f76aa: fix: 修复 EntityService.findOne 返回错误

## 7.2.0

### Minor Changes

- 4673492: feat: 优化请求上下文

## 7.1.0

### Minor Changes

- bf39843: feat: 支持软删除优化 findOne 先尝试从 Identity Map (UnitOfWork) 中取已有实体

## 7.0.1

### Patch Changes

- c77f6d3: fix: IdOrEntity can infer the correct id type

## 7.0.0

### Minor Changes

- 2ff1783: feat: mikro-orm、redis、schedule 默认从环境变量读取配置
- 81fae6e: feat: mikro-orm, schedule, bullmq 非动态模块也能直接使用
- fb7f5e2: feat: 添加 VectorType 类型

### Patch Changes

- 4c7c772: Forced upgrade version
- 20f3262: fix: 重构 eslint-plugin 和移除 queue 模块
- bae5a46: fix: 修改 MikroOrmModule 中的私有方法访问修饰符并更新模块装饰器
- 50216e0: fix: 优化获取配置的方式
- 172e636: fix: 修复打包后源码目录错误
- 8469f07: fix: autoLoadEntities 默认为 false
- e4e4ddc: fix: rename loadConfigByEnv to loadConfigFromEnv
- f9c03c3: 修复 ESLint
- 46ee2e1: fix: 更新 MikroOrmModule 的模块装饰器，添加 RequestContextModule 并优化中间件注册
- 95b1c9e: 发布 mikro-orm
- Updated dependencies [cf99c26]
- Updated dependencies [79ef4a8]
- Updated dependencies [b5e6548]
- Updated dependencies [f9c03c3]
- Updated dependencies [14895ac]
  - @nest-boot/request-context@7.0.0

## 7.0.0-beta.15

### Patch Changes

- f9c03c3: 修复 ESLint
- Updated dependencies [f9c03c3]
  - @nest-boot/request-context@7.0.0-beta.4

## 7.0.0-beta.14

### Patch Changes

- 20f3262: fix: 重构 eslint-plugin 和移除 queue 模块
  - @nest-boot/request-context@7.0.0-beta.3

## 7.0.0-beta.13

### Minor Changes

- fb7f5e2: feat: 添加 VectorType 类型

## 7.0.0-beta.12

### Patch Changes

- 50216e0: fix: 优化获取配置的方式

## 7.0.0-beta.11

### Patch Changes

- 4c7c772: Forced upgrade version

## 7.0.0-beta.10

### Patch Changes

- 8469f07: fix: autoLoadEntities 默认为 false

## 7.0.0-beta.9

### Patch Changes

- 172e636: fix: 修复打包后源码目录错误

## 7.0.0-beta.8

### Minor Changes

- 81fae6e: feat: mikro-orm, schedule, bullmq 非动态模块也能直接使用

## 7.0.0-beta.7

### Patch Changes

- e4e4ddc: fix: rename loadConfigByEnv to loadConfigFromEnv

## 7.0.0-beta.6

### Minor Changes

- 2ff1783: feat: mikro-orm、redis、schedule 默认从环境变量读取配置

## 7.0.0-beta.5

### Patch Changes

- 46ee2e1: fix: 更新 MikroOrmModule 的模块装饰器，添加 RequestContextModule 并优化中间件注册

## 7.0.0-beta.4

### Patch Changes

- bae5a46: fix: 修改 MikroOrmModule 中的私有方法访问修饰符并更新模块装饰器

## 7.0.0-beta.3

### Patch Changes

- 95b1c9e: 发布 mikro-orm
