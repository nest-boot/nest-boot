---
name: nest-boot-database
description: Build and maintain NestJS persistence layers with @nest-boot/database, @nest-boot/database-crypt, and MikroORM 7.2 (PostgreSQL and PGlite). Use when configuring DatabaseModule, modeling BaseEntity UUIDv7 entities, MikroORM Ref associations, EntityRepository and @Repository(Entity), fractional ordering (mixinPosition / generatePositions), soft-delete, full-text search (@SearchableProperty), pgvector (VectorType), encrypted columns (@EncryptedProperty), or running nb database migrations and seeders.
---

# Nest Boot v8 Database & MikroORM 7.2 Guide

Use `@nest-boot/database` (`^8.5.0`) and MikroORM `^7.2.13` with UUIDv7 `BaseEntity` models, `@Repository(Entity)` classes extending `EntityRepository`, and unified `nb database` CLI commands.

> **Important v8 removals**: `EntityService`, `IdEntity`, `@InjectRepository()`, `getRepositoryToken()`, `getDatabaseConfig()`, `mikro-orm.config.ts`, and `@mikro-orm/cli` are removed in Nest Boot v8. Never use or recommend them.

## Core Principles

1. **Every concrete entity extends `BaseEntity`.**
   `BaseEntity` provides an application-assigned UUIDv7 primary key (`id: Opt<string> = uuidv7()`, `t.uuid`) and millisecond-precision `createdAt` / `updatedAt` timestamps maintained by PostgreSQL `statement_timestamp()` triggers. Import decorators from `@mikro-orm/decorators/legacy`, core types (`Ref`, `Opt`, `Collection`, `EntityManager`, `LockMode`, `t`) from `@mikro-orm/core`, and SQL helpers from `@mikro-orm/sql`.

2. **All to-one associations use `Ref<T>` (`ref: true`).**
   `@ManyToOne` and `@OneToOne` properties must pass `ref: true` (or use `@TenantManyToOne` / `@WorkspaceManyToOne` / `@UserManyToOne`, which enable `ref: true` automatically) and type the property as `Ref<Target>` (or `Ref<Target> | null`). This keeps foreign-key IDs accessible (`entity.project?.id`) without hidden lazy loads and powers DataLoader batching via `await entity.project.load({ dataloader: true })`.

3. **Register `@Repository(Entity)` classes in module `providers`.**
   - Declare `@Repository(Issue) export class IssueRepository extends EntityRepository<Issue> {}` without `@Injectable()` and without `@Entity({ repository })`.
   - Let MikroORM construct repositories. Omit constructors and Nest property injection (`@Inject()`, `@Optional()`). Inject dependencies into the service and pass values to query methods. Reserve static `provide`, `inject`, `useFactory`, `useClass`, `useValue`, and `useExisting` for Nest.
   - Register `DatabaseModule.forRoot()` / `forRootAsync(...)` once in `AppModule`. In the owning module, use `imports: [DatabaseModule]` and `providers: [IssueRepository, IssueService]`. Export individual repositories only when needed. Use `DatabaseModule.forFeature(...)` / `forFeatureAsync(...)` for extra entities and discovery hooks. These imports already expose `DatabaseModule`.
   - Declare a repository when one does not exist. Resolvers and other entry points call the owning service. Moving a direct entity query into a standalone function also violates the rule. `@nest-boot/eslint` (`nest-boot/database-prefer-repository`) requires calling query/factory methods (`find*`, `count*`, `create`, `assign`, `upsert*`, `nativeUpdate`, `nativeDelete`, `qb`) on the injected `*Repository`, reserving `EntityManager` (`em`) strictly for Unit-of-Work boundaries (`persist`, `remove`, `flush`, `transactional`).

4. **Keep custom repositories thin.**
   `EntityRepository<T>` already inherits all of `SqlEntityRepository<T>` plus `load(idOrEntity)`, `loadOrFail(idOrEntity)`, `findOneOrFail(where)` (throwing NestJS `NotFoundException`), and keyset-paginated `chunkById(where, { limit }, callback)`. Call standard `find`, `findOne`, `assign`, and `nativeDelete` directly inside domain Services instead of writing single-caller pass-through wrapper methods. Add custom methods on a Repository only when encapsulating raw SQL / recursive CTEs (`this.getEntityManager().execute(...)`), complex `QueryBuilder` pipelines, or cross-service locking primitives.

5. **Run migrations and seeders through `nb database` (never `@mikro-orm/cli`).**
   `src/cli.ts` (`CommandFactory.run(AppModule)`) loads the same application module as HTTP, so entities from repository providers, `AuthModule`, `FileModule`, `JobHistoryModule`, `CustomFieldModule`, and `DatabaseModule.forFeature` are discovered automatically without any `mikro-orm.config.ts`.

## References

- [Installation, Configuration & `nb database` CLI](references/install-and-cli.md) — `DATABASE_URL` (PostgreSQL & PGlite), `forRoot` / `forRootAsync`, and exact migration/schema/seeder commands.
- [Entities, Mixins, Search, Vectors & Encryption](references/entities-and-mixins.md) — `BaseEntity`, `Ref<T>`, `mixinSoftDelete`, `mixinPosition` / `generatePositions`, `mixinTenant` / `@TenantManyToOne`, `@SearchableProperty`, `VectorType`, and `@EncryptedProperty`.
- [Repositories, Services, Batch Loading & Joins](references/repositories-and-services.md) — `EntityRepository` (`load`, `chunkById`, `mixinLoadBy`), raw SQL in transactions, locking, explicit join entities, and DI-managed `EventSubscriber` providers.
- [Migrations, Seeders & Provider-Neutral Schemas](references/migrations-and-seeders.md) — `migration init/create/up/down/check`, idempotent seeders, and external provider modeling.
