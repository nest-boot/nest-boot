---
name: nest-boot-database
description: Build and maintain NestJS persistence layers with @nest-boot/database, @nest-boot/database-crypt, and MikroORM 7.2 (PostgreSQL and PGlite). Use when configuring DatabaseModule, modeling BaseEntity UUIDv7 entities, MikroORM Ref associations, EntityRepository and @Repository(Entity), fractional ordering (mixinPosition / generatePositions), soft-delete, full-text search (@SearchableProperty), pgvector (VectorType), encrypted columns (@EncryptedProperty), or running nb database migrations.
---

# Nest Boot persistence

## Model and register entities

- `BaseEntity` generates UUIDv7 via `onCreate`. Override `id` with MikroORM’s `@PrimaryKey` for legacy keys. Use `repository.create(data)` for an immediate ID, adding `{ persist: false }` for drafts. Reload for database-managed timestamps.
- Read a to-one ID from `entity.project?.id` without fetching the target. Use `ref.load({ dataloader: true })` when traversing relations. Choose the workspace or tenant decorator when a foreign key must also enforce scope.
- Register `@Repository(Issue)` classes as providers alongside the owning service and import `DatabaseModule`. Keep repositories private to their domain and export services to other modules. MikroORM constructs repositories. Inject collaborators in the service and pass values into queries. Repository providers drive entity discovery. Use `forFeature` or `forFeatureAsync` for additional entities and discovery hooks.
- Use [`DatabaseSession`](../nest-boot-row-level-security/references/policies-and-sessions.md) before `"database"` for feature settings. Only root options accept a `session` callback.

## Choose how to read and write

- **Read preference** — Repository methods (`findOne`, `find`, `load`) → QueryBuilder → raw SQL.
- **Write preference** — Unit of Work (managed entities and `flush`) → direct writes (`nativeUpdate`, `nativeDelete`, `upsert`) → QueryBuilder → raw SQL.
- Writes outside the Unit of Work can skip subscribers. Explain exceptions on the ESLint suppression line.
- Use explicit `where` for business conditions and RLS for isolation. Repository `load` and `loadBy` (including `OrFail`) and GraphQL connections disable MikroORM filters.
- Use `this.em` in repositories and inject `EntityManager` in services.
- Batch independent point reads with `load(id)` or `loadBy("email", email)`. Use standard UUIDs for case-insensitive batching on UUID columns. Other spellings run individually. A non-unique key returns the first match by ascending ID. Use `find` for all matches and `chunkById` for bounded scans.
- Finish reads and commit writes before changing identity. For an isolated task, use `repository.withManager(em.fork({ session }))`. See [row-level security](../nest-boot-row-level-security/SKILL.md).

## Migrations

For [v8 migrations](references/migrations.md), inject repository classes in plain services. The public API dropped `EntityService`, `@InjectRepository`, `getRepositoryToken`, `getDatabaseConfig` and `withAuthDatabaseConfig`. Configure `AppModule` directly and remove `mikro-orm.config.ts`.

Replace `@mikro-orm/cli` with `nb database migration` commands. Start with `CommandFactory.run(AppModule)` and run `nb database migration init` before importing the first index. For a non-admin schema owner, provision both request roles and grant access to them before `migration up`. Register the generated migration index via `DatabaseModule.forFeature({ migrations })` in the CLI only. Discovery uses registrations, so verify new entities appear in the generated migration.

## References

- [Installation, Configuration & `nb database` CLI](references/install-and-cli.md)
- [Entities, Mixins, Search, Vectors & Encryption](references/entities-and-mixins.md)
- [Repositories, Services, Batch Loading & Joins](references/repositories-and-services.md)
- [Query Optimization — Slow Queries, N+1, Execution Plans & Indexes](references/query-optimization.md)
- [Migrations & Provider-Neutral Schemas](references/migrations.md)
