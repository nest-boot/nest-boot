# Installation, Configuration & `nb database` CLI

## Dependencies

Install `@nest-boot/database`, the matching MikroORM peers, and either `@mikro-orm/postgresql` or `@mikro-orm/pglite`. The `nb database` commands run through `AppModule` without `@mikro-orm/cli`. Declare `@mikro-orm/migrations` in the application when migrations import it.

```bash
pnpm add @nest-boot/database @nest-boot/command @nest-boot/config @nest-boot/graphql \
  @nest-boot/middleware @nest-boot/request-context \
  @mikro-orm/core @mikro-orm/decorators @mikro-orm/nestjs \
  @mikro-orm/sql @mikro-orm/postgresql graphql
pnpm add -D vite@^8.3.8
```

## Module Registration

`DatabaseModule` reads `DATABASE_URL` via `ConfigService` by default:

- **PostgreSQL**: `DATABASE_URL=postgres://user:pass@localhost:5432/app` (supports `sslmode=disable|require|verify-ca|verify-full`, `sslrootcert`, `sslcert`, `sslkey`).
- **PGlite**: `DATABASE_URL=file:///absolute/path/to/db` or `DATABASE_URL=memory://`.

Database logs go through NestJS `Logger("Database")`. Register [`@nest-boot/logger`](../../nest-boot-logger/SKILL.md) with `app.useLogger()` for Pino JSON and request correlation. Inspect `query`, `params`, `took` (ms), `results` and `affected` as separate fields. `DatabaseModuleOptions.debug` accepts only a boolean and defaults to `configService.isDebug`. Set `debug: true` to log ordinary queries and a single `Entity discovery completed` record at info level. For startup diagnostics, enable `bufferLogs: true` and filter on `select(.context == "Database" and .msg == "Entity discovery completed")` to inspect `entityCount` and the `entities` class names. Every query record includes available bindings in `params`.

Slow queries (at least `slowQueryThreshold`, default 500 ms) emit `Slow query` at warn level with available `params` even with `debug: false`. Failures use `Query failed` or `Slow query failed` at error level. Filter on `select(.context == "Database" and (.msg == "Slow query" or .msg == "Slow query failed"))` to avoid counting both records while debugging. Redact sensitive `params` at the destination and keep secrets out of raw SQL literals. Custom `logger` or `loggerFactory` options replace the default adapter. Use `slowQueryLoggerFactory` for a separate slow query destination.

Built-in defaults include `dataloader: DataloaderType.ALL`, `entityRepository: EntityRepository`, `findOneOrFailHandler` throwing NestJS `NotFoundException`, `timezone: "UTC"`, `metadataProvider: MetadataProvider`, `metadataCache: { enabled: false }` (required when using RLS `policies` callbacks), `autoLoadEntities: true`, and `healthCheck: true`.

Pass `driver` at the top level of `forRootAsync`. Its options factory may be async. The optional `session` callback itself runs synchronously for each root context and merges with [feature settings](../../nest-boot-row-level-security/references/policies-and-sessions.md). With Auth, leave the HTTP role and identity settings to `AuthModule`.

```ts
import { Module } from "@nestjs/common";
import { PostgreSqlDriver } from "@mikro-orm/postgresql";
import { DatabaseModule } from "@nest-boot/database";
import { RequestContext } from "@nest-boot/request-context";

@Module({
  imports: [
    DatabaseModule.forRootAsync({
      driver: PostgreSqlDriver,
      useFactory: () => ({
        session: () => ({
          variables: { "app.request.id": RequestContext.id },
        }),
      }),
    }),
  ],
})
export class AppModule {}
```

## `nb database` CLI Commands

Use `CommandFactory.run([AppModule, DatabaseModule.forFeature({ migrations })])` in the CLI. See [migration indexes](migrations.md). Execute commands via `pnpm exec nb` (space-separated subcommands):

| Command                                   | Purpose                                                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `nb database create`                      | Create the target database if it does not exist (`orm.schema.ensureDatabase()`).                                               |
| `nb database migration init`              | Generate `Migration00000000000000` to provision or reuse `anonymous` and `authenticated` roles and default privileges for RLS. |
| `nb database migration create`            | Diff entity/policy metadata against `.snapshot-*.json` and generate a timestamped migration (`-i/--initial`, `-d/--dump`).     |
| `nb database migration up`                | Apply pending migrations (`-t/--to`, `-f/--from`, `-o/--only`).                                                                |
| `nb database migration down`              | Revert the latest migration (`--to 0` reverts all).                                                                            |
| `nb database migration check`             | Exit `1` if entity metadata has unmigrated drift, `0` if up to date (run in CI).                                               |
| `nb database migration list` / `pending`  | Inspect applied or pending migrations.                                                                                         |
| `nb database migration fresh`             | Drop the schema and re-run all migrations.                                                                                     |
| `nb database schema create\|update\|drop` | Preview DDL by default; pass `-r/--run` to execute (for disposable test harnesses only).                                       |
| `nb database schema fresh --run`          | Recreate schema directly from metadata.                                                                                        |
