## 8.22.0

### Minor Changes

- 20a7211: Allow `@RunAsSubmitter()` jobs to run as users and administrators without a workspace and as system accounts. Capture verified identity and credential IDs, recheck grants on every attempt, and match immediate job receipts to the submitting identity. Export bulk selection arguments for users, workspace invitations and personal API keys, with scoped counts for pending invitations and personal keys.

## 8.21.0

### Minor Changes

- d8ff19c: Use `Record<string, string>` for job headers. Queue transports string metadata. Auth selects `auth-` headers and restores the submitter on every attempt. Job History matches the same IDs independently of locale and other metadata.
  
  Upgrade these packages together. Drain pending jobs and history events before upgrading. Migrate stored `headers.auth` fields and rebuild the history indexes using the Project Manager migrations as a reference. Custom authorization providers must capture flat string headers and implement `select(headers)` to identify their fields.

### Patch Changes

- Updated dependencies [d8ff19c]
  - @nest-boot/queue@8.11.0

## 8.20.0

### Minor Changes

- d605fd7: Capture language, timezone and any submitter credentials by ID at submission time, once per batch. Apply `@RunAsSubmitter()` from `@nest-boot/auth/queue` to a `BaseJob` subclass to revalidate the workspace member and original credential and rebuild the current ability and database session on every attempt.
  
  Custom `JobAuthorization` providers can prepare the initial database session before the worker creates its entity manager. Queue converts `UnauthorizedException` to a non-retryable failure only during identity restoration.
  
  Job History replaces the `data` column with two nullable JSONB columns, `payload` and `headers`. Ownership queries and indexes use `headers.auth`. Immediate registration checks the job retained in Redis so a deduplicated submission cannot claim another submitter's history. After Redis removes a job, registration requires an existing matching history record.
  
  Drain pending jobs and history events, upgrade producers and workers together, and apply the new JSONB indexes. Archive old records before the upgrade. Project Manager uses a fresh database baseline. Existing installations need their own migration to replace `data`. Retained rows missing both nested IDs can appear in administrator system history.
- d605fd7: Issue opaque OAuth access tokens with `oat_` and rotate refresh tokens with `ort_`. Clients must authorize again. OAuth no longer requires JwtModule. New API keys default to `uak_`, `wak_`, or `sak_`. Reissue custom API keys that start with the reserved OAuth prefixes before upgrading.

### Patch Changes

- Updated dependencies [d605fd7]
- Updated dependencies [d605fd7]
  - @nest-boot/queue@8.10.0

## 8.19.0

### Minor Changes

- 86c1e70: Export `createAuthDatabaseSession` for workspace-scoped background jobs and `WorkspaceFileBulkArgs` for application-defined file mutations.

### Patch Changes

- Updated dependencies [86c1e70]
- Updated dependencies [86c1e70]
  - @nest-boot/graphql@8.7.0
  - @nest-boot/graphql-connection@8.9.0

## 8.18.0

### Minor Changes

- a3e2638: Enable the recommended `nest-boot/enum-member-naming` rule and align TypeScript enum values with their uppercase member names. GraphQL schema names, Nest parameter positions and BullMQ state tokens stay unchanged.
  
  Breaking change for `WorkspaceInvitationStatus`, `CustomFieldType` and `FileStatus` consumers. Update raw filters and payloads and migrate stored values, defaults, check constraints, partial indexes and row-level security policies to uppercase before deploying. Review generated migrations for missing case-only changes.
- 07b8628: Configure native GitLab and Facebook sign-in with the same environment flags as GitHub and Google. Support self-managed GitLab issuers and expose the effective email login setting through the public `authEmailPasswordEnabled` query.

### Patch Changes

- Updated dependencies [a3e2638]
  - @nest-boot/graphql@8.6.1

## 8.17.0

### Minor Changes

- f06e0bf: Unify workspace writes as `workspaceUpdate` and `workspaceDelete`, both returning only `{ id }`. Use `workspaces` for platform access and `currentUser.workspaces` for memberships.
  
  Use the shared GraphQL `Permission` enum and `[namespace.]resource:action` grants. Prefix platform administration with `admin.` for users, sessions, workspaces, system accounts and system account keys. Keep `workspace:create`, personal key and member grants unchanged. For example, `admin.workspace:read` maps to `ADMIN__WORKSPACE__READ`. Both workspace scopes use CASL `read`, `update` and `delete`. Update configuration, stored grants and credentials before deployment. No aliases or automatic data migration are provided.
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
- Updated dependencies [41a8ce8]
- Updated dependencies [b203c96]
- Updated dependencies [b5fd542]
- Updated dependencies [ccc73f2]
- Updated dependencies [6673d33]
- Updated dependencies [86ec863]
  - @nest-boot/graphql-connection@8.8.0
  - @nest-boot/database@8.13.0

## 8.16.0

### Minor Changes

- cb183d8: Keep the `primaryKey` option only on Auth. Auth and session-backed policies support only `uuid` and `bigint` IDs. Replace `DatabaseModule.forFeature` key strategies with MikroORM `@PrimaryKey` mappings on application entities. `DatabaseModule` infers session defaults and SQL casts from mapped columns, treating `bigserial` and `int8` as `bigint`. Set `autoincrement: false` for application-generated bigint IDs. Remove root registrations for CustomField and CustomView and omit `primaryKey` from JobHistory and Jwt options. These modules use UUIDv7 IDs. Migrate affected keys and their references before upgrading.
  
  Rename the `@nest-boot/database` export `primaryKeySql` to `withPrimaryKeyType`. Update imports and calls in RLS policies and triggers.

### Patch Changes

- e82240c: Merge job events and start file imports with one database statement each. Prevent stale queue failures from overwriting newer file imports and centralize conditional invitation updates and adapter deletes.
- e82240c: Remove locked system accounts, platform workspaces and authorized sessions through MikroORM's Unit of Work. Persist new JWT signing keys in an isolated identity map that shares the caller's transaction.
- e82240c: Extend `database-repository-definition` to replace inherited `this.getEntityManager()` calls with `this.em` inside repositories and report external `repository.getEntityManager()` calls. Inject `EntityManager` directly in services that need it, including `JobHistoryService`.
- Updated dependencies [cb183d8]
- Updated dependencies [e82240c]
- Updated dependencies [e82240c]
- Updated dependencies [e82240c]
  - @nest-boot/database@8.12.0
  - @nest-boot/jwt@8.5.0

## 8.15.0

### Minor Changes

- 7026dba: Use `DatabaseSession` in request-context middleware before `"database"` to contribute the initial role and session variables. Contributions combine with the root session factory. Duplicate roles or variable names stop the request before the first fork.
  
  `AuthModule` now initializes HTTP database sessions as `anonymous` with empty identity variables. Auth owns those settings and preserves independent application variables during identity changes. CLI and background contexts keep their existing defaults.

### Patch Changes

- 845529b: Both middleware managers now accept `before` and `after` ordering hints.
  
  HTTP hints apply to all instances of a class. Request-context hints refer to middleware names. Missing targets are ignored, so register any required middleware explicitly. Cycles still throw. When multiple handlers are ready, the earliest registration runs first.
- Updated dependencies [7026dba]
- Updated dependencies [845529b]
  - @nest-boot/database@8.11.0
  - @nest-boot/middleware@8.4.0
  - @nest-boot/request-context@8.6.0

## 8.14.0

### Minor Changes

- eeb4610: Document static enums with `describeEnumType` in the enum file and pass the enum directly to `GraphQLModule.forFeature({ enums: [IssueState] })`. The recommended ESLint rule `nest-boot/graphql-require-describe-enum-type` checks this pattern in TypeScript source.
  
  Static configuration objects are no longer accepted. Replace the removed Auth and GraphQL Connection configuration exports with `WorkspaceInvitationStatus`, `WorkspaceMemberStatus`, `WorkspaceMemberType`, `CountPrecision` and `OrderDirection`.
  
  Create dynamic enums with `createDynamicEnumType({ name, description, directives })` and share the result across fields and features. Pass only `{ type, values }` to `forFeature`. Plain object references and per-feature enum metadata are no longer accepted. Replace Auth configuration exports such as `userRoleEnum` with the corresponding reference, such as `UserRole`.

### Patch Changes

- Updated dependencies [081aa9c]
- Updated dependencies [eeb4610]
  - @nest-boot/graphql@8.6.0
  - @nest-boot/graphql-connection@8.7.0

## 8.13.0

### Minor Changes

- f292f1e: Map credentials to `UserApiKey`, `WorkspaceApiKey` and `SystemApiKey` in one `api_key` table. Direct ORM consumers must create the enabled subtypes and query their mapped relations. The same classes serve as GraphQL output types and CASL subjects. Service results use `ApiKeyRecord<T>` and expose only credential metadata. Narrowing by subtype preserves the omission of hash and search fields.
  
  Use `ApiKeyValidation` in place of `UserApiKeyValidation`, `WorkspaceApiKeyValidation` and `SystemApiKeyValidation`. Call `getWorkspaceApiKeyConnection(workspace, args, member?)` without passing GraphQL resolve info.
  
  Use `ApiKey` as the root. `BaseApiKey` and `ApiKeyRepository` are no longer public exports. For custom ORM registration use `createApiKeySchema(options)` and the enabled subtypes in place of `createBaseApiKeySchema(options)` plus `ApiKey`.
  
  `ApiKey` and API key service records expose a read-only `kind` discriminator. Use it in ORM queries and serialized records. GraphQL keeps `kind` hidden and exposes the concrete type through `__typename`.
  
  Use `kind` to narrow the current API key and access its concrete relation. Remove the generic owner fields, `ApiKeyOwnerMap` and `OwnedApiKey`. Workspace OAuth grants are identified by `clientId`. MCP identifies system keys by `kind === "system_account"`.
