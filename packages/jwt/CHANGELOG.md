# @nest-boot/jwt

## 8.5.0

### Minor Changes

- cb183d8: Keep the `primaryKey` option only on Auth. Auth and session-backed policies support only `uuid` and `bigint` IDs. Replace `DatabaseModule.forFeature` key strategies with MikroORM `@PrimaryKey` mappings on application entities. `DatabaseModule` infers session defaults and SQL casts from mapped columns, treating `bigserial` and `int8` as `bigint`. Set `autoincrement: false` for application-generated bigint IDs. Remove root registrations for CustomField and CustomView and omit `primaryKey` from JobHistory and Jwt options. These modules use UUIDv7 IDs. Migrate affected keys and their references before upgrading.
  
  Rename the `@nest-boot/database` export `primaryKeySql` to `withPrimaryKeyType`. Update imports and calls in RLS policies and triggers.

### Patch Changes

- e82240c: Remove locked system accounts, platform workspaces and authorized sessions through MikroORM's Unit of Work. Persist new JWT signing keys in an isolated identity map that shares the caller's transaction.
- Updated dependencies [cb183d8]
- Updated dependencies [e82240c]
- Updated dependencies [e82240c]
  - @nest-boot/database@8.12.0

## 8.4.0

### Minor Changes

- 2b41762: Configure `primaryKey: { type, generate }` per database feature or independently in Auth, Custom Field, Custom View, File, Job History and JWT. UUIDv7 remains the default. Application-generated UUID, bigint and text keys pass through as strings without ID format checks or case conversion. IDs are generated exclusively by MikroORM `onCreate`. Use `repository.create(data)` for immediate IDs or pass `{ persist: false }` for drafts. Direct construction leaves the ID unset until flush. Native inserts must supply an ID. Built-in relations, policies and triggers follow the configured storage type. The key strategy preserves mapped column names and serialization settings. Custom fields read only stored JSON properties, including IDs such as `constructor`. Existing data and references require an explicit migration when changing key types.

### Patch Changes

- Updated dependencies [2b41762]
- Updated dependencies [a45635f]
- Updated dependencies [2b41762]
- Updated dependencies [06a7f8e]
- Updated dependencies [f81f802]
- Updated dependencies [ece8127]
- Updated dependencies [a45635f]
  - @nest-boot/database@8.10.0

## 8.3.1

### Patch Changes

- ab4628f: Align datetime columns with JavaScript `Date` precision so cursor pagination preserves timestamp boundaries. The recommended `nest-boot/database-entity-property-datetime-precision` rule adds missing `length: 3` and reports higher precision without changing it.
  
  Generate and review a migration for existing tables. Reducing timestamp precision rounds sub-millisecond values and can introduce ties.
- Updated dependencies [341e185]
- Updated dependencies [efdfd52]
- Updated dependencies [62f5fd1]
- Updated dependencies [d06d67c]
- Updated dependencies [d06d67c]
- Updated dependencies [341e185]
- Updated dependencies [a5766eb]
- Updated dependencies [6d5162f]
  - @nest-boot/database@8.9.0
  - @nest-boot/config@8.4.0
  - @nest-boot/crypt@8.3.0

## 8.3.0

### Minor Changes

- 44ba653: Export `JWKS_PATH` to inject the path registered by `JwtModule` and `DEFAULT_JWKS_PATH` for the default `/.well-known/jwks.json` route.
- 764007c: Use `JwtService.sign(payload, { type: "at+jwt" })` for complete claims from a trusted issuer. The OAuth provider now uses the same signing method as application tokens. Explicit `audience`, `subject` and `expiresIn` options override the corresponding payload claims.
  
  **Behavior change.** Signing now honors `iss` and `iat` in the payload. Omit them to use the configured issuer and current time. Build payloads from trusted values. Verification still requires the configured issuer.

### Patch Changes

- Updated dependencies [5436816]
- Updated dependencies [35740db]
  - @nest-boot/database@8.7.0
  - @nest-boot/common@8.3.0

## 8.2.1

### Patch Changes

- f79ac3f: **Breaking change in v8.** Calls such as `get<string>("APP_URL")` now fail to compile. Remove the type argument when reading environment variables. `ConfigService.get(key)` returns `string | undefined` and `ConfigService.getOrThrow(key)` returns `string`. Convert values such as ports in the caller. Pass defaults as strings, for example `Number(ConfigService.get("PORT", "4000"))`.
- Updated dependencies [f79ac3f]
- Updated dependencies [9573a7d]
- Updated dependencies [0501dfe]
- Updated dependencies [0501dfe]
  - @nest-boot/config@8.3.0
  - @nest-boot/crypt@8.2.1
  - @nest-boot/database@8.6.1
  - @nest-boot/common@8.2.1

## 8.2.0

### Minor Changes

