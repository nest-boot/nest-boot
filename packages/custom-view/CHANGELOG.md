# @nest-boot/custom-view

## 8.4.0

### Minor Changes

- cb183d8: Keep the `primaryKey` option only on Auth. Auth and session-backed policies support only `uuid` and `bigint` IDs. Replace `DatabaseModule.forFeature` key strategies with MikroORM `@PrimaryKey` mappings on application entities. `DatabaseModule` infers session defaults and SQL casts from mapped columns, treating `bigserial` and `int8` as `bigint`. Set `autoincrement: false` for application-generated bigint IDs. Remove root registrations for CustomField and CustomView and omit `primaryKey` from JobHistory and Jwt options. These modules use UUIDv7 IDs. Migrate affected keys and their references before upgrading.
  
  Rename the `@nest-boot/database` export `primaryKeySql` to `withPrimaryKeyType`. Update imports and calls in RLS policies and triggers.

### Patch Changes

- Updated dependencies [e82240c]
- Updated dependencies [cb183d8]
- Updated dependencies [e82240c]
- Updated dependencies [e82240c]
- Updated dependencies [e82240c]
  - @nest-boot/auth@8.16.0
  - @nest-boot/database@8.12.0

## 8.3.1

### Patch Changes

- eeb4610: Document static enums with `describeEnumType` in the enum file and pass the enum directly to `GraphQLModule.forFeature({ enums: [IssueState] })`. The recommended ESLint rule `nest-boot/graphql-require-describe-enum-type` checks this pattern in TypeScript source.
  
  Static configuration objects are no longer accepted. Replace the removed Auth and GraphQL Connection configuration exports with `WorkspaceInvitationStatus`, `WorkspaceMemberStatus`, `WorkspaceMemberType`, `CountPrecision` and `OrderDirection`.
  
  Create dynamic enums with `createDynamicEnumType({ name, description, directives })` and share the result across fields and features. Pass only `{ type, values }` to `forFeature`. Plain object references and per-feature enum metadata are no longer accepted. Replace Auth configuration exports such as `userRoleEnum` with the corresponding reference, such as `UserRole`.
- Updated dependencies [081aa9c]
- Updated dependencies [eeb4610]
  - @nest-boot/graphql@8.6.0
  - @nest-boot/auth@8.14.0
  - @nest-boot/graphql-connection@8.7.0

## 8.3.0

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

## 8.2.0

### Minor Changes

- 341e185: Align minimum peer versions across Nest Boot packages. Where declared, the new minimums are MikroORM 7.2.13 (core, decorators and SQL), Express 5.3.0, GraphQL.js 17.1.0, ioredis 5.3.2 and Zod 4.2.0. The NestJS adapter for MikroORM keeps its own version range.
- dd003ce: Isolate dynamic GraphQL enums per Nest application. Auth, Custom Field and Custom View can now use different catalogs in the same process.
  
  Declare a stable enum reference and contribute each feature’s `values` through `GraphQLModule.forFeature({ enums })`. The schema builder combines these members per application, including in Nest preview. Separate feature registrations retain their type and value identities even when Nest uses `deep-hash` module IDs. An omitted or undefined internal value defaults to the member name before duplicate checks. Each member must map to a distinct internal value. Use `string` for role and permission properties and check membership against the application’s catalog. Conflicting definitions for the same reference fail schema generation.
- 341e185: Raise the minimum supported NestJS version to 12.6.0. Applications using NestJS 12.0 through 12.5 should upgrade `@nestjs/common` and `@nestjs/core` together within the NestJS 12 release line.

### Patch Changes

- 5becae2: Batch saved view reads through `EntityRepository.load()` while checking visibility and resource type for each caller. Concurrent lookups with and without a resource type now share a query.
- e8b7ab7: Use `getObjectTypeName(target)` to read the name declared by a class's own `@ObjectType()` decorator before building a schema. It returns `undefined` for undecorated subclasses.
  
  `@nest-boot/graphql` no longer exports `TypeMetadataStorage`, `BaseExplorerService` or `ExploredResolverMetadata`. Upgrade Custom View alongside GraphQL so connection registration uses the new helper.