- 2b41762: Configure `primaryKey: { type, generate }` per database feature or independently in Auth, Custom Field, Custom View, File, Job History and JWT. UUIDv7 remains the default. Application-generated UUID, bigint and text keys pass through as strings without ID format checks or case conversion. IDs are generated exclusively by MikroORM `onCreate`. Use `repository.create(data)` for immediate IDs or pass `{ persist: false }` for drafts. Direct construction leaves the ID unset until flush. Native inserts must supply an ID. Built-in relations, policies and triggers follow the configured storage type. The key strategy preserves mapped column names and serialization settings. Custom fields read only stored JSON properties, including IDs such as `constructor`. Existing data and references require an explicit migration when changing key types.
- ece8127: Use session-backed SQL column defaults for tenant assignment in `mixinTenant`, `mixinWorkspace`, `mixinWorkspaceMember` and `mixinUser`. Omit the column or use SQL `DEFAULT` to assign the current tenant. The insert trigger no longer replaces explicit SQL `NULL` values. Normal column constraints and RLS policies apply.
  
  `DatabaseModule` preserves single-column defaults and comments on shared composite foreign keys in PostgreSQL and PGlite. Standalone MikroORM schema generation can register `mixinSharedColumnSchemaGenerator(SqlSchemaGenerator)` or `mixinSharedColumnSchemaGenerator(PgliteSchemaGenerator)` in `extensions`. Regenerate migrations to install the column defaults and remove the tenant assignment triggers.

### Patch Changes

- a45635f: Fix inverse collection loading with scoped to-one relations. MikroORM now reads and writes each public reference by primary key, while a hidden mapping enforces the composite foreign key. This removes the runtime patch to the SQL driver's bulk insert method.
  
  Check the generated migration for indexes and unique constraints. To retain the previous column order in a separate `@Index` or `@Unique`, explicitly include the tenant property after the scoped relation. The relation decorator's `index: true` continues to index both columns.
- Updated dependencies [2b41762]
- Updated dependencies [7e4463c]
- Updated dependencies [a45635f]
- Updated dependencies [2b41762]
- Updated dependencies [06a7f8e]
- Updated dependencies [f81f802]
- Updated dependencies [ece8127]
- Updated dependencies [a45635f]
  - @nest-boot/database@8.10.0
  - @nest-boot/jwt@8.4.0
  - @nest-boot/graphql-connection@8.6.0

## 8.12.0

### Minor Changes

- 341e185: Align minimum peer versions across Nest Boot packages. Where declared, the new minimums are MikroORM 7.2.13 (core, decorators and SQL), Express 5.3.0, GraphQL.js 17.1.0, ioredis 5.3.2 and Zod 4.2.0. The NestJS adapter for MikroORM keeps its own version range.
- dd003ce: Declare Auth capabilities and authorization catalogs under the top-level `features` option in both `forRoot()` and `forRootAsync()`. Register `AuthModule.forRoot()` once even when a GraphQL application uses default Auth settings. A static import alone no longer contributes the default enums. Auth registers database models and GraphQL enums synchronously before the runtime options factory runs.
  
  User identity is always enabled and has no switch. Replace boolean switches with `{ enabled: true }` and enable API keys independently under `features.apiKey.user`, `features.apiKey.workspace` and `features.apiKey.system`. Move role definitions, permissions and role defaults into `features.user` and `features.workspace`, and OAuth grant limits into `features.oauthProvider`. Keep URLs, secrets, lifecycle hooks and `buildAbility` in runtime options.
- dd003ce: Isolate dynamic GraphQL enums per Nest application. Auth, Custom Field and Custom View can now use different catalogs in the same process.
  
  Declare a stable enum reference and contribute each feature’s `values` through `GraphQLModule.forFeature({ enums })`. The schema builder combines these members per application, including in Nest preview. Separate feature registrations retain their type and value identities even when Nest uses `deep-hash` module IDs. An omitted or undefined internal value defaults to the member name before duplicate checks. Each member must map to a distinct internal value. Use `string` for role and permission properties and check membership against the application’s catalog. Conflicting definitions for the same reference fail schema generation.
- 341e185: Raise the minimum supported NestJS version to 12.6.0. Applications using NestJS 12.0 through 12.5 should upgrade `@nestjs/common` and `@nestjs/core` together within the NestJS 12 release line.

### Patch Changes

- ab4628f: Align datetime columns with JavaScript `Date` precision so cursor pagination preserves timestamp boundaries. The recommended `nest-boot/database-entity-property-datetime-precision` rule adds missing `length: 3` and reports higher precision without changing it.
  
  Generate and review a migration for existing tables. Reducing timestamp precision rounds sub-millisecond values and can introduce ties.
- 250a3c1: Upgrade these packages together. Replace `complexity`, `maxComplexity` and `defaultComplexity` with `cost`, `maxCost` and `defaultCost`. Use numeric `@ObjectType` and `@Field` costs. Resolver decorators accept a fixed price or a function of the effective arguments returning only the invocation cost. Replace subtree estimators with `listSize` for list cardinality. Remove static class pricing, the standalone complexity decorator and directive, and raw pricing extensions.
  
  Root mutations add 10 points per field. Connections and counts automatically price search and filters. Each connection reserves its requested rows once and measures the original edges on resolution, even for page-info-only selections. An explicit field cost overrides the resolver price independently of row and child costs.
- dd003ce: Use Nest Boot’s code-first schema builder with GraphQL Yoga and GraphQL.js 17 on Express 5. Install `graphql@^17.1.0` and Express 5. Field transforms now read `info.variableValues.coerced`. Configure the endpoint and plugins with `GraphQLModuleOptions` in `GraphQLModule.forRoot()` or `forRootAsync()`. Supply explicit return type functions for queries, mutations, and subscriptions. Each build applies schema transforms once for both Yoga and the optional SDL output. Applications can drop `@nestjs/graphql` and `@nestjs/apollo`. Register enum definitions and extra schema roots with `GraphQLModule.forFeature({ enums, types })`. Remove `include`, `autoTransformHttpErrors` and `preserveHttpStatusForExecutionErrors` from GraphQL module options. Invalid variables return HTTP 400. Nest HTTP exceptions are mapped automatically. GraphQL Yoga now honors an explicit `extensions.http.status` on resolver errors. Other resolver errors continue to use HTTP 200. Use Yoga result hooks to customize responses. Discovery covers all modules in the current Nest application, including Yoga plugins. Review module imports and registered providers to control resolver exposure. Schema builds leave caller-provided scalar mappings unchanged. Auth registers only the catalogs needed by enabled features. Defaults preserve the identity of object-valued enum members. The executable schema now maps unhandled resolver errors. Remove imports and registrations of the deleted `GraphQLExceptionFilter`. Root operations keep application filters. For nested `@ResolveField()` handlers, opt into `"guards"`, `"interceptors"` and `"filters"` with `fieldResolverEnhancers` (default `[]`). The filter setting applies to request-scoped provider failures too. Singleton fields without enhancers or parameter decorators skip Nest context creation.
  
  Subscriptions automatically use server-sent events on the GraphQL endpoint. Request-scoped and transient resolvers share one instance per subscription across the handler, filter and resolve callbacks. Cancellation stops pending field resolution across asynchronous argument preparation and charges. Each operation or event uses a single rate-limit identity for all charges and refunds. Subscriptions returning a single object inherit its default cost unless the field overrides it. Remove the `subscriptions` option and replace WebSocket clients with `graphql-sse` in its default distinct connection mode. With `GraphQLRateLimitModule` enabled, each subscription event reports its own charge and remaining balance in `extensions.cost`. Queries, mutations and subscription events refund unused points on success and retain successful debits on execution errors. Nest Boot validates up to 10,000 recursive selections per operation by default. Override `maxRecursiveSelections` in GraphQL module options. The rate limiter retains a separate cap on field analysis. Call function-valued object fields with their original receiver, arguments, context and resolve info. Calculate operation costs directly from GraphQL execution selections. Merge overlapping fields by response key and reserve the largest complete selection across concrete interface and union implementations. Prepare selected arguments asynchronously after the initial cost check. Reserve once per operation or accepted event. Give each resolver its own copy of mutable prepared inputs and use the original snapshot for pricing. Wait for earlier Yoga `onExecute` hooks to accept a query or mutation before reserving points. Preparation failures stop the operation before any writes. Field transforms receive `fieldNodes` and `variableValues` in their info argument. Remove the internal `setFieldCostReservationHandler` and `PREPARED_ARGS_EXTENSION` exports. Move field middleware logic to `@ResolveField()` handlers. Remove `@UseFieldMiddleware()`, field `middleware` options and `buildSchemaOptions.fieldMiddleware`. The `debug`, `graphiql` and `introspection` options each default to `!configService.isProduction`. Setting `DEBUG` no longer changes error visibility, editor access or schema introspection. Each explicit option overrides only its own default. Duplicate enum registrations must use the same object identities for member values. Errors in `resolve` affect one event. A failed event source sends a final GraphQL error and completes the stream.
  
  Honor application field resolvers and Yoga plugin responses consistently with and without subscriptions. Map getter and context failures through the same GraphQL error handling. Cap each operation or subscription event at its reservation. Refund unused points on success and log underestimated costs without charging extra. Report the points charged in `actualQueryCost`. If pricing or a refund fails during settlement, keep the reservation and preserve the result and subscription. Isolate mutable field arguments and run the limiter after application plugins. Isolate prepared arguments by concrete field and the full ordered selection so aliases that share fragments are priced and resolved consistently. Hide internal pricing and serialization errors when debug mode is disabled.
  
  Custom GraphQL rate limit drivers must replace `update(input)` with `adjust(input)` and add `input.points` to the available balance. The sign convention is reversed. Negative values reserve points and positive values refund them. The built-in memory and Redis drivers require no configuration changes.