- facfa9d: Register HTTP endpoints with `createDynamicController(Base, decorators?, name?)` and Nest's `Controller` decorator. Controller decorators cannot replace the class. `MastraController` is now abstract. Register the HTTP endpoints through `MastraServerModule.forRoot()` or `forRootAsync()`.
  
  Use the `*ModuleExtrasOptions` types for synchronous registration options in Auth, File, Health Check, JWT, Mastra Server, Metrics, and Job History.
  
  Reuse the configured JWKS path in global prefix exclusions. `JwtService.jwksPath` has been removed.
  
  The `setExtras()` transform can access the options host as its third argument. File shares its download path through this host.
- 152b01b: Mount JWKS with `JwtModule.forRoot()` or `forRootAsync()`. Configure `path` and `decorators` at registration. Configure `issuer`, `alg`, `rotationInterval`, and `gracePeriod` directly or through the options factory. Bare module imports expose `JwtService` without mounting HTTP routes.

### Patch Changes

- 5fb3e30: Use injected repositories for operations in the current request or transaction. Read JWT keys with isolated identity maps and insert new keys without flushing unrelated changes.
- af39c37: Use module extras defaults when an application omits a structural option or explicitly passes `undefined`.
- bc9a1c9: Use repositories for service persistence and remove the legacy ESLint suppressions. Support repository bindings for optionally mapped entities and explicit database sessions. Export the auth repositories used by application services. Applications that construct services manually must supply their repository dependencies. Nest-managed callers can continue injecting services as before.
- Updated dependencies [211fa43]
- Updated dependencies [f486f9d]
- Updated dependencies [facfa9d]
- Updated dependencies [6ed3012]
- Updated dependencies [a12cbd2]
- Updated dependencies [a2937fc]
- Updated dependencies [b44809d]
- Updated dependencies [b047351]
- Updated dependencies [3f052af]
- Updated dependencies [bc9a1c9]
- Updated dependencies [445bc32]
- Updated dependencies [07b2bc2]
- Updated dependencies [fbd73f0]
- Updated dependencies [36e6a04]
- Updated dependencies [e69f217]
- Updated dependencies [5045088]
- Updated dependencies [2264791]
- Updated dependencies [9f5919e]
  - @nest-boot/common@8.2.0
  - @nest-boot/database@8.6.0
  - @nest-boot/config@8.2.0
  - @nest-boot/crypt@8.2.0

## 8.1.0

### Minor Changes

- 0b617f2: Adopt the database BaseEntity for Auth, signing keys and job records. Auth identifiers and their foreign keys now use UUIDs. Migrate existing data, referencing tables and persisted resource identifiers together. Integer-based custom scope policies must set their cast explicitly. Native inserts must supply an ID.
- d902914: Import the module class directly for its default configuration. The TypeScript signature of `forRoot(options)` now requires an options object. To request a dynamic registration with default options explicitly, pass `{}`.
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

- e65ce7c: Support optional HKDF `context` domain separation (`CryptOptions`) in `CryptService.encrypt()`, `CryptService.decrypt()`, and `@EncryptedProperty({ context })`, and refactor `@nest-boot/jwt` to encrypt database signing keys via the injected `CryptService` (`{ context: "jwt" }`) instead of a separate `secret` option.
- 2c12672: Switch `@nest-boot/crypt` to `node-jwe`, expose the generic `@nest-boot/eslint/base` preset, and upgrade `@nest-boot/database-crypt` to stateless bidirectional transparent encryption:
  
  - `@nest-boot/eslint`: export the framework-agnostic `@nest-boot/eslint/base` flat configuration preset (inherited by `@nest-boot/eslint/recommended`) without `nest-boot/*` domain or layout rules, recognize `EncryptedType` in `@Property()`, and align `nest-boot/database-entity-property-config-from-types` with `@EncryptedProperty()` omitting storage type options and requiring string-compatible property types.
  - `@nest-boot/crypt`: switch `CryptService` from `jose` to `node-jwe`, remove `jose` from `peerDependencies`, remove the obsolete `isJwe` heuristic utility, namespace HKDF `info` under `"crypt"` / `"crypt:<context>"` with stateless on-demand key derivation for shared `APP_SECRET` domain separation, and add synchronous `encryptSync()` / `decryptSync()` APIs backed by `node:crypto` `hkdfSync`.
  - `@nest-boot/database-crypt`: replace unidirectional `@BeforeCreate` / `@BeforeUpdate` hooks with a stateless MikroORM custom `EncryptedType` so `@EncryptedProperty()` transparently encrypts on write, automatically decrypts on read (matching `@Property()` loading and serialization defaults), keeps plaintext in JavaScript memory without caching plaintexts across operations, fixes SQL columns to unbounded `TEXT` (disallowing custom `type`, `columnType`, `columnTypes`, `length`, `defaultRaw`, and `concurrencyCheck`), lifts non-null defaults into `onCreate` (preserving explicit `null`s) so SQL DDL never emits plaintext `DEFAULT` clauses, and compares snapshots by decrypted plaintext in `compareValues()` to prevent phantom `UPDATE`s on `em.flush()`.
  - `@nest-boot/jwt`: switch `Jwk.privateKey` to `@EncryptedProperty({ context: "jwt", lazy: true, hidden: true })` so verification queries avoid fetching encrypted private keys and signing key rotation encrypts and decrypts transparently via `CryptModule`.