- dd003ce: Use Nest Boot’s code-first schema builder with GraphQL Yoga and GraphQL.js 17 on Express 5. Install `graphql@^17.1.0` and Express 5. Field transforms now read `info.variableValues.coerced`. Configure the endpoint and plugins with `GraphQLModuleOptions` in `GraphQLModule.forRoot()` or `forRootAsync()`. Supply explicit return type functions for queries, mutations, and subscriptions. Each build applies schema transforms once for both Yoga and the optional SDL output. Applications can drop `@nestjs/graphql` and `@nestjs/apollo`. Register enum definitions and extra schema roots with `GraphQLModule.forFeature({ enums, types })`. Remove `include`, `autoTransformHttpErrors` and `preserveHttpStatusForExecutionErrors` from GraphQL module options. Invalid variables return HTTP 400. Nest HTTP exceptions are mapped automatically. GraphQL Yoga now honors an explicit `extensions.http.status` on resolver errors. Other resolver errors continue to use HTTP 200. Use Yoga result hooks to customize responses. Discovery covers all modules in the current Nest application, including Yoga plugins. Review module imports and registered providers to control resolver exposure. Schema builds leave caller-provided scalar mappings unchanged. Auth registers only the catalogs needed by enabled features. Defaults preserve the identity of object-valued enum members. The executable schema now maps unhandled resolver errors. Remove imports and registrations of the deleted `GraphQLExceptionFilter`. Root operations keep application filters. For nested `@ResolveField()` handlers, opt into `"guards"`, `"interceptors"` and `"filters"` with `fieldResolverEnhancers` (default `[]`). The filter setting applies to request-scoped provider failures too. Singleton fields without enhancers or parameter decorators skip Nest context creation.
  
  Subscriptions automatically use server-sent events on the GraphQL endpoint. Request-scoped and transient resolvers share one instance per subscription across the handler, filter and resolve callbacks. Cancellation stops pending field resolution across asynchronous argument preparation and charges. Each operation or event uses a single rate-limit identity for all charges and refunds. Subscriptions returning a single object inherit its default cost unless the field overrides it. Remove the `subscriptions` option and replace WebSocket clients with `graphql-sse` in its default distinct connection mode. With `GraphQLRateLimitModule` enabled, each subscription event reports its own charge and remaining balance in `extensions.cost`. Queries, mutations and subscription events refund unused points on success and retain successful debits on execution errors. Nest Boot validates up to 10,000 recursive selections per operation by default. Override `maxRecursiveSelections` in GraphQL module options. The rate limiter retains a separate cap on field analysis. Call function-valued object fields with their original receiver, arguments, context and resolve info. Calculate operation costs directly from GraphQL execution selections. Merge overlapping fields by response key and reserve the largest complete selection across concrete interface and union implementations. Prepare selected arguments asynchronously after the initial cost check. Reserve once per operation or accepted event. Give each resolver its own copy of mutable prepared inputs and use the original snapshot for pricing. Wait for earlier Yoga `onExecute` hooks to accept a query or mutation before reserving points. Preparation failures stop the operation before any writes. Field transforms receive `fieldNodes` and `variableValues` in their info argument. Remove the internal `setFieldCostReservationHandler` and `PREPARED_ARGS_EXTENSION` exports. Move field middleware logic to `@ResolveField()` handlers. Remove `@UseFieldMiddleware()`, field `middleware` options and `buildSchemaOptions.fieldMiddleware`. The `debug`, `graphiql` and `introspection` options each default to `!configService.isProduction`. Setting `DEBUG` no longer changes error visibility, editor access or schema introspection. Each explicit option overrides only its own default. Duplicate enum registrations must use the same object identities for member values. Errors in `resolve` affect one event. A failed event source sends a final GraphQL error and completes the stream.
  
  Honor application field resolvers and Yoga plugin responses consistently with and without subscriptions. Map getter and context failures through the same GraphQL error handling. Cap each operation or subscription event at its reservation. Refund unused points on success and log underestimated costs without charging extra. Report the points charged in `actualQueryCost`. If pricing or a refund fails during settlement, keep the reservation and preserve the result and subscription. Isolate mutable field arguments and run the limiter after application plugins. Isolate prepared arguments by concrete field and the full ordered selection so aliases that share fragments are priced and resolved consistently. Hide internal pricing and serialization errors when debug mode is disabled.
  
  Custom GraphQL rate limit drivers must replace `update(input)` with `adjust(input)` and add `input.points` to the available balance. The sign convention is reversed. Negative values reserve points and positive values refund them. The built-in memory and Redis drivers require no configuration changes.
- e8b7ab7: Prepare selected arguments before running any query or mutation resolver on the Yoga endpoint, even without rate limiting. Refresh them for each accepted subscription event. Invalid saved view IDs and invalid criteria during expansion now reject the entire operation with HTTP 400 and `BAD_USER_INPUT` before any write or reservation.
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
  - @nest-boot/validator@8.3.0
  - @nest-boot/request-context@8.5.0

## 8.1.1

### Patch Changes

- f7f07b1: Add `createDynamicEnumType()` to register a GraphQL string enum once and replace its members and descriptions before each schema build. Custom fields and saved views now reflect the current feature registrations, including removed resources. Saved view input validation uses the current members for each scope.
- Updated dependencies [93c4e7d]
- Updated dependencies [93c4e7d]
- Updated dependencies [fe4bd3f]
- Updated dependencies [265806a]
- Updated dependencies [f7f07b1]
- Updated dependencies [5436816]
- Updated dependencies [35740db]
- Updated dependencies [6bc948c]
- Updated dependencies [3edd3ee]
- Updated dependencies [764007c]
- Updated dependencies [93e3992]
  - @nest-boot/request-context@8.3.0
  - @nest-boot/auth@8.11.0
  - @nest-boot/graphql@8.3.0
  - @nest-boot/database@8.7.0
  - @nest-boot/common@8.3.0

## 8.1.0

### Minor Changes

- fdb695c: Add user and workspace saved views for opt-in GraphQL connections. Apply saved definitions with `customViewId` on matching root and nested list and count fields, intersect request criteria with saved criteria, and allow per-request sort overrides. Infer user or workspace scope from the owner declared by the resource’s tenant mixin. Use `intersectConnectionFilters` to combine additional public criteria with a coerced connection filter and validate the combined predicate against the field’s active scalar. Batch concurrent saved-view reads within the same database session and visibility scope.

### Patch Changes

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
  - @nest-boot/auth@8.9.0
  - @nest-boot/common@8.2.0
  - @nest-boot/graphql-connection@8.4.0
  - @nest-boot/graphql@8.2.0
  - @nest-boot/database@8.6.0
  - @nest-boot/request-context@8.2.0
  - @nest-boot/validator@8.2.0