- d06d67c: Isolate repository batches and managed entities across database scopes. Finish outstanding reads and writes before switching identities.
- Updated dependencies [341e185]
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
- Updated dependencies [396d84e]
- Updated dependencies [e8b7ab7]
- Updated dependencies [d06d67c]
- Updated dependencies [dd003ce]
- Updated dependencies [e8b7ab7]
- Updated dependencies [341e185]
- Updated dependencies [a5766eb]
- Updated dependencies [6d5162f]
- Updated dependencies [250a3c1]
  - @nest-boot/database@8.9.0
  - @nest-boot/graphql@8.5.0
  - @nest-boot/graphql-connection@8.5.0
  - @nest-boot/validator@8.3.0
  - @nest-boot/config@8.4.0
  - @nest-boot/jwt@8.3.1
  - @nest-boot/mailer@8.3.0
  - @nest-boot/hash@8.3.0
  - @nest-boot/middleware@8.3.0
  - @nest-boot/request-context@8.5.0

## 8.11.0

### Minor Changes

- 93c4e7d: **Breaking change in v8.** Better Auth now uses an absolute `basePath` that defaults to `/api/auth`, independently of Nest's global prefix and its exclusions. To keep a previous mount such as `/auth` or `/v1/auth`, set that full path explicitly. Otherwise update clients, provider callbacks and any full authentication URL containing the old path. Use absolute paths in `middleware.includeRoutes` and `middleware.excludeRoutes` as well.
- 6bc948c: Replace `oauthProvider.resource` with `oauthProvider.resources`. Use a list of public URLs or `OAuthResourceOptions` objects to configure names, token lifetimes and scopes. Register additional resources with `AuthModule.forFeature({ oauthProvider: { resources } })`. The feature import re-exports the shared auth services. Feature modules can pass a controller path starting with `/` to include the Nest global prefix and its exclusions. The resource list defaults to `[]`. An empty list allows startup and rejects authorization requests with `invalid_target`.
  
  Each request uses the most specific matching resource path for discovery, challenges, audience verification and live workspace consent. Request one resource per grant. A token for the application root cannot authorize a separately registered MCP endpoint.
- 93e3992: Enable `features.workspace` and `features.oauthProvider` to issue permission-limited access tokens with workspace consent and CIMD. Configure `oauthProvider.allowedPermissions`. Register protected resources in `oauthProvider.resources` or through feature modules. The consent page defaults to `/oauth/consent` on `APP_URL` or the auth origin. Auth middleware resolves the verified workspace member for REST, GraphQL and MCP requests. Existing authorization checks apply the delegated permissions. Session-only operations still require a login session.
  
  Authorization requests must include the configured `resource`. Missing values return `invalid_target`. An expired `max_age` requires a new sign-in. Consent pages can query `oauthScopes { scope value }` to pair generated `OAuthScope` enum members with the exact scope strings accepted by the provider.
  
  The Better Auth OAuth Provider uses the application’s `@nest-boot/jwt` key store. Register `JwtModule.forRoot()` once in the root module and exclude `/.well-known/{*path}` from any global prefix. OAuth discovery uses the `path` registered by `JwtModule` (default `/.well-known/jwks.json`) at the issuer origin without adding the Nest global prefix. Verification reads the keys in process. OAuth entities follow the configured MikroORM naming strategy. Generate and apply a migration for the OAuth tables and their foreign keys, including `jwk` if missing. Deleting a user cascades to their OAuth records. Deleting a session clears the session reference on access and refresh tokens.

### Patch Changes

- fe4bd3f: Reject trailing hyphens in role names and in either segment of a permission at startup, matching the existing TypeScript constraints. Recheck only OAuth resources when Nest applies its global prefix after module configuration.
- 265806a: Install Better Auth as a runtime dependency of `@nest-boot/auth` at the same version as its OAuth plugins. Applications that do not import `better-auth` directly can remove it from their dependencies.
- 764007c: Use `JwtService.sign(payload, { type: "at+jwt" })` for complete claims from a trusted issuer. The OAuth provider now uses the same signing method as application tokens. Explicit `audience`, `subject` and `expiresIn` options override the corresponding payload claims.
  
  **Behavior change.** Signing now honors `iss` and `iat` in the payload. Omit them to use the configured issuer and current time. Build payloads from trusted values. Verification still requires the configured issuer.
- Updated dependencies [93c4e7d]
- Updated dependencies [f7f07b1]
- Updated dependencies [44ba653]
- Updated dependencies [5436816]
- Updated dependencies [35740db]
- Updated dependencies [3edd3ee]
- Updated dependencies [764007c]
  - @nest-boot/middleware@8.2.0
  - @nest-boot/request-context@8.3.0
  - @nest-boot/graphql@8.3.0
  - @nest-boot/jwt@8.3.0
  - @nest-boot/database@8.7.0
  - @nest-boot/common@8.3.0

## 8.10.0

### Minor Changes

- 6e37f38: **Breaking change in v8.** Upgrade Better Auth to `^1.7.30`. Remove `Account.issuer` from client queries, types and writes. Coordinate the server, client and database upgrades because older clients still query the field and new account writes omit the required column on the old schema.
  
  Before dropping `issuer`, check existing accounts for duplicates under the new key.
  
  ```sql
  SELECT provider_id, account_id, count(*)
  FROM account
  GROUP BY provider_id, account_id
  HAVING count(*) > 1;
  ```
  
  If the query returns rows, verify ownership using the original issuer and user IDs. Assign separate provider IDs to distinct identity providers in both the account records and provider configuration. Once the query returns no rows, replace the unique constraint with `(provider_id, account_id)` and drop `issuer` in your application migration.
  
  The example server uses a new baseline for empty databases. Recreate existing example databases before applying it.

### Patch Changes

- f79ac3f: **Breaking change in v8.** Calls such as `get<string>("APP_URL")` now fail to compile. Remove the type argument when reading environment variables. `ConfigService.get(key)` returns `string | undefined` and `ConfigService.getOrThrow(key)` returns `string`. Convert values such as ports in the caller. Pass defaults as strings, for example `Number(ConfigService.get("PORT", "4000"))`.
- 9573a7d: Name generated options modules after the registering module in the Nest module graph, such as `LoggerOptionsModule`. Combine Auth runtime settings and feature flags in the generated `AuthOptionsModule`, saving one module per Auth root registration.
- Updated dependencies [f79ac3f]
- Updated dependencies [9573a7d]
- Updated dependencies [0501dfe]
- Updated dependencies [0501dfe]
  - @nest-boot/config@8.3.0
  - @nest-boot/database@8.6.1
  - @nest-boot/graphql@8.2.1
  - @nest-boot/hash@8.2.1
  - @nest-boot/mailer@8.2.1
  - @nest-boot/common@8.2.1

## 8.9.0

### Minor Changes

- 7a43577: Separate administrative user management and impersonation from core identity services into a public feature-gated `AdminUserService`, and replace procedural domain `utils/` with internal `@Injectable()` collaborators:
  
  - Extract `AdminUserService` (exported from `@nest-boot/auth` and registered only when `admin.enabled` is `true`, returning `null` otherwise) to own `createUser`, `updateUser`, `deleteUser`, `setUserPassword`, `setUserRoles`, `setUserPermissions`, `listRoles`, `listPermissions`, `banUser`, `unbanUser`, `impersonateUser`, `stopImpersonating`, `impersonateUserSession`, and `stopImpersonatingSession`.
  - Slim `UserService` (`constructor(em, options)`) down to core RLS-scoped user reads (`getUser`, `getUserByEmail`, `getUserConnection`, `getUserCount`), `getPasswordPolicy`, and permission/role inspection (`getEffectiveUserPermissions`, `hasPermissions`, `isAdmin`), and remove administrative `impersonateUser` / `stopImpersonating` from `AuthService`.
  - Replace transactional procedural `core/utils/*.util.ts` and `workspace/utils/*.util.ts` commands with internal `@Injectable()` collaborators (`AdminUserCredentialService`, `AdminUserModerationService`, `WorkspaceMemberMutationService`, and `WorkspaceInvitationLifecycleService`).