- d9520e8: Unify `DatabaseModule.forFeature(options)` and `DatabaseModule.forFeatureAsync(options)` around object-based feature options (`{ entities?, discovery?, contextName? }`) via `DatabaseModuleFeatureOptions` and `DatabaseModuleFeatureAsyncOptions`, replacing `MikroOrmModuleFeatureOptions` and legacy entity-array arguments or factory return values. Feature registrations are scoped to the current Nest application through `DatabaseFeatureRegistry`, support hook-only registrations without `entities`, and execute `discovery.afterDiscovered` hooks before the root connection hook regardless of `autoLoadEntities`.
- 06d04d6: Re-export DatabaseModule from synchronous and asynchronous database feature registrations. The recommended ESLint rule `nest-boot/database-no-redundant-module-import` uses this contract to remove redundant imports directly from module metadata.
  
  The app preset also reports database module re-exports from domain modules.
  
  Tests that replace the entire DatabaseModule through Nest’s overrideModule must switch to overriding the ORM provider when importing database features.
- 97fad07: Migrate `@nest-boot/health-check`, `@nest-boot/metrics`, and `@nest-boot/mastra` HTTP endpoints to dynamic controllers powered by `@nest-boot/common`, and support zero-config module imports across global infrastructure modules:
  
  - `@nest-boot/health-check`: Replace `HealthCheckMiddleware` and the `@nest-boot/middleware` dependency with a `VERSION_NEUTRAL` dynamic `HealthCheckController` defaulting to `path: "/health"` and `decorators: [Public()]`, and add `HealthCheckModule.forRoot` / `forRootAsync` while preserving direct `HealthCheckModule` imports.
  - `@nest-boot/metrics`: Switch `MetricsModule` to `forRoot` / `forRootAsync` (preserving direct `MetricsModule` imports) and convert `MetricsController` to a `VERSION_NEUTRAL` dynamic controller supporting `path` (default `"/metrics"`) and `decorators` (default `[]`, without `@Public()`).
  - `@nest-boot/mastra`: Default `MastraModule` to headless mode (`server` disabled unless `server: true` or `server: { ... }` is configured), replace the `RouterModule` metadata binding with `createDynamicController`, rename the top-level `api` option (`MastraApiOptions` / `normalizeMastraApiOptions` / `resolveMastraApiPrefix` / `DEFAULT_MASTRA_API_PREFIX`) to `server` (`MastraServerOptions` / `normalizeMastraServerOptions` / `resolveMastraServerPrefix` / `DEFAULT_MASTRA_SERVER_PREFIX`), add `server.decorators` defaulting to `[Can("manage", Mastra)]`, and mark `MastraController` `VERSION_NEUTRAL`.
  - `@nest-boot/jwt`: Support zero-config direct `JwtModule` imports using `APP_URL` as the default issuer, `CryptService` signing key encryption, and the default public `/.well-known/jwks.json` controller. Deployments that previously used a different `AUTH_URL` as the issuer can set `JwtModule.forRoot({ issuer })` to that value before upgrading to keep existing tokens valid.
  - `@nest-boot/common`: Support `enabled?: boolean` on `DynamicControllerOptions` to skip mounting disabled dynamic controllers, generate a per-container runtime controller subclass during module initialization so base/caller metadata and concurrent applications remain isolated, and raise minimum `@nestjs/common` / `@nestjs/core` peer dependencies across the updated packages to `^12.6.0`.
- f47d828: Reorganize internal implementations and type declarations under their library role directories while preserving the package entry points.
- 169da36: Move `Public` and `IS_PUBLIC_KEY` into a new `@nest-boot/common` package (while re-exporting them from `@nest-boot/auth` for backwards compatibility) alongside `createDynamicController` and `withDynamicController`, and add a standalone `@nest-boot/jwt` module backed by `jose` with mandatory database-backed signing key rotation and a JWKS controller defaulting `jwks.decorators` to `[Public()]`.
- Updated dependencies [70c4c74]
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
- Updated dependencies [d902914]
- Updated dependencies [f47d828]
- Updated dependencies [6c8703e]
- Updated dependencies [ddc2b95]
- Updated dependencies [c79c470]
- Updated dependencies [d0fab4e]
- Updated dependencies [a246b76]
- Updated dependencies [169da36]
  - @nest-boot/database@8.5.0
  - @nest-boot/crypt@8.1.0
  - @nest-boot/database-crypt@8.1.0
  - @nest-boot/common@8.1.0
  - @nest-boot/config@8.1.0