- a6cc986: Register enabled Auth resolvers as Nest class providers so they remain visible with request-scoped global guards. Configure admin, workspace and API key switches under `features` in both `forRoot()` and `forRootAsync()`.
- 6c94bda: Add `language` and `timezone` settings to users and workspaces. Language values use ISO 639-1 and time zones use IANA identifiers. Regenerate the database migration to add non-null columns defaulting to `en` and `UTC`.
- f486f9d: Add `LowercaseIdentifier`, `SnakeCaseIdentifier`, and `KebabCaseIdentifier` compile-time identifier validation types to `@nest-boot/common`, reuse `KebabCaseIdentifier` for `RoleName` and `PermissionName` in `@nest-boot/auth` (also rejecting trailing hyphens), enforce lowercase `snake_case` `field` names and required `replacement` mappings for non-entity aliases in `@nest-boot/graphql-connection`'s `ConnectionBuilder.addField()`, and rename `@nest-boot/file`'s `UserFileFilter` and `WorkspaceFileFilter` fields from `mimeType` and `createdAt` to `mime_type` and `created_at`.
- facfa9d: Register HTTP endpoints with `createDynamicController(Base, decorators?, name?)` and Nest's `Controller` decorator. Controller decorators cannot replace the class. `MastraController` is now abstract. Register the HTTP endpoints through `MastraServerModule.forRoot()` or `forRootAsync()`.
  
  Use the `*ModuleExtrasOptions` types for synchronous registration options in Auth, File, Health Check, JWT, Mastra Server, Metrics, and Job History.
  
  Reuse the configured JWKS path in global prefix exclusions. `JwtService.jwksPath` has been removed.
  
  The `setExtras()` transform can access the options host as its third argument. File shares its download path through this host.
- bc9a1c9: Use repositories for service persistence and remove the legacy ESLint suppressions. Support repository bindings for optionally mapped entities and explicit database sessions. Export the auth repositories used by application services. Applications that construct services manually must supply their repository dependencies. Nest-managed callers can continue injecting services as before.
- 445bc32: Rename entity capability interfaces to `HasUser`, `HasWorkspace`, `HasWorkspaceMember`, `HasPosition`, and `HasSoftDelete`. Replace the corresponding `With` imports with `Has` imports. File reference owners use the renamed interfaces with the same scope and nullability requirements.
  
  Mixin functions, generated class names, and composed types such as `WithLoadBy` keep their existing names.
- e69f217: Standardize root registration for configurable modules and remove redundant registration overrides. Register modules once with `forRoot()` or `forRootAsync(...)` in the application root and import static modules or `forFeature(...)` in feature modules. The app ESLint preset checks direct Nest Boot imports in the root module. ESLint can add `.forRoot()` to an unambiguous inline root import when the method accepts no arguments. Only `src/app/app.module.ts` may call `forRoot()` or `forRootAsync()`.

### Patch Changes

- 5fb3e30: Use injected repositories for operations in the current request or transaction. Read JWT keys with isolated identity maps and insert new keys without flushing unrelated changes.
- b047351: Add the `nest-boot/graphql-require-description` ESLint rule to `@nest-boot/eslint` and add comprehensive GraphQL SDL descriptions across framework object types, interfaces, input types, enums (including enum values), connections, fields, queries, mutations, and arguments.
- af39c37: Use module extras defaults when an application omits a structural option or explicitly passes `undefined`.
- 0d798eb: Use named wildcard paths for the default middleware routes to avoid Express 5 legacy path warnings.
- a4bfb22: Move entity authorization to the owner service. When upgrading, remove the manager and action arguments and call `CustomFieldService.applyValueChanges(owner, changes)` after authorizing the new or locked entity inside its transaction. The field service enforces workspace scope, field roles and value validation. Concurrent custom field reads batch definition queries by workspace and owner type within the request. Invitation lookups and file publication use the database transaction to scope their work.
  
  API key authentication now records `lastUsedAt` after validating the credential and its owner, before the business handler runs. Failed authentication leaves the timestamp unchanged. Remove any explicit registration of the former `ApiKeyUsageInterceptor` when upgrading.
- 8b6fe74: Apply `database-prefer-repository` to entity access in resolvers, ordinary functions and other production code even when the entity has no repository. The rule no longer scans the TypeScript program for repository declarations. Existing repository, subscriber and test exemptions remain in effect.
  
  Move the workspace write-lock helper into `WorkspaceRepository`. Membership, invitation and workspace mutations keep the lock on their active transaction. Encapsulate the invitation email lookup and its temporary database role in `UserRepository`.
- Updated dependencies [211fa43]
- Updated dependencies [f486f9d]
- Updated dependencies [facfa9d]
- Updated dependencies [af39c37]
- Updated dependencies [fdb695c]
- Updated dependencies [6ed3012]
- Updated dependencies [a12cbd2]
- Updated dependencies [a2937fc]
- Updated dependencies [3c9d9e2]
- Updated dependencies [b44809d]
- Updated dependencies [8ce7fb7]
- Updated dependencies [8ce7fb7]
- Updated dependencies [2924dea]
- Updated dependencies [b047351]
- Updated dependencies [60b0183]
- Updated dependencies [2a4ca06]
- Updated dependencies [3f052af]
- Updated dependencies [64f41c8]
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
  - @nest-boot/graphql-connection@8.4.0
  - @nest-boot/graphql@8.2.0
  - @nest-boot/database@8.6.0
  - @nest-boot/middleware@8.1.1
  - @nest-boot/request-context@8.2.0
  - @nest-boot/validator@8.2.0
  - @nest-boot/config@8.2.0
  - @nest-boot/hash@8.2.0
  - @nest-boot/mailer@8.2.0

## 8.8.0

### Minor Changes

- 52f6a1e: Enforce PostgreSQL foreign-key constraints with `ON DELETE CASCADE` on `ApiKey.owner` via feature-gated `GENERATED ALWAYS AS (...) STORED` columns, add Exclusive Arc nullable audit actor foreign keys (`createdBy*`, `lastModifiedBy*`, `revokedBy*` with `ON DELETE SET NULL`) and `lastModifiedAt` alongside permission-checked GraphQL `createdBy`, `lastModifiedBy`, and `revokedBy` relations and connection filter/sort aliases (`created_by_id`, `last_modified_by_id`, `revoked_by_id`, `last_modified_at`), remove the raw `createdById` GraphQL scalar and single-key `delete*ApiKey` mutations/service methods, and make revoked API keys (`revokedAt !== null`) a strictly read-only terminal state.

## 8.7.0

### Minor Changes

- 043a007: Default authentication endpoints to the relative path `/auth` and follow the NestJS global prefix, including custom `basePath` values. With `app.setGlobalPrefix("api")`, endpoints remain at `/api/auth` without route exclusions or a duplicated prefix.
  
  Initialize Better Auth after the application prefix is configured so HTTP handlers, session endpoints, OAuth callbacks, and authentication email links share the effective path. Both synchronous and asynchronous module registration are supported.
  
  Applications without a global prefix must update client URLs and provider callback registrations to `/auth`, or explicitly configure `basePath: "/api/auth"`. Applications with the `api` global prefix should remove old `api/auth` exclusions and redundant `api` segments in `basePath`.
  
  Use a public origin for `baseURL`, `AUTH_URL`, or `APP_URL`. If a URL contains a pathname, it must match the effective auth mount; conflicting paths now fail during startup. Early public service reads are reconciled with the final prefix, and root paths and trailing-slash exclusions follow the actual middleware mount.
  
  Resolve Better Auth URL environment fallbacks, including `BETTER_AUTH_URL`, before creating the backend so inherited paths cannot bypass the effective-mount validation. Framework URL options keep precedence; matching inherited URLs are normalized and empty URL behavior is preserved.
- ccbf924: Replace `@Can` and `AuthGuard` route permission checking with `@PreAuthorize` / `@PostAuthorize` / `@GuardAuthorize` decorators and automatic global `AuthGuard` registration:
  
  - Add method-only `@PreAuthorize` (shorthand and sync/async `({ ability, instance }, ...args)` predicate overloads) with synchronous fast-path execution to preserve DataLoader batching, Promise rejection semantics on denial for `async` and Promise-returning methods, fail-closed `ForbiddenException` enforcement, full own Reflect metadata preservation, and strict `TypedPropertyDescriptor` compile-time checking.
  - Add `@PostAuthorize` (single-action entity shorthand `@PostAuthorize(action)` with compile-time object return checking, runtime array/plain-object fail-closed rejection, and `null`/`undefined` passthrough, plus sync/async `({ ability, instance }, result, ...args)` predicate overloads and ordered RxJS `Observable` support).
  - Add self-contained NestJS Guard-level `@GuardAuthorize` decorator (shorthand `(action, subject, field?)` and sync/async `({ ability }, executionContext)` predicate overloads) attaching pre-built `CanActivate` guard instances to `GUARDS_METADATA` in top-to-bottom AND short-circuit order for class-level and route-level guard enforcement.
  - Remove `@Can`, `CAN_METADATA`, `CanSubject`, `CanSubjectCallback`, and `AuthGuard` route-argument/permission checking and `AuthContext` coupling; keep `AuthGuard` synchronous and focused solely on authentication (401) and `@Public()`, and automatically register `AuthGuard` globally as `APP_GUARD` in `AuthCoreModule`.
  - Always register `AuthMiddleware` (removing `middleware.register`), ensuring `AuthMiddleware` / internal `AuthContextService` consistently initialize `AuthAbility` for both authenticated and anonymous HTTP requests.
  - Remove `AuthContext` and `AuthContextPatch` from the public API (moving request-context and RLS synchronization to internal `AuthContextService`), store detached `ApiKey` entities (without the `key` hash) directly in `RequestContext`, and synchronize validated `Workspace` / `WorkspaceMember` / `AuthAbility` directly into `RequestContext` so application services read them via `RequestContext.get` / `RequestContext.getOrThrow`.
  - Adopt `@PreAuthorize` / `@PostAuthorize` across `@nest-boot/auth` services (`UserService`, `SessionService`, `WorkspaceService`, `WorkspaceMemberService`, `WorkspaceInvitationService`, `SystemAccountService`) and `@nest-boot/file` (`FileService`).
  - Protect dynamic `MastraController` by default with `@GuardAuthorize("manage", Mastra)` and add `@MastraAuthorize` (class-level discovery authorization for Mastra tools, agents, and workflows) in `@nest-boot/mastra`.
- 423d19b: Add `AuthAbility.canUnrestricted(action, subjectType)` to check for an explicit grant covering all records and fields of a resource type. Use `authorizeUnrestricted(action, subjectType)` to throw when the check fails.
- 5c2a6bf: Connection queries require exactly one of `first` or `last`, with a page size from 1 to 100. Use `after` with `first` or `before` with `last`. This also applies to Auth and job connections.
  
  Generated Connections provide a default complexity callback for queries and nested fields. The rate limiter reserves one point per requested edge and charges it per resolved edge, including for cursor-only selections. It also prices normalized filters. Invalid pagination reports `BAD_USER_INPUT` on the executed field.
  
  With Nest Boot's `GraphQLModule`, its `Query`, `Mutation`, `ResolveField`, and `Field` decorators use a return type's static `complexity` as a field default, including on Connection subclasses. Explicit field costs take precedence. Set field complexity explicitly for custom Connections that supply their own pagination cost.
  
  The `connectionComplexity` export has been removed from `@nest-boot/graphql-rate-limit`. Use the generated `Connection.complexity` or provide a field-level `complexity` callback for custom pagination.
  
  Complexity callbacks receive `resolved.result` during settlement. The Nest Boot GraphQL decorators and `defineComplexity` infer the result using the same rule as NestJS's `@Field` default value.
  
  The shared ESLint config enables `nest-boot/graphql-no-direct-nestjs-import`. Import public GraphQL APIs from `@nest-boot/graphql` to use the field decorators that register default complexity.
- 0b617f2: Adopt the database BaseEntity for Auth, signing keys and job records. Auth identifiers and their foreign keys now use UUIDs. Migrate existing data, referencing tables and persisted resource identifiers together. Integer-based custom scope policies must set their cast explicitly. Native inserts must supply an ID.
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
- 8f3375a: Move counts out of paginated connections. Connection types now return `edges` and `pageInfo`; `totalCount`, `totalCountRelation`, and the count-selection `info` option have been removed. Auth and Queue API connections follow the same contract.
  
  Define a separate count field with `Count`, the connection's generated `CountArgs`, and `ConnectionManager.count`. Reuse the list's scope and filter inputs. The result reports `EXACT` for up to 10,000 matches and `AT_LEAST` above that threshold. The generated filter provides an automatic complexity of 10 base points plus the same filter costs as a list. Auth exposes `Query.usersCount`, `Query.workspacesCount`, and `Workspace.membersCount` under the permissions of their respective lists.
- 169da36: Move `Public` and `IS_PUBLIC_KEY` into a new `@nest-boot/common` package (while re-exporting them from `@nest-boot/auth` for backwards compatibility) alongside `createDynamicController` and `withDynamicController`, and add a standalone `@nest-boot/jwt` module backed by `jose` with mandatory database-backed signing key rotation and a JWKS controller defaulting `jwks.decorators` to `[Public()]`.
- f502fa7: Derive `WorkspaceMember.type` (`USER` | `SERVICE_ACCOUNT`) as a PostgreSQL `GENERATED ALWAYS AS (...) STORED` column from `user_id` and remove the redundant `workspace_member_type_user_check` constraint.

### Patch Changes

- ce0a4d3: Charge the base cost of each connection row once. Generated edge nodes, including Auth API-key nodes, have a zero base cost. Child fields and nested objects keep their own costs.
- d9520e8: Unify `DatabaseModule.forFeature(options)` and `DatabaseModule.forFeatureAsync(options)` around object-based feature options (`{ entities?, discovery?, contextName? }`) via `DatabaseModuleFeatureOptions` and `DatabaseModuleFeatureAsyncOptions`, replacing `MikroOrmModuleFeatureOptions` and legacy entity-array arguments or factory return values. Feature registrations are scoped to the current Nest application through `DatabaseFeatureRegistry`, support hook-only registrations without `entities`, and execute `discovery.afterDiscovered` hooks before the root connection hook regardless of `autoLoadEntities`.
- 06d04d6: Re-export DatabaseModule from synchronous and asynchronous database feature registrations. The recommended ESLint rule `nest-boot/database-no-redundant-module-import` uses this contract to remove redundant imports directly from module metadata.
  
  The app preset also reports database module re-exports from domain modules.
  
  Tests that replace the entire DatabaseModule through Nest’s overrideModule must switch to overriding the ORM provider when importing database features.
- 361f26f: Refactor `@nest-boot/eslint` onto the latest standard ESLint plugin toolchain (`@typescript-eslint/utils`, `@typescript-eslint/rule-tester`, `eslint-doc-generator`, and `eslint-plugin-eslint-plugin`), exporting a single standard ESLint v9 plugin object (`{ meta, rules, configs }`), removing custom fixer/decorator/barrel-origin wrappers, and generating verified rule documentation under `docs/rules/`. Also use TypeScript type information in `nest-boot/graphql-field-config-from-types` and `nest-boot/database-entity-property-config-from-types` for custom scalars, constructors, enum objects, instantiated MikroORM column types, `bigint`, and JSON-backed unions, and add explicit `@HideField()` decorators to non-GraphQL credential fields on `Account` and `Session` in `@nest-boot/auth`.
- f47d828: Reorganize internal implementations and type declarations under their library role directories while preserving the package entry points.
- 6c8703e: Align library implementations with the shared ESLint preset while preserving package exports. Declare MikroORM reference options explicitly on auth entity relations.
- 90b8a84: Add instance and static `RequestContext.getOrThrow()`, `RequestContext.delete()`, and `RequestContext.reset()` methods, disallow `undefined` values in `set()` and `getOrSet()` (use `delete()` instead to shadow parent contexts and dependency resolvers), and migrate `@nest-boot/auth` identity clearing from `RequestContext.set(..., null)` to `RequestContext.delete(...)`.
- 495015d: Merge `RequestContext.child()` into `RequestContext.run(callback, contextOrOptions?)` with tri-state `parent` semantics (`undefined` inherits the active context, `null` detaches into a root context, and a `RequestContext` instance sets a custom parent), replace `dependencyResolver` with `moduleRef?: ModuleRef` (preferring local `moduleRef` before falling back to parents), remove the unused `CreateRequestContext` decorator and `MethodArgs` type, roll back `registerMiddleware()` on circular dependencies, and migrate all internal callers, tests, and bilingual docs.
- a8cb4be: Add `ValidatorModule` (`ValidatorModule.forRoot` / `ValidatorModule.forRootAsync` with `ValidatorModuleOptions`) to `@nest-boot/validator` to register the global Zod validation pipe via `APP_PIPE`, automatically import `ValidatorModule` in `AuthModule`, `FileModule`, and `CustomFieldModule`, and internalize `ZodValidationPipe`, `ZodValidationPipeOptions`, and `ZOD_VALIDATION_PIPE_OPTIONS`.
- Updated dependencies [3f52d8a]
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
- Updated dependencies [d902914]
- Updated dependencies [ec31b0c]
- Updated dependencies [043a007]
- Updated dependencies [79d781a]
- Updated dependencies [9c7bf64]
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
  - @nest-boot/graphql@8.1.0
  - @nest-boot/database@8.5.0
  - @nest-boot/mailer@8.1.0
  - @nest-boot/graphql-connection@8.3.0
  - @nest-boot/common@8.1.0
  - @nest-boot/hash@8.1.0
  - @nest-boot/request-context@8.1.0
  - @nest-boot/validator@8.1.0
  - @nest-boot/middleware@8.1.0
  - @nest-boot/config@8.1.0

## 8.6.0

### Minor Changes

- 94a6432: Store a required, unique `Workspace.slug` and accept workspace IDs and slugs in the
  `x-workspace` header. Use `x-workspace` in place of `x-workspace-id`. The
  `workspace` cookie also accepts IDs and slugs; use it in place of `workspace_id`.
  Add and backfill the slug column before upgrading existing workspaces. The
  creation API accepts an optional `slug`; the backend generates a random
  30-character slug when omitted. Rename it later through workspace settings.
  
  The `workspace` GraphQL query accepts exactly one identifier, by ID or slug.
  Use `workspaceExists(slug)` to check whether a slug is already in use.
  
  PostgreSQL stores slugs as `text`. Zod and a database CHECK constraint enforce
  3–30 lowercase ASCII letters, digits, and single hyphens, starting with a letter
  and ending with a letter or digit. MikroORM manages the constraint and its
  generated name through entity metadata and migrations.

## 8.5.0

### Minor Changes

- 33678cd: Change `buildAbility` to one context argument, `({ builder, permissions, workspace, ... })`, with a native CASL `AbilityBuilder<AuthAbility>`, including standard `can`/`cannot` arguments, `.because()`, field overloads, and last-matching-rule precedence. Add a readonly, deduplicated `context.permissions` combining credential-limited user and authenticated-workspace grants; source-specific arrays remain available when provenance matters.
  
  Remove the obsolete `AbilityRules` wrapper and use native `AbilityBuilder<AuthAbility>` types. Move the builder into the single context argument. Migrate `can({ user: permission }, ...)` and `can({ workspace: permission }, ...)` to an explicit effective permission check followed by standard CASL `can(...)`. The callback is trusted application policy: unconditional grants (including built-in subjects and `all`) are no longer permission-bound by the framework. Place `cannot` after grants when it must win. Configuration remains synchronous; callback return values are ignored and promises are rejected.

## 8.4.0

### Minor Changes

- 2c774b0: Allow `@Can(action, subject)` to accept static `SubjectType` values (entity classes and subject names) directly in addition to `CanSubjectCallback`, and export the `CanSubject` union type.

## 8.3.0

### Minor Changes

- a6aa885: Enable tokenized name search for users, workspaces, workspace members, system accounts and all three API-key connections. Maintain hidden search properties and native full-text indexes through the existing database utilities, while preserving exact and prefix email filters. Generate schema migrations from the updated entities before using name search. The example migrations are regenerated for a fresh database. Keep the release in the 8.x series.
  
  Define ApiKey fields and indexes with ordinary decorators, including SearchableProperty. Keep only the optional polymorphic owner mapping, its constraints and RLS on the abstract BaseApiKey schema. Direct ORM consumers register ApiKey together with createBaseApiKeySchema({ user, workspace, system }).
  
  Refresh search tokens in the same native write when API keys or Better Auth users are renamed. Preserve bigint storage, database-generated defaults and string hydration for API-key identifiers when using the default metadata provider.
- 618e81f: Separate workspace selection from authentication. Rename the request decorators to AuthUser, AuthSession, AuthApiKey, AuthWorkspaceMember, AuthWorkspace and SelectedWorkspace, while preserving currentUser, currentSession and currentWorkspaceMember GraphQL names. Expose selection through selectedWorkspace and authenticated workspace scope through currentWorkspace. Rename authentication response user data to AuthUserData. Update example clients and preserve the 8.x release series.
  
  Header selection takes precedence over the workspace Cookie for all credential types. Selection does not require membership or grant permissions. WorkspaceApiKey requires explicit selection for private access, applies member grants only in its owning workspace, and can access other workspaces through explicit public-resource rules. Malformed selectors return 400; empty headers clear selection and unknown IDs do not fall back to the Cookie.
  
  Project authenticated user, active workspace member, authenticated workspace and selected target into app.auth.user.id, app.auth.workspace_member.id, app.auth.workspace.id and app.selected.workspace.id. System credentials use the existing authenticated role and derive workspace scope from effective account/key/configuration grants without a database system-account identifier. Keep request context preparation outside business transactions. Generate example policy migrations from the native ORM metadata.
  
  Retain captured API-key usage auditing when member credentials access public resources outside their owning workspace, without changing the business request's scope.
  
  Use entity classes as authenticated identity tokens and SELECTED_WORKSPACE for independent selection. Resolve cleanup managers from RequestContext while keeping explicit persistence entry-point managers and standard Nest service injection. Update queue-api token consumption.

### Patch Changes

- Updated dependencies [783c5cd]
  - @nest-boot/database@8.3.0

## 8.2.0

### Minor Changes

- 5278540: Add built-in `nb database:*` commands for database creation, migrations, schema management, and seeders. Commands use the application's initialized ORM, return CLI exit codes, and close resources through CommandFactory. Schema create/update/drop print SQL unless `--run` is supplied.
  
  Enable module entity auto-loading by default and add `DatabaseModule.forFeatureAsync` for configuration-dependent entity registration before ORM initialization. Include migration and seeder extensions in framework defaults. The database package now requires `@nest-boot/command`.
  
  AuthModule automatically registers its existing entities with DatabaseModule, including asynchronous module options. Remove `withAuthDatabaseConfig` and use the application CLI module graph for database commands. Auth now requires the DatabaseModule integration. QueueApiModule automatically registers its Job history entity. Move custom standalone MikroORM configuration into DatabaseModule; the example removes its config file and switches migration/seeder scripts to `nb`.
- 58faaca: Make workspace features opt-in with `workspace: { enabled: true }`. Omission, an empty object, and `enabled: false` now load only base authentication. Workspace, member, invitation, service-account, and member API-key services and GraphQL APIs are available only when enabled. Disabled middleware ignores workspace selectors and does not query member credentials or memberships; its default user roles no longer grant workspace creation.
  
  AuthModule selects base or workspace entities from the resolved synchronous or asynchronous options. The exported `entities` array contains base authentication entities and `workspaceEntities` contains the optional models for direct ORM consumers. Remove the inverse `User.members` collection to prevent discovery of optional entities; use `WorkspaceMemberService` instead. Existing workspace users must explicitly enable `workspace: { enabled: true }`.
- 5732acb: Organize Auth by feature (`common`, `core`, `workspace`, `admin`, `api-key`), retaining entities, services, resolvers, inputs and adjacent unit tests within each feature. Public imports remain available from `@nest-boot/auth`.
  
  Store user, workspace-member and independent system-account API keys in one table using a MikroORM polymorphic relation, global hash uniqueness, and retained audit records after identity deletion. GraphQL exposes distinct `UserApiKey`, `WorkspaceApiKey` and `SystemApiKey` types, each with its own permission enum, connection, input and creation result. Their nullable related identities are `user`, `member` and `systemAccount`; no generic owner union or redundant owner identifiers are exposed.
  
  Make administration and credentials opt-in. All flags default to false: `admin.enabled`, `apiKey.enabled`, `apiKey.user.enabled`, `apiKey.workspace.enabled` and `apiKey.system.enabled`. Workspace credentials additionally require `workspace.enabled`. System authentication is independent of administration, while management requires an administrator session. Use `apiKey.workspace.*` and `apiKey.system.*`, replacing `apiKey.member.*` and `apiKey.systemAccount.*`. Name scoped services `WorkspaceApiKeyService` and `SystemApiKeyService`.
  
  Include example administration pages under `/admin/api-keys` and `/admin/system-accounts`, explicit example feature configuration and a fresh-database migration baseline. Keep the release in the 8.x series.
  
  Define optional API-key owner mappings through native EntitySchema and return ordinary credential-free GraphQL DTOs. Keep other models as decorated entities. Remove global entity metadata rewriting and prototype mutation. Auth shares the application database schema without separate schema options or environment parsing.
  
  Use the Workspace prefix consistently for WorkspaceMember and WorkspaceInvitation entities, services, GraphQL types and root operations, inputs, payloads, enums, decorators and filenames. Use the workspace-member, workspace-service-account and workspace-api-key permission resources. Regenerate example migrations for the automatically named workspace_member and workspace_invitation tables and update the client documents, generated types, permission labels and browser flows.
  
  Filter retired permissions in GraphQL field resolvers without changing stored or effective grants. System-account deletion atomically revokes its retained keys; audit metadata can still be renamed, while grant changes require a live account.
  
  Preserve restricted grants on metadata-only key edits and filter disabled-feature role grants consistently during delegation. Verify concrete DTO authorization conditions without a redundant base discriminator implementation.
  
  Replace API-key `enabled` with a nullable `revokedAt` column and permanent, idempotent revoke operations for all three scopes. Server-generated timestamps cannot be cleared through update inputs. Preserve timestamps under concurrent revocation, refresh authentication state, and synchronize the client, GraphQL schema/types, example migration baseline and snapshot. Keep system-account status and feature activation switches separate.
  
  Remove unused environment-detection helpers and their dedicated inventories/tests, remove the redundant API-key metadata alias and DTO-based persistence narrowing, and keep lifecycle operations on native ORM records. Publish detached credential-free DTOs only at response and request-identity boundaries. Split example API-key owner selection, one-time secret display and audit metadata into controlled components without changing form ownership or permission handling.
  
  Replace static authentication coordinators with injected AuthContext and ApiKeyService providers. Remove runtime service-method replacement and per-call service construction; express privileged persistence boundaries in the services. Keep the ability builder as a pure function and ownership checks as ordinary service-side utilities. Publish request identity changes directly after successful persistence. Require current-credential mutations outside external transactions, consistent with current User/WorkspaceMember authorization changes; reject them before writing. Remove deferred identity publication and the transaction subscriber.
  
  Use atomic credential metadata/revocation writes without dirtying managed snapshots across savepoint rollback. Enforce requested-field authorization consistently across all three credential scopes. Capture usage writes without per-call service construction and preserve usage metadata when persistence fails.
  
  Create system and workspace service accounts atomically with their API keys when the owner ID is omitted. Use existing owners when supplied and preserve separate owner-creation authorization. Move system-account selection into CreateSystemApiKeyInput and align scoped GraphQL operation names across creation, updates, deletion and revocation. Remove frontend two-phase owner creation and retry caches. Enforce all caller-controlled credential creation fields consistently across user, workspace and system keys.
  
  Bind self-service and session revocation to the verified request session, rejecting API-key principals and stale incoming credentials. Validate issued sessions before publishing authentication cookies. Check invitation recipients before exposing status, and accept an explicit null email when creating a workspace service account.

### Patch Changes

- Updated dependencies [5278540]
- Updated dependencies [49c8b4e]
- Updated dependencies [9c70019]
  - @nest-boot/database@8.2.0
  - @nest-boot/graphql-connection@8.2.0

## 8.1.0

### Minor Changes

- 2d898a6: Rename the database configuration loader from loadConfigFromEnv() to getDatabaseConfig(), removing the old export. Update imports and calls to use getDatabaseConfig(). Add withAuthDatabaseConfig(config) to register built-in Auth entities for runtime and CLI discovery without manual array construction. The helpers preserve application configuration, return new objects and deduplicate entity registrations. Compose them with Queue's withQueueDatabaseConfig and reuse the configuration factory in DatabaseModule.forRootAsync; the example no longer needs any casts.

## 8.0.11 (2026-10-10)

### 🚀 Features

- ⚠️  release Nest Boot v8 ([#413](https://github.com/nest-boot/nest-boot/pull/413))

### ⚠️  Breaking Changes

- release Nest Boot v8  ([#413](https://github.com/nest-boot/nest-boot/pull/413))

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql-connection to 8.0.4
- Updated @nest-boot/request-context to 8.0.4
- Updated @nest-boot/eslint-config to 8.0.2
- Updated @nest-boot/eslint-plugin to 8.0.1
- Updated @nest-boot/middleware to 8.0.4
- Updated @nest-boot/validator to 8.0.7
- Updated @nest-boot/tsconfig to 8.0.0
- Updated @nest-boot/graphql to 8.0.4
- Updated @nest-boot/mailer to 8.0.4
- Updated @nest-boot/hash to 8.0.4

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.11-beta.0 (2026-10-10)

### 🧱 Updated Dependencies

- Updated @nest-boot/mailer to 8.0.4-beta.4

## 8.0.10-beta.0 (2026-10-10)

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql-connection to 8.0.4-beta.4

## 8.0.9-beta.4 (2026-10-10)

### 🚀 Features

- ⚠️  **runtime:** require Node 24.21 and validate packed consumers ([#406](https://github.com/nest-boot/nest-boot/pull/406))

### ⚠️  Breaking Changes

- **runtime:** require Node 24.21 and validate packed consumers  ([#406](https://github.com/nest-boot/nest-boot/pull/406))

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql-connection to 8.0.4-beta.3
- Updated @nest-boot/request-context to 8.0.4-beta.3
- Updated @nest-boot/eslint-config to 8.0.2-beta.4
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.5
- Updated @nest-boot/middleware to 8.0.4-beta.2
- Updated @nest-boot/validator to 8.0.7-beta.2
- Updated @nest-boot/tsconfig to 8.0.0-beta.5
- Updated @nest-boot/graphql to 8.0.4-beta.3
- Updated @nest-boot/mailer to 8.0.4-beta.3
- Updated @nest-boot/hash to 8.0.4-beta.2

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.9-beta.3 (2026-10-10)

### 🩹 Fixes

- **deps:** upgrade production dependencies and Nodemailer 10 ([#405](https://github.com/nest-boot/nest-boot/pull/405))

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql-connection to 8.0.4-beta.2
- Updated @nest-boot/request-context to 8.0.4-beta.2
- Updated @nest-boot/graphql to 8.0.4-beta.2
- Updated @nest-boot/mailer to 8.0.4-beta.2

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.9-beta.2 (2026-10-10)

### 🚀 Features

- **eslint-config:** adopt JSDoc and retire TypeDoc ([#404](https://github.com/nest-boot/nest-boot/pull/404))

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql-connection to 8.0.4-beta.1
- Updated @nest-boot/request-context to 8.0.4-beta.1
- Updated @nest-boot/eslint-config to 8.0.2-beta.3
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.4
- Updated @nest-boot/middleware to 8.0.4-beta.1
- Updated @nest-boot/validator to 8.0.7-beta.1
- Updated @nest-boot/graphql to 8.0.4-beta.1
- Updated @nest-boot/mailer to 8.0.4-beta.1
- Updated @nest-boot/hash to 8.0.4-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.9-beta.1 (2026-10-09)

### 🚀 Features

- ⚠️  **auth:** introduce member-owned API keys and service accounts ([#401](https://github.com/nest-boot/nest-boot/pull/401))

### ⚠️  Breaking Changes

- **auth:** introduce member-owned API keys and service accounts  ([#401](https://github.com/nest-boot/nest-boot/pull/401))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.9-beta.0 (2026-10-09)

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql-connection to 8.0.4-beta.0
- Updated @nest-boot/request-context to 8.0.4-beta.0
- Updated @nest-boot/eslint-config to 8.0.2-beta.2
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.3
- Updated @nest-boot/middleware to 8.0.4-beta.0
- Updated @nest-boot/validator to 8.0.7-beta.0
- Updated @nest-boot/graphql to 8.0.4-beta.0
- Updated @nest-boot/mailer to 8.0.4-beta.0
- Updated @nest-boot/hash to 8.0.4-beta.0

## 8.0.8-beta.0 (2026-10-09)

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql-connection to 8.0.3-beta.0
- Updated @nest-boot/request-context to 8.0.3-beta.0
- Updated @nest-boot/eslint-config to 8.0.2-beta.1
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.2
- Updated @nest-boot/middleware to 8.0.3-beta.0
- Updated @nest-boot/validator to 8.0.6-beta.0
- Updated @nest-boot/graphql to 8.0.3-beta.0
- Updated @nest-boot/mailer to 8.0.3-beta.0
- Updated @nest-boot/hash to 8.0.3-beta.0

## 8.0.7-beta.4 (2026-09-30)

### 🩹 Fixes

- **auth:** honor password policy and selected connection counts ([#358](https://github.com/nest-boot/nest-boot/pull/358))
- ⚠️  **auth:** accurately type credential-free query results ([#382](https://github.com/nest-boot/nest-boot/pull/382))

### ⚠️  Breaking Changes

- **auth:** accurately type credential-free query results  ([#382](https://github.com/nest-boot/nest-boot/pull/382))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.7-beta.3 (2026-09-30)

This was a version bump only for @nest-boot/auth to align it with other projects, there were no code changes.

## 8.0.7-beta.2 (2026-09-30)

### 🩹 Fixes

- **auth:** prevent members from changing their own status ([#379](https://github.com/nest-boot/nest-boot/pull/379))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.7-beta.1 (2026-09-29)

### 🚀 Features

- **auth:** configure API key prefixes per owner scope ([#377](https://github.com/nest-boot/nest-boot/pull/377))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.7-beta.0 (2026-09-24)

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql-connection to 8.0.2-beta.1

## 8.0.6-beta.0 (2026-09-23)

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql-connection to 8.0.2-beta.0
- Updated @nest-boot/request-context to 8.0.2-beta.0
- Updated @nest-boot/eslint-config to 8.0.2-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.1
- Updated @nest-boot/middleware to 8.0.2-beta.0
- Updated @nest-boot/validator to 8.0.5-beta.0
- Updated @nest-boot/graphql to 8.0.2-beta.0
- Updated @nest-boot/mailer to 8.0.2-beta.0
- Updated @nest-boot/hash to 8.0.2-beta.0

## 8.0.5-beta.6 (2026-09-23)

This was a version bump only for @nest-boot/auth to align it with other projects, there were no code changes.

## 8.0.5-beta.5 (2026-09-23)

This was a version bump only for @nest-boot/auth to align it with other projects, there were no code changes.

## 8.0.5-beta.4 (2026-09-20)

This was a version bump only for @nest-boot/auth to align it with other projects, there were no code changes.

## 8.0.5-beta.3 (2026-09-20)

This was a version bump only for @nest-boot/auth to align it with other projects, there were no code changes.

## 8.0.5-beta.2 (2026-09-20)

### 🚀 Features

- ⚠️  **auth:** separate API key permission configuration by scope ([#349](https://github.com/nest-boot/nest-boot/pull/349))

### ⚠️  Breaking Changes

- **auth:** separate API key permission configuration by scope  ([#349](https://github.com/nest-boot/nest-boot/pull/349))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.5-beta.1 (2026-09-20)

### 🩹 Fixes

- **auth:** expose server-owned API key default selections ([#348](https://github.com/nest-boot/nest-boot/pull/348))

### ❤️ Thank You

- Xudong Huang @xudongcc

## 8.0.5-beta.0 (2026-09-20)

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql-connection to 8.0.1-beta.3

## 8.0.4-beta.0 (2026-09-20)

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql-connection to 8.0.1-beta.2

## 8.0.3-beta.2 (2026-09-19)

### 🚀 Features

- ⚠️  **auth:** unify auth entities, services and GraphQL APIs ([#331](https://github.com/nest-boot/nest-boot/pull/331))

### ⚠️  Breaking Changes

- **auth:** unify auth entities, services and GraphQL APIs  ([#331](https://github.com/nest-boot/nest-boot/pull/331))

### 🧱 Updated Dependencies

- Updated @nest-boot/graphql-connection to 8.0.1-beta.1
- Updated @nest-boot/request-context to 8.0.1-beta.0
- Updated @nest-boot/eslint-config to 8.0.1-beta.0
- Updated @nest-boot/eslint-plugin to 8.0.1-beta.0
- Updated @nest-boot/middleware to 8.0.1-beta.0
- Updated @nest-boot/validator to 8.0.4-beta.0
- Updated @nest-boot/tsconfig to 8.0.0-beta.4
- Updated @nest-boot/graphql to 8.0.1-beta.0
- Updated @nest-boot/mailer to 8.0.1-beta.0
- Updated @nest-boot/hash to 8.0.1-beta.0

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

### 🩹 Fixes

- **release:** keep beta releases on the v8 line ([#328](https://github.com/nest-boot/nest-boot/pull/328))

### ⚠️  Breaking Changes

- **auth:** rebuild authentication and authorization  ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### 🧱 Updated Dependencies

- Updated @nest-boot/row-level-security to 8.0.5-beta.0

### ❤️ Thank You

- Xudong Huang @xudongcc

## 9.0.0-beta.0 (2026-09-08)

### 🚀 Features

- ⚠️  **auth:** rebuild authentication and authorization ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### ⚠️  Breaking Changes

- **auth:** rebuild authentication and authorization  ([#316](https://github.com/nest-boot/nest-boot/pull/316))

### 🧱 Updated Dependencies

- Updated @nest-boot/row-level-security to 8.0.4-beta.0
- Updated @nest-boot/request-context to 8.0.0-beta.6
- Updated @nest-boot/eslint-config to 8.0.0-beta.3
- Updated @nest-boot/eslint-plugin to 8.0.0-beta.3
- Updated @nest-boot/middleware to 8.0.0-beta.3
- Updated @nest-boot/tsconfig to 8.0.0-beta.3
- Updated @nest-boot/mailer to 8.0.0-beta.4
- Updated @nest-boot/hash to 8.0.0-beta.3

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
- Updated @nest-boot/middleware to 8.0.0-beta.2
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
- Updated @nest-boot/middleware to 8.0.0-beta.1
- Updated @nest-boot/tsconfig to 8.0.0-beta.1

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.13.6 (2026-08-31)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.6
- Updated @nest-boot/eslint-config to 7.3.5
- Updated @nest-boot/eslint-plugin to 7.2.5
- Updated @nest-boot/middleware to 7.6.6
- Updated @nest-boot/tsconfig to 7.3.5

## 7.13.5 (2026-08-29)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.5
- Updated @nest-boot/eslint-config to 7.3.4
- Updated @nest-boot/eslint-plugin to 7.2.4
- Updated @nest-boot/middleware to 7.6.5
- Updated @nest-boot/tsconfig to 7.3.4

## 7.13.4 (2026-08-29)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.4
- Updated @nest-boot/eslint-config to 7.3.3
- Updated @nest-boot/eslint-plugin to 7.2.3
- Updated @nest-boot/middleware to 7.6.4
- Updated @nest-boot/tsconfig to 7.3.3

## 7.13.3 (2026-08-28)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.3
- Updated @nest-boot/middleware to 7.6.3

## 7.13.2 (2026-08-28)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.2
- Updated @nest-boot/eslint-config to 7.3.2
- Updated @nest-boot/eslint-plugin to 7.2.2
- Updated @nest-boot/middleware to 7.6.2
- Updated @nest-boot/tsconfig to 7.3.2

## 7.13.1 (2026-08-27)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.1
- Updated @nest-boot/eslint-config to 7.3.1
- Updated @nest-boot/eslint-plugin to 7.2.1
- Updated @nest-boot/middleware to 7.6.1
- Updated @nest-boot/tsconfig to 7.3.1

## 7.13.0 (2026-08-12)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.7.0
- Updated @nest-boot/eslint-config to 7.3.0
- Updated @nest-boot/eslint-plugin to 7.2.0
- Updated @nest-boot/middleware to 7.6.0
- Updated @nest-boot/tsconfig to 7.3.0

## 7.12.1 (2026-06-17)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.6.1
- Updated @nest-boot/eslint-config to 7.2.1
- Updated @nest-boot/eslint-plugin to 7.1.1
- Updated @nest-boot/middleware to 7.5.1
- Updated @nest-boot/tsconfig to 7.2.1

## 7.12.0 (2026-06-17)

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.6.0
- Updated @nest-boot/eslint-config to 7.2.0
- Updated @nest-boot/eslint-plugin to 7.1.0
- Updated @nest-boot/middleware to 7.5.0
- Updated @nest-boot/tsconfig to 7.2.0

## 7.11.2 (2026-06-09)

### 🩹 Fixes

- **auth:** update auth env defaults ([533362c9](https://github.com/nest-boot/nest-boot/commit/533362c9))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.5.0
- Updated @nest-boot/eslint-config to 7.1.0
- Updated @nest-boot/eslint-plugin to 7.0.8
- Updated @nest-boot/middleware to 7.4.0
- Updated @nest-boot/tsconfig to 7.1.0

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.11.1 (2026-06-07)

### 🩹 Fixes

- **auth:** rename signup disable env vars ([1a1001b](https://github.com/nest-boot/nest-boot/commit/1a1001b))

### 🧱 Updated Dependencies

- Updated @nest-boot/request-context to 7.5.0
- Updated @nest-boot/eslint-config to 7.1.0
- Updated @nest-boot/eslint-plugin to 7.0.8
- Updated @nest-boot/middleware to 7.4.0
- Updated @nest-boot/tsconfig to 7.1.0

### ❤️ Thank You

- Xudong Huang @xudongcc

## 7.11.0 (2026-06-07)

### 🚀 Features

- **auth:** support env-configured auth providers ([7b1bf46](https://github.com/nest-boot/nest-boot/commit/7b1bf46))

### ❤️ Thank You

- Xudong Huang @xudongcc

# @nest-boot/auth

## 7.10.0

### Minor Changes

- 9c35ed2: Expose `AuthGuard.isPublic()` for subclasses and guard mixins.

## 7.9.5

### Patch Changes

- 3b24b53: fix: widen AuthGuard canActivate return type to match Nest CanActivate

## 7.9.4

### Patch Changes

- 3fbaf86: fix(auth): resolve WHERE array being interpreted as OR by MikroORM

## 7.9.3

### Patch Changes

- 3f42c62: add comprehensive TSDoc coverage and translate comments to English

## 7.9.2

### Patch Changes

- 935d7fa: fix(auth): add account configuration to skip state cookie check

## 7.9.1

### Patch Changes

- 427ffc4: fix(auth): compatible with better-auth@^1.4.6

## 7.9.0

### Minor Changes

- 6d45c18: feat(auth): add secret validation with entropy check

## 7.8.0

### Minor Changes

- 345b53d: feat: auth module to use RequestContext for session and user management, and simplify middleware options

## 7.7.5

### Patch Changes

- 372cb9e: chore: use defineConfig to configure eslint
- 372cb9e: fix: add typedoc

## 7.7.4

### Patch Changes

- d663833: fix: eslint

## 7.7.3

### Patch Changes

- e99f023: fix export AuthService

## 7.7.2

### Patch Changes

- bf35af9: fix: update @nestjs packages to version 11.1.9 across multiple packages

## 7.7.1

### Patch Changes

- b64e6b7: fix: 修复 better-auth 没有禁止全局排除路由

## 7.7.0

### Minor Changes

- 3f503c8: feat: MiddlewareManager 支持全局排除路由

## 7.6.0

### Minor Changes

- cae040a: feat: 添加中间件模块，支持中间件排序。

## 7.5.0

### Minor Changes

- 8ae94c8: feat: 添加 baseURL 和 secret 环境变量配置

## 7.4.0

### Minor Changes

- 074c240: feat: 拆分出 auth-rls 和 mikro-orm-request-transaction 模块

## 7.3.0

### Minor Changes

- 95815b4: feat: 添加 @nest-boot/request-context 依赖并更新 AuthInterceptor 以支持请求上下文

### Patch Changes

- 271f5d4: fix: 修复没有导出 AuthInterceptor 和 AuthTransactionContext

## 7.2.0

### Minor Changes

- ca0a526: feat: 添加拦截器，自动启动事务并添加认证上下文

## 7.1.0

### Minor Changes

- d52d5fc: 基于 better-auth 重做 auth 模块
